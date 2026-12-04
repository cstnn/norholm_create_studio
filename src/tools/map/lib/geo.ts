import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { fetchTerrariumElevationGrid } from './elevation';
import type {
  BuildingFeature,
  NormalizedMapData,
  NudgeDirection,
  Point2D,
  PolygonFeature,
  PolylineFeature,
} from '../types/map';

const EARTH_RADIUS_M = 6378137;
const OPENFREEMAP_TILEJSON_URL = 'https://tiles.openfreemap.org/planet';

let cachedTileTemplate: { url: string; fetchedAt: number } | null = null;
const rawTileCache = new Map<string, ArrayBuffer>();

export function formatCoordinatesLabel(lat: number, lng: number): string {
  const latLabel = `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}`;
  const lngLabel = `${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? 'E' : 'W'}`;
  return `${latLabel} · ${lngLabel}`;
}

export function nudgeLatLng(
  lat: number,
  lng: number,
  direction: NudgeDirection,
  stepMeters: number,
): { lat: number; lng: number } {
  const latRad = (lat * Math.PI) / 180;
  const dLatDeg = (stepMeters / EARTH_RADIUS_M) * (180 / Math.PI);
  const dLngDeg = (stepMeters / (EARTH_RADIUS_M * Math.max(0.15, Math.cos(latRad)))) * (180 / Math.PI);

  let nextLat = lat;
  let nextLng = lng;
  if (direction === 'N') nextLat += dLatDeg;
  else if (direction === 'S') nextLat -= dLatDeg;
  else if (direction === 'E') nextLng += dLngDeg;
  else if (direction === 'W') nextLng -= dLngDeg;

  nextLat = Math.max(-84.9, Math.min(84.9, nextLat));
  if (nextLng > 180) nextLng -= 360;
  if (nextLng < -180) nextLng += 360;
  return { lat: nextLat, lng: nextLng };
}

/**
 * Parses coordinate strings OR Google Maps / OpenStreetMap URLs:
 * - "41.8825, -87.6345"
 * - "41.8825° N, 87.6345° W"
 * - "https://www.google.com/maps/.../@44.4727296,26.1172958,14z/..."
 * - "https://www.google.com/maps/place/...!3d44.4727!4d26.1172..."
 * - "https://www.openstreetmap.org/#map=16/44.4727/26.1173"
 */
