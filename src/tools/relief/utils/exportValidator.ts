import type {
  BackPlateGeometryData,
  BandGeometryData,
  ExportValidationReport,
  FrameGeometryData,
  PictureTileData,
  PrintSettings,
  StandPartGeometryData,
} from '../types/studio';
import { computeSignedMeshVolumeMm3 } from './materialEstimator';

interface MeshTopologyStats {
  label: string;
  triangleCount: number;
  openEdgeCount: number;
  nonManifoldEdgeCount: number;
  signedVolumeMm3: number;
  hasInvalidCoords: boolean;
}

/**
 * Checks closed 2-manifoldness (every directed edge matched once by its twin after welding),
 * positive enclosed volume, finite coordinates, and valid triangle indices.
 */
export function inspectMeshTopology(
  label: string,
  positions: Float32Array,
  indices: Uint32Array
): MeshTopologyStats {
  const vertexCount = positions.length / 3;
  let hasInvalidCoords = false;
  for (let i = 0; i < positions.length; i++) {
    if (!Number.isFinite(positions[i])) {
      hasInvalidCoords = true;
      break;
    }
  }

  // Weld coincident vertices at 1e-4 mm precision identically to 3MF emitter
  const vertexMap = new Map<string, number>();
  const remapped = new Uint32Array(vertexCount);
  for (let i = 0; i < positions.length; i += 3) {
    const x = Math.round(positions[i] * 10000) / 10000;
    const y = Math.round(positions[i + 1] * 10000) / 10000;
    const z = Math.round(positions[i + 2] * 10000) / 10000;
    const key = `${x}|${y}|${z}`;
    let vIdx = vertexMap.get(key);
    if (vIdx === undefined) {
      vIdx = vertexMap.size;
      vertexMap.set(key, vIdx);
    }
    remapped[i / 3] = vIdx;
  }

  const edgeCounts = new Map<string, number>();
  let validTriCount = 0;

  for (let i = 0; i < indices.length; i += 3) {
    const r0 = indices[i];
    const r1 = indices[i + 1];
    const r2 = indices[i + 2];
    if (r0 >= vertexCount || r1 >= vertexCount || r2 >= vertexCount) {
      hasInvalidCoords = true;
      continue;
    }
    const v1 = remapped[r0];
    const v2 = remapped[r1];
    const v3 = remapped[r2];
    if (v1 === v2 || v2 === v3 || v1 === v3) continue;

    validTriCount++;
    const edges: Array<[number, number]> = [
      [v1, v2],
      [v2, v3],
      [v3, v1],
    ];
    for (const [u, v] of edges) {
      const ek = `${u}->${v}`;
      edgeCounts.set(ek, (edgeCounts.get(ek) ?? 0) + 1);
    }
  }

  let openEdgeCount = 0;
  let nonManifoldEdgeCount = 0;
  for (const [ek, count] of edgeCounts.entries()) {
    if (count > 1) {
      nonManifoldEdgeCount += count - 1;
    }
    const sep = ek.indexOf('->');
    const u = ek.slice(0, sep);
    const v = ek.slice(sep + 2);
    const twinCount = edgeCounts.get(`${v}->${u}`) ?? 0;
    if (twinCount === 0) {
      openEdgeCount++;
    } else if (twinCount > 1) {
      nonManifoldEdgeCount++;
    }
  }

  const signedVolumeMm3 = hasInvalidCoords
    ? 0
    : computeSignedMeshVolumeMm3(positions, indices);

  return {
    label,
    triangleCount: validTriCount,
    openEdgeCount,
    nonManifoldEdgeCount,
    signedVolumeMm3,
    hasInvalidCoords,
  };
}

/**
 * Validates all generated scene geometries (single panel or cut tiles, frame, back plate, stand hardware)
 * before packaging or previewing so non-manifold/open/empty meshes are caught immediately.
 */
