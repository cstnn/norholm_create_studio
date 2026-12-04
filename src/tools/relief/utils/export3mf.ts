import { zipSync, strToU8 } from 'fflate';
import type {
  BackPlateGeometryData,
  BandGeometryData,
  FrameGeometryData,
  PictureTileData,
  PrintSettings,
  StandPartGeometryData,
} from '../types/studio';
import {
  validate3mfXmlManifest,
  validateSceneGeometry,
} from './exportValidator';
import { getFilamentProfile } from './filamentProfiles';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeHex6(hex: string): string {
  const clean = hex.replace('#', '').trim().toUpperCase();
  const rgb =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  return `#${rgb}`;
}

function normalizeDisplayColor(hex: string): string {
  return `${normalizeHex6(hex)}FF`;
}

function buildIndexedVerticesAndTriangles(
  positions: Float32Array,
  rawIndices: Uint32Array
) {
  const vertexMap = new Map<string, number>();
  const uniqueVerts: number[] = [];
  const remapped = new Uint32Array(positions.length / 3);

  for (let i = 0; i < positions.length; i += 3) {
    const x = Math.round(positions[i] * 10000) / 10000;
    const y = Math.round(positions[i + 1] * 10000) / 10000;
    const z = Math.round(positions[i + 2] * 10000) / 10000;
    const key = `${x}|${y}|${z}`;
    let vIdx = vertexMap.get(key);
    if (vIdx === undefined) {
      vIdx = uniqueVerts.length / 3;
      vertexMap.set(key, vIdx);
      uniqueVerts.push(x, y, z);
    }
    remapped[i / 3] = vIdx;
  }

  return { uniqueVerts, remapped, rawIndices };
}

function emitMeshObjectXml(
  objectId: number,
  name: string,
  pindex: number,
  positions: Float32Array,
  indices: Uint32Array
): { xml: string; triCount: number } {
  const { uniqueVerts, remapped, rawIndices } =
    buildIndexedVerticesAndTriangles(positions, indices);

  const vertsLines: string[] = [];
  for (let i = 0; i < uniqueVerts.length; i += 3) {
    vertsLines.push(
      `          <vertex x="${uniqueVerts[i]}" y="${uniqueVerts[i + 1]}" z="${uniqueVerts[i + 2]}" />`
    );
  }

  const triLines: string[] = [];
  let validTriCount = 0;
  for (let i = 0; i < rawIndices.length; i += 3) {
    const v1 = remapped[rawIndices[i]];
    const v2 = remapped[rawIndices[i + 1]];
    const v3 = remapped[rawIndices[i + 2]];
    if (v1 === v2 || v2 === v3 || v1 === v3) continue;
    triLines.push(
      `          <triangle v1="${v1}" v2="${v2}" v3="${v3}" pid="1" pindex="${pindex}" />`
    );
    validTriCount++;
  }

  const xml = `    <object id="${objectId}" name="${escapeXml(name)}" type="model" pid="1" pindex="${pindex}">
      <mesh>
        <vertices>
${vertsLines.join('\n')}
        </vertices>
        <triangles>
${triLines.join('\n')}
        </triangles>
      </mesh>
    </object>`;

  return { xml, triCount: validTriCount };
}