export function parseCoordinates(
  input: string,
): { lat: number; lng: number; label?: string } | null {
  const trimmed = input.trim();

  // 1. Google Maps URL with !3dLAT!4dLNG (exact pin) or @LAT,LNG (viewport center)
  if (/^https?:\/\//i.test(trimmed) || trimmed.includes('google.com/maps') || trimmed.includes('openstreetmap.org')) {
    let label: string | undefined;
    const placeMatch = trimmed.match(/\/maps\/(?:place|dir\/[^/]*)\/([^/@?]+)/i);
    if (placeMatch?.[1]) {
      try {
        label = decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
      } catch {
        label = undefined;
      }
    }

    const pinMatch = trimmed.match(/!3d([+-]?\d+(?:\.\d+)?)!4d([+-]?\d+(?:\.\d+)?)/);
    if (pinMatch) {
      const lat = parseFloat(pinMatch[1]);
      const lng = parseFloat(pinMatch[2]);
      if (lat >= -85 && lat <= 85 && lng >= -180 && lng <= 180) {
        return { lat, lng, label };
      }
    }

    const atMatch = trimmed.match(/@([+-]?\d+(?:\.\d+)?),([+-]?\d+(?:\.\d+)?)/);
    if (atMatch) {
      const lat = parseFloat(atMatch[1]);
      const lng = parseFloat(atMatch[2]);
      if (lat >= -85 && lat <= 85 && lng >= -180 && lng <= 180) {
        return { lat, lng, label };
      }
    }

    const qMatch = trimmed.match(/[?&](?:q|ll)=([+-]?\d+(?:\.\d+)?),([+-]?\d+(?:\.\d+)?)/);
    if (qMatch) {
      const lat = parseFloat(qMatch[1]);
      const lng = parseFloat(qMatch[2]);
      if (lat >= -85 && lat <= 85 && lng >= -180 && lng <= 180) {
        return { lat, lng, label };
      }
    }

    const osmMatch = trimmed.match(/#map=\d+\/([+-]?\d+(?:\.\d+)?)\/([+-]?\d+(?:\.\d+)?)/);
    if (osmMatch) {
      const lat = parseFloat(osmMatch[1]);
      const lng = parseFloat(osmMatch[2]);
      if (lat >= -85 && lat <= 85 && lng >= -180 && lng <= 180) {
        return { lat, lng, label };
      }
    }
  }

  // 2. Direct coordinate string
  const dmsSimple =
    /^([+-]?\d+(?:\.\d+)?)\s*°?\s*([NSns])?[\s,;]+([+-]?\d+(?:\.\d+)?)\s*°?\s*([EWew])?$/;
  const match = trimmed.match(dmsSimple);
  if (!match) return null;

  let lat = parseFloat(match[1]);
  const latDir = match[2]?.toUpperCase();
  let lng = parseFloat(match[3]);
  const lngDir = match[4]?.toUpperCase();

  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
  if (latDir === 'S') lat = -Math.abs(lat);
  if (latDir === 'N') lat = Math.abs(lat);
  if (lngDir === 'W') lng = -Math.abs(lng);
  if (lngDir === 'E') lng = Math.abs(lng);

  if (lat < -85 || lat > 85 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

export async function geocodeAddress(
  query: string,
  signal?: AbortSignal,
): Promise<{ lat: number; lng: number; displayName: string }> {
  // Primary: Photon (Komoot OpenStreetMap geocoder — fast, CORS-friendly, no 403 blocks)
  try {
    const photonUrl = `https://photon.komoot.io/api/?limit=1&q=${encodeURIComponent(query)}`;
    const res = await fetch(photonUrl, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: {
            name?: string;
            city?: string;
            state?: string;
            country?: string;
            street?: string;
          };
        }>;
      };
      const first = data.features?.[0];
      const coords = first?.geometry?.coordinates;
      if (coords && coords.length >= 2) {
        const [lng, lat] = coords;
        const p = first.properties ?? {};
        const parts = [p.name || p.street, p.city, p.country].filter(Boolean);
        return {
          lat,
          lng,
          displayName: parts.join(', ') || query,
        };
      }
    }
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
  }

  // Fallback: Open-Meteo Geocoding API
  try {
    const omUrl = `https://geocoding-api.open-meteo.com/v1/search?count=1&format=json&name=${encodeURIComponent(query)}`;
    const res = await fetch(omUrl, { signal });
    if (res.ok) {
      const data = (await res.json()) as {
        results?: Array<{
          latitude: number;
          longitude: number;
          name: string;
          admin1?: string;
          country?: string;
        }>;
      };
      const first = data.results?.[0];
      if (first) {
        const parts = [first.name, first.admin1, first.country].filter(Boolean);
        return {
          lat: first.latitude,
          lng: first.longitude,
          displayName: parts.slice(0, 3).join(', ') || query,
        };
      }
    }
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
  }

  throw new Error(
    `Could not find "${query}". Try a city/landmark name, lat/lng coordinates, or paste a Google Maps URL.`,
  );
}

export function latLngToLocalMeters(
  lat: number,
  lng: number,
  centerLat: number,
  centerLng: number,
): Point2D {
  const latRad = (centerLat * Math.PI) / 180;
  const x = (((lng - centerLng) * Math.PI) / 180) * EARTH_RADIUS_M * Math.cos(latRad);
  const y = (((lat - centerLat) * Math.PI) / 180) * EARTH_RADIUS_M;
  return [x, y];
}

export function computeLatLngBBox(
  centerLat: number,
  centerLng: number,
  halfWidthMeters: number,
  halfHeightMeters: number,
): { south: number; west: number; north: number; east: number } {
  const latRad = (centerLat * Math.PI) / 180;
  const dLat = (halfHeightMeters / EARTH_RADIUS_M) * (180 / Math.PI);
  const dLng = (halfWidthMeters / (EARTH_RADIUS_M * Math.cos(latRad))) * (180 / Math.PI);
  return {
    south: centerLat - dLat,
    north: centerLat + dLat,
    west: centerLng - dLng,
    east: centerLng + dLng,
  };
}

export function signedArea(ring: Point2D[]): number {
  let area = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    area += x1 * y2 - x2 * y1;
  }
  return area * 0.5;
}

