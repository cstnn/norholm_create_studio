import type { ElevationGrid } from '../types/map';

const EARTH_RADIUS_M = 6378137;
const TERRARIUM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

const decodedDemTileCache = new Map<string, Float32Array>();

function latLngToFractionalTile(
  lat: number,
  lng: number,
  z: number,
): { fx: number; fy: number } {
  const n = Math.pow(2, z);
  const fx = ((lng + 180) / 360) * n;
  const latRad = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  const fy =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { fx, fy };
}

async function fetchDecodedTerrariumTile(
  z: number,
  x: number,
  y: number,
  signal?: AbortSignal,
): Promise<Float32Array> {
  const key = `${z}/${x}/${y}`;
  const cached = decodedDemTileCache.get(key);
  if (cached) return cached;

  const url = TERRARIUM_URL.replace('{z}', String(z))
    .replace('{x}', String(x))
    .replace('{y}', String(y));
  const res = await fetch(url, { mode: 'cors', signal });
  if (!res.ok) {
    throw new Error(`Elevation tile ${key} failed (${res.status})`);
  }

  const blob = await res.blob();
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('2D canvas unavailable for DEM decoding');
  }
  ctx.drawImage(bitmap, 0, 0, 256, 256);
  bitmap.close();

  const rgba = ctx.getImageData(0, 0, 256, 256).data;
  const heights = new Float32Array(256 * 256);
  for (let i = 0; i < 256 * 256; i++) {
    const idx = i * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    heights[i] = r * 256 + g + b / 256 - 32768;
  }

  if (decodedDemTileCache.size > 36) {
    const oldest = decodedDemTileCache.keys().next().value;
    if (oldest) decodedDemTileCache.delete(oldest);
  }
  decodedDemTileCache.set(key, heights);
  return heights;
}

/**
 * Fetches AWS Mapzen Terrarium DEM elevation tiles client-side and resamples them
 * into a crisp N x N local-meter ElevationGrid centered on (centerLat, centerLng).
 */
export async function fetchTerrariumElevationGrid(
  centerLat: number,
  centerLng: number,
  halfWidthMeters: number,
  halfHeightMeters: number,
  signal?: AbortSignal,
): Promise<ElevationGrid | undefined> {
  const spanM = Math.max(halfWidthMeters, halfHeightMeters) * 2;
  const zoom = Math.max(10, Math.min(14, Math.round(14 - Math.log2(Math.max(1, spanM / 1200)))));
  const nTiles = Math.pow(2, zoom);

  const cosLat = Math.max(0.15, Math.cos((centerLat * Math.PI) / 180));
  const dLat = (halfHeightMeters * 1.05 / EARTH_RADIUS_M) * (180 / Math.PI);
  const dLng = ((halfWidthMeters * 1.05) / (EARTH_RADIUS_M * cosLat)) * (180 / Math.PI);

  const nw = latLngToFractionalTile(centerLat + dLat, centerLng - dLng, zoom);
  const se = latLngToFractionalTile(centerLat - dLat, centerLng + dLng, zoom);

  const txMin = Math.max(0, Math.floor(nw.fx));
  const txMax = Math.min(nTiles - 1, Math.floor(se.fx));
  const tyMin = Math.max(0, Math.floor(nw.fy));
  const tyMax = Math.min(nTiles - 1, Math.floor(se.fy));

  const coords: Array<{ x: number; y: number }> = [];
  for (let tx = txMin; tx <= txMax; tx++) {
    for (let ty = tyMin; ty <= tyMax; ty++) {
      coords.push({ x: tx, y: ty });
    }
  }

  const tileMap = new Map<string, Float32Array>();
  await Promise.all(
    coords.map(async ({ x, y }) => {
      const data = await fetchDecodedTerrariumTile(zoom, x, y, signal);
      tileMap.set(`${x},${y}`, data);
    }),
  );

  const sampleGlobalPixel = (gx: number, gy: number): number => {
    const ix = Math.max(0, Math.min(nTiles * 256 - 1, gx));
    const iy = Math.max(0, Math.min(nTiles * 256 - 1, gy));
    const tx = Math.floor(ix / 256);
    const ty = Math.floor(iy / 256);
    const lx = ix - tx * 256;
    const ly = iy - ty * 256;
    const tile = tileMap.get(`${tx},${ty}`);
    if (!tile) return 0;
    return tile[ly * 256 + lx];
  };

  const sampleBilinearLatLng = (lat: number, lng: number): number => {
    const { fx, fy } = latLngToFractionalTile(lat, lng, zoom);
    const gpx = fx * 256 - 0.5;
    const gpy = fy * 256 - 0.5;
    const x0 = Math.floor(gpx);
    const y0 = Math.floor(gpy);
    const tx = gpx - x0;
    const ty = gpy - y0;
    const h00 = sampleGlobalPixel(x0, y0);
    const h10 = sampleGlobalPixel(x0 + 1, y0);
    const h01 = sampleGlobalPixel(x0, y0 + 1);
    const h11 = sampleGlobalPixel(x0 + 1, y0 + 1);
    const h0 = h00 + (h10 - h00) * tx;
    const h1 = h01 + (h11 - h01) * tx;
    return h0 + (h1 - h0) * ty;
  };

  const gridSize = 73;
  const rawValues = new Float32Array(gridSize * gridSize);
  let minElev = Infinity;
  let maxElev = -Infinity;

  for (let row = 0; row < gridSize; row++) {
    // row 0 = -halfHeightMeters (South), row gridSize-1 = +halfHeightMeters (North)
    const yMeters = -halfHeightMeters + (row / (gridSize - 1)) * (halfHeightMeters * 2);
    const lat = centerLat + (yMeters / EARTH_RADIUS_M) * (180 / Math.PI);
    for (let col = 0; col < gridSize; col++) {
      const xMeters = -halfWidthMeters + (col / (gridSize - 1)) * (halfWidthMeters * 2);
      const lng = centerLng + (xMeters / (EARTH_RADIUS_M * cosLat)) * (180 / Math.PI);
      const h = sampleBilinearLatLng(lat, lng);
      rawValues[row * gridSize + col] = h;
      if (h < minElev) minElev = h;
      if (h > maxElev) maxElev = h;
    }
  }

  if (!Number.isFinite(minElev) || !Number.isFinite(maxElev)) {
    return undefined;
  }

  const valuesMeters = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < rawValues.length; i++) {
    valuesMeters[i] = Math.max(0, rawValues[i] - minElev);
  }

  return {
    gridSize,
    halfWidthMeters,
    halfHeightMeters,
    valuesMeters,
    minElevationMeters: Math.round(minElev * 10) / 10,
    maxElevationMeters: Math.round(maxElev * 10) / 10,
    sourceLabel: `AWS Terrarium DEM · z${zoom}`,
  };
}