export function exportBandsTo3MF(
  bands: BandGeometryData[],
  settings: PrintSettings,
  projectName?: string,
  frameGeometry?: FrameGeometryData | null,
  backPlateGeometry?: BackPlateGeometryData | null,
  tiles?: PictureTileData[],
  standParts?: StandPartGeometryData[]
): Blob {
  const nonEmptyBands = bands.filter((b) => b.triangleCount > 0);
  if (nonEmptyBands.length === 0) {
    throw new Error('No 3D geometry available to export.');
  }

  const sceneCheck = validateSceneGeometry(
    bands,
    settings,
    frameGeometry,
    backPlateGeometry,
    tiles,
    standParts
  );
  if (!sceneCheck.valid) {
    throw new Error(
      `Export validation failed: ${sceneCheck.errors.slice(0, 3).join('; ')}`
    );
  }

  const profile = getFilamentProfile(settings.materialProfileId);
  const widthMm = Math.round(settings.pictureWidthMm);
  const heightMm = Math.round(settings.pictureHeightMm);
  const resolvedName = projectName || `ChromaLayer_${widthMm}x${heightMm}mm`;
  const safeProjectName = escapeXml(resolvedName);

  // Artwork colors occupy canonical slots 0..K-1 across all tiles; Frame, Back Plate, and Stand have independent slots
  const paletteSlots: Array<{ name: string; hex6: string }> = [];
  const bandIndexToSlot = new Map<number, number>();

  for (const b of bands) {
    const hex6 = normalizeHex6(b.hex);
    paletteSlots.push({ name: b.name, hex6 });
    bandIndexToSlot.set(b.bandIndex, paletteSlots.length - 1);
  }

  const frameColorSlot = frameGeometry
    ? (() => {
        paletteSlots.push({
          name: `Frame: ${frameGeometry.name}`,
          hex6: normalizeHex6(frameGeometry.hex),
        });
        return paletteSlots.length - 1;
      })()
    : -1;

  const hasMultiTiles = Boolean(tiles && tiles.length > 1);
  const hasAnyBackPlate = hasMultiTiles
    ? Boolean(tiles?.some((t) => t.backPlateGeometry && t.backPlateGeometry.triangleCount > 0))
    : Boolean(backPlateGeometry && backPlateGeometry.triangleCount > 0);

  const backPlateColorSlot = hasAnyBackPlate
    ? (() => {
        paletteSlots.push({
          name: 'Back Plate',
          hex6: normalizeHex6(settings.backPlateColorHex),
        });
        return paletteSlots.length - 1;
      })()
    : -1;

  const activeStandParts = (standParts ?? []).filter((p) => p.triangleCount > 0);
  const standSlotByHex = new Map<string, number>();
  for (const part of activeStandParts) {
    const hex6 = normalizeHex6(part.hex);
    if (!standSlotByHex.has(hex6)) {
      paletteSlots.push({
        name: 'Rest Foot & Stand',
        hex6,
      });
      standSlotByHex.set(hex6, paletteSlots.length - 1);
    }
  }

  const resourceObjectsXml: string[] = [];
  const modelSettingsObjectsXml: string[] = [];
  const prusaObjectConfigsXml: string[] = [];
  const buildItemsXml: string[] = [];
  const platesConfigXml: string[] = [];
  const validationObjectPindices: Array<{
    objectId: number;
    name: string;
    pindex: number;
  }> = [];
  const validationPlateObjectIds: number[][] = [];
  const validationBuildObjectIds: number[] = [];

  const activeTiles: PictureTileData[] =
    tiles && tiles.length > 0
      ? tiles
      : [
          {
            tileIndex: 0,
            col: 0,
            row: 0,
            cols: 1,
            rows: 1,
            label: 'Panel',
            originXMm: 0,
            originYMm: 0,
            widthMm: settings.pictureWidthMm,
            heightMm: settings.pictureHeightMm,
            bandGeometries: bands,
            backPlateGeometry: backPlateGeometry ?? null,
          },
        ];

  const maxTileW = activeTiles.reduce((m, t) => Math.max(m, t.widthMm), 0);
  const maxTileH = activeTiles.reduce((m, t) => Math.max(m, t.heightMm), 0);
  const maxStandW = activeStandParts.reduce((m, p) => Math.max(m, p.widthMm), 0);
  const maxStandH = activeStandParts.reduce((m, p) => Math.max(m, p.heightMm), 0);
  const maxDim = Math.max(
    maxTileW,
    maxTileH,
    maxStandW,
    maxStandH,
    frameGeometry?.outerWidthMm ?? 0,
    frameGeometry?.outerHeightMm ?? 0,
    settings.bedSplit?.enabled ? settings.bedSplit.bedWidthMm : settings.pictureWidthMm,
    settings.bedSplit?.enabled ? settings.bedSplit.bedHeightMm : settings.pictureHeightMm
  );
  const plateStride = Math.max(280, Math.ceil((maxDim + 60) / 10) * 10);
  const plateCenter = Math.max(128, Math.ceil(maxDim * 0.5) + 10);

  const registerPlate = (
    plateIdx: number,
    plateName: string,
    objectId: number,
    footprintW: number,
    footprintH: number
  ) => {
    const cx = plateCenter + plateIdx * plateStride;
    const cy = plateCenter;
    const tx = Number((cx - footprintW * 0.5).toFixed(4));
    const ty = Number((cy - footprintH * 0.5).toFixed(4));

    validationBuildObjectIds.push(objectId);
    validationPlateObjectIds.push([objectId]);

    buildItemsXml.push(
      `    <item objectid="${objectId}" transform="1 0 0 0 1 0 0 0 1 ${tx} ${ty} 0" printable="1" />`
    );

    platesConfigXml.push(`  <plate>
    <metadata key="plater_id" value="${plateIdx + 1}"/>
    <metadata key="plater_name" value="${escapeXml(plateName)}"/>
    <metadata key="locked" value="false"/>
    <model_instance>
      <metadata key="object_id" value="${objectId}"/>
      <metadata key="instance_id" value="0"/>
      <metadata key="identify_id" value="${plateIdx + 1}"/>
    </model_instance>
  </plate>`);
  };

  let nextPartId = 2;
  let nextAssemblyId = 1000;
  let nextPlateIdx = 0;

  // Register each artwork tile on its own printable plate (fitting bed minus 50mm purge reserve)
  activeTiles.forEach((tile) => {
    const tileBands = tile.bandGeometries.filter((b) => b.triangleCount > 0);
    if (tileBands.length === 0) return;

    const componentRefsXml: string[] = [];
    const partSettingsXml: string[] = [];
    const prusaVolumesXml: string[] = [];
    let tileTriCount = 0;
    let runningTriIndex = 0;

    tileBands.forEach((band, idx) => {
      const objectId = nextPartId++;
      const pindex = bandIndexToSlot.get(band.bandIndex) ?? 0;
      const prefix = activeTiles.length > 1 ? `${tile.label}_` : '';
      const safePartName = `${prefix}${idx + 1}_${band.name.replace(/\s+/g, '_')}`;
      const { xml, triCount } = emitMeshObjectXml(
        objectId,
        safePartName,
        pindex,
        band.positions,
        band.indices
      );

      validationObjectPindices.push({ objectId, name: safePartName, pindex });
      tileTriCount += triCount;
      resourceObjectsXml.push(xml);

      componentRefsXml.push(
        `        <component objectid="${objectId}" transform="1 0 0 0 1 0 0 0 1 0 0 0" />`
      );

      partSettingsXml.push(`    <part id="${objectId}" subtype="normal_part">
      <metadata key="name" value="${escapeXml(safePartName)}"/>
      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>
      <metadata key="extruder" value="${pindex + 1}"/>
      <mesh_stat edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/>
    </part>`);

      const lastTriIndex = runningTriIndex + Math.max(0, triCount - 1);
      prusaVolumesXml.push(`    <volume firstid="${runningTriIndex}" lastid="${lastTriIndex}">
      <metadata type="volume" key="name" value="${escapeXml(safePartName)}"/>
      <metadata type="volume" key="volume_type" value="ModelPart"/>
      <metadata type="volume" key="extruder" value="${pindex + 1}"/>
    </volume>`);
      runningTriIndex += triCount;
    });

    const assemblyId = nextAssemblyId++;
    const assemblyName =
      activeTiles.length > 1
        ? `${resolvedName}_Part_${tile.label}`
        : `${resolvedName}_Panel`;
    const safeAssemblyName = escapeXml(assemblyName);

    resourceObjectsXml.push(`    <object id="${assemblyId}" name="${safeAssemblyName}" type="model">
      <components>
${componentRefsXml.join('\n')}
      </components>
    </object>`);

    prusaObjectConfigsXml.push(`  <object id="${assemblyId}" instances_count="1">
    <metadata type="object" key="name" value="${safeAssemblyName}"/>
${prusaVolumesXml.join('\n')}
  </object>`);

    modelSettingsObjectsXml.push(`  <object id="${assemblyId}">
    <metadata key="name" value="${safeAssemblyName}"/>
    <metadata face_count="${tileTriCount}"/>
${partSettingsXml.join('\n')}
  </object>`);

    const plateTitle =
      activeTiles.length > 1
        ? `Artwork ${tile.label} (${Math.round(tile.widthMm)}×${Math.round(tile.heightMm)}mm)`
        : 'Artwork Panel';
    registerPlate(
      nextPlateIdx++,
      plateTitle,
      assemblyId,
      tile.widthMm,
      tile.heightMm
    );
  });

  if (frameGeometry && frameGeometry.triangleCount > 0) {
    const frameObjId = nextAssemblyId++;
    const frameSafeName = escapeXml(`${resolvedName}_Front_Frame`);
    const { xml, triCount } = emitMeshObjectXml(
      frameObjId,
      frameGeometry.name,
      frameColorSlot,
      frameGeometry.positions,
      frameGeometry.indices
    );
    validationObjectPindices.push({
      objectId: frameObjId,
      name: frameGeometry.name,
      pindex: frameColorSlot,
    });
    resourceObjectsXml.push(xml);

    modelSettingsObjectsXml.push(`  <object id="${frameObjId}">
    <metadata key="name" value="${frameSafeName}"/>
    <metadata key="extruder" value="${frameColorSlot + 1}"/>
    <metadata face_count="${triCount}"/>
    <part id="${frameObjId}" subtype="normal_part">
      <metadata key="name" value="${escapeXml(frameGeometry.name)}"/>
      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>
      <metadata key="extruder" value="${frameColorSlot + 1}"/>
      <mesh_stat edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/>
    </part>
  </object>`);

    prusaObjectConfigsXml.push(`  <object id="${frameObjId}" instances_count="1">
    <metadata type="object" key="name" value="${frameSafeName}"/>
    <volume firstid="0" lastid="${Math.max(0, triCount - 1)}">
      <metadata type="volume" key="name" value="${escapeXml(frameGeometry.name)}"/>
      <metadata type="volume" key="volume_type" value="ModelPart"/>
      <metadata type="volume" key="extruder" value="${frameColorSlot + 1}"/>
    </volume>
  </object>`);

    registerPlate(
      nextPlateIdx++,
      'Front Frame',
      frameObjId,
      frameGeometry.outerWidthMm,
      frameGeometry.outerHeightMm
    );
  }

  // Emit Back Plate(s) — strictly 1 direct object per plate
  activeTiles.forEach((tile) => {
    const bp = tile.backPlateGeometry;
    if (!bp || bp.triangleCount === 0) return;

    const backObjId = nextAssemblyId++;
    const suffix = activeTiles.length > 1 ? `_${tile.label}` : '';
    const backSafeName = escapeXml(`${resolvedName}_Back_Plate${suffix}`);
    const { xml, triCount } = emitMeshObjectXml(
      backObjId,
      bp.name,
      backPlateColorSlot,
      bp.positions,
      bp.indices
    );
    validationObjectPindices.push({
      objectId: backObjId,
      name: bp.name,
      pindex: backPlateColorSlot,
    });
    resourceObjectsXml.push(xml);

    modelSettingsObjectsXml.push(`  <object id="${backObjId}">
    <metadata key="name" value="${backSafeName}"/>
    <metadata key="extruder" value="${backPlateColorSlot + 1}"/>
    <metadata face_count="${triCount}"/>
    <part id="${backObjId}" subtype="normal_part">
      <metadata key="name" value="${escapeXml(bp.name)}"/>
      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>
      <metadata key="extruder" value="${backPlateColorSlot + 1}"/>
      <mesh_stat edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/>
    </part>
  </object>`);

    prusaObjectConfigsXml.push(`  <object id="${backObjId}" instances_count="1">
    <metadata type="object" key="name" value="${backSafeName}"/>
    <volume firstid="0" lastid="${Math.max(0, triCount - 1)}">
      <metadata type="volume" key="name" value="${escapeXml(bp.name)}"/>
      <metadata type="volume" key="volume_type" value="ModelPart"/>
      <metadata type="volume" key="extruder" value="${backPlateColorSlot + 1}"/>
    </volume>
  </object>`);

    const backPlateTitle =
      activeTiles.length > 1 ? `Back Plate ${tile.label}` : 'Back Plate';
    registerPlate(
      nextPlateIdx++,
      backPlateTitle,
      backObjId,
      bp.widthMm,
      bp.heightMm
    );
  });

  // Emit Rest Foot & Hardware part(s) — strictly 1 object per plate
  activeStandParts.forEach((part) => {
    const standObjId = nextAssemblyId++;
    const hex6 = normalizeHex6(part.hex);
    const pindex = standSlotByHex.get(hex6) ?? 0;
    const slug = part.id.replace(/[^a-zA-Z0-9_-]+/g, '_');
    const standSafeName = escapeXml(`${resolvedName}_${slug}`);
    const { xml, triCount } = emitMeshObjectXml(
      standObjId,
      part.name,
      pindex,
      part.positions,
      part.indices
    );
    validationObjectPindices.push({
      objectId: standObjId,
      name: part.name,
      pindex,
    });
    resourceObjectsXml.push(xml);

    modelSettingsObjectsXml.push(`  <object id="${standObjId}">
    <metadata key="name" value="${standSafeName}"/>
    <metadata key="extruder" value="${pindex + 1}"/>
    <metadata face_count="${triCount}"/>
    <part id="${standObjId}" subtype="normal_part">
      <metadata key="name" value="${escapeXml(part.name)}"/>
      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>
      <metadata key="extruder" value="${pindex + 1}"/>
      <mesh_stat edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/>
    </part>
  </object>`);

    prusaObjectConfigsXml.push(`  <object id="${standObjId}" instances_count="1">
    <metadata type="object" key="name" value="${standSafeName}"/>
    <volume firstid="0" lastid="${Math.max(0, triCount - 1)}">
      <metadata type="volume" key="name" value="${escapeXml(part.name)}"/>
      <metadata type="volume" key="volume_type" value="ModelPart"/>
      <metadata type="volume" key="extruder" value="${pindex + 1}"/>
    </volume>
  </object>`);

    registerPlate(
      nextPlateIdx++,
      part.plateName,
      standObjId,
      part.widthMm,
      part.heightMm
    );
  });

  const paletteHex8s = paletteSlots.map((slot) => normalizeDisplayColor(slot.hex6));
  const manifestCheck = validate3mfXmlManifest({
    paletteCount: paletteSlots.length,
    objectPindices: validationObjectPindices,
    plateObjectIds: validationPlateObjectIds,
    buildObjectIds: validationBuildObjectIds,
    paletteHex8s,
  });
  if (!manifestCheck.valid) {
    throw new Error(
      `3MF manifest check failed: ${manifestCheck.errors.slice(0, 3).join('; ')}`
    );
  }

  const baseMaterialsXml = paletteSlots
    .map(
      (slot, idx) =>
        `        <base name="${escapeXml(slot.name)}" displaycolor="${paletteHex8s[idx]}" />`
    )
    .join('\n');

  const swapCount = Math.max(0, nonEmptyBands.length - 1);

  const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <metadata name="Title">${safeProjectName}</metadata>
  <metadata name="Designer">ChromaLayer 3D</metadata>
  <metadata name="Application">BambuStudio-01.09.03.50</metadata>
  <metadata name="BambuStudio:3mfVersion">1</metadata>
  <metadata name="Description">${widthMm}x${heightMm}mm stacked color relief (${settings.layerHeightMm}mm layer height, ${settings.nozzleSizeMm}mm nozzle, 1 color/layer, ${swapCount} swaps, ${activeTiles.length} parts, ${nextPlateIdx} plates)</metadata>
  <resources>
    <basematerials id="1">
${baseMaterialsXml}
    </basematerials>
${resourceObjectsXml.join('\n')}
  </resources>
  <build>
${buildItemsXml.join('\n')}
  </build>
</model>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml" />
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml" />
  <Default Extension="config" ContentType="text/plain" />
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel" />
</Relationships>`;

  const modelSettingsConfig = `<?xml version="1.0" encoding="UTF-8"?>
<config>
${modelSettingsObjectsXml.join('\n')}
${platesConfigXml.join('\n')}
</config>`;

  const totalPaletteCount = paletteSlots.length;
  const filamentColours = paletteSlots.map((s) => s.hex6);

  const projectSettingsConfig = JSON.stringify(
    {
      from: 'User',
      version: '01.09.03.50',
      printer_model: 'Bambu Lab X1C',
      printer_settings_id: `Bambu Lab X1C ${settings.nozzleSizeMm} nozzle`,
      printer_variant: String(settings.nozzleSizeMm),
      nozzle_diameter: [String(settings.nozzleSizeMm)],
      layer_height: String(settings.layerHeightMm),
      initial_layer_print_height: String(settings.layerHeightMm),
      curr_bed_type: 'Textured PEI Plate',
      filament_colour: filamentColours,
      filament_multi_colour: filamentColours,
      extruder_colour: filamentColours,
      filament_colour_type: Array(totalPaletteCount).fill('0'),
      filament_type: Array(totalPaletteCount).fill(profile.materialType),
      filament_ids: Array(totalPaletteCount).fill(profile.filamentIdCode),
      filament_settings_id: Array(totalPaletteCount).fill(profile.settingsId),
      filament_vendor: Array(totalPaletteCount).fill(profile.vendor),
      filament_diameter: Array(totalPaletteCount).fill('1.75'),
      filament_is_support: Array(totalPaletteCount).fill('0'),
      filament_soluble: Array(totalPaletteCount).fill('0'),
      different_settings_to_system: Array(totalPaletteCount).fill(''),
    },
    null,
    2
  );

  const prusaPeConfig = [
    `# generated by ChromaLayer 3D`,
    `printer_technology = FFF`,
    `single_extruder_multi_material = 1`,
    `layer_height = ${settings.layerHeightMm}`,
    `first_layer_height = ${settings.layerHeightMm}`,
    `nozzle_diameter = ${Array(totalPaletteCount).fill(settings.nozzleSizeMm).join(',')}`,
    `extruder_colour = ${filamentColours.join(';')}`,
    `filament_colour = ${filamentColours.join(';')}`,
    `filament_type = ${Array(totalPaletteCount).fill(profile.materialType).join(';')}`,
  ].join('\n');

  const prusaModelConfig = `<?xml version="1.0" encoding="UTF-8"?>
<config>
${prusaObjectConfigsXml.join('\n')}
</config>`;

  const zipped = zipSync(
    {
      '[Content_Types].xml': strToU8(contentTypesXml),
      '_rels/.rels': strToU8(relsXml),
      '3D/3dmodel.model': strToU8(modelXml),
      'Metadata/model_settings.config': strToU8(modelSettingsConfig),
      'Metadata/project_settings.config': strToU8(projectSettingsConfig),
      'Metadata/Slic3r_PE.config': strToU8(prusaPeConfig),
      'Metadata/Slic3r_PE_model.config': strToU8(prusaModelConfig),
    },
    { level: 6 }
  );

  const bytes = new Uint8Array(zipped.byteLength);
  bytes.set(zipped);
  return new Blob([bytes.buffer], { type: 'model/3mf' });
}

