import JSZip from 'jszip';
import * as THREE from 'three';
import type { MapSceneAssembly } from './geometryBuilder';
import { buildTileJoinerClipsGeometry, computeTileGridRects, sliceGroupToTileRect } from './tileSlicer';
import type {
  DimensionsConfig,
  FrameConfig,
  LayerStyleConfig,
  MapLocation,
  ModelStats,
  Print3mfOptions,
} from '../types/map';
import { ELEVATION_BAND_PALETTES, FRAME_FINISHES } from '../types/map';

const DEFAULT_PRINT_3MF_OPTIONS: Print3mfOptions = {
  disablePrimeTower: false,
  lightningInfillAndOneWallTop: false,
  coarseBaseLayerHeight: false,
  singleWallArachne: false,
  fastLayerAndSpeed: false,
};

export interface PrintReadinessFilament {
  extruder: number;
  hexRgb: string;
  roles: string[];
}

export interface PrintReadinessSummary {
  filaments: PrintReadinessFilament[];
  fits256Bed: boolean;
  fits180Bed: boolean;
  exceedsFourFilaments: boolean;
  estimatedLayers: number;
  estimatedHours: number;
  tileCount: number;
  tileWidthMm: number;
  tileHeightMm: number;
}

export function computePrintReadiness(
  dims: DimensionsConfig,
  layers: LayerStyleConfig,
  frame: FrameConfig,
  includeFrameSeparatePlate: boolean,
  stats: ModelStats | null,
  printOptions: Print3mfOptions = DEFAULT_PRINT_3MF_OPTIONS,
): PrintReadinessSummary {
  const filaments: PrintReadinessFilament[] = [];
  const hexMap = new Map<string, PrintReadinessFilament>();

  const register = (role: string, cssHex: string) => {
    const c = new THREE.Color(cssHex);
    const hexRgb = `#${c.getHexString().toUpperCase()}`;
    const existing = hexMap.get(hexRgb);
    if (existing) {
      if (!existing.roles.includes(role)) existing.roles.push(role);
      return;
    }
    const item: PrintReadinessFilament = {
      extruder: filaments.length + 1,
      hexRgb,
      roles: [role],
    };
    filaments.push(item);
    hexMap.set(hexRgb, item);
  };

  if (dims.terrainMode !== 'flat' && layers.elevationBandsEnabled) {
    const palette = ELEVATION_BAND_PALETTES[layers.elevationBandPalette].colors;
    palette.forEach((hex, idx) => register(`Band ${idx + 1}`, hex));
  } else {
    register('Base', layers.baseColor);
  }

  if (dims.terrainMode !== 'flat' && layers.contourRingsEnabled) {
    register('Contours', layers.contourColor);
  }
  if (layers.parksVisible && (!stats || stats.parkCount > 0)) {
    register('Parks', layers.parksColored ? layers.parksColor : layers.baseColor);
  }
  if (layers.waterVisible && (!stats || stats.waterCount > 0)) {
    register('Water', layers.waterColored ? layers.waterColor : layers.baseColor);
  }
  if (layers.roadsStyle !== 'off' && (!stats || stats.roadCount > 0)) {
    register('Roads', layers.roadsColored ? layers.roadColor : layers.baseColor);
  }
  if (layers.buildingsVisible && (!stats || stats.buildingCount > 0)) {
    register('Buildings', layers.buildingColor);
  }
  const effectiveH =
    dims.mapShape === 'circle' || dims.mapShape === 'hexagon' ? dims.widthMm : dims.heightMm;
  const overSize350 = Math.max(dims.widthMm, effectiveH) > 350;
  const isSplit = dims.tileSplitCols > 1 || dims.tileSplitRows > 1;
  const isRearFrame =
    !overSize350 &&
    (frame.style === 'rear-beveled' ||
      frame.style === 'rear-shadowbox' ||
      frame.style === 'rear-gallery');
  const isFrontTray = !overSize350 && frame.style === 'front-tray';
  const isPhysicalFrame = isRearFrame || isFrontTray;

  const frameHex = frame.frameColorHex || FRAME_FINISHES[frame.finish].hex;
  const frameActive = includeFrameSeparatePlate && isPhysicalFrame;
  if (frameActive) {
    register('Frame', frameHex);
    if (frame.compassRose.enabled || frame.coordinateBadge.enabled) {
      register('Emblems', frame.nameplate.textColor);
    }
  }
  const backPlateActive = isRearFrame && frame.backPlateEnabled;
  if (backPlateActive) {
    register('Back Plate', frame.backPlateColorHex || '#1c1d20');
  }
  const restFootActive = !overSize350 && frame.restFoot.style !== 'none';
  if (restFootActive) {
    register('Stand', frame.restFoot.colorHex || '#1c1d20');
    const needsHubPlate =
      (frame.restFoot.style === 'swivel-wedge' || frame.restFoot.style === 'hinged-wing') &&
      (frame.restFoot.mount === 'adhesive-hub' || !backPlateActive || isSplit);
    if (needsHubPlate) {
      register('Pivot Hub', frame.backPlateColorHex || '#1c1d20');
    }
  }
  if (frame.nameplate.enabled) {
    register('Plate', frameHex);
    register('Text', frame.nameplate.textColor);
  }

  const outerW = stats?.outerWidthMm ?? dims.widthMm;
  const outerH = stats?.outerHeightMm ?? effectiveH;
  const splitCols = dims.tileSplitCols;
  const splitRows = dims.tileSplitRows;
  const tileCount = splitCols * splitRows;
  const tileWidthMm = Math.round((outerW / splitCols) * 10) / 10;
  const tileHeightMm = Math.round((outerH / splitRows) * 10) / 10;

  const layerH = printOptions.fastLayerAndSpeed ? 0.24 : dims.layerHeightMm || 0.2;
  const peakReliefMm = stats?.maxBuildingTopMm ?? 12;
  const baseThick = dims.baseLayers > 0 ? dims.baseLayers * (dims.layerHeightMm || 0.2) : dims.baseThicknessMm;
  const peakMapZMm = baseThick + peakReliefMm;
  const estimatedLayers = Math.max(8, Math.ceil(peakMapZMm / layerH));

  const areaScale = (dims.widthMm * effectiveH) / 40000;
  const layerFactor = 0.2 / layerH;
  const baseFactor =
    (printOptions.coarseBaseLayerHeight ? 0.68 : 1.0) *
    (printOptions.fastLayerAndSpeed ? 0.78 : 1.0);
  const wallFactor = printOptions.singleWallArachne ? 0.52 : 1.0;
  const infillFactor = printOptions.lightningInfillAndOneWallTop ? 0.62 : 1.0;
  const simplifyFactor = dims.simplifyForPrint ? 0.76 : 1.0;
  const speedFactor = printOptions.fastLayerAndSpeed ? 0.74 : 1.0;

  const baseMinutes = 58 * areaScale * baseFactor;
  const bldgCount = layers.buildingsVisible ? Math.max(80, stats?.buildingCount ?? 600) : 0;
  const effectiveRoads = layers.roadsStyle === 'off' ? 0 : (stats?.roadCount ?? 250) * 0.04;
  const rawReliefMinutes =
    (bldgCount * 0.025 + peakReliefMm * (3.8 + bldgCount * 0.0029) + effectiveRoads) *
    Math.sqrt(areaScale);
  const reliefMinutes =
    rawReliefMinutes * layerFactor * wallFactor * infillFactor * simplifyFactor * speedFactor;

  const primeMinutes =
    !printOptions.disablePrimeTower && filaments.length > 1
      ? Math.min(45, (filaments.length - 1) * 8)
      : 0;

  let frameMinutes = 0;
  if (frameActive) {
    const frameDepth =
      stats?.frameTotalHeightMm ?? (stats?.outerDepthMm ? Math.min(55, stats.outerDepthMm) : 10);
    frameMinutes =
      (120 * areaScale + frameDepth * 6.5) *
      layerFactor *
      (printOptions.singleWallArachne ? 0.65 : 1.0) *
      (printOptions.lightningInfillAndOneWallTop ? 0.72 : 1.0) *
      (printOptions.coarseBaseLayerHeight ? 0.85 : 1.0) *
      speedFactor;
  }
  const backPlateMinutes = backPlateActive ? 38 * areaScale * baseFactor : 0;
  const standMinutes = restFootActive ? 22 * frame.restFoot.count * speedFactor : 0;
  const nameplateMinutes = frame.nameplate.enabled ? 12 * speedFactor : 0;

  const totalHours =
    (baseMinutes + reliefMinutes + primeMinutes + frameMinutes + backPlateMinutes + standMinutes + nameplateMinutes) / 60;
  const estimatedHours = Math.max(0.5, Math.round(totalHours * 10) / 10);

  return {
    filaments,
    fits256Bed: tileWidthMm <= 256 && tileHeightMm <= 256,
    fits180Bed: tileWidthMm <= 180 && tileHeightMm <= 180,
    exceedsFourFilaments: filaments.length > 4,
    estimatedLayers,
    estimatedHours,
    tileCount,
    tileWidthMm,
    tileHeightMm,
  };
}