/**
 * Generates an offline coastal & riverbank elevation profile for the Chicago Loop sample
 * so Smooth/Stepped Terrain, Elevation Bands, and Contour Rings work out of the box offline.
 */
export function buildSampleChicagoElevationGrid(
  halfWidthMeters: number,
  halfHeightMeters: number,
): ElevationGrid {
  const gridSize = 65;
  const valuesMeters = new Float32Array(gridSize * gridSize);
  const baseMin = 176.2; // Lake Michigan / Chicago River datum ~176 m ASL
  let maxRel = 0;

  for (let row = 0; row < gridSize; row++) {
    const ym = -halfHeightMeters + (row / (gridSize - 1)) * (halfHeightMeters * 2);
    for (let col = 0; col < gridSize; col++) {
      const xm = -halfWidthMeters + (col / (gridSize - 1)) * (halfWidthMeters * 2);
      // River centerline curve approximation
      const riverX =
        ym < 270
          ? -295 + (ym / 270) * 15
          : -340 - ((ym - 270) / 400) * 75;
      const distSouthRiver = ym < 350 ? Math.abs(xm - riverX) : Infinity;
      const distMainBranch = xm > -290 ? Math.abs(ym - 320) : Infinity;
      const riverDist = Math.min(distSouthRiver, distMainBranch);

      // Gentle riverbank rise + Loop bluff + subtle Lakeshore swell
      const bankSlope = Math.min(18, Math.pow(Math.max(0, riverDist - 35) / 180, 1.15) * 9.5);
      const bluff =
        Math.exp(-((xm - 120) ** 2 + (ym + 90) ** 2) / (340 * 340)) * 9.0 +
        Math.exp(-((xm + 380) ** 2 + (ym - 140) ** 2) / (300 * 300)) * 7.5;
      const elev = Math.max(0, bankSlope + bluff);
      valuesMeters[row * gridSize + col] = elev;
      if (elev > maxRel) maxRel = elev;
    }
  }

  return {
    gridSize,
    halfWidthMeters,
    halfHeightMeters,
    valuesMeters,
    minElevationMeters: baseMin,
    maxElevationMeters: Math.round((baseMin + maxRel) * 10) / 10,
    sourceLabel: 'Sample Riverbank Datum',
  };
}

/**
 * Fast bilinear lookup of relative elevation (meters >= 0) at local meter coordinates (xM, yM).
 */
export function sampleElevationMeters(
  grid: ElevationGrid | undefined,
  xMeters: number,
  yMeters: number,
): number {
  if (!grid || grid.gridSize < 2) return 0;
  const n = grid.gridSize;
  const u = Math.max(
    0,
    Math.min(1, (xMeters + grid.halfWidthMeters) / Math.max(1e-6, grid.halfWidthMeters * 2)),
  );
  const v = Math.max(
    0,
    Math.min(1, (yMeters + grid.halfHeightMeters) / Math.max(1e-6, grid.halfHeightMeters * 2)),
  );
  const gx = u * (n - 1);
  const gy = v * (n - 1);
  const ix = Math.min(n - 2, Math.floor(gx));
  const iy = Math.min(n - 2, Math.floor(gy));
  const fx = gx - ix;
  const fy = gy - iy;

  const h00 = grid.valuesMeters[iy * n + ix];
  const h10 = grid.valuesMeters[iy * n + ix + 1];
  const h01 = grid.valuesMeters[(iy + 1) * n + ix];
  const h11 = grid.valuesMeters[(iy + 1) * n + ix + 1];

  const h0 = h00 + (h10 - h00) * fx;
  const h1 = h01 + (h11 - h01) * fx;
  return h0 + (h1 - h0) * fy;
}