export function exportFrameTo3MF(
  frame: FrameGeometryData,
  settings: PrintSettings,
  projectName = 'ChromaLayer_Frame'
): Blob {
  const frameTopology = validateSceneGeometry([], settings, frame, null, [], []);
  const frameTopologyOnlyErrors = frameTopology.errors.filter(
    (e) => !e.includes('No printable artwork')
  );
  if (frameTopologyOnlyErrors.length > 0) {
    throw new Error(
      `Frame export validation failed: ${frameTopologyOnlyErrors.join('; ')}`
    );
  }

  const profile = getFilamentProfile(settings.materialProfileId);
  const { xml, triCount } = emitMeshObjectXml(
    2,
    frame.name,
    0,
    frame.positions,
    frame.indices
  );

  const safeName = escapeXml(projectName);
  const hex6 = normalizeHex6(frame.hex);
  const displayColor = normalizeDisplayColor(frame.hex);
  const manifestCheck = validate3mfXmlManifest({
    paletteCount: 1,
    objectPindices: [{ objectId: 2, name: frame.name, pindex: 0 }],
    plateObjectIds: [[2]],
    buildObjectIds: [2],
    paletteHex8s: [displayColor],
  });
  if (!manifestCheck.valid) {
    throw new Error(
      `Frame manifest check failed: ${manifestCheck.errors.join('; ')}`
    );
  }

  const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <metadata name="Title">${safeName}</metadata>
  <metadata name="Designer">ChromaLayer 3D</metadata>
  <metadata name="Application">BambuStudio-01.09.03.50</metadata>
  <metadata name="BambuStudio:3mfVersion">1</metadata>
  <metadata name="Description">Rear-insert frame (${frame.outerWidthMm.toFixed(1)}x${frame.outerHeightMm.toFixed(1)}mm outer, ${frame.pocketWidthMm.toFixed(1)}x${frame.pocketHeightMm.toFixed(1)}mm pocket, face-down zero-support print)</metadata>
  <resources>
    <basematerials id="1">
      <base name="${escapeXml(frame.name)}" displaycolor="${displayColor}" />
    </basematerials>
${xml}
  </resources>
  <build>
    <item objectid="2" transform="1 0 0 0 1 0 0 0 1 ${Number((Math.max(128, Math.ceil(frame.outerWidthMm * 0.5) + 10) - frame.outerWidthMm * 0.5).toFixed(4))} ${Number((Math.max(128, Math.ceil(frame.outerHeightMm * 0.5) + 10) - frame.outerHeightMm * 0.5).toFixed(4))} 0" printable="1" />
  </build>
</model>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml" />
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml" />
  <Default Extension="config" ContentType="text/plain" />
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel" />
</Relationships>`;

  const modelSettingsConfig = `<?xml version="1.0" encoding="UTF-8"?>
<config>
  <object id="2">
    <metadata key="name" value="${safeName}"/>
    <metadata key="extruder" value="1"/>
    <metadata face_count="${triCount}"/>
    <part id="2" subtype="normal_part">
      <metadata key="name" value="${safeName}"/>
      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>
      <metadata key="extruder" value="1"/>
    </part>
  </object>
  <plate>
    <metadata key="plater_id" value="1"/>
    <metadata key="plater_name" value="Front Frame"/>
    <metadata key="locked" value="false"/>
    <model_instance>
      <metadata key="object_id" value="2"/>
      <metadata key="instance_id" value="0"/>
      <metadata key="identify_id" value="1"/>
    </model_instance>
  </plate>
</config>`;

  const projectSettingsConfig = JSON.stringify(
    {
      from: 'User',
      version: '01.09.03.50',
      nozzle_diameter: [String(settings.nozzleSizeMm)],
      layer_height: '0.2',
      filament_colour: [hex6],
      filament_multi_colour: [hex6],
      extruder_colour: [hex6],
      filament_colour_type: ['0'],
      filament_type: [profile.materialType],
      filament_ids: [profile.filamentIdCode],
      filament_settings_id: [profile.settingsId],
      filament_vendor: [profile.vendor],
      filament_diameter: ['1.75'],
      filament_is_support: ['0'],
    },
    null,
    2
  );

  const zipped = zipSync(
    {
      '[Content_Types].xml': strToU8(contentTypesXml),
      '_rels/.rels': strToU8(relsXml),
      '3D/3dmodel.model': strToU8(modelXml),
      'Metadata/model_settings.config': strToU8(modelSettingsConfig),
      'Metadata/project_settings.config': strToU8(projectSettingsConfig),
    },
    { level: 6 }
  );

  const bytes = new Uint8Array(zipped.byteLength);
  bytes.set(zipped);
  return new Blob([bytes.buffer], { type: 'model/3mf' });
}