function cleanRing(pts: Point2D[]): Point2D[] {
  if (pts.length < 3) return [];
  const out: Point2D[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.1) {
      out.push(p);
    }
  }
  if (out.length > 2) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.1) {
      out.pop();
    }
  }
  return out.length >= 3 ? out : [];
}

/**
 * Sutherland-Hodgman polygon clipping against an axis-aligned rectangle.
 */
export function clipPolygonToRect(
  ring: Point2D[],
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): Point2D[] {
  let output = cleanRing(ring);
  if (output.length < 3) return [];

  const clipEdge = (
    pts: Point2D[],
    inside: (p: Point2D) => boolean,
    intersect: (a: Point2D, b: Point2D) => Point2D,
  ): Point2D[] => {
    if (pts.length === 0) return [];
    const res: Point2D[] = [];
    let s = pts[pts.length - 1];
    for (const e of pts) {
      const eIn = inside(e);
      const sIn = inside(s);
      if (eIn) {
        if (!sIn) res.push(intersect(s, e));
        res.push(e);
      } else if (sIn) {
        res.push(intersect(s, e));
      }
      s = e;
    }
    return res;
  };

  output = clipEdge(
    output,
    (p) => p[0] >= minX,
    ([x1, y1], [x2, y2]) => [minX, y1 + ((y2 - y1) * (minX - x1)) / (x2 - x1 || 1e-9)],
  );
  output = clipEdge(
    output,
    (p) => p[0] <= maxX,
    ([x1, y1], [x2, y2]) => [maxX, y1 + ((y2 - y1) * (maxX - x1)) / (x2 - x1 || 1e-9)],
  );
  output = clipEdge(
    output,
    (p) => p[1] >= minY,
    ([x1, y1], [x2, y2]) => [x1 + ((x2 - x1) * (minY - y1)) / (y2 - y1 || 1e-9), minY],
  );
  output = clipEdge(
    output,
    (p) => p[1] <= maxY,
    ([x1, y1], [x2, y2]) => [x1 + ((x2 - x1) * (maxY - y1)) / (y2 - y1 || 1e-9), maxY],
  );

  const cleaned = cleanRing(output);
  if (cleaned.length < 3 || Math.abs(signedArea(cleaned)) < 1.5) return [];
  return cleaned;
}

/**
 * Liang-Barsky segment clipping returning clipped polyline runs.
 */
export function clipPolylineToRect(
  points: Point2D[],
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): Point2D[][] {
  const runs: Point2D[][] = [];
  let current: Point2D[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const dx = x1 - x0;
    const dy = y1 - y0;

    let t0 = 0;
    let t1 = 1;
    const checks: Array<[number, number]> = [
      [-dx, x0 - minX],
      [dx, maxX - x0],
      [-dy, y0 - minY],
      [dy, maxY - y0],
    ];

    let visible = true;
    for (const [p, q] of checks) {
      if (Math.abs(p) < 1e-9) {
        if (q < 0) {
          visible = false;
          break;
        }
      } else {
        const r = q / p;
        if (p < 0) {
          if (r > t1) {
            visible = false;
            break;
          }
          if (r > t0) t0 = r;
        } else {
          if (r < t0) {
            visible = false;
            break;
          }
          if (r < t1) t1 = r;
        }
      }
    }

    if (visible) {
      const sx = x0 + t0 * dx;
      const sy = y0 + t0 * dy;
      const ex = x0 + t1 * dx;
      const ey = y0 + t1 * dy;

      if (current.length === 0) {
        current.push([sx, sy], [ex, ey]);
      } else {
        const last = current[current.length - 1];
        if (Math.hypot(last[0] - sx, last[1] - sy) < 0.1) {
          current.push([ex, ey]);
        } else {
          runs.push(current);
          current = [
            [sx, sy],
            [ex, ey],
          ];
        }
      }
    } else if (current.length >= 2) {
      runs.push(current);
      current = [];
    }
  }

  if (current.length >= 2) {
    runs.push(current);
  }
  return runs;
}