interface UniqueFilament {
  index: number;
  extruder: number;
  hexRgba: string;
  hexRgb: string;
  label: string;
}

interface MeshPartData {
  subObjectId: number;
  name: string;
  materialIndex: number;
  extruder: number;
  uuid: string;
  vertices: number[];
  triangles: number[];
}

interface RootObjectBundle {
  rootId: number;
  rootUuid: string;
  name: string;
  modelPath: string;
  parts: MeshPartData[];
  plateId: number;
  plateName: string;
  bedX: number;
  bedY: number;
  coarseMaxZ?: number;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function makeUuid(seed: number): string {
  const hex = (n: number, len: number) =>
    (Math.abs(Math.floor(n)) >>> 0).toString(16).padStart(len, '0').slice(-len);
  return `${hex(seed * 2654435761, 8)}-${hex(seed * 1597334677, 4)}-4${hex(seed * 3812015801, 3)}-a${hex(seed * 2246822519, 3)}-${hex(seed * 3266489917, 12)}`;
}

function toHexRgb(cssHex: string): string {
  const c = new THREE.Color(cssHex);
  return `#${c.getHexString().toUpperCase()}`;
}

function fmt(n: number): string {
  const rounded = Math.abs(n) < 1e-5 ? 0 : n;
  return Number(rounded.toFixed(4)).toString();
}

function computeGroupMinZAfterRotate(group: THREE.Object3D): number {
  let minZ = Infinity;
  const v = new THREE.Vector3();
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.updateMatrix();
      const pos = m.geometry.attributes.position;
      if (!pos) return;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrix);
        if (v.y < minZ) minZ = v.y;
      }
    }
  });
  return Number.isFinite(minZ) ? minZ : 0;
}

function groupHasMeshes(group: THREE.Object3D): boolean {
  let has = false;
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const pos = (obj as THREE.Mesh).geometry.attributes.position;
      if (pos && pos.count >= 3) has = true;
    }
  });
  return has;
}