export function validateSceneGeometry(
  bands: BandGeometryData[],
  settings: PrintSettings,
  frameGeometry?: FrameGeometryData | null,
  backPlateGeometry?: BackPlateGeometryData | null,
  tiles?: PictureTileData[],
  standParts?: StandPartGeometryData[]
): ExportValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  const nonEmptyBands = bands.filter((b) => b.triangleCount > 0);
  if (nonEmptyBands.length === 0) {
    errors.push('No printable artwork band geometry generated.');
  }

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
            label: 'Full Panel',
            originXMm: 0,
            originYMm: 0,
            widthMm: settings.pictureWidthMm,
            heightMm: settings.pictureHeightMm,
            bandGeometries: bands,
            backPlateGeometry: backPlateGeometry ?? null,
          },
        ];

  let checkedMeshes = 0;
  let totalTriangles = 0;
  let openEdgeCount = 0;
  let nonManifoldEdgeCount = 0;
  let negativeVolumeCount = 0;

  const inspectAndRecord = (
    label: string,
    positions: Float32Array,
    indices: Uint32Array
  ) => {
    const stat = inspectMeshTopology(label, positions, indices);
    checkedMeshes++;
    totalTriangles += stat.triangleCount;
    openEdgeCount += stat.openEdgeCount;
    nonManifoldEdgeCount += stat.nonManifoldEdgeCount;

    if (stat.hasInvalidCoords) {
      errors.push(`${label} contains non-finite coordinates or invalid indices.`);
    }
    if (stat.triangleCount === 0) {
      errors.push(`${label} has 0 valid triangles.`);
    }
    if (stat.openEdgeCount > 0) {
      errors.push(`${label} has ${stat.openEdgeCount} open boundary edges.`);
    }
    if (stat.nonManifoldEdgeCount > 0) {
      errors.push(
        `${label} has ${stat.nonManifoldEdgeCount} non-manifold edges.`
      );
    }
    if (stat.signedVolumeMm3 <= 1e-3) {
      negativeVolumeCount++;
      errors.push(
        `${label} has non-positive volume (${stat.signedVolumeMm3.toFixed(2)} mm³).`
      );
    }
  };

  for (const tile of activeTiles) {
    for (const band of tile.bandGeometries) {
      if (band.triangleCount === 0) continue;
      const prefix = activeTiles.length > 1 ? `${tile.label} ` : '';
      inspectAndRecord(
        `${prefix}${band.name}`,
        band.positions,
        band.indices
      );
    }
    const bp =
      tile.backPlateGeometry ??
      (activeTiles.length === 1 ? backPlateGeometry : null);
    if (bp && bp.triangleCount > 0) {
      inspectAndRecord(bp.name, bp.positions, bp.indices);
    }
  }

  if (frameGeometry && frameGeometry.triangleCount > 0) {
    inspectAndRecord(
      frameGeometry.name,
      frameGeometry.positions,
      frameGeometry.indices
    );
  }

  const activeStandParts = (standParts ?? []).filter((p) => p.triangleCount > 0);
  for (const part of activeStandParts) {
    inspectAndRecord(part.name, part.positions, part.indices);
  }

  // Validate expected palette slots & plate counts
  const hasAnyBackPlate = activeTiles.some(
    (t) => t.backPlateGeometry && t.backPlateGeometry.triangleCount > 0
  );
  const standUniqueHexes = new Set(
    activeStandParts.map((p) => p.hex.replace('#', '').trim().toUpperCase())
  );
  const colorSlotCount =
    bands.length +
    (frameGeometry && frameGeometry.triangleCount > 0 ? 1 : 0) +
    (hasAnyBackPlate ? 1 : 0) +
    standUniqueHexes.size;

  const artworkPlates = activeTiles.filter((t) =>
    t.bandGeometries.some((b) => b.triangleCount > 0)
  ).length;
  const backPlates = activeTiles.filter(
    (t) => t.backPlateGeometry && t.backPlateGeometry.triangleCount > 0
  ).length;
  const framePlates =
    frameGeometry && frameGeometry.triangleCount > 0 ? 1 : 0;
  const plateCount =
    artworkPlates + framePlates + backPlates + activeStandParts.length;

  const hexPattern = /^#[0-9A-F]{6}$/i;
  for (const b of bands) {
    if (!hexPattern.test(b.hex)) {
      warnings.push(`Band "${b.name}" hex "${b.hex}" normalized on export.`);
    }
  }

  return {
    valid: errors.length === 0,
    checkedMeshes,
    totalTriangles,
    openEdgeCount,
    nonManifoldEdgeCount,
    negativeVolumeCount,
    plateCount,
    colorSlotCount,
    errors,
    warnings,
  };
}

/**
 * Validates the final serialized 3MF XML structures before zipping:
 * - Every basematerials entry has a valid #RRGGBBFF displaycolor
 * - Every triangle/object pindex resolves to an existing base material slot
 * - Every plate in model_settings.config references strictly 1 model_instance (1 object per plate)
 */
export function validate3mfXmlManifest(params: {
  paletteCount: number;
  objectPindices: Array<{ objectId: number; name: string; pindex: number }>;
  plateObjectIds: number[][];
  buildObjectIds: number[];
  paletteHex8s: string[];
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (params.paletteCount <= 0) {
    errors.push('3MF basematerials table is empty.');
  }

  for (let i = 0; i < params.paletteHex8s.length; i++) {
    if (!/^#[0-9A-F]{8}$/i.test(params.paletteHex8s[i])) {
      errors.push(
        `Invalid displaycolor "${params.paletteHex8s[i]}" at material slot ${i}.`
      );
    }
  }

  for (const obj of params.objectPindices) {
    if (obj.pindex < 0 || obj.pindex >= params.paletteCount) {
      errors.push(
        `Object "${obj.name}" (id=${obj.objectId}) references out-of-range pindex=${obj.pindex} (palette size=${params.paletteCount}).`
      );
    }
  }

  const buildSet = new Set(params.buildObjectIds);
  if (params.plateObjectIds.length !== params.buildObjectIds.length) {
    errors.push(
      `Plate count (${params.plateObjectIds.length}) does not match <build> item count (${params.buildObjectIds.length}).`
    );
  }

  params.plateObjectIds.forEach((ids, idx) => {
    if (ids.length !== 1) {
      errors.push(
        `Plate ${idx + 1} has ${ids.length} objects; expected strictly 1 object per plate.`
      );
    } else if (!buildSet.has(ids[0])) {
      errors.push(
        `Plate ${idx + 1} references missing <build> object id=${ids[0]}.`
      );
    }
  });

  return { valid: errors.length === 0, errors };
}