export function bufferPolylineToPolygon(points: Point2D[], halfWidth: number): Point2D[] {
  if (points.length < 2) return [];
  const left: Point2D[] = [];
  const right: Point2D[] = [];

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    let dx = next[0] - prev[0];
    let dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    dx /= len;
    dy /= len;
    const nx = -dy;
    const ny = dx;
    left.push([p[0] + nx * halfWidth, p[1] + ny * halfWidth]);
    right.push([p[0] - nx * halfWidth, p[1] - ny * halfWidth]);
  }

  if (left.length < 2) return [];
  return [...left, ...right.reverse()];
}

function latLngToTileXY(lat: number, lng: number, z: number): { x: number; y: number } {
  const n = Math.pow(2, z);
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  );
  return {
    x: Math.max(0, Math.min(n - 1, x)),
    y: Math.max(0, Math.min(n - 1, y)),
  };
}

async function getOpenFreeMapTileTemplate(signal?: AbortSignal): Promise<string> {
  if (cachedTileTemplate && Date.now() - cachedTileTemplate.fetchedAt < 30 * 60 * 1000) {
    return cachedTileTemplate.url;
  }
  const res = await fetch(OPENFREEMAP_TILEJSON_URL, { signal });
  if (!res.ok) {
    throw new Error(`OpenFreeMap metadata failed (${res.status})`);
  }
  const json = (await res.json()) as { tiles?: string[] };
  const template = json.tiles?.[0];
  if (!template) {
    throw new Error('No vector tile URL template returned by OpenFreeMap.');
  }
  cachedTileTemplate = { url: template, fetchedAt: Date.now() };
  return template;
}

function inferHeightFromArea(areaSqM: number, seed: number): number {
  const areaBoost = Math.min(26, Math.sqrt(Math.max(areaSqM, 30)) * 0.55);
  return 8 + areaBoost + (Math.abs(seed) % 5) * 1.5;
}

function toLocalRings(
  rings: number[][][],
  centerLat: number,
  centerLng: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): { outer: Point2D[]; holes?: Point2D[][] } | null {
  if (!rings || rings.length === 0) return null;
  const outerMeters = rings[0].map(([lng, lat]) =>
    latLngToLocalMeters(lat, lng, centerLat, centerLng),
  );
  const clippedOuter = clipPolygonToRect(outerMeters, minX, maxX, minY, maxY);
  if (clippedOuter.length < 3) return null;

  const holes: Point2D[][] = [];
  for (let i = 1; i < rings.length; i++) {
    const holeMeters = rings[i].map(([lng, lat]) =>
      latLngToLocalMeters(lat, lng, centerLat, centerLng),
    );
    const clippedHole = clipPolygonToRect(holeMeters, minX, maxX, minY, maxY);
    if (clippedHole.length >= 3) holes.push(clippedHole);
  }
  return { outer: clippedOuter, holes: holes.length ? holes : undefined };
}

/**
 * Fetches live OpenStreetMap vector geometry from OpenFreeMap CDN (.pbf MVT tiles at z=14).
 * Fast (<250ms), CORS-enabled, and immune to public Overpass 429/504 throttling.
 */