function extractObjectGeometry(
  source: THREE.Object3D,
  zShift: number,
  centerOffsetX = 0,
  centerOffsetZ = 0,
): { vertices: number[]; triangles: number[] } {
  const vertices: number[] = [];
  const triangles: number[] = [];
  const vertMap = new Map<string, number>();

  const v = new THREE.Vector3();
  const addVertex = (x: number, y: number, z: number): number => {
    const qx = Math.round(x * 10000);
    const qy = Math.round(y * 10000);
    const qz = Math.round(z * 10000);
    const key = `${qx},${qy},${qz}`;
    const existing = vertMap.get(key);
    if (existing !== undefined) return existing;
    const idx = vertices.length / 3;
    vertices.push(x, y, z);
    vertMap.set(key, idx);
    return idx;
  };

  source.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const pos = mesh.geometry.attributes.position;
    if (!pos || pos.count < 3) return;
    mesh.updateMatrix();

    const toZUpIndex = (attrIdx: number): number => {
      v.fromBufferAttribute(pos, attrIdx).applyMatrix4(mesh.matrix);
      return addVertex(v.x - centerOffsetX, -(v.z - centerOffsetZ), v.y + zShift);
    };

    const index = mesh.geometry.index;
    if (index) {
      for (let i = 0; i + 2 < index.count; i += 3) {
        const i0 = toZUpIndex(index.getX(i));
        const i1 = toZUpIndex(index.getX(i + 1));
        const i2 = toZUpIndex(index.getX(i + 2));
        if (i0 !== i1 && i1 !== i2 && i2 !== i0) {
          triangles.push(i0, i1, i2);
        }
      }
    } else {
      for (let i = 0; i + 2 < pos.count; i += 3) {
        const i0 = toZUpIndex(i);
        const i1 = toZUpIndex(i + 1);
        const i2 = toZUpIndex(i + 2);
        if (i0 !== i1 && i1 !== i2 && i2 !== i0) {
          triangles.push(i0, i1, i2);
        }
      }
    }
  });

  return { vertices, triangles };
}

