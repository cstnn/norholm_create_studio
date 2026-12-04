import type {
  BackPlateGeometryData,
  BandGeometryData,
  BandMaterialUsage,
  FilamentProfileId,
  FrameGeometryData,
  MaterialEstimate,
  PictureTileData,
  PrintSettings,
  StandPartGeometryData,
} from '../types/studio';
import { getFilamentProfile } from './filamentProfiles';

const FILAMENT_AREA_175_MM2 = Math.PI * (1.75 * 0.5) * (1.75 * 0.5); // ~2.40528 mm²

/**
 * Computes exact signed volume (in mm³) of an indexed triangle mesh via the divergence theorem.
 * Sum(v0 · (v1 × v2)) / 6. Returns non-negative enclosed volume in mm³.
 */
export function computeSignedMeshVolumeMm3(
  positions: Float32Array,
  indices: Uint32Array
): number {
  let sixVol = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i] * 3;
    const i1 = indices[i + 1] * 3;
    const i2 = indices[i + 2] * 3;

    const x0 = positions[i0];
    const y0 = positions[i0 + 1];
    const z0 = positions[i0 + 2];

    const x1 = positions[i1];
    const y1 = positions[i1 + 1];
    const z1 = positions[i1 + 2];

    const x2 = positions[i2];
    const y2 = positions[i2 + 1];
    const z2 = positions[i2 + 2];

    const cx = y1 * z2 - z1 * y2;
    const cy = z1 * x2 - x1 * z2;
    const cz = x1 * y2 - y1 * x2;

    sixVol += x0 * cx + y0 * cy + z0 * cz;
  }
  return sixVol / 6;
}

function mm3ToGramsAndMeters(
  volumeMm3: number,
  densityGPerCm3: number,
  effectiveFillFactor = 1.0
): { volumeCm3: number; grams: number; meters: number } {
  const effectiveMm3 = Math.max(0, volumeMm3) * effectiveFillFactor;
  const volumeCm3 = effectiveMm3 / 1000;
  const grams = volumeCm3 * densityGPerCm3;
  const meters = effectiveMm3 / FILAMENT_AREA_175_MM2 / 1000;
  return {
    volumeCm3: Number(volumeCm3.toFixed(2)),
    grams: Number(grams.toFixed(1)),
    meters: Number(meters.toFixed(2)),
  };
}

/**
 * Estimates filament consumption (grams & meters of 1.75mm filament) and print time
 * from actual generated mesh geometry volumes across bands, tiles, frame, back plate, and stand parts.
 */
export function estimateMaterialUsage(
  bandGeometries: BandGeometryData[],
  tiles: PictureTileData[],
  frameGeometry: FrameGeometryData | null,
  backPlateGeometry: BackPlateGeometryData | null,
  standParts: StandPartGeometryData[],
  settings: PrintSettings,
  profileId?: FilamentProfileId
): MaterialEstimate {
  const profile = getFilamentProfile(profileId ?? settings.materialProfileId);
  const density = profile.densityGPerCm3;

  const activeTiles: PictureTileData[] =
    tiles.length > 0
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
            bandGeometries,
            backPlateGeometry,
          },
        ];

  const volumeByBand = new Map<number, number>();
  for (const tile of activeTiles) {
    for (const band of tile.bandGeometries) {
      if (band.triangleCount === 0) continue;
      const vol = Math.max(
        0,
        computeSignedMeshVolumeMm3(band.positions, band.indices)
      );
      volumeByBand.set(
        band.bandIndex,
        (volumeByBand.get(band.bandIndex) ?? 0) + vol
      );
    }
  }

  // Thin color relief paintings typically slice at 100% infill (~0.96 effective fill)
  const bandUsages: BandMaterialUsage[] = bandGeometries.map((b) => {
    const rawMm3 = volumeByBand.get(b.bandIndex) ?? 0;
    const { volumeCm3, grams, meters } = mm3ToGramsAndMeters(
      rawMm3,
      density,
      0.96
    );
    return {
      bandIndex: b.bandIndex,
      name: b.name,
      hex: b.hex,
      volumeCm3,
      grams,
      meters,
      layers: Math.max(1, b.layerEnd - b.layerStart),
    };
  });

  // Structural parts (frame / back plate / stand) slice around ~45% effective fill (walls + 15-20% gyroid infill)
  const frameRawMm3 =
    frameGeometry && frameGeometry.triangleCount > 0
      ? Math.max(
          0,
          computeSignedMeshVolumeMm3(
            frameGeometry.positions,
            frameGeometry.indices
          )
        )
      : 0;
  const frameStats = mm3ToGramsAndMeters(frameRawMm3, density, 0.52);

  let backRawMm3 = 0;
  for (const tile of activeTiles) {
    const bp = tile.backPlateGeometry ?? (activeTiles.length === 1 ? backPlateGeometry : null);
    if (bp && bp.triangleCount > 0) {
      backRawMm3 += Math.max(
        0,
        computeSignedMeshVolumeMm3(bp.positions, bp.indices)
      );
    }
  }
  const backStats = mm3ToGramsAndMeters(backRawMm3, density, 0.68);

  let standRawMm3 = 0;
  for (const sp of standParts) {
    if (sp.triangleCount > 0) {
      standRawMm3 += Math.max(
        0,
        computeSignedMeshVolumeMm3(sp.positions, sp.indices)
      );
    }
  }
  const standStats = mm3ToGramsAndMeters(standRawMm3, density, 0.65);

  const bandsGrams = bandUsages.reduce((s, b) => s + b.grams, 0);
  const bandsMeters = bandUsages.reduce((s, b) => s + b.meters, 0);

  const totalGrams = Number(
    (bandsGrams + frameStats.grams + backStats.grams + standStats.grams).toFixed(1)
  );
  const totalMeters = Number(
    (
      bandsMeters +
      frameStats.meters +
      backStats.meters +
      standStats.meters
    ).toFixed(2)
  );

  // Rough volumetric flow estimate: ~4.2 cm³/min on 0.4mm/0.12mm relief, scaled by nozzle/layer height + swap pauses
  const allCm3 =
    bandUsages.reduce((s, b) => s + b.volumeCm3, 0) +
    frameStats.volumeCm3 +
    backStats.volumeCm3 +
    standStats.volumeCm3;
  const flowCm3PerMin =
    3.6 *
    Math.max(0.6, settings.nozzleSizeMm / 0.4) *
    Math.max(0.65, settings.layerHeightMm / 0.12);
  const swapMinutes = Math.max(0, bandGeometries.length - 1) * 1.5;
  const estimatedPrintMinutes = Math.max(
    12,
    Math.round(allCm3 / flowCm3PerMin + swapMinutes + activeTiles.length * 4)
  );

  return {
    bands: bandUsages,
    frameGrams: frameStats.grams,
    frameMeters: frameStats.meters,
    backPlateGrams: backStats.grams,
    backPlateMeters: backStats.meters,
    standGrams: standStats.grams,
    standMeters: standStats.meters,
    totalGrams,
    totalMeters,
    estimatedPrintMinutes,
    filamentDensityGPerCm3: density,
    materialType: profile.materialType,
  };
}

export function formatPrintDuration(minutes: number): string {
  const mins = Math.max(1, Math.round(minutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}