async function fetchViaOpenFreeMap(
  centerLat: number,
  centerLng: number,
  halfWidthMeters: number,
  halfHeightMeters: number,
  onStatus?: (msg: string) => void,
  signal?: AbortSignal,
): Promise<NormalizedMapData> {
  onStatus?.('Connecting to OpenStreetMap vector tiles...');
  const template = await getOpenFreeMapTileTemplate(signal);
  const zoom = 14;

  const bbox = computeLatLngBBox(
    centerLat,
    centerLng,
    halfWidthMeters * 1.04,
    halfHeightMeters * 1.04,
  );
  const nw = latLngToTileXY(bbox.north, bbox.west, zoom);
  const se = latLngToTileXY(bbox.south, bbox.east, zoom);

  const tileCoords: Array<{ x: number; y: number }> = [];
  const tileKeySet = new Set<string>();
  for (let tx = nw.x; tx <= se.x; tx++) {
    for (let ty = nw.y; ty <= se.y; ty++) {
      tileCoords.push({ x: tx, y: ty });
      tileKeySet.add(`${tx},${ty}`);
    }
  }

  onStatus?.(`Loading ${tileCoords.length} map vector tile${tileCoords.length > 1 ? 's' : ''}...`);

  const tileBuffers = await Promise.all(
    tileCoords.map(async ({ x, y }) => {
      const cacheKey = `${zoom}/${x}/${y}`;
      const cached = rawTileCache.get(cacheKey);
      if (cached) {
        return { x, y, buf: cached };
      }
      const url = template
        .replace('{z}', String(zoom))
        .replace('{x}', String(x))
        .replace('{y}', String(y));
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`Vector tile fetch failed (${res.status})`);
      const buf = await res.arrayBuffer();
      if (rawTileCache.size > 64) {
        const oldestKey = rawTileCache.keys().next().value;
        if (oldestKey) rawTileCache.delete(oldestKey);
      }
      rawTileCache.set(cacheKey, buf);
      return { x, y, buf };
    }),
  );

  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  onStatus?.('Projecting, deduplicating & clipping 3D geometry...');

  const minX = -halfWidthMeters;
  const maxX = halfWidthMeters;
  const minY = -halfHeightMeters;
  const maxY = halfHeightMeters;

  const buildings: BuildingFeature[] = [];
  const water: PolygonFeature[] = [];
  const parks: PolygonFeature[] = [];
  const roads: PolylineFeature[] = [];
  const seenFingerprints = new Set<string>();
  let dedupedTileFeatures = 0;

  const isOwnedOrUniquePoly = (
    layerTag: string,
    tileX: number,
    tileY: number,
    outerMeters: Point2D[],
    ringGeoJsonLngLat: number[][],
  ): boolean => {
    if (ringGeoJsonLngLat.length >= 3) {
      let sumLng = 0;
      let sumLat = 0;
      for (const pt of ringGeoJsonLngLat) {
        sumLng += pt[0];
        sumLat += pt[1];
      }
      const owner = latLngToTileXY(sumLat / ringGeoJsonLngLat.length, sumLng / ringGeoJsonLngLat.length, zoom);
      if ((owner.x !== tileX || owner.y !== tileY) && tileKeySet.has(`${owner.x},${owner.y}`)) {
        dedupedTileFeatures++;
        return false;
      }
    }
    let minPx = Infinity;
    let maxPx = -Infinity;
    let minPy = Infinity;
    let maxPy = -Infinity;
    for (const [px, py] of outerMeters) {
      if (px < minPx) minPx = px;
      if (px > maxPx) maxPx = px;
      if (py < minPy) minPy = py;
      if (py > maxPy) maxPy = py;
    }
    const fp = `${layerTag}:${Math.round(minPx * 2)},${Math.round(minPy * 2)},${Math.round(maxPx * 2)},${Math.round(maxPy * 2)},${Math.round(Math.abs(signedArea(outerMeters)))}`;
    if (seenFingerprints.has(fp)) {
      dedupedTileFeatures++;
      return false;
    }
    seenFingerprints.add(fp);
    return true;
  };

  const PARK_LANDCOVER = new Set([
    'grass',
    'wood',
    'forest',
    'meadow',
    'park',
    'garden',
    'grassland',
    'wetland',
  ]);
  const PARK_LANDUSE = new Set([
    'park',
    'grass',
    'forest',
    'meadow',
    'recreation_ground',
    'village_green',
    'cemetery',
    'allotments',
    'playground',
  ]);

  let featureSeq = 0;

  for (const { x, y, buf } of tileBuffers) {
    const tile = new VectorTile(new PbfReader(buf));

    // 1. Buildings
    const bLayer = tile.layers.building;
    if (bLayer) {
      for (let i = 0; i < bLayer.length; i++) {
        const f = bLayer.feature(i);
        const props = f.properties;
        if (props.hide_3d === true || props.hide_3d === 1) continue;
        const gj = f.toGeoJSON(x, y, zoom);
        const geom = gj.geometry;
        const polys =
          geom.type === 'Polygon'
            ? [geom.coordinates]
            : geom.type === 'MultiPolygon'
              ? geom.coordinates
              : [];

        const rawH = Number(props.render_height ?? 0);
        const rawMinH = Number(props.render_min_height ?? 0);

        for (const polyCoords of polys) {
          const local = toLocalRings(polyCoords, centerLat, centerLng, minX, maxX, minY, maxY);
          if (!local) continue;
          if (!isOwnedOrUniquePoly('b', x, y, local.outer, polyCoords[0])) continue;
          const area = Math.abs(signedArea(local.outer));
          const minH = Number.isFinite(rawMinH) && rawMinH > 0 ? rawMinH : 0;
          const heightMeters =
            Number.isFinite(rawH) && rawH > 1.5
              ? Math.max(rawH, minH + 2)
              : Math.max(inferHeightFromArea(area, featureSeq), minH + 2);
          buildings.push({
            id: `mvt-b-${x}-${y}-${featureSeq++}`,
            outer: local.outer,
            holes: local.holes,
            heightMeters: Math.min(heightMeters, 550),
            minHeightMeters: minH,
          });
        }
      }
    }

    // 2. Water polygons
    const wLayer = tile.layers.water;
    if (wLayer) {
      for (let i = 0; i < wLayer.length; i++) {
        const f = wLayer.feature(i);
        if (f.properties.intermittent === 1) continue;
        const gj = f.toGeoJSON(x, y, zoom);
        const geom = gj.geometry;
        const polys =
          geom.type === 'Polygon'
            ? [geom.coordinates]
            : geom.type === 'MultiPolygon'
              ? geom.coordinates
              : [];
        for (const polyCoords of polys) {
          const local = toLocalRings(polyCoords, centerLat, centerLng, minX, maxX, minY, maxY);
          if (!local) continue;
          if (!isOwnedOrUniquePoly('w', x, y, local.outer, polyCoords[0])) continue;
          water.push({
            id: `mvt-w-${x}-${y}-${featureSeq++}`,
            outer: local.outer,
            holes: local.holes,
          });
        }
      }
    }

    // 3. Linear waterways (rivers/canals not modeled as polygons)
    const wwLayer = tile.layers.waterway;
    if (wwLayer) {
      for (let i = 0; i < wwLayer.length; i++) {
        const f = wwLayer.feature(i);
        const cls = String(f.properties.class ?? '');
        if (f.properties.brunnel === 'tunnel') continue;
        if (cls !== 'river' && cls !== 'canal' && cls !== 'stream') continue;
        const gj = f.toGeoJSON(x, y, zoom);
        const geom = gj.geometry;
        const lines =
          geom.type === 'LineString'
            ? [geom.coordinates]
            : geom.type === 'MultiLineString'
              ? geom.coordinates
              : [];
        const halfW = cls === 'river' ? 14 : cls === 'canal' ? 8 : 3.5;
        for (const line of lines) {
          const pts = line.map(([lng, lat]) => latLngToLocalMeters(lat, lng, centerLat, centerLng));
          const poly = bufferPolylineToPolygon(pts, halfW);
          const clipped = clipPolygonToRect(poly, minX, maxX, minY, maxY);
          if (clipped.length >= 3) {
            water.push({
              id: `mvt-ww-${x}-${y}-${featureSeq++}`,
              outer: clipped,
            });
          }
        }
      }
    }

    // 4. Parks & Nature (park polygons, landcover grass/wood/forest, landuse parks)
    for (const layerName of ['park', 'landcover', 'landuse'] as const) {
      const pLayer = tile.layers[layerName];
      if (!pLayer) continue;
      for (let i = 0; i < pLayer.length; i++) {
        const f = pLayer.feature(i);
        const cls = String(f.properties.class ?? '').toLowerCase();
        const sub = String(f.properties.subclass ?? '').toLowerCase();
        if (
          layerName === 'park' &&
          (cls === 'nature_reserve' || cls === 'national_park' || cls === 'protected_area')
        ) {
          continue;
        }
        if (layerName === 'landcover' && !PARK_LANDCOVER.has(cls) && !PARK_LANDCOVER.has(sub)) {
          continue;
        }
        if (layerName === 'landuse' && !PARK_LANDUSE.has(cls)) {
          continue;
        }
        const gj = f.toGeoJSON(x, y, zoom);
        const geom = gj.geometry;
        const polys =
          geom.type === 'Polygon'
            ? [geom.coordinates]
            : geom.type === 'MultiPolygon'
              ? geom.coordinates
              : [];
        for (const polyCoords of polys) {
          const local = toLocalRings(polyCoords, centerLat, centerLng, minX, maxX, minY, maxY);
          if (!local) continue;
          if (!isOwnedOrUniquePoly('p', x, y, local.outer, polyCoords[0])) continue;
          parks.push({
            id: `mvt-p-${layerName}-${x}-${y}-${featureSeq++}`,
            outer: local.outer,
            holes: local.holes,
          });
        }
      }
    }

    // 5. Roads / Transportation
    const tLayer = tile.layers.transportation;
    if (tLayer) {
      for (let i = 0; i < tLayer.length; i++) {
        const f = tLayer.feature(i);
        const cls = String(f.properties.class ?? '');
        const brunnel = String(f.properties.brunnel ?? '');
        if (brunnel === 'tunnel') continue;
        if (cls === 'rail' || cls === 'ferry' || cls === 'aerialway') continue;

        const widthMeters =
          cls === 'motorway' || cls === 'trunk'
            ? 11
            : cls === 'primary'
              ? 8.5
              : cls === 'secondary'
                ? 7
                : cls === 'tertiary'
                  ? 5.5
                  : cls === 'path' || cls === 'track'
                    ? 2.8
                    : 4.4;

        const gj = f.toGeoJSON(x, y, zoom);
        const geom = gj.geometry;
        const lines =
          geom.type === 'LineString'
            ? [geom.coordinates]
            : geom.type === 'MultiLineString'
              ? geom.coordinates
              : [];
        for (const line of lines) {
          if (line.length >= 2) {
            const midPt = line[Math.floor(line.length / 2)];
            const owner = latLngToTileXY(midPt[1], midPt[0], zoom);
            if ((owner.x !== x || owner.y !== y) && tileKeySet.has(`${owner.x},${owner.y}`)) {
              dedupedTileFeatures++;
              continue;
            }
          }
          const pts = line.map(([lng, lat]) => latLngToLocalMeters(lat, lng, centerLat, centerLng));
          const runs = clipPolylineToRect(pts, minX, maxX, minY, maxY);
          runs.forEach((run, rIdx) => {
            roads.push({
              id: `mvt-r-${x}-${y}-${featureSeq++}-${rIdx}`,
              points: run,
              widthMeters,
            });
          });
        }
      }
    }
  }

  return {
    centerLat,
    centerLng,
    halfWidthMeters,
    halfHeightMeters,
    buildings,
    water,
    parks,
    roads,
    sourceLabel: 'OpenStreetMap Vector Tiles · Live',
    dedupedTileFeatures,
  };
}

export async function fetchOsmMapData(
  centerLat: number,
  centerLng: number,
  halfWidthMeters: number,
  halfHeightMeters: number,
  onStatus?: (msg: string) => void,
  signal?: AbortSignal,
): Promise<NormalizedMapData> {
  const demPromise = fetchTerrariumElevationGrid(
    centerLat,
    centerLng,
    halfWidthMeters,
    halfHeightMeters,
    signal,
  ).catch((err) => {
    if ((err as Error).name === 'AbortError') throw err;
    return undefined;
  });

  const [mapData, elevationGrid] = await Promise.all([
    fetchViaOpenFreeMap(
      centerLat,
      centerLng,
      halfWidthMeters,
      halfHeightMeters,
      onStatus,
      signal,
    ),
    demPromise,
  ]);

  return {
    ...mapData,
    elevationGrid,
  };
}