function buildObjectSubModelXml(
  parts: MeshPartData[],
  filaments: UniqueFilament[],
): string {
  const baseMatsXml = filaments
    .map(
      (f) =>
        `      <base name="${escapeXml(f.label)}" displaycolor="${f.hexRgba}"/>`,
    )
    .join('\n');

  const objectsXml = parts
    .map((part) => {
      const lines: string[] = [];
      lines.push(
        `    <object id="${part.subObjectId}" p:UUID="${part.uuid}" type="model" name="${escapeXml(part.name)}" pid="1" pindex="${part.materialIndex}">`,
      );
      lines.push(`      <mesh>`);
      lines.push(`        <vertices>`);
      for (let i = 0; i < part.vertices.length; i += 3) {
        lines.push(
          `          <vertex x="${fmt(part.vertices[i])}" y="${fmt(part.vertices[i + 1])}" z="${fmt(part.vertices[i + 2])}"/>`,
        );
      }
      lines.push(`        </vertices>`);
      lines.push(`        <triangles>`);
      for (let i = 0; i < part.triangles.length; i += 3) {
        lines.push(
          `          <triangle v1="${part.triangles[i]}" v2="${part.triangles[i + 1]}" v3="${part.triangles[i + 2]}" pid="1" p1="${part.materialIndex}"/>`,
        );
      }
      lines.push(`        </triangles>`);
      lines.push(`      </mesh>`);
      lines.push(`    </object>`);
      return lines.join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06">
  <resources>
    <basematerials id="1">
${baseMatsXml}
    </basematerials>
${objectsXml}
  </resources>
  <build/>
</model>`;
}

export async function generate3mfBlob(
  assembly: MapSceneAssembly,
  location: MapLocation,
  dims: DimensionsConfig,
  layers: LayerStyleConfig,
  frame: FrameConfig,
  includeFrameSeparatePlate: boolean,
  printOptions: Print3mfOptions = DEFAULT_PRINT_3MF_OPTIONS,
): Promise<Blob> {
  const filaments: UniqueFilament[] = [];
  const hexToFilament = new Map<string, UniqueFilament>();

  const registerFilament = (label: string, cssHex: string): UniqueFilament => {
    const hexRgb = toHexRgb(cssHex);
    const existing = hexToFilament.get(hexRgb);
    if (existing) return existing;
    const item: UniqueFilament = {
      index: filaments.length,
      extruder: filaments.length + 1,
      hexRgb,
      hexRgba: `${hexRgb}FF`,
      label,
    };
    filaments.push(item);
    hexToFilament.set(hexRgb, item);
    return item;
  };

  let uuidSeed = 100;
  let nextSubObjId = 1;
  const nextUuid = () => makeUuid(uuidSeed++);

  const mapZShift = -computeGroupMinZAfterRotate(assembly.groups.base);
  const effectiveH =
    dims.mapShape === 'circle' || dims.mapShape === 'hexagon' ? dims.widthMm : dims.heightMm;

  const snap = (mm: number, minMm: number) =>
    dims.layerSnapEnabled
      ? Math.max(minMm, Math.round(mm / (dims.layerHeightMm || 0.2)) * (dims.layerHeightMm || 0.2))
      : mm;
  const rawPanelThick =
    dims.baseLayers > 0 ? dims.baseLayers * (dims.layerHeightMm || 0.2) : dims.baseThicknessMm;
  const baseThicknessMm = Math.max(0.8, Number(rawPanelThick.toFixed(2)));
  const mapCoarseMaxZ = Math.max(0.48, Number((baseThicknessMm - 0.36).toFixed(2)));
  const backplateMm = snap(Math.max(2.0, Math.min(3.0, frame.backplateThicknessMm)), 2.0);
  const frameHex = frame.frameColorHex || FRAME_FINISHES[frame.finish].hex;
  const backPlateHex = frame.backPlateColorHex || '#1c1d20';
  const restFootHex = frame.restFoot.colorHex || '#1c1d20';

  // Layer sources representing Map relief + Elevation Bands
  const mapLayerSources: Array<{
    name: string;
    obj: THREE.Object3D;
    colorHex: string;
    alwaysInclude?: boolean;
  }> = [];

  if (assembly.terrainBands.length > 0) {
    for (const band of assembly.terrainBands) {
      mapLayerSources.push({
        name: band.name,
        obj: band.mesh,
        colorHex: band.colorHex,
        alwaysInclude: true,
      });
    }
  } else {
    mapLayerSources.push({
      name: 'Baseplate',
      obj: assembly.groups.base,
      colorHex: layers.baseColor,
      alwaysInclude: true,
    });
  }

  mapLayerSources.push(
    {
      name: 'Contours',
      obj: assembly.groups.contours,
      colorHex: layers.contourColor,
    },
    {
      name: 'Parks',
      obj: assembly.groups.parks,
      colorHex: layers.parksColored ? layers.parksColor : layers.baseColor,
    },
    {
      name: 'Water',
      obj: assembly.groups.water,
      colorHex: layers.waterColored ? layers.waterColor : layers.baseColor,
    },
    {
      name: 'Roads',
      obj: assembly.groups.roads,
      colorHex: layers.roadsColored ? layers.roadColor : layers.baseColor,
    },
    {
      name: 'Buildings',
      obj: assembly.groups.buildings,
      colorHex: layers.buildingColor,
    },
  );

  const frameAllowedBySize = Math.max(dims.widthMm, effectiveH) <= 350;
  const isRearFrame =
    frame.style === 'rear-beveled' ||
    frame.style === 'rear-shadowbox' ||
    frame.style === 'rear-gallery';
  const isFrontTray = frame.style === 'front-tray';
  const isPhysicalFrame = isRearFrame || isFrontTray;
  const exportFrame =
    includeFrameSeparatePlate &&
    frameAllowedBySize &&
    isPhysicalFrame &&
    groupHasMeshes(assembly.printGroups.frameFaceDown);
  const exportBackPlate =
    frameAllowedBySize &&
    isRearFrame &&
    frame.backPlateEnabled &&
    groupHasMeshes(assembly.printGroups.backplateBossUp);

  // Orient front emblems to match printGroups.frameFaceDown:
  // - Rear-entry frames print face-down -> flip emblems onto Z_print = 0
  // - 1-Piece Tray prints backplate-down (upright) -> keep emblems upright on top bezel
  const frameFaceDownHeight = (() => {
    const b = new THREE.Box3().setFromObject(assembly.printGroups.frameFaceDown);
    return b.isEmpty() ? 0 : b.max.y;
  })();
  const flippedEmblemsGroup = new THREE.Group();
  if (
    exportFrame &&
    (frame.compassRose.enabled || frame.coordinateBadge.enabled) &&
    groupHasMeshes(assembly.groups.emblems)
  ) {
    assembly.groups.emblems.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const g = (obj as THREE.Mesh).geometry.clone();
        (obj as THREE.Mesh).updateMatrix();
        g.applyMatrix4((obj as THREE.Mesh).matrix);
        if (!isFrontTray) {
          g.rotateX(Math.PI);
          g.translate(0, frameFaceDownHeight, 0);
          // Ensure bottom sits >= 0 on print bed (prevent floating the bezel)
          const p = g.attributes.position;
          for (let i = 0; i < p.count; i++) {
            if (p.getY(i) < 0) p.setY(i, 0);
          }
        }
        flippedEmblemsGroup.add(new THREE.Mesh(g));
      }
    });
  }

  const bundles: RootObjectBundle[] = [];
  const splitCols = Math.max(1, dims.tileSplitCols) as 1 | 2 | 3;
  const splitRows = Math.max(1, dims.tileSplitRows) as 1 | 2 | 3;
  const isSplit = splitCols > 1 || splitRows > 1;
  const maxSinglePlateW = Math.max(dims.widthMm, assembly.stats.outerWidthMm) / splitCols;
  const plateStrideX = Math.max(300, Math.ceil((maxSinglePlateW + 60) / 10) * 10);
  let nextPlateId = 1;

  if (!isSplit) {
    // 1x1 Plate 1: Map Panel
    const mapParts: MeshPartData[] = [];
    for (const spec of mapLayerSources) {
      if (!spec.alwaysInclude && !spec.obj.visible) continue;
      if (!groupHasMeshes(spec.obj)) continue;
      const { vertices, triangles } = extractObjectGeometry(spec.obj, mapZShift);
      if (triangles.length === 0) continue;
      const fil = registerFilament(spec.name, spec.colorHex);
      mapParts.push({
        subObjectId: nextSubObjId++,
        name: spec.name,
        materialIndex: fil.index,
        extruder: fil.extruder,
        uuid: nextUuid(),
        vertices,
        triangles,
      });
    }

    bundles.push({
      rootId: 0,
      rootUuid: nextUuid(),
      name: `${location.displayName} Map`,
      modelPath: '/3D/Objects/object_1.model',
      parts: mapParts,
      plateId: nextPlateId++,
      plateName: 'Map',
      bedX: 128,
      bedY: 128,
      coarseMaxZ: mapCoarseMaxZ,
    });

    // Dedicated Frame plate printed Viewing Side Down (Z=0) for zero-support 45° bevel
    if (exportFrame) {
      const framePlateId = nextPlateId++;
      const frameBedX = 128 + (framePlateId - 1) * plateStrideX;
      const frameZShift = -computeGroupMinZAfterRotate(assembly.printGroups.frameFaceDown);
      const frameParts: MeshPartData[] = [];

      const fgGeom = extractObjectGeometry(assembly.printGroups.frameFaceDown, frameZShift);
      if (fgGeom.triangles.length > 0) {
        const fil = registerFilament('Picture Frame', frameHex);
        frameParts.push({
          subObjectId: nextSubObjId++,
          name: 'Picture Frame',
          materialIndex: fil.index,
          extruder: fil.extruder,
          uuid: nextUuid(),
          vertices: fgGeom.vertices,
          triangles: fgGeom.triangles,
        });
      }

      if (groupHasMeshes(flippedEmblemsGroup)) {
        const embGeom = extractObjectGeometry(flippedEmblemsGroup, frameZShift);
        if (embGeom.triangles.length > 0) {
          const fil = registerFilament('Frame Emblems', frame.nameplate.textColor);
          frameParts.push({
            subObjectId: nextSubObjId++,
            name: 'Compass & Badge',
            materialIndex: fil.index,
            extruder: fil.extruder,
            uuid: nextUuid(),
            vertices: embGeom.vertices,
            triangles: embGeom.triangles,
          });
        }
      }

      if (frameParts.length > 0) {
        const trayLabel = isFrontTray ? '1-Piece Frame + Back' : 'Picture Frame';
        bundles.push({
          rootId: 0,
          rootUuid: nextUuid(),
          name: trayLabel,
          modelPath: `/3D/Objects/object_${bundles.length + 1}.model`,
          parts: frameParts,
          plateId: framePlateId,
          plateName: isFrontTray ? 'Frame+Back' : 'Frame',
          bedX: frameBedX,
          bedY: 128,
          coarseMaxZ: backplateMm,
        });
      }
    }

    // Dedicated Separate Back Plate (printed flat with optional integrated Snap Bosses pointing UP)
    if (exportBackPlate) {
      const bpPlateId = nextPlateId++;
      const bpZShift = -computeGroupMinZAfterRotate(assembly.printGroups.backplateBossUp);
      const bpGeom = extractObjectGeometry(assembly.printGroups.backplateBossUp, bpZShift);
      if (bpGeom.triangles.length > 0) {
        const fil = registerFilament('Back Plate', backPlateHex);
        bundles.push({
          rootId: 0,
          rootUuid: nextUuid(),
          name: 'Back Plate',
          modelPath: `/3D/Objects/object_${bundles.length + 1}.model`,
          parts: [
            {
              subObjectId: nextSubObjId++,
              name: 'Back Plate',
              materialIndex: fil.index,
              extruder: fil.extruder,
              uuid: nextUuid(),
              vertices: bpGeom.vertices,
              triangles: bpGeom.triangles,
            },
          ],
          plateId: bpPlateId,
          plateName: 'Back Plate',
          bedX: 128 + (bpPlateId - 1) * plateStrideX,
          bedY: 128,
          coarseMaxZ: backplateMm,
        });
      }
    }
  } else {
    // Multi-tile splitting (any 1/2/3 x 1/2/3 combination): every tile gets its own dedicated build plate
    const mapTileRects = computeTileGridRects(
      dims.widthMm,
      effectiveH,
      splitCols,
      splitRows,
      0,
      0.08,
    );
    const tempGroup = new THREE.Group();

    mapTileRects.forEach((tile) => {
      const tileParts: MeshPartData[] = [];
      for (const spec of mapLayerSources) {
        if (!spec.alwaysInclude && !spec.obj.visible) continue;
        if (!groupHasMeshes(spec.obj)) continue;

        tempGroup.clear();
        if ((spec.obj as THREE.Mesh).isMesh) {
          tempGroup.add(spec.obj.clone());
        } else {
          spec.obj.children.forEach((c) => tempGroup.add(c.clone()));
        }

        const sliced = sliceGroupToTileRect(
          tempGroup,
          tile.xMin,
          tile.xMax,
          tile.zMin,
          tile.zMax,
        );
        if (!sliced) continue;

        const sliceWrap = new THREE.Group();
        sliceWrap.add(new THREE.Mesh(sliced));
        const { vertices, triangles } = extractObjectGeometry(
          sliceWrap,
          mapZShift,
          tile.centerX,
          tile.centerZ,
        );
        sliced.dispose();
        if (triangles.length === 0) continue;

        const fil = registerFilament(spec.name, spec.colorHex);
        tileParts.push({
          subObjectId: nextSubObjId++,
          name: `${tile.label} · ${spec.name}`,
          materialIndex: fil.index,
          extruder: fil.extruder,
          uuid: nextUuid(),
          vertices,
          triangles,
        });
      }

      if (tileParts.length > 0) {
        const pid = nextPlateId++;
        bundles.push({
          rootId: 0,
          rootUuid: nextUuid(),
          name: `${location.displayName} ${tile.label}`,
          modelPath: `/3D/Objects/object_${bundles.length + 1}.model`,
          parts: tileParts,
          plateId: pid,
          plateName: tile.label,
          bedX: 128 + (pid - 1) * plateStrideX,
          bedY: 128,
          coarseMaxZ: mapCoarseMaxZ,
        });
      }
    });

    if (exportFrame) {
      const frameTileRects = computeTileGridRects(
        assembly.stats.outerWidthMm,
        assembly.stats.outerHeightMm,
        splitCols,
        splitRows,
        assembly.frameCenterZ,
        0.08,
      );
      const frameZShift = -computeGroupMinZAfterRotate(assembly.printGroups.frameFaceDown);

      frameTileRects.forEach((tile) => {
        const frameTileParts: MeshPartData[] = [];
        const slicedFrame = sliceGroupToTileRect(
          assembly.printGroups.frameFaceDown,
          tile.xMin,
          tile.xMax,
          tile.zMin,
          tile.zMax,
        );
        if (slicedFrame) {
          const wrap = new THREE.Group();
          wrap.add(new THREE.Mesh(slicedFrame));
          const fg = extractObjectGeometry(wrap, frameZShift, tile.centerX, tile.centerZ);
          slicedFrame.dispose();
          if (fg.triangles.length > 0) {
            const fil = registerFilament('Picture Frame', frameHex);
            frameTileParts.push({
              subObjectId: nextSubObjId++,
              name: `Frame ${tile.label}`,
              materialIndex: fil.index,
              extruder: fil.extruder,
              uuid: nextUuid(),
              vertices: fg.vertices,
              triangles: fg.triangles,
            });
          }
        }

        if (groupHasMeshes(flippedEmblemsGroup)) {
          const slicedEmb = sliceGroupToTileRect(
            flippedEmblemsGroup,
            tile.xMin,
            tile.xMax,
            tile.zMin,
            tile.zMax,
          );
          if (slicedEmb) {
            const wrap = new THREE.Group();
            wrap.add(new THREE.Mesh(slicedEmb));
            const eg = extractObjectGeometry(wrap, frameZShift, tile.centerX, tile.centerZ);
            slicedEmb.dispose();
            if (eg.triangles.length > 0) {
              const fil = registerFilament('Frame Emblems', frame.nameplate.textColor);
              frameTileParts.push({
                subObjectId: nextSubObjId++,
                name: `Emblems ${tile.label}`,
                materialIndex: fil.index,
                extruder: fil.extruder,
                uuid: nextUuid(),
                vertices: eg.vertices,
                triangles: eg.triangles,
              });
            }
          }
        }

        if (frameTileParts.length > 0) {
          const pid = nextPlateId++;
          bundles.push({
            rootId: 0,
            rootUuid: nextUuid(),
            name: `Frame ${tile.label}`,
            modelPath: `/3D/Objects/object_${bundles.length + 1}.model`,
            parts: frameTileParts,
            plateId: pid,
            plateName: `Frame ${tile.label}`,
            bedX: 128 + (pid - 1) * plateStrideX,
            bedY: 128,
            coarseMaxZ: backplateMm,
          });
        }
      });
    }

    if (exportBackPlate) {
      const bpZShift = -computeGroupMinZAfterRotate(assembly.printGroups.backplateBossUp);
      mapTileRects.forEach((tile) => {
        const slicedBp = sliceGroupToTileRect(
          assembly.printGroups.backplateBossUp,
          tile.xMin,
          tile.xMax,
          tile.zMin,
          tile.zMax,
        );
        if (!slicedBp) return;
        const wrap = new THREE.Group();
        wrap.add(new THREE.Mesh(slicedBp));
        const bpG = extractObjectGeometry(wrap, bpZShift, tile.centerX, tile.centerZ);
        slicedBp.dispose();
        if (bpG.triangles.length === 0) return;

        const fil = registerFilament('Back Plate', backPlateHex);
        const pid = nextPlateId++;
        bundles.push({
          rootId: 0,
          rootUuid: nextUuid(),
          name: `Back Plate ${tile.label}`,
          modelPath: `/3D/Objects/object_${bundles.length + 1}.model`,
          parts: [
            {
              subObjectId: nextSubObjId++,
              name: `Back Plate ${tile.label}`,
              materialIndex: fil.index,
              extruder: fil.extruder,
              uuid: nextUuid(),
              vertices: bpG.vertices,
              triangles: bpG.triangles,
            },
          ],
          plateId: pid,
          plateName: `Back ${tile.label}`,
          bedX: 128 + (pid - 1) * plateStrideX,
          bedY: 128,
          coarseMaxZ: backplateMm,
        });
      });
    }

    if (dims.tileAlignmentKeys) {
      const clipsGeo = buildTileJoinerClipsGeometry(splitCols, splitRows);
      const wrap = new THREE.Group();
      wrap.add(new THREE.Mesh(clipsGeo));
      const clipData = extractObjectGeometry(wrap, 0);
      clipsGeo.dispose();
      if (clipData.triangles.length > 0) {
        const fil = registerFilament(
          exportFrame ? 'Picture Frame' : 'Baseplate',
          exportFrame ? frameHex : layers.baseColor,
        );
        const pid = nextPlateId++;
        bundles.push({
          rootId: 0,
          rootUuid: nextUuid(),
          name: 'Tile Alignment Joiners',
          modelPath: `/3D/Objects/object_${bundles.length + 1}.model`,
          parts: [
            {
              subObjectId: nextSubObjId++,
              name: 'Alignment Clips',
              materialIndex: fil.index,
              extruder: fil.extruder,
              uuid: nextUuid(),
              vertices: clipData.vertices,
              triangles: clipData.triangles,
            },
          ],
          plateId: pid,
          plateName: 'Joiners',
          bedX: 128 + (pid - 1) * plateStrideX,
          bedY: 128,
        });
      }
    }
  }

  flippedEmblemsGroup.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) (obj as THREE.Mesh).geometry.dispose();
  });

  // Always export Kickstand / Rest Foot flat on its own dedicated plate
  if (
    frameAllowedBySize &&
    frame.restFoot.style !== 'none' &&
    groupHasMeshes(assembly.printGroups.restFootFlat)
  ) {
    const standZShift = -computeGroupMinZAfterRotate(assembly.printGroups.restFootFlat);
    const standGeom = extractObjectGeometry(assembly.printGroups.restFootFlat, standZShift);
    if (standGeom.triangles.length > 0) {
      const fil = registerFilament('Stand', restFootHex);
      const pid = nextPlateId++;
      bundles.push({
        rootId: 0,
        rootUuid: nextUuid(),
        name: 'Kickstand',
        modelPath: `/3D/Objects/object_${bundles.length + 1}.model`,
        parts: [
          {
            subObjectId: nextSubObjId++,
            name: 'Kickstand',
            materialIndex: fil.index,
            extruder: fil.extruder,
            uuid: nextUuid(),
            vertices: standGeom.vertices,
            triangles: standGeom.triangles,
          },
        ],
        plateId: pid,
        plateName: 'Stand',
        bedX: 128 + (pid - 1) * plateStrideX,
        bedY: 128,
      });
    }
  }

  // Export Adhesive Pivot Hubs on their own dedicated plate when mount = adhesive-hub (or fallback)
  if (
    frameAllowedBySize &&
    frame.restFoot.style !== 'none' &&
    groupHasMeshes(assembly.printGroups.restFootHubsFlat)
  ) {
    const hubZShift = -computeGroupMinZAfterRotate(assembly.printGroups.restFootHubsFlat);
    const hubGeom = extractObjectGeometry(assembly.printGroups.restFootHubsFlat, hubZShift);
    if (hubGeom.triangles.length > 0) {
      const fil = registerFilament('Pivot Hub', backPlateHex);
      const pid = nextPlateId++;
      bundles.push({
        rootId: 0,
        rootUuid: nextUuid(),
        name: 'Adhesive Pivot Hub',
        modelPath: `/3D/Objects/object_${bundles.length + 1}.model`,
        parts: [
          {
            subObjectId: nextSubObjId++,
            name: 'Pivot Hub',
            materialIndex: fil.index,
            extruder: fil.extruder,
            uuid: nextUuid(),
            vertices: hubGeom.vertices,
            triangles: hubGeom.triangles,
          },
        ],
        plateId: pid,
        plateName: 'Pivot Hub',
        bedX: 128 + (pid - 1) * plateStrideX,
        bedY: 128,
      });
    }
  }

  // Always place the Nameplate on its own dedicated new plate when enabled (independent of Frame)
  if (
    frame.nameplate.enabled &&
    groupHasMeshes(assembly.groups.nameplateBase)
  ) {
    const npZShift = -computeGroupMinZAfterRotate(assembly.groups.nameplateBase);
    const npParts: MeshPartData[] = [];
    const baseGeom = extractObjectGeometry(assembly.groups.nameplateBase, npZShift);
    if (baseGeom.triangles.length > 0) {
      const fil = registerFilament('Nameplate Base', frameHex);
      npParts.push({
        subObjectId: nextSubObjId++,
        name: 'Nameplate Base',
        materialIndex: fil.index,
        extruder: fil.extruder,
        uuid: nextUuid(),
        vertices: baseGeom.vertices,
        triangles: baseGeom.triangles,
      });
    }
    if (groupHasMeshes(assembly.groups.nameplateText)) {
      const textGeom = extractObjectGeometry(assembly.groups.nameplateText, npZShift);
      if (textGeom.triangles.length > 0) {
        const fil = registerFilament('Nameplate Text', frame.nameplate.textColor);
        npParts.push({
          subObjectId: nextSubObjId++,
          name: 'Nameplate Text',
          materialIndex: fil.index,
          extruder: fil.extruder,
          uuid: nextUuid(),
          vertices: textGeom.vertices,
          triangles: textGeom.triangles,
        });
      }
    }
    if (npParts.length > 0) {
      const npPlateId = nextPlateId++;
      bundles.push({
        rootId: 0,
        rootUuid: nextUuid(),
        name: 'Nameplate',
        modelPath: `/3D/Objects/object_${bundles.length + 1}.model`,
        parts: npParts,
        plateId: npPlateId,
        plateName: 'Nameplate',
        bedX: 128 + (npPlateId - 1) * plateStrideX,
        bedY: 128,
      });
    }
  }

  // Assign root IDs after all sub-object IDs
  for (const b of bundles) {
    b.rootId = nextSubObjId++;
  }

  const baseMatsXml = filaments
    .map(
      (f) =>
        `      <base name="${escapeXml(f.label)}" displaycolor="${f.hexRgba}"/>`,
    )
    .join('\n');

  const rootObjectsXml = bundles.map((b) => {
    const compXml = b.parts
      .map(
        (p) =>
          `        <component p:path="${b.modelPath}" objectid="${p.subObjectId}" p:UUID="${nextUuid()}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>`,
      )
      .join('\n');
    return `    <object id="${b.rootId}" p:UUID="${b.rootUuid}" type="model" name="${escapeXml(b.name)}">
      <components>
${compXml}
      </components>
    </object>`;
  });

  const buildItems = bundles.map(
    (b) =>
      `    <item objectid="${b.rootId}" p:UUID="${nextUuid()}" transform="1 0 0 0 1 0 0 0 1 ${b.bedX} ${b.bedY} 0" printable="1"/>`,
  );

  const rootModelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p">
  <metadata name="Application">BambuStudio-01.10.00.89</metadata>
  <metadata name="BambuStudio:3mfVersion">1</metadata>
  <metadata name="Title">${escapeXml(location.displayName)} 3D Map</metadata>
  <resources>
    <basematerials id="1">
${baseMatsXml}
    </basematerials>
${rootObjectsXml.join('\n')}
  </resources>
  <build>
${buildItems.join('\n')}
  </build>
</model>`;

  const objectSettings: string[] = [];
  const assembleItems: string[] = [];
  const plateMap = new Map<number, { name: string; instances: string[] }>();

  bundles.forEach((b, objIdx) => {
    const partSettings = b.parts
      .map((p, pIdx) => {
        const extraLines: string[] = [];
        if (p.name.endsWith('Buildings')) {
          if (printOptions.lightningInfillAndOneWallTop) {
            extraLines.push(
              `      <metadata key="sparse_infill_pattern" value="lightning"/>`,
              `      <metadata key="sparse_infill_density" value="15%"/>`,
              `      <metadata key="only_one_wall_top" value="1"/>`,
            );
          }
          if (printOptions.singleWallArachne) {
            extraLines.push(
              `      <metadata key="wall_loops" value="1"/>`,
              `      <metadata key="wall_generator" value="arachne"/>`,
            );
          }
        }
        const extraMeta = extraLines.length > 0 ? `\n${extraLines.join('\n')}` : '';
        return `    <part id="${p.subObjectId}" subtype="normal_part">
      <metadata key="name" value="${escapeXml(p.name)}"/>
      <metadata key="extruder" value="${p.extruder}"/>
      <metadata key="source_object_id" value="${objIdx}"/>
      <metadata key="source_volume_id" value="${pIdx}"/>${extraMeta}
    </part>`;
      })
      .join('\n');

    objectSettings.push(
      `  <object id="${b.rootId}">
    <metadata key="name" value="${escapeXml(b.name)}"/>
    <metadata key="extruder" value="${b.parts[0]?.extruder ?? 1}"/>
${partSettings}
  </object>`,
    );

    assembleItems.push(
      `    <assemble_item object_id="${b.rootId}" instance_id="0" transform="1 0 0 0 1 0 0 0 1 ${b.bedX} ${b.bedY} 0" offset="0 0 0"/>`,
    );

    const existingPlate = plateMap.get(b.plateId) ?? { name: b.plateName, instances: [] };
    existingPlate.instances.push(
      `    <model_instance>
      <metadata key="object_id" value="${b.rootId}"/>
      <metadata key="instance_id" value="0"/>
      <metadata key="identify_id" value="${b.rootId}"/>
    </model_instance>`,
    );
    plateMap.set(b.plateId, existingPlate);
  });

  const platesXml = Array.from(plateMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(
      ([plateId, info]) => `  <plate>
    <metadata key="plater_id" value="${plateId}"/>
    <metadata key="plater_name" value="${escapeXml(info.name)}"/>
    <metadata key="locked" value="false"/>
${info.instances.join('\n')}
  </plate>`,
    );

  const modelSettingsXml = `<?xml version="1.0" encoding="UTF-8"?>
<config>
${objectSettings.join('\n')}
${platesXml.join('\n')}
  <assemble>
${assembleItems.join('\n')}
  </assemble>
</config>`;

  const projectConfig: Record<string, unknown> = {
    filament_colour: filaments.map((f) => f.hexRgb),
    filament_type: filaments.map(() => 'PLA'),
    filament_settings_id: filaments.map(() => 'Generic PLA'),
    filament_vendor: filaments.map(() => 'Generic'),
  };
  if (printOptions.disablePrimeTower) {
    projectConfig.enable_prime_tower = '0';
  }
  if (printOptions.lightningInfillAndOneWallTop) {
    projectConfig.sparse_infill_pattern = 'lightning';
    projectConfig.sparse_infill_density = '15%';
    projectConfig.only_one_wall_top = '1';
  }
  if (printOptions.singleWallArachne) {
    projectConfig.wall_loops = '1';
    projectConfig.wall_generator = 'arachne';
    projectConfig.top_shell_layers = '3';
    projectConfig.bottom_shell_layers = '2';
  }
  if (printOptions.fastLayerAndSpeed) {
    projectConfig.layer_height = '0.24';
    projectConfig.initial_layer_print_height = '0.24';
    projectConfig.outer_wall_speed = '200';
    projectConfig.inner_wall_speed = '300';
    projectConfig.sparse_infill_speed = '270';
    projectConfig.internal_solid_infill_speed = '250';
    projectConfig.top_surface_speed = '180';
    projectConfig.reduce_infill_retraction = '1';
  }
  const projectSettingsJson = JSON.stringify(projectConfig, null, 2);

  let layerConfigRangesXml: string | null = null;
  if (printOptions.coarseBaseLayerHeight) {
    const coarseHeight = printOptions.fastLayerAndSpeed ? '0.28' : '0.24';
    const rangeObjects = bundles
      .filter((b) => typeof b.coarseMaxZ === 'number' && b.coarseMaxZ > 0.25)
      .map(
        (b) => `  <object id="${b.rootId}">
    <range min_z="0" max_z="${fmt(b.coarseMaxZ!)}">
      <option opt_key="layer_height">${coarseHeight}</option>
    </range>
  </object>`,
      );
    if (rangeObjects.length > 0) {
      layerConfigRangesXml = `<?xml version="1.0" encoding="UTF-8"?>
<objects>
${rangeObjects.join('\n')}
</objects>`;
    }
  }

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
  <Default Extension="config" ContentType="text/plain"/>${
    layerConfigRangesXml
      ? '\n  <Default Extension="xml" ContentType="application/xml"/>'
      : ''
  }
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`;

  const modelRelsXml = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${bundles
  .map(
    (b, idx) =>
      `  <Relationship Target="${b.modelPath}" Id="rel-${idx + 1}" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>`,
  )
  .join('\n')}
</Relationships>`;

  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', rootRelsXml);
  zip.file('3D/_rels/3dmodel.model.rels', modelRelsXml);
  zip.file('3D/3dmodel.model', rootModelXml);
  for (const b of bundles) {
    const zipPath = b.modelPath.replace(/^\//, '');
    zip.file(zipPath, buildObjectSubModelXml(b.parts, filaments));
  }
  zip.file('Metadata/model_settings.config', modelSettingsXml);
  zip.file('Metadata/project_settings.config', projectSettingsJson);
  if (layerConfigRangesXml) {
    zip.file('Metadata/layer_config_ranges.xml', layerConfigRangesXml);
  }

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}
