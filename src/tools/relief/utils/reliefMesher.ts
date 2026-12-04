import earcut from 'earcut';
import type {
  BackPlateGeometryData,
  BandGeometryData,
  ColorBand,
  FrameGeometryData,
  PictureTileData,
  PrintSettings,
  StandPartGeometryData,
  TraceSettings,
} from '../types/studio';

const FALLBACK_TRACE_SETTINGS: TraceSettings = {
  preFilterMode: 'bilateral',
  preFilterStrength: 1.5,
  tracePrecision: 'standard',
  curveSmoothness: 65,
  preserveCorners: true,
  detailLevel: 65,
};

interface Point2D {
  x: number;
  y: number;
}

interface PolygonWithHoles {
  outer: Point2D[];
  holes: Point2D[][];
  flatCoords: number[];
  triIndices: number[];
}

export interface BandContourCache {
  gridW: number;
  gridH: number;
  nozzleSizeMm: number;
  insetXFrac: number;
  insetYFrac: number;
  counts: Uint32Array;
  artworkCellsCount: number;
  bandPolygons: PolygonWithHoles[][]; // indexed by band m (1..k-1)
}

function roundNorm(v: number): number {
  return Math.round(v * 1000000) / 1000000;
}

function signedArea(pts: Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

function pointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-14) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function getInteriorTestPoint(poly: Point2D[]): Point2D {
  if (poly.length >= 3) {
    const a = poly[0];
    const b = poly[1];
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len > 1e-8) {
      const sign = signedArea(poly) >= 0 ? 1 : -1;
      const nx = (-dy / len) * sign;
      const ny = (dx / len) * sign;
      const probe = { x: mx + nx * 1e-4, y: my + ny * 1e-4 };
      if (pointInPolygon(probe, poly)) return probe;
    }
  }
  return poly[0];
}

function perpDistance(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-16) {
    return Math.hypot(p.x - a.x, p.y - a.y);
  }
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq)
  );
  const px = a.x + t * dx;
  const py = a.y + t * dy;
  return Math.hypot(p.x - px, p.y - py);
}

function rdpRange(
  pts: Point2D[],
  start: number,
  end: number,
  eps: number,
  keep: Uint8Array
) {
  if (end <= start + 1) return;
  let maxDist = -1;
  let maxIdx = -1;
  const a = pts[start];
  const b = pts[end];
  for (let i = start + 1; i < end; i++) {
    const d = perpDistance(pts[i], a, b);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }
  if (maxDist > eps && maxIdx !== -1) {
    keep[maxIdx] = 1;
    rdpRange(pts, start, maxIdx, eps, keep);
    rdpRange(pts, maxIdx, end, eps, keep);
  }
}

function simplifyClosedLoop(pts: Point2D[], eps: number): Point2D[] {
  const n = pts.length;
  if (n <= 4) return pts;

  const half = Math.floor(n / 2);
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[half] = 1;

  rdpRange(pts, 0, half, eps, keep);
  const tail = [...pts.slice(half), pts[0]];
  const keepTail = new Uint8Array(tail.length);
  keepTail[0] = 1;
  keepTail[tail.length - 1] = 1;
  rdpRange(tail, 0, tail.length - 1, eps, keepTail);

  const out: Point2D[] = [];
  for (let i = 0; i < half; i++) {
    if (keep[i]) out.push(pts[i]);
  }
  for (let i = 0; i < tail.length - 1; i++) {
    if (keepTail[i]) out.push(tail[i]);
  }
  return out;
}

function dedupeClosePoints(pts: Point2D[], minDist: number): Point2D[] {
  if (pts.length < 3) return pts;
  const out: Point2D[] = [];
  const minDistSq = minDist * minDist;

  for (const raw of pts) {
    const p = { x: roundNorm(raw.x), y: roundNorm(raw.y) };
    if (out.length === 0) {
      out.push(p);
      continue;
    }
    const prev = out[out.length - 1];
    const dx = p.x - prev.x;
    const dy = p.y - prev.y;
    if (dx * dx + dy * dy >= minDistSq) {
      out.push(p);
    }
  }

  while (out.length >= 3) {
    const first = out[0];
    const last = out[out.length - 1];
    const dx = first.x - last.x;
    const dy = first.y - last.y;
    if (dx * dx + dy * dy < minDistSq) {
      out.pop();
    } else {
      break;
    }
  }
  return out;
}

function removeCollinearPoints(pts: Point2D[], minDev: number): Point2D[] {
  let curr = pts;
  let changed = true;
  let passes = 0;
  while (changed && curr.length > 3 && passes < 24) {
    changed = false;
    passes++;
    const next: Point2D[] = [];
    const n = curr.length;
    for (let i = 0; i < n; i++) {
      const a = next.length > 0 ? next[next.length - 1] : curr[(i - 1 + n) % n];
      const b = curr[i];
      const c = curr[(i + 1) % n];
      const dev = perpDistance(b, a, c);
      if (dev < minDev && next.length + (n - i - 1) >= 3) {
        changed = true;
      } else {
        next.push(b);
      }
    }
    curr = next;
  }
  return curr;
}

function orient2d(a: Point2D, b: Point2D, c: Point2D): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function onSegment(p: Point2D, a: Point2D, b: Point2D): boolean {
  return (
    p.x <= Math.max(a.x, b.x) + 1e-9 &&
    p.x >= Math.min(a.x, b.x) - 1e-9 &&
    p.y <= Math.max(a.y, b.y) + 1e-9 &&
    p.y >= Math.min(a.y, b.y) - 1e-9
  );
}

function segmentsIntersect(
  a1: Point2D,
  a2: Point2D,
  b1: Point2D,
  b2: Point2D
): boolean {
  if (
    Math.max(a1.x, a2.x) < Math.min(b1.x, b2.x) - 1e-9 ||
    Math.max(b1.x, b2.x) < Math.min(a1.x, a2.x) - 1e-9 ||
    Math.max(a1.y, a2.y) < Math.min(b1.y, b2.y) - 1e-9 ||
    Math.max(b1.y, b2.y) < Math.min(a1.y, a2.y) - 1e-9
  ) {
    return false;
  }
  const d1 = orient2d(a1, a2, b1);
  const d2 = orient2d(a1, a2, b2);
  const d3 = orient2d(b1, b2, a1);
  const d4 = orient2d(b1, b2, a2);

  if (
    ((d1 > 1e-12 && d2 < -1e-12) || (d1 < -1e-12 && d2 > 1e-12)) &&
    ((d3 > 1e-12 && d4 < -1e-12) || (d3 < -1e-12 && d4 > 1e-12))
  ) {
    return true;
  }
  if (Math.abs(d1) <= 1e-12 && onSegment(b1, a1, a2)) return true;
  if (Math.abs(d2) <= 1e-12 && onSegment(b2, a1, a2)) return true;
  if (Math.abs(d3) <= 1e-12 && onSegment(a1, b1, b2)) return true;
  if (Math.abs(d4) <= 1e-12 && onSegment(a2, b1, b2)) return true;
  return false;
}

function hasSelfIntersection(pts: Point2D[]): boolean {
  const n = pts.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a1 = pts[i];
    const a2 = pts[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const b1 = pts[j];
      const b2 = pts[(j + 1) % n];
      if (segmentsIntersect(a1, a2, b1, b2)) return true;
    }
  }
  return false;
}

function loopsIntersect(polyA: Point2D[], polyB: Point2D[]): boolean {
  for (let i = 0; i < polyA.length; i++) {
    const a1 = polyA[i];
    const a2 = polyA[(i + 1) % polyA.length];
    for (let j = 0; j < polyB.length; j++) {
      const b1 = polyB[j];
      const b2 = polyB[(j + 1) % polyB.length];
      if (segmentsIntersect(a1, a2, b1, b2)) return true;
    }
  }
  return false;
}

/**
 * Detects genuine geometric corners vs smooth staircase steps using a multi-step chord angle,
 * pinning boundary vertices and crisp turning angles (>= 38 deg) so curve smoothing never rounds corners.
 */
function detectSharpCorners(
  pts: Point2D[],
  preserveCorners: boolean,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number
): Uint8Array {
  const n = pts.length;
  const pinned = new Uint8Array(n);
  if (n < 3) return pinned;

  const chordStep = n >= 24 ? 2 : 1;
  const cosThreshold = Math.cos((38 * Math.PI) / 180);

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const onBoundary =
      p.x <= minX + 1.5e-3 ||
      p.x >= maxX - 1.5e-3 ||
      p.y <= minY + 1.5e-3 ||
      p.y >= maxY - 1.5e-3;
    if (onBoundary) {
      pinned[i] = 1;
      continue;
    }
    if (!preserveCorners) continue;

    const prev = pts[(i - chordStep + n) % n];
    const next = pts[(i + chordStep) % n];
    const v1x = p.x - prev.x;
    const v1y = p.y - prev.y;
    const v2x = next.x - p.x;
    const v2y = next.y - p.y;
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 > 1e-7 && l2 > 1e-7) {
      const cosAngle = (v1x * v2x + v1y * v2y) / (l1 * l2);
      if (cosAngle < cosThreshold) {
        pinned[i] = 1;
      }
    }
  }
  return pinned;
}

/**
 * Taubin volume-preserving closed-loop smoothing (alternating +lambda / -mu weights)
 * with corner pinning produces silky-smooth curves without shrinking shapes or rounding sharp corners.
 */
function smoothClosedLoop(
  pts: Point2D[],
  iterations: number,
  pinned: Uint8Array,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number
): Point2D[] {
  if (iterations <= 0 || pts.length < 4) return pts;
  let curr = pts;
  const lambda = 0.45;
  const mu = -0.46;

  const step = (input: Point2D[], weight: number): Point2D[] => {
    const n = input.length;
    if (n < 4) return input;
    const next: Point2D[] = new Array(n);
    for (let i = 0; i < n; i++) {
      const self = input[i];
      if (pinned[i]) {
        next[i] = self;
        continue;
      }
      const prev = input[(i - 1 + n) % n];
      const nxt = input[(i + 1) % n];
      const avgX = 0.5 * (prev.x + nxt.x);
      const avgY = 0.5 * (prev.y + nxt.y);
      next[i] = {
        x: Math.max(minX, Math.min(maxX, self.x + weight * (avgX - self.x))),
        y: Math.max(minY, Math.min(maxY, self.y + weight * (avgY - self.y))),
      };
    }
    return next;
  };

  for (let it = 0; it < iterations; it++) {
    curr = step(curr, lambda);
    curr = step(curr, mu);
  }
  return curr;
}

/**
 * Corner-preserving Chaikin corner-cutting curve subdivision:
 * smooths curved arcs into high-density splines while keeping pinned corners crisp.
 */
function chaikinSubdividePreserveCorners(
  pts: Point2D[],
  preserveCorners: boolean,
  passes: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number
): Point2D[] {
  let curr = pts;
  for (let pass = 0; pass < passes; pass++) {
    const n = curr.length;
    if (n < 4 || n > 3200) break;
    const pinned = detectSharpCorners(
      curr,
      preserveCorners,
      minX,
      maxX,
      minY,
      maxY
    );
    const out: Point2D[] = [];
    for (let i = 0; i < n; i++) {
      const a = curr[i];
      const b = curr[(i + 1) % n];
      if (pinned[i]) {
        out.push(a);
        if (!pinned[(i + 1) % n]) {
          out.push({
            x: a.x * 0.35 + b.x * 0.65,
            y: a.y * 0.35 + b.y * 0.65,
          });
        }
      } else if (pinned[(i + 1) % n]) {
        out.push({
          x: a.x * 0.65 + b.x * 0.35,
          y: a.y * 0.65 + b.y * 0.35,
        });
      } else {
        out.push(
          { x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 },
          { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 }
        );
      }
    }
    curr = out;
  }
  return curr;
}

function sanitizeLoop(
  rawLoop: Point2D[],
  eps: number,
  minAreaNorm: number,
  curveSmoothness: number,
  preserveCorners: boolean,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number
): Point2D[] | null {
  const smoothFrac = Math.max(0, Math.min(1, curveSmoothness / 100));
  const taubinIters = Math.round(smoothFrac * 5);
  const pinnedRaw = detectSharpCorners(
    rawLoop,
    preserveCorners,
    minX,
    maxX,
    minY,
    maxY
  );
  const taubinSmoothed = smoothClosedLoop(
    rawLoop,
    taubinIters,
    pinnedRaw,
    minX,
    maxX,
    minY,
    maxY
  );
  const rdpPrimary = simplifyClosedLoop(taubinSmoothed, eps);

  const candidates: Point2D[][] = [];
  if (smoothFrac >= 0.35 && rdpPrimary.length >= 4 && rdpPrimary.length <= 2400) {
    const chaikinPasses = smoothFrac >= 0.78 && rdpPrimary.length <= 800 ? 2 : 1;
    const subdivided = chaikinSubdividePreserveCorners(
      rdpPrimary,
      preserveCorners,
      chaikinPasses,
      minX,
      maxX,
      minY,
      maxY
    );
    candidates.push(
      removeCollinearPoints(
        dedupeClosePoints(simplifyClosedLoop(subdivided, eps * 0.42), 0.00008),
        0.000025
      )
    );
  }

  candidates.push(
    removeCollinearPoints(dedupeClosePoints(rdpPrimary, 0.0001), 0.000035),
    removeCollinearPoints(
      dedupeClosePoints(
        simplifyClosedLoop(
          smoothClosedLoop(rawLoop, Math.min(2, taubinIters), pinnedRaw, minX, maxX, minY, maxY),
          eps * 0.6
        ),
        0.00008
      ),
      0.00003
    ),
    removeCollinearPoints(dedupeClosePoints(rawLoop, 0.00006), 0.00002)
  );

  for (const cand of candidates) {
    if (cand.length < 3) continue;
    if (Math.abs(signedArea(cand)) < minAreaNorm) continue;
    if (!hasSelfIntersection(cand)) {
      return cand;
    }
  }
  return null;
}

function triCross2(
  flatCoords: number[],
  a: number,
  b: number,
  c: number
): number {
  const ax = flatCoords[a * 2];
  const ay = flatCoords[a * 2 + 1];
  const bx = flatCoords[b * 2];
  const by = flatCoords[b * 2 + 1];
  const cx = flatCoords[c * 2];
  const cy = flatCoords[c * 2 + 1];
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

/**
 * Eliminates near-collinear sliver ears emitted by earcut across adjacent/diagonal runs
 * by flipping shared interior diagonals whenever the flipped pair has strictly healthy CCW area.
 */
function repairCollinearSlivers(
  flatCoords: number[],
  triIndices: number[]
): void {
  const triCount = triIndices.length / 3;
  if (triCount < 2) return;

  const directedToTri = new Map<string, number>();
  for (let t = 0; t < triCount; t++) {
    const a = triIndices[t * 3];
    const b = triIndices[t * 3 + 1];
    const c = triIndices[t * 3 + 2];
    directedToTri.set(`${a}->${b}`, t);
    directedToTri.set(`${b}->${c}`, t);
    directedToTri.set(`${c}->${a}`, t);
  }

  for (let t = 0; t < triCount; t++) {
    const a = triIndices[t * 3];
    const b = triIndices[t * 3 + 1];
    const c = triIndices[t * 3 + 2];
    const area1 = triCross2(flatCoords, a, b, c);
    if (area1 > 1e-11) continue;

    // Try flipping each edge of this thin/collinear triangle with its interior neighbor
    const edges: Array<[number, number, number]> = [
      [a, b, c],
      [b, c, a],
      [c, a, b],
    ];
    for (const [u, v, opp1] of edges) {
      const nb = directedToTri.get(`${v}->${u}`);
      if (nb === undefined || nb === t) continue;

      const na = triIndices[nb * 3];
      const nbv = triIndices[nb * 3 + 1];
      const nc = triIndices[nb * 3 + 2];
      const opp2 =
        na !== u && na !== v ? na : nbv !== u && nbv !== v ? nbv : nc;

      const newArea1 = triCross2(flatCoords, opp1, opp2, v);
      const newArea2 = triCross2(flatCoords, opp2, opp1, u);
      if (newArea1 > 1e-11 && newArea2 > 1e-11) {
        // Commit diagonal flip (opp1, opp2)
        directedToTri.delete(`${a}->${b}`);
        directedToTri.delete(`${b}->${c}`);
        directedToTri.delete(`${c}->${a}`);
        directedToTri.delete(`${na}->${nbv}`);
        directedToTri.delete(`${nbv}->${nc}`);
        directedToTri.delete(`${nc}->${na}`);

        triIndices[t * 3] = opp1;
        triIndices[t * 3 + 1] = opp2;
        triIndices[t * 3 + 2] = v;
        triIndices[nb * 3] = opp2;
        triIndices[nb * 3 + 1] = opp1;
        triIndices[nb * 3 + 2] = u;

        directedToTri.set(`${opp1}->${opp2}`, t);
        directedToTri.set(`${opp2}->${v}`, t);
        directedToTri.set(`${v}->${opp1}`, t);
        directedToTri.set(`${opp2}->${opp1}`, nb);
        directedToTri.set(`${opp1}->${u}`, nb);
        directedToTri.set(`${u}->${opp2}`, nb);
        break;
      }
    }
  }
}

/**
 * Verifies that earcut triangles cover the exact directed boundary edges of
 * [orderedOuter, ...orderedHoles] with zero unmatched open/double edges and zero
 * inverted triangles.
 */
function triangulateVerified(
  orderedOuter: Point2D[],
  orderedHoles: Point2D[][]
): { flatCoords: number[]; triIndices: number[] } | null {
  const flatCoords: number[] = [];
  const holeIndices: number[] = [];

  for (const p of orderedOuter) {
    flatCoords.push(p.x, p.y);
  }
  for (const hole of orderedHoles) {
    holeIndices.push(flatCoords.length / 2);
    for (const p of hole) {
      flatCoords.push(p.x, p.y);
    }
  }

  const triIndices = earcut(
    flatCoords,
    holeIndices.length > 0 ? holeIndices : undefined,
    2
  );
  if (triIndices.length < 3) return null;

  repairCollinearSlivers(flatCoords, triIndices);

  const directedCounts = new Map<string, number>();
  for (let i = 0; i < triIndices.length; i += 3) {
    const a = triIndices[i];
    const b = triIndices[i + 1];
    const c = triIndices[i + 2];
    if (a === b || b === c || a === c) return null;

    const cross2 = triCross2(flatCoords, a, b, c);
    // Reject inverted winding; allow tiny positive CCW triangles produced across nearly collinear chords
    if (cross2 <= 0) return null;

    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const k = `${u}->${v}`;
      const prev = directedCounts.get(k) ?? 0;
      if (prev >= 1) return null;
      directedCounts.set(k, 1);
    }
  }

  const expectedBoundary = new Set<string>();
  let offset = 0;
  const allRings = [orderedOuter, ...orderedHoles];
  for (const ring of allRings) {
    const m = ring.length;
    for (let i = 0; i < m; i++) {
      const u = offset + i;
      const v = offset + ((i + 1) % m);
      expectedBoundary.add(`${u}->${v}`);
    }
    offset += m;
  }

  let unmatchedCount = 0;
  for (const ek of directedCounts.keys()) {
    const [u, v] = ek.split('->');
    const rev = `${v}->${u}`;
    if (!directedCounts.has(rev)) {
      if (!expectedBoundary.has(ek)) return null;
      unmatchedCount++;
    }
  }

  if (unmatchedCount !== expectedBoundary.size) return null;

  return { flatCoords, triIndices };
}

function buildSmoothedMaskField(
  mask: Uint8Array,
  subW: number,
  subH: number
): { field: Float32Array; padW: number; padH: number } {
  const padW = subW + 4;
  const padH = subH + 4;
  const horiz = new Float32Array(padW * padH);
  const field = new Float32Array(padW * padH);

  const atMask = (r: number, c: number) =>
    r >= 0 && r < subH && c >= 0 && c < subW ? mask[r * subW + c] : 0;

  for (let r = 0; r < padH; r++) {
    const mr = r - 2;
    for (let c = 0; c < padW; c++) {
      const mc = c - 2;
      horiz[r * padW + c] =
        (atMask(mr, mc - 1) * 1 +
          atMask(mr, mc) * 2 +
          atMask(mr, mc + 1) * 1) /
        4;
    }
  }

  for (let r = 0; r < padH; r++) {
    const getH = (rr: number, cc: number) =>
      rr >= 0 && rr < padH ? horiz[rr * padW + cc] : 0;
    for (let c = 0; c < padW; c++) {
      field[r * padW + c] =
        (getH(r - 1, c) * 1 + getH(r, c) * 2 + getH(r + 1, c) * 1) / 4;
    }
  }

  // Zero out outer padding perimeter so every contour closes strictly inside the padded grid
  for (let c = 0; c < padW; c++) {
    field[c] = 0;
    field[(padH - 1) * padW + c] = 0;
  }
  for (let r = 0; r < padH; r++) {
    field[r * padW] = 0;
    field[r * padW + (padW - 1)] = 0;
  }

  return { field, padW, padH };
}

function extractPolygonsFromScalarField(
  field: Float32Array,
  padW: number,
  padH: number,
  coordX: (cp: number) => number,
  coordY: (rp: number) => number,
  nozzleSizeMm: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  trace: TraceSettings = FALLBACK_TRACE_SETTINGS,
  scaleFactorX = 1,
  scaleFactorY = 1
): PolygonWithHoles[] {

  const ISO = 0.48;
  const pointByKey = new Map<string, Point2D>();
  const adj = new Map<string, string[]>();

  const getEdgePoint = (
    edgeType: 'h' | 'v',
    r: number,
    c: number
  ): string => {
    const key = `${edgeType}:${r}:${c}`;
    if (!pointByKey.has(key)) {
      if (edgeType === 'h') {
        const v0 = field[r * padW + c];
        const v1 = field[r * padW + (c + 1)];
        const denom = v1 - v0;
        const t =
          Math.abs(denom) < 1e-6
            ? 0.5
            : Math.max(0.03, Math.min(0.97, (ISO - v0) / denom));
        const x0 = coordX(c);
        const x1 = coordX(c + 1);
        pointByKey.set(key, {
          x: x0 + t * (x1 - x0),
          y: coordY(r),
        });
      } else {
        const v0 = field[r * padW + c];
        const v1 = field[(r + 1) * padW + c];
        const denom = v1 - v0;
        const t =
          Math.abs(denom) < 1e-6
            ? 0.5
            : Math.max(0.03, Math.min(0.97, (ISO - v0) / denom));
        const y0 = coordY(r);
        const y1 = coordY(r + 1);
        pointByKey.set(key, {
          x: coordX(c),
          y: y0 + t * (y1 - y0),
        });
      }
    }
    return key;
  };

  const linkEdges = (k1: string, k2: string) => {
    if (k1 === k2) return;
    let a1 = adj.get(k1);
    if (!a1) {
      a1 = [];
      adj.set(k1, a1);
    }
    a1.push(k2);

    let a2 = adj.get(k2);
    if (!a2) {
      a2 = [];
      adj.set(k2, a2);
    }
    a2.push(k1);
  };

  for (let r = 0; r < padH - 1; r++) {
    for (let c = 0; c < padW - 1; c++) {
      const tl = field[r * padW + c];
      const tr = field[r * padW + (c + 1)];
      const br = field[(r + 1) * padW + (c + 1)];
      const bl = field[(r + 1) * padW + c];

      const code =
        (tl >= ISO ? 8 : 0) |
        (tr >= ISO ? 4 : 0) |
        (br >= ISO ? 2 : 0) |
        (bl >= ISO ? 1 : 0);

      if (code === 0 || code === 15) continue;

      const edgeKey = (edgeIdx: number) => {
        if (edgeIdx === 0) return getEdgePoint('h', r, c);
        if (edgeIdx === 1) return getEdgePoint('v', r, c + 1);
        if (edgeIdx === 2) return getEdgePoint('h', r + 1, c);
        return getEdgePoint('v', r, c);
      };

      const centerInside = (tl + tr + br + bl) * 0.25 >= ISO;

      switch (code) {
        case 1:
        case 14:
          linkEdges(edgeKey(2), edgeKey(3));
          break;
        case 2:
        case 13:
          linkEdges(edgeKey(1), edgeKey(2));
          break;
        case 3:
        case 12:
          linkEdges(edgeKey(1), edgeKey(3));
          break;
        case 4:
        case 11:
          linkEdges(edgeKey(0), edgeKey(1));
          break;
        case 5:
          if (centerInside) {
            linkEdges(edgeKey(0), edgeKey(3));
            linkEdges(edgeKey(1), edgeKey(2));
          } else {
            linkEdges(edgeKey(0), edgeKey(1));
            linkEdges(edgeKey(2), edgeKey(3));
          }
          break;
        case 6:
        case 9:
          linkEdges(edgeKey(0), edgeKey(2));
          break;
        case 7:
        case 8:
          linkEdges(edgeKey(0), edgeKey(3));
          break;
        case 10:
          if (centerInside) {
            linkEdges(edgeKey(0), edgeKey(1));
            linkEdges(edgeKey(2), edgeKey(3));
          } else {
            linkEdges(edgeKey(0), edgeKey(3));
            linkEdges(edgeKey(1), edgeKey(2));
          }
          break;
      }
    }
  }

  const visitedEdges = new Set<string>();
  const edgePairId = (a: string, b: string) =>
    a < b ? `${a}|${b}` : `${b}|${a}`;

  const rawLoops: Point2D[][] = [];

  for (const [startKey, neighbors] of adj.entries()) {
    for (const firstNext of neighbors) {
      const startPair = edgePairId(startKey, firstNext);
      if (visitedEdges.has(startPair)) continue;

      const loop: Point2D[] = [pointByKey.get(startKey)!];
      visitedEdges.add(startPair);

      let prev = startKey;
      let curr = firstNext;
      let safety = 0;
      while (curr !== startKey && safety < 300000) {
        safety++;
        const pt = pointByKey.get(curr);
        if (pt) loop.push(pt);

        const nextList = adj.get(curr) || [];
        let chosen: string | null = null;
        for (const cand of nextList) {
          if (cand === prev && nextList.length > 1) continue;
          const pid = edgePairId(curr, cand);
          if (!visitedEdges.has(pid)) {
            chosen = cand;
            visitedEdges.add(pid);
            break;
          }
        }
        if (!chosen) break;
        prev = curr;
        curr = chosen;
      }

      if (curr === startKey && loop.length >= 3) {
        rawLoops.push(loop);
      }
    }
  }

  const detailNorm = Math.max(0, Math.min(1, trace.detailLevel / 100));
  const epsFactor = 0.028 + (1 - detailNorm) * 0.135;
  const epsBase = Math.max(0.00004, (nozzleSizeMm * epsFactor) / 200);
  const scaleAvg = Math.max(1, (scaleFactorX + scaleFactorY) * 0.5);
  const epsNorm = epsBase * scaleAvg;
  const minAreaNorm =
    (0.7e-6 + (1 - detailNorm) * 1.4e-5) * scaleFactorX * scaleFactorY;
  const cleanLoops: Array<{ points: Point2D[]; area: number }> = [];

  for (const loop of rawLoops) {
    const cleaned = sanitizeLoop(
      loop,
      epsNorm,
      minAreaNorm,
      trace.curveSmoothness,
      trace.preserveCorners,
      minX,
      maxX,
      minY,
      maxY
    );
    if (!cleaned) continue;
    cleanLoops.push({ points: cleaned, area: signedArea(cleaned) });
  }

  if (cleanLoops.length === 0) return [];

  const sorted = [...cleanLoops].sort(
    (a, b) => Math.abs(b.area) - Math.abs(a.area)
  );
  const parentIdx = new Int32Array(sorted.length).fill(-1);
  const depth = new Int32Array(sorted.length).fill(0);

  for (let i = 0; i < sorted.length; i++) {
    const testPt = getInteriorTestPoint(sorted[i].points);
    for (let j = i - 1; j >= 0; j--) {
      if (pointInPolygon(testPt, sorted[j].points)) {
        parentIdx[i] = j;
        depth[i] = depth[j] + 1;
        break;
      }
    }
  }

  const polygons: PolygonWithHoles[] = [];

  for (let i = 0; i < sorted.length; i++) {
    if (depth[i] % 2 !== 0) continue;

    const rawOuter = sorted[i].points;
    const orderedOuter =
      signedArea(rawOuter) >= 0 ? rawOuter : [...rawOuter].reverse();

    const acceptedHoles: Point2D[][] = [];
    for (let j = i + 1; j < sorted.length; j++) {
      if (parentIdx[j] !== i) continue;
      const rawHole = sorted[j].points;
      const cwHole =
        signedArea(rawHole) <= 0 ? rawHole : [...rawHole].reverse();

      if (
        loopsIntersect(cwHole, orderedOuter) ||
        acceptedHoles.some((h) => loopsIntersect(cwHole, h))
      ) {
        continue;
      }
      acceptedHoles.push(cwHole);
    }

    let tri = triangulateVerified(orderedOuter, acceptedHoles);
    if (!tri && acceptedHoles.length > 0) {
      const workingHoles: Point2D[][] = [];
      for (const h of acceptedHoles) {
        const candidate = triangulateVerified(orderedOuter, [...workingHoles, h]);
        if (candidate) {
          workingHoles.push(h);
          tri = candidate;
        }
      }
      if (!tri) {
        tri = triangulateVerified(orderedOuter, []);
      }
      if (tri) {
        polygons.push({
          outer: orderedOuter,
          holes: workingHoles,
          flatCoords: tri.flatCoords,
          triIndices: tri.triIndices,
        });
        continue;
      }
    }

    if (tri) {
      polygons.push({
        outer: orderedOuter,
        holes: acceptedHoles,
        flatCoords: tri.flatCoords,
        triIndices: tri.triIndices,
      });
    }
  }

  return polygons;
}

function extractVerifiedPolygons(
  mask: Uint8Array,
  subW: number,
  subH: number,
  nozzleSizeMm: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  trace: TraceSettings = FALLBACK_TRACE_SETTINGS
): PolygonWithHoles[] {
  const { field, padW, padH } = buildSmoothedMaskField(mask, subW, subH);
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const coordX = (cp: number) => {
    const u = (cp - 1.5) / subW;
    return minX + Math.max(0, Math.min(1, u)) * spanX;
  };
  const coordY = (rp: number) => {
    const v = (rp - 1.5) / subH;
    return maxY - Math.max(0, Math.min(1, v)) * spanY;
  };
  return extractPolygonsFromScalarField(
    field,
    padW,
    padH,
    coordX,
    coordY,
    nozzleSizeMm,
    minX,
    maxX,
    minY,
    maxY,
    trace
  );
}

class MeshAccumulator {
  positions: number[] = [];
  normals: number[] = [];
  indices: number[] = [];
  private vCount = 0;

  private pushQuad(
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    n0: [number, number, number],
    n1?: [number, number, number]
  ) {
    const na = n0;
    const nb = n1 ?? n0;
    const base = this.vCount;
    this.positions.push(
      p0[0],
      p0[1],
      p0[2],
      p1[0],
      p1[1],
      p1[2],
      p2[0],
      p2[1],
      p2[2],
      p3[0],
      p3[1],
      p3[2]
    );
    this.normals.push(
      na[0],
      na[1],
      na[2],
      nb[0],
      nb[1],
      nb[2],
      nb[0],
      nb[1],
      nb[2],
      na[0],
      na[1],
      na[2]
    );
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    this.vCount += 4;
  }

  addScaledPolygon(
    poly: PolygonWithHoles,
    widthMm: number,
    heightMm: number,
    zBot: number,
    zTop: number
  ) {
    if (zTop <= zBot + 1e-5) return;

    const totalPts = poly.flatCoords.length / 2;
    const triIndices = poly.triIndices;

    // Top cap (+Z)
    const topBase = this.vCount;
    for (let i = 0; i < totalPts; i++) {
      this.positions.push(
        poly.flatCoords[i * 2] * widthMm,
        poly.flatCoords[i * 2 + 1] * heightMm,
        zTop
      );
      this.normals.push(0, 0, 1);
    }
    for (let i = 0; i < triIndices.length; i += 3) {
      this.indices.push(
        topBase + triIndices[i],
        topBase + triIndices[i + 1],
        topBase + triIndices[i + 2]
      );
    }
    this.vCount += totalPts;

    // Bottom cap (-Z)
    const botBase = this.vCount;
    for (let i = 0; i < totalPts; i++) {
      this.positions.push(
        poly.flatCoords[i * 2] * widthMm,
        poly.flatCoords[i * 2 + 1] * heightMm,
        zBot
      );
      this.normals.push(0, 0, -1);
    }
    for (let i = 0; i < triIndices.length; i += 3) {
      this.indices.push(
        botBase + triIndices[i],
        botBase + triIndices[i + 2],
        botBase + triIndices[i + 1]
      );
    }
    this.vCount += totalPts;

    // Side walls
    const allRings = [poly.outer, ...poly.holes];
    for (const ring of allRings) {
      const m = ring.length;
      if (m < 3) continue;

      const segNormals: Point2D[] = new Array(m);
      for (let i = 0; i < m; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % m];
        const dx = (b.x - a.x) * widthMm;
        const dy = (b.y - a.y) * heightMm;
        const len = Math.hypot(dx, dy) || 1;
        segNormals[i] = { x: dy / len, y: -dx / len };
      }

      for (let i = 0; i < m; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % m];
        const nCurr = segNormals[i];
        const nPrev = segNormals[(i - 1 + m) % m];
        const nNext = segNormals[(i + 1) % m];

        const dotA = nPrev.x * nCurr.x + nPrev.y * nCurr.y;
        const dotB = nNext.x * nCurr.x + nNext.y * nCurr.y;

        let nax = nCurr.x;
        let nay = nCurr.y;
        if (dotA > 0.74) {
          const sx = nPrev.x + nCurr.x;
          const sy = nPrev.y + nCurr.y;
          const sl = Math.hypot(sx, sy) || 1;
          nax = sx / sl;
          nay = sy / sl;
        }

        let nbx = nCurr.x;
        let nby = nCurr.y;
        if (dotB > 0.74) {
          const sx = nNext.x + nCurr.x;
          const sy = nNext.y + nCurr.y;
          const sl = Math.hypot(sx, sy) || 1;
          nbx = sx / sl;
          nby = sy / sl;
        }

        this.pushQuad(
          [a.x * widthMm, a.y * heightMm, zBot],
          [b.x * widthMm, b.y * heightMm, zBot],
          [b.x * widthMm, b.y * heightMm, zTop],
          [a.x * widthMm, a.y * heightMm, zTop],
          [nax, nay, 0],
          [nbx, nby, 0]
        );
      }
    }
  }

  addRectPrism(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    zBot: number,
    zTop: number
  ) {
    if (zTop <= zBot + 1e-5) return;
    this.pushQuad([x0, y0, zBot], [x0, y1, zBot], [x1, y1, zBot], [x1, y0, zBot], [0, 0, -1]);
    this.pushQuad([x0, y0, zTop], [x1, y0, zTop], [x1, y1, zTop], [x0, y1, zTop], [0, 0, 1]);
    this.pushQuad([x0, y0, zBot], [x1, y0, zBot], [x1, y0, zTop], [x0, y0, zTop], [0, -1, 0]);
    this.pushQuad([x1, y0, zBot], [x1, y1, zBot], [x1, y1, zTop], [x1, y0, zTop], [1, 0, 0]);
    this.pushQuad([x1, y1, zBot], [x0, y1, zBot], [x0, y1, zTop], [x1, y1, zTop], [0, 1, 0]);
    this.pushQuad([x0, y1, zBot], [x0, y0, zBot], [x0, y0, zTop], [x0, y1, zTop], [-1, 0, 0]);
  }
}

export function extractBandContoursCache(
  rankGrid: Uint8Array,
  gridW: number,
  gridH: number,
  colorCount: number,
  nozzleSizeMm: number,
  insetXFrac = 0,
  insetYFrac = 0,
  trace: TraceSettings = FALLBACK_TRACE_SETTINGS
): BandContourCache {
  const k = Math.max(2, Math.min(8, colorCount));
  const clampedInsetX = Math.max(0, Math.min(0.22, insetXFrac));
  const clampedInsetY = Math.max(0, Math.min(0.22, insetYFrac));
  const totalCells = gridW * gridH;
  const effectiveRanks = new Uint8Array(totalCells);
  const counts = new Uint32Array(k);

  let artworkCellsCount = 0;
  for (let r = 0; r < gridH; r++) {
    const yNorm = (r + 0.5) / gridH;
    for (let c = 0; c < gridW; c++) {
      const xNorm = (c + 0.5) / gridW;
      const idx = r * gridW + c;
      const inBorder =
        (clampedInsetX > 0 &&
          (xNorm < clampedInsetX || xNorm > 1 - clampedInsetX)) ||
        (clampedInsetY > 0 &&
          (yNorm < clampedInsetY || yNorm > 1 - clampedInsetY));
      if (inBorder) {
        effectiveRanks[idx] = 0;
      } else {
        const rank = Math.max(0, Math.min(k - 1, rankGrid[idx] ?? 0));
        effectiveRanks[idx] = rank;
        counts[rank]++;
        artworkCellsCount++;
      }
    }
  }
  artworkCellsCount = Math.max(1, artworkCellsCount);

  const startCol = Math.floor(clampedInsetX * gridW);
  const endCol = Math.ceil((1 - clampedInsetX) * gridW);
  const startRow = Math.floor(clampedInsetY * gridH);
  const endRow = Math.ceil((1 - clampedInsetY) * gridH);
  const subW = Math.max(8, endCol - startCol);
  const subH = Math.max(8, endRow - startRow);

  const bandPolygons: PolygonWithHoles[][] = [[]]; // Band 0 uses full solid base

  for (let m = 1; m < k; m++) {
    const subMask = new Uint8Array(subW * subH);
    for (let sr = 0; sr < subH; sr++) {
      const srcR = Math.min(gridH - 1, startRow + sr);
      for (let sc = 0; sc < subW; sc++) {
        const srcC = Math.min(gridW - 1, startCol + sc);
        subMask[sr * subW + sc] =
          effectiveRanks[srcR * gridW + srcC] >= m ? 1 : 0;
      }
    }

    const polys = extractVerifiedPolygons(
      subMask,
      subW,
      subH,
      nozzleSizeMm,
      clampedInsetX,
      1 - clampedInsetX,
      clampedInsetY,
      1 - clampedInsetY,
      trace
    );
    bandPolygons.push(polys);
  }

  return {
    gridW,
    gridH,
    nozzleSizeMm,
    insetXFrac: clampedInsetX,
    insetYFrac: clampedInsetY,
    counts,
    artworkCellsCount,
    bandPolygons,
  };
}

export function buildBandGeometriesFromCache(
  cache: BandContourCache,
  bands: ColorBand[],
  settings: PrintSettings
): BandGeometryData[] {
  const k = bands.length;
  const lh = settings.layerHeightMm;
  const W = Math.max(100, Math.min(500, settings.pictureWidthMm));
  const H = Math.max(100, Math.min(500, settings.pictureHeightMm));

  let currentLayer = settings.baseLayers;
  const bandRanges = bands.map((b, idx) => {
    const bandStartLayer = idx === 0 ? 0 : currentLayer;
    const bandLayers = Math.max(1, b.layers);
    const bandEndLayer = currentLayer + bandLayers;
    currentLayer = bandEndLayer;
    return {
      layerStart: bandStartLayer,
      layerEnd: bandEndLayer,
      zStartMm: Number((bandStartLayer * lh).toFixed(4)),
      zEndMm: Number((bandEndLayer * lh).toFixed(4)),
    };
  });

  const results: BandGeometryData[] = [];

  for (let m = 0; m < k; m++) {
    const acc = new MeshAccumulator();
    const { zStartMm, zEndMm, layerStart, layerEnd } = bandRanges[m];

    if (m === 0) {
      acc.addRectPrism(0, 0, W, H, 0, zEndMm);
    } else {
      const polys = cache.bandPolygons[m] || [];
      for (const poly of polys) {
        acc.addScaledPolygon(poly, W, H, zStartMm, zEndMm);
      }
    }

    const positions = new Float32Array(acc.positions);
    const normals = new Float32Array(acc.normals);
    const indices = new Uint32Array(acc.indices);

    results.push({
      bandIndex: m,
      id: bands[m].id,
      name: bands[m].name,
      hex: bands[m].hex,
      zStartMm,
      zEndMm,
      layerStart,
      layerEnd,
      positions,
      normals,
      indices,
      triangleCount: indices.length / 3,
      coveragePct: Number(
        ((cache.counts[m] / cache.artworkCellsCount) * 100).toFixed(1)
      ),
    });
  }

  return results;
}

export function buildStackedBandGeometries(
  rankGrid: Uint8Array,
  gridW: number,
  gridH: number,
  bands: ColorBand[],
  settings: PrintSettings
): BandGeometryData[] {
  const W = Math.max(100, Math.min(500, settings.pictureWidthMm));
  const H = Math.max(100, Math.min(500, settings.pictureHeightMm));
  const insetX =
    settings.frameStyle === 'base-border'
      ? Math.min(0.22, settings.frameWidthMm / W)
      : 0;
  const insetY =
    settings.frameStyle === 'base-border'
      ? Math.min(0.22, settings.frameWidthMm / H)
      : 0;
  const cache = extractBandContoursCache(
    rankGrid,
    gridW,
    gridH,
    bands.length,
    settings.nozzleSizeMm,
    insetX,
    insetY,
    settings.trace ?? FALLBACK_TRACE_SETTINGS
  );
  return buildBandGeometriesFromCache(cache, bands, settings);
}

function roundMm4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

function makeCircleRingMm(
  cx: number,
  cy: number,
  r: number,
  segments: number,
  ccw: boolean
): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < segments; i++) {
    const a = ((ccw ? i : -i) * Math.PI * 2) / segments;
    pts.push({
      x: roundMm4(cx + Math.cos(a) * r),
      y: roundMm4(cy + Math.sin(a) * r),
    });
  }
  return pts;
}

function makeRoundedRectOuterMm(
  w: number,
  h: number,
  r: number,
  cornerSegs = 6
): Point2D[] {
  const cr = Math.max(0.5, Math.min(r, w * 0.45, h * 0.45));
  const corners: Array<{ cx: number; cy: number; a0: number; a1: number }> = [
    { cx: cr, cy: cr, a0: Math.PI, a1: Math.PI * 1.5 },
    { cx: w - cr, cy: cr, a0: -Math.PI * 0.5, a1: 0 },
    { cx: w - cr, cy: h - cr, a0: 0, a1: Math.PI * 0.5 },
    { cx: cr, cy: h - cr, a0: Math.PI * 0.5, a1: Math.PI },
  ];
  const pts: Point2D[] = [];
  for (const c of corners) {
    for (let i = 0; i <= cornerSegs; i++) {
      const t = i / cornerSegs;
      const a = c.a0 + t * (c.a1 - c.a0);
      pts.push({
        x: roundMm4(c.cx + Math.cos(a) * cr),
        y: roundMm4(c.cy + Math.sin(a) * cr),
      });
    }
  }
  return dedupeClosePoints(pts, 1e-4);
}

function pushTri(
  acc: MeshAccumulator,
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number]
) {
  const ux = p1[0] - p0[0];
  const uy = p1[1] - p0[1];
  const uz = p1[2] - p0[2];
  const vx = p2[0] - p0[0];
  const vy = p2[1] - p0[1];
  const vz = p2[2] - p0[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;
  const base = acc.positions.length / 3;
  acc.positions.push(
    roundMm4(p0[0]),
    roundMm4(p0[1]),
    roundMm4(p0[2]),
    roundMm4(p1[0]),
    roundMm4(p1[1]),
    roundMm4(p1[2]),
    roundMm4(p2[0]),
    roundMm4(p2[1]),
    roundMm4(p2[2])
  );
  acc.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  acc.indices.push(base, base + 1, base + 2);
}

function pushQuadOutward(
  acc: MeshAccumulator,
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number]
) {
  pushTri(acc, p0, p1, p2);
  pushTri(acc, p0, p2, p3);
}

function addFlatCapTriangulated(
  acc: MeshAccumulator,
  outerCcw: Point2D[],
  holesCw: Point2D[][],
  z: number,
  facingUp: boolean
) {
  const tri = triangulateVerified(outerCcw, holesCw);
  if (!tri) return;
  const { flatCoords, triIndices } = tri;
  const totalPts = flatCoords.length / 2;
  const base = acc.positions.length / 3;
  const nz = facingUp ? 1 : -1;
  for (let i = 0; i < totalPts; i++) {
    acc.positions.push(roundMm4(flatCoords[i * 2]), roundMm4(flatCoords[i * 2 + 1]), roundMm4(z));
    acc.normals.push(0, 0, nz);
  }
  for (let i = 0; i < triIndices.length; i += 3) {
    const a = triIndices[i];
    const b = triIndices[i + 1];
    const c = triIndices[i + 2];
    if (facingUp) {
      acc.indices.push(base + a, base + b, base + c);
    } else {
      acc.indices.push(base + a, base + c, base + b);
    }
  }
}

function addExtrudedRingWalls(
  acc: MeshAccumulator,
  ring: Point2D[],
  zBot: number,
  zTop: number
) {
  const m = ring.length;
  for (let i = 0; i < m; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % m];
    pushQuadOutward(
      acc,
      [a.x, a.y, zBot],
      [b.x, b.y, zBot],
      [b.x, b.y, zTop],
      [a.x, a.y, zTop]
    );
  }
}

function addSteppedCylindricalBosses(
  acc: MeshAccumulator,
  bosses: Array<{ cx: number; cy: number }>,
  zBase: number,
  steps: Array<{ z: number; r: number }>,
  segments = 28
): Point2D[][] {
  const baseCwHoles: Point2D[][] = [];
  for (const boss of bosses) {
    const baseHoleCw = makeCircleRingMm(boss.cx, boss.cy, steps[0].r, segments, false);
    baseCwHoles.push(baseHoleCw);

    let prevRing = baseHoleCw;
    let prevZ = zBase;
    for (let s = 1; s < steps.length; s++) {
      const step = steps[s];
      const nextRing =
        Math.abs(step.r - steps[s - 1].r) < 1e-6
          ? prevRing
          : makeCircleRingMm(boss.cx, boss.cy, step.r, segments, false);
      const n = prevRing.length;
      for (let i = 0; i < n; i++) {
        const a = prevRing[(i + 1) % n];
        const b = prevRing[i];
        const c = nextRing[i];
        const d = nextRing[(i + 1) % n];
        pushQuadOutward(
          acc,
          [a.x, a.y, prevZ],
          [b.x, b.y, prevZ],
          [c.x, c.y, step.z],
          [d.x, d.y, step.z]
        );
      }
      prevRing = nextRing;
      prevZ = step.z;
    }

    const topZ = prevZ;
    const n = prevRing.length;
    const centerPt: [number, number, number] = [
      roundMm4(boss.cx),
      roundMm4(boss.cy),
      roundMm4(topZ),
    ];
    for (let i = 0; i < n; i++) {
      const pNext = prevRing[(i + 1) % n];
      const pCurr = prevRing[i];
      pushTri(acc, centerPt, [pNext.x, pNext.y, topZ], [pCurr.x, pCurr.y, topZ]);
    }
  }
  return baseCwHoles;
}

function buildPlateWithBossesAccumulator(
  outerCcw: Point2D[],
  plateThicknessMm: number,
  bosses: Array<{ cx: number; cy: number }>,
  rShaft = 5.4,
  rFlare = 6.1,
  shaftH = 3.8,
  flareH = 1.0,
  segments = 28
): MeshAccumulator {
  const acc = new MeshAccumulator();
  const zTop = roundMm4(plateThicknessMm);
  const steps = [
    { z: zTop, r: rShaft },
    { z: roundMm4(zTop + shaftH), r: rShaft },
    { z: roundMm4(zTop + shaftH + flareH), r: rFlare },
  ];

  addFlatCapTriangulated(acc, outerCcw, [], 0, false);
  addExtrudedRingWalls(acc, outerCcw, 0, zTop);
  const bossHolesCw = addSteppedCylindricalBosses(acc, bosses, zTop, steps, segments);
  addFlatCapTriangulated(acc, outerCcw, bossHolesCw, zTop, true);
  return acc;
}

export function getRestFootBossPositions(
  W: number,
  H: number,
  count: 1 | 2,
  frameBottomExtraMm: number,
  tiltDeg: number
): Array<{ worldX: number; worldZ: number; plateX: number; plateY: number; footLen: number; standoffMm: number }> {
  const maxWReach = count === 2 ? Math.max(52, Math.round(W * 0.23)) : Math.max(52, Math.round(W * 0.44));
  const footLen = Math.max(54, Math.min(115, Math.round(H * 0.42), maxWReach));
  const standoffMm = Math.max(20, Math.min(44, Math.round(20 + (tiltDeg - 10) * 1.1 + (footLen - 54) * 0.12)));
  const hTipAboveBottom = standoffMm * Math.tan((tiltDeg * Math.PI) / 180);
  const pivotFromTopOfFoot = 9;
  const armReachDown = footLen - pivotFromTopOfFoot;
  const desiredPivotHeightFromFrameBottom = hTipAboveBottom + armReachDown;
  const maxAllowedHFromPicBottom = H - 14;
  const hFromPicBottom = Math.max(
    armReachDown + 4,
    Math.min(maxAllowedHFromPicBottom, desiredPivotHeightFromFrameBottom - frameBottomExtraMm)
  );
  const worldZ = H * 0.5 - hFromPicBottom;
  const plateY = H - hFromPicBottom;

  const xs = count === 1 ? [0] : [-W * 0.25, W * 0.25];
  return xs.map((wx) => ({
    worldX: roundMm4(wx),
    worldZ: roundMm4(worldZ),
    plateX: roundMm4(W * 0.5 + wx),
    plateY: roundMm4(plateY),
    footLen,
    standoffMm,
  }));
}

function buildBackPlateRectGeometry(
  widthMm: number,
  heightMm: number,
  settings: PrintSettings,
  name = 'Back Plate',
  isSplitTile = false
): BackPlateGeometryData | null {
  if (!settings.backPlateEnabled || settings.frameStyle === 'front-tray') return null;
  const thicknessMm = Number(
    Math.max(2.0, Math.min(3.0, settings.backPlateThicknessMm || 2.4)).toFixed(4)
  );

  const restFoot = settings.restFoot;
  const hasIntegratedBoss =
    !isSplitTile &&
    Boolean(restFoot) &&
    restFoot.style === 'swivel-wedge' &&
    restFoot.mount === 'backplate-boss';

  let acc: MeshAccumulator;
  if (hasIntegratedBoss) {
    const outerRect: Point2D[] = [
      { x: 0, y: 0 },
      { x: roundMm4(widthMm), y: 0 },
      { x: roundMm4(widthMm), y: roundMm4(heightMm) },
      { x: 0, y: roundMm4(heightMm) },
    ];
    const frameBottomExtra =
      settings.frameStyle === 'rear-gallery'
        ? Math.max(14, settings.frameWidthMm * 1.6) + settings.frameClearanceMm
        : settings.frameStyle === 'rear-shadowbox'
          ? Math.max(8, settings.frameWidthMm) + settings.frameClearanceMm
          : settings.frameStyle === 'rear-beveled'
            ? Math.max(5, settings.frameWidthMm) + settings.frameClearanceMm
            : 0;
    const bossLocs = getRestFootBossPositions(
      widthMm,
      heightMm,
      restFoot.count,
      frameBottomExtra,
      restFoot.tiltDeg
    ).map((b) => ({ cx: b.plateX, cy: b.plateY }));
    acc = buildPlateWithBossesAccumulator(outerRect, thicknessMm, bossLocs);
  } else {
    acc = new MeshAccumulator();
    acc.addRectPrism(0, 0, widthMm, heightMm, 0, thicknessMm);
  }

  const positions = new Float32Array(acc.positions);
  const normals = new Float32Array(acc.normals);
  const indices = new Uint32Array(acc.indices);
  return {
    name,
    hex: settings.backPlateColorHex,
    widthMm: Number(widthMm.toFixed(2)),
    heightMm: Number(heightMm.toFixed(2)),
    thicknessMm,
    hasIntegratedBoss,
    positions,
    normals,
    indices,
    triangleCount: indices.length / 3,
  };
}

/**
 * Cuts the full picture (and optional back plate) into watertight multi-color tiles
 * fitting within max printer bed minus purge tower reserve (default 50 mm per axis).
 * Adjacent tiles share exact corner-node field values along seam lines for flush assembly.
 */
export function buildPictureTiles(
  rankGrid: Uint8Array,
  gridW: number,
  gridH: number,
  bands: ColorBand[],
  settings: PrintSettings,
  uncutCache?: BandContourCache | null,
  uncutBandGeometries?: BandGeometryData[]
): PictureTileData[] {
  const W = Math.max(100, Math.min(500, settings.pictureWidthMm));
  const H = Math.max(100, Math.min(500, settings.pictureHeightMm));
  const split = settings.bedSplit;
  const usableW = Math.max(
    50,
    (split?.bedWidthMm || 256) - (split?.purgeReserveMm ?? 50)
  );
  const usableH = Math.max(
    50,
    (split?.bedHeightMm || 256) - (split?.purgeReserveMm ?? 50)
  );
  const cols = split?.enabled ? Math.max(1, Math.ceil((W - 1e-4) / usableW)) : 1;
  const rows = split?.enabled ? Math.max(1, Math.ceil((H - 1e-4) / usableH)) : 1;

  if (cols === 1 && rows === 1) {
    const bandGeoms =
      uncutBandGeometries && uncutBandGeometries.length === bands.length
        ? uncutBandGeometries
        : uncutCache
          ? buildBandGeometriesFromCache(uncutCache, bands, settings)
          : buildStackedBandGeometries(rankGrid, gridW, gridH, bands, settings);

    return [
      {
        tileIndex: 0,
        col: 0,
        row: 0,
        cols: 1,
        rows: 1,
        label: 'Full Panel',
        originXMm: 0,
        originYMm: 0,
        widthMm: W,
        heightMm: H,
        bandGeometries: bandGeoms,
        backPlateGeometry: buildBackPlateRectGeometry(W, H, settings),
      },
    ];
  }

  const k = Math.max(2, Math.min(8, bands.length));
  const clampedInsetX =
    settings.frameStyle === 'base-border'
      ? Math.min(0.22, settings.frameWidthMm / W)
      : 0;
  const clampedInsetY =
    settings.frameStyle === 'base-border'
      ? Math.min(0.22, settings.frameWidthMm / H)
      : 0;

  const effectiveRanks = new Uint8Array(gridW * gridH);
  const bandCellCounts = new Uint32Array(k);
  let artworkCellsCount = 0;

  for (let r = 0; r < gridH; r++) {
    const yNorm = (r + 0.5) / gridH;
    for (let c = 0; c < gridW; c++) {
      const xNorm = (c + 0.5) / gridW;
      const idx = r * gridW + c;
      const inBorder =
        (clampedInsetX > 0 &&
          (xNorm < clampedInsetX || xNorm > 1 - clampedInsetX)) ||
        (clampedInsetY > 0 &&
          (yNorm < clampedInsetY || yNorm > 1 - clampedInsetY));
      if (inBorder) {
        effectiveRanks[idx] = 0;
      } else {
        const rank = Math.max(0, Math.min(k - 1, rankGrid[idx] ?? 0));
        effectiveRanks[idx] = rank;
        bandCellCounts[rank]++;
        artworkCellsCount++;
      }
    }
  }
  artworkCellsCount = Math.max(1, artworkCellsCount);

  const lh = settings.layerHeightMm;
  let currentLayer = settings.baseLayers;
  const bandRanges = bands.map((b, idx) => {
    const bandStartLayer = idx === 0 ? 0 : currentLayer;
    const bandLayers = Math.max(1, b.layers);
    const bandEndLayer = currentLayer + bandLayers;
    currentLayer = bandEndLayer;
    return {
      layerStart: bandStartLayer,
      layerEnd: bandEndLayer,
      zStartMm: Number((bandStartLayer * lh).toFixed(4)),
      zEndMm: Number((bandEndLayer * lh).toFixed(4)),
    };
  });

  // Precompute corner-node scalar fields across the full artwork grid for m = 1..k-1
  const cornerW = gridW + 1;
  const cornerH = gridH + 1;
  const bandCornerFields: Float32Array[] = [new Float32Array(0)];
  const trace = settings.trace ?? FALLBACK_TRACE_SETTINGS;

  for (let m = 1; m < k; m++) {
    const mask = new Uint8Array(gridW * gridH);
    for (let i = 0; i < gridW * gridH; i++) {
      mask[i] = effectiveRanks[i] >= m ? 1 : 0;
    }
    const { field, padW } = buildSmoothedMaskField(mask, gridW, gridH);
    const cField = new Float32Array(cornerW * cornerH);
    for (let gr = 0; gr < cornerH; gr++) {
      for (let gc = 0; gc < cornerW; gc++) {
        if (gr === 0 || gr === gridH || gc === 0 || gc === gridW) {
          cField[gr * cornerW + gc] = 0;
        } else {
          cField[gr * cornerW + gc] =
            0.25 *
            (field[(gr + 1) * padW + (gc + 1)] +
              field[(gr + 1) * padW + (gc + 2)] +
              field[(gr + 2) * padW + (gc + 1)] +
              field[(gr + 2) * padW + (gc + 2)]);
        }
      }
    }
    bandCornerFields.push(cField);
  }

  const colBounds: number[] = [];
  for (let tc = 0; tc <= cols; tc++) {
    colBounds.push(Math.round((tc * gridW) / cols));
  }
  const rowBounds: number[] = [];
  for (let tr = 0; tr <= rows; tr++) {
    rowBounds.push(Math.round((tr * gridH) / rows));
  }

  const tiles: PictureTileData[] = [];
  let tileIdx = 0;

  for (let tr = 0; tr < rows; tr++) {
    const r0 = rowBounds[tr];
    const r1 = rowBounds[tr + 1];
    const th = Math.max(2, r1 - r0);
    const originYMm = Number((((gridH - r1) / gridH) * H).toFixed(4));
    const tileH = Number(((th / gridH) * H).toFixed(4));

    for (let tc = 0; tc <= cols - 1; tc++) {
      const c0 = colBounds[tc];
      const c1 = colBounds[tc + 1];
      const tw = Math.max(2, c1 - c0);
      const originXMm = Number(((c0 / gridW) * W).toFixed(4));
      const tileW = Number(((tw / gridW) * W).toFixed(4));
      const label = `R${tr + 1}-C${tc + 1}`;

      const tfW = tw + 3;
      const tfH = th + 3;
      const coordX = (lc: number) => Math.max(0, Math.min(1, (lc - 1) / tw));
      const coordY = (lr: number) => 1 - Math.max(0, Math.min(1, (lr - 1) / th));

      const bandGeoms: BandGeometryData[] = [];
      const tileCounts = new Uint32Array(k);
      let tileTotalCells = 0;
      for (let r = r0; r < r1; r++) {
        for (let c = c0; c < c1; c++) {
          tileCounts[effectiveRanks[r * gridW + c]]++;
          tileTotalCells++;
        }
      }
      tileTotalCells = Math.max(1, tileTotalCells);

      for (let m = 0; m < k; m++) {
        const acc = new MeshAccumulator();
        const { zStartMm, zEndMm, layerStart, layerEnd } = bandRanges[m];

        if (m === 0) {
          acc.addRectPrism(0, 0, tileW, tileH, 0, zEndMm);
        } else {
          const cField = bandCornerFields[m];
          const tileField = new Float32Array(tfW * tfH);
          for (let lr = 1; lr <= th + 1; lr++) {
            const gr = r0 + (lr - 1);
            for (let lc = 1; lc <= tw + 1; lc++) {
              const gc = c0 + (lc - 1);
              tileField[lr * tfW + lc] = cField[gr * cornerW + gc];
            }
          }

          const polys = extractPolygonsFromScalarField(
            tileField,
            tfW,
            tfH,
            coordX,
            coordY,
            settings.nozzleSizeMm,
            0,
            1,
            0,
            1,
            trace,
            cols,
            rows
          );
          for (const poly of polys) {
            acc.addScaledPolygon(poly, tileW, tileH, zStartMm, zEndMm);
          }
        }

        const positions = new Float32Array(acc.positions);
        const normals = new Float32Array(acc.normals);
        const indices = new Uint32Array(acc.indices);

        bandGeoms.push({
          bandIndex: m,
          id: bands[m].id,
          name: bands[m].name,
          hex: bands[m].hex,
          zStartMm,
          zEndMm,
          layerStart,
          layerEnd,
          positions,
          normals,
          indices,
          triangleCount: indices.length / 3,
          coveragePct: Number(
            ((tileCounts[m] / tileTotalCells) * 100).toFixed(1)
          ),
        });
      }

      tiles.push({
        tileIndex: tileIdx++,
        col: tc,
        row: tr,
        cols,
        rows,
        label,
        originXMm,
        originYMm,
        widthMm: tileW,
        heightMm: tileH,
        bandGeometries: bandGeoms,
        backPlateGeometry: buildBackPlateRectGeometry(
          tileW,
          tileH,
          settings,
          `Back Plate ${label}`,
          true
        ),
      });
    }
  }

  return tiles;
}

/**
 * Builds a separate, watertight 2-manifold rectangular picture frame:
 * - 'rear-*': oriented face-down on Z = 0 for zero-support printing, panel inserts from back.
 * - 'front-tray': 1-piece frame + solid back tray oriented back-down on Z = 0 (zero supports),
 *   artwork drops in from the front with an enforced 0.5–1.0 mm perimeter buffer.
 */
export function buildSeparateFrameGeometry(
  settings: PrintSettings,
  panelTotalHeightMm: number
): FrameGeometryData | null {
  if (settings.frameStyle === 'none' || settings.frameStyle === 'base-border') {
    return null;
  }

  const W = Math.max(100, Math.min(500, settings.pictureWidthMm));
  const H = Math.max(100, Math.min(500, settings.pictureHeightMm));
  const baseWidth = Math.max(5, Math.min(28, settings.frameWidthMm));

  if (settings.frameStyle === 'front-tray') {
    // Front-insert 1-piece frame + back panel with strict 0.5-1.0mm clearance buffer
    const clearance = Math.max(0.5, Math.min(1.0, settings.frameClearanceMm || 0.6));
    const backThickness = roundMm4(
      Math.max(
        1.0,
        Math.min(
          8.0,
          settings.frontTrayBackThicknessMm ?? settings.backPlateThicknessMm ?? 2.4
        )
      )
    );
    const minPocketDepth = roundMm4(Math.max(panelTotalHeightMm, 1.0));
    const defaultPocketDepth = roundMm4(Math.max(panelTotalHeightMm + clearance, 3.0));
    const maxTotalHeightMm = 35.0;
    const requestedTotalHeight =
      settings.frontTrayFrameHeightMm !== undefined &&
      settings.frontTrayFrameHeightMm > 0
        ? Math.min(maxTotalHeightMm, settings.frontTrayFrameHeightMm)
        : Math.min(maxTotalHeightMm, backThickness + defaultPocketDepth);
    const pocketDepth = roundMm4(
      Math.max(minPocketDepth, requestedTotalHeight - backThickness)
    );
    const totalHeightMm = roundMm4(backThickness + pocketDepth);

    const hxPocket = W * 0.5 + clearance;
    const hyPocket = H * 0.5 + clearance;
    const hxOuter = hxPocket + baseWidth;
    const hyOuter = hyPocket + baseWidth;
    const outerWidthMm = Number((hxOuter * 2).toFixed(4));
    const outerHeightMm = Number((hyOuter * 2).toFixed(4));

    const xOut0 = 0;
    const yOut0 = 0;
    const xOut1 = roundMm4(outerWidthMm);
    const yOut1 = roundMm4(outerHeightMm);
    const xIn0 = roundMm4(baseWidth);
    const yIn0 = roundMm4(baseWidth);
    const xIn1 = roundMm4(outerWidthMm - baseWidth);
    const yIn1 = roundMm4(outerHeightMm - baseWidth);
    const zFloor = roundMm4(backThickness);
    const zFront = roundMm4(totalHeightMm);

    // Exterior 45° chamfers on all outer edges (bottom perimeter, vertical corners,
    // top outer perimeter, and top inner window reveal) while keeping zero-support printability.
    const cOut = roundMm4(
      Math.min(1.2, baseWidth * 0.2, totalHeightMm * 0.28)
    );
    const cIn = roundMm4(
      Math.min(0.8, baseWidth * 0.14, pocketDepth * 0.28)
    );
    const zBotMid = roundMm4(cOut);
    const zTopMid = roundMm4(zFront - cOut);
    const zInCham = roundMm4(zFront - cIn);

    const botRectCcw: Point2D[] = [
      { x: roundMm4(xOut0 + cOut), y: roundMm4(yOut0 + cOut) },
      { x: roundMm4(xOut1 - cOut), y: roundMm4(yOut0 + cOut) },
      { x: roundMm4(xOut1 - cOut), y: roundMm4(yOut1 - cOut) },
      { x: roundMm4(xOut0 + cOut), y: roundMm4(yOut1 - cOut) },
    ];
    const outerOctCcw: Point2D[] = [
      { x: roundMm4(xOut0 + cOut), y: yOut0 },
      { x: roundMm4(xOut1 - cOut), y: yOut0 },
      { x: xOut1, y: roundMm4(yOut0 + cOut) },
      { x: xOut1, y: roundMm4(yOut1 - cOut) },
      { x: roundMm4(xOut1 - cOut), y: yOut1 },
      { x: roundMm4(xOut0 + cOut), y: yOut1 },
      { x: xOut0, y: roundMm4(yOut1 - cOut) },
      { x: xOut0, y: roundMm4(yOut0 + cOut) },
    ];
    const topRectCcw: Point2D[] = botRectCcw;

    const innerCcw: Point2D[] = [
      { x: xIn0, y: yIn0 },
      { x: xIn1, y: yIn0 },
      { x: xIn1, y: yIn1 },
      { x: xIn0, y: yIn1 },
    ];
    const innerCw: Point2D[] = [...innerCcw].reverse();

    const innerRimCcw: Point2D[] = [
      { x: roundMm4(xIn0 - cIn), y: roundMm4(yIn0 - cIn) },
      { x: roundMm4(xIn1 + cIn), y: roundMm4(yIn0 - cIn) },
      { x: roundMm4(xIn1 + cIn), y: roundMm4(yIn1 + cIn) },
      { x: roundMm4(xIn0 - cIn), y: roundMm4(yIn1 + cIn) },
    ];
    const innerRimCw: Point2D[] = [...innerRimCcw].reverse();

    const acc = new MeshAccumulator();
    // 1. Solid rear bottom cap on Z = 0
    addFlatCapTriangulated(acc, botRectCcw, [], 0, false);

    // 2. Bottom exterior 45° chamfer ring + 4 tri-corner facets (Z = 0 .. zBotMid)
    for (let s = 0; s < 4; s++) {
      const sNext = (s + 1) % 4;
      const mPrev = (2 * s + 7) % 8;
      const mStart = 2 * s;
      const mEnd = 2 * s + 1;
      pushQuadOutward(
        acc,
        [botRectCcw[s].x, botRectCcw[s].y, 0],
        [botRectCcw[sNext].x, botRectCcw[sNext].y, 0],
        [outerOctCcw[mEnd].x, outerOctCcw[mEnd].y, zBotMid],
        [outerOctCcw[mStart].x, outerOctCcw[mStart].y, zBotMid]
      );
      pushTri(
        acc,
        [botRectCcw[s].x, botRectCcw[s].y, 0],
        [outerOctCcw[mStart].x, outerOctCcw[mStart].y, zBotMid],
        [outerOctCcw[mPrev].x, outerOctCcw[mPrev].y, zBotMid]
      );
    }

    // 3. Outer chamfered-corner walls (Z = zBotMid .. zTopMid)
    addExtrudedRingWalls(acc, outerOctCcw, zBotMid, zTopMid);

    // 4. Front exterior 45° chamfer ring + 4 tri-corner facets (Z = zTopMid .. zFront)
    for (let s = 0; s < 4; s++) {
      const sNext = (s + 1) % 4;
      const mPrev = (2 * s + 7) % 8;
      const mStart = 2 * s;
      const mEnd = 2 * s + 1;
      pushQuadOutward(
        acc,
        [outerOctCcw[mStart].x, outerOctCcw[mStart].y, zTopMid],
        [outerOctCcw[mEnd].x, outerOctCcw[mEnd].y, zTopMid],
        [topRectCcw[sNext].x, topRectCcw[sNext].y, zFront],
        [topRectCcw[s].x, topRectCcw[s].y, zFront]
      );
      pushTri(
        acc,
        [topRectCcw[s].x, topRectCcw[s].y, zFront],
        [outerOctCcw[mPrev].x, outerOctCcw[mPrev].y, zTopMid],
        [outerOctCcw[mStart].x, outerOctCcw[mStart].y, zTopMid]
      );
    }

    // 5. Front flat perimeter rim with chamfered inner window (Z = zFront)
    addFlatCapTriangulated(acc, topRectCcw, [innerRimCw], zFront, true);

    // 6. Front inner window 45° bevel into artwork pocket (Z = zInCham .. zFront)
    for (let i = 0; i < 4; i++) {
      const a = innerCw[i];
      const b = innerCw[(i + 1) % 4];
      const aTop = innerRimCw[i];
      const bTop = innerRimCw[(i + 1) % 4];
      pushQuadOutward(
        acc,
        [a.x, a.y, zInCham],
        [b.x, b.y, zInCham],
        [bTop.x, bTop.y, zFront],
        [aTop.x, aTop.y, zFront]
      );
    }

    // 7. Inner pocket walls facing into cavity (Z = zFloor .. zInCham)
    addExtrudedRingWalls(acc, innerCw, zFloor, zInCham);

    // 8. Recessed pocket floor where artwork panel drops in (Z = zFloor)
    addFlatCapTriangulated(acc, innerCcw, [], zFloor, true);

    const posArr = new Float32Array(acc.positions);
    const normArr = new Float32Array(acc.normals);
    const idxArr = new Uint32Array(acc.indices);

    return {
      style: 'front-tray',
      name: '1-Piece Front-Insert Frame + Back',
      hex: settings.frameColorHex,
      outerWidthMm,
      outerHeightMm,
      innerWindowWidthMm: Number((hxPocket * 2).toFixed(2)),
      innerWindowHeightMm: Number((hyPocket * 2).toFixed(2)),
      pocketWidthMm: Number((hxPocket * 2).toFixed(2)),
      pocketHeightMm: Number((hyPocket * 2).toFixed(2)),
      pocketDepthMm: Number(pocketDepth.toFixed(2)),
      totalHeightMm,
      lipHeightMm: 0,
      positions: posArr,
      normals: normArr,
      indices: idxArr,
      triangleCount: idxArr.length / 3,
    };
  }

  const clearance = Math.max(0.15, Math.min(1.0, settings.frameClearanceMm));

  const lipOverlap = 2.6;
  const hxPocket = W * 0.5 + clearance;
  const hyPocket = H * 0.5 + clearance;
  const dWinOffset = -(lipOverlap + clearance);
  const bevelSlope = lipOverlap + clearance; // exact 45 deg = zero supports

  let wallOuterWidth = baseWidth;
  let lipH = 1.4;
  // Back plate is strictly 2.0-3.0mm thick and must completely fit inside the rear frame pocket
  const backExtra = settings.backPlateEnabled
    ? Math.max(2.0, Math.min(3.0, settings.backPlateThicknessMm || 2.4))
    : 0;
  let pocketDepth = Math.max(panelTotalHeightMm + backExtra + 0.4, 4.6);
  let profile: Array<{ dOffset: number; z: number }>;
  let styleName = 'Rear-Insert Beveled Frame';

  if (settings.frameStyle === 'rear-shadowbox') {
    styleName = 'Rear-Insert Shadow Box Frame';
    wallOuterWidth = Math.max(8, baseWidth);
    lipH = 1.8;
    const recessLead = 3.2;
    pocketDepth = Math.max(panelTotalHeightMm + backExtra + 0.8, 5.2);
    const zTotal = lipH + bevelSlope + recessLead + pocketDepth;

    profile = [
      { dOffset: dWinOffset, z: 0 },
      { dOffset: wallOuterWidth - 1.5, z: 0 },
      { dOffset: wallOuterWidth, z: 1.5 },
      { dOffset: wallOuterWidth, z: zTotal },
      { dOffset: 0, z: zTotal },
      { dOffset: 0, z: lipH + bevelSlope },
      { dOffset: dWinOffset, z: lipH },
    ];
  } else if (settings.frameStyle === 'rear-gallery') {
    styleName = 'Rear-Insert Gallery Frame';
    wallOuterWidth = Math.max(14, baseWidth * 1.6);
    lipH = 1.6;
    pocketDepth = Math.max(panelTotalHeightMm + backExtra + 0.5, 4.8);
    const stepMid = wallOuterWidth - Math.min(6, wallOuterWidth * 0.38);
    const zTotal = lipH + bevelSlope + pocketDepth;

    profile = [
      { dOffset: dWinOffset, z: 0 },
      { dOffset: stepMid, z: 0 },
      { dOffset: stepMid + 1.6, z: 1.6 },
      { dOffset: wallOuterWidth - 1.6, z: 1.6 },
      { dOffset: wallOuterWidth, z: 3.2 },
      { dOffset: wallOuterWidth, z: zTotal },
      { dOffset: 0, z: zTotal },
      { dOffset: 0, z: lipH + bevelSlope },
      { dOffset: dWinOffset, z: lipH },
    ];
  } else {
    styleName = 'Rear-Insert Beveled Frame';
    wallOuterWidth = baseWidth;
    lipH = 1.4;
    pocketDepth = Math.max(panelTotalHeightMm + backExtra + 0.4, 4.6);
    const zTotal = lipH + bevelSlope + pocketDepth;

    profile = [
      { dOffset: dWinOffset, z: 0 },
      { dOffset: wallOuterWidth - 1.8, z: 0 },
      { dOffset: wallOuterWidth, z: 1.8 },
      { dOffset: wallOuterWidth, z: zTotal },
      { dOffset: 0, z: zTotal },
      { dOffset: 0, z: lipH + bevelSlope },
      { dOffset: dWinOffset, z: lipH },
    ];
  }

  const maxOffset = profile.reduce((m, p) => Math.max(m, p.dOffset), 0);
  const totalHeightMm = Number(
    profile.reduce((m, p) => Math.max(m, p.z), 0).toFixed(4)
  );
  const hxOuter = hxPocket + maxOffset;
  const hyOuter = hyPocket + maxOffset;
  const outerWidthMm = Number((hxOuter * 2).toFixed(4));
  const outerHeightMm = Number((hyOuter * 2).toFixed(4));

  const m = profile.length;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  const corners: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];

  let vOffset = 0;
  for (let side = 0; side < 4; side++) {
    const [sx0, sy0] = corners[side];
    const [sx1, sy1] = corners[(side + 1) % 4];

    for (let j = 0; j < m; j++) {
      const a = profile[j];
      const b = profile[(j + 1) % m];

      const p0: [number, number, number] = [
        hxOuter + sx0 * (hxPocket + a.dOffset),
        hyOuter + sy0 * (hyPocket + a.dOffset),
        a.z,
      ];
      const p1: [number, number, number] = [
        hxOuter + sx1 * (hxPocket + a.dOffset),
        hyOuter + sy1 * (hyPocket + a.dOffset),
        a.z,
      ];
      const p2: [number, number, number] = [
        hxOuter + sx1 * (hxPocket + b.dOffset),
        hyOuter + sy1 * (hyPocket + b.dOffset),
        b.z,
      ];
      const p3: [number, number, number] = [
        hxOuter + sx0 * (hxPocket + b.dOffset),
        hyOuter + sy0 * (hyPocket + b.dOffset),
        b.z,
      ];

      const ux = p1[0] - p0[0];
      const uy = p1[1] - p0[1];
      const uz = p1[2] - p0[2];
      const vx = p3[0] - p0[0];
      const vy = p3[1] - p0[1];
      const vz = p3[2] - p0[2];
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;

      positions.push(...p0, ...p1, ...p2, ...p3);
      normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
      indices.push(
        vOffset,
        vOffset + 1,
        vOffset + 2,
        vOffset,
        vOffset + 2,
        vOffset + 3
      );
      vOffset += 4;
    }
  }

  const posArr = new Float32Array(positions);
  const normArr = new Float32Array(normals);
  const idxArr = new Uint32Array(indices);

  return {
    style: settings.frameStyle,
    name: styleName,
    hex: settings.frameColorHex,
    outerWidthMm,
    outerHeightMm,
    innerWindowWidthMm: Number(((hxPocket + dWinOffset) * 2).toFixed(2)),
    innerWindowHeightMm: Number(((hyPocket + dWinOffset) * 2).toFixed(2)),
    pocketWidthMm: Number((hxPocket * 2).toFixed(2)),
    pocketHeightMm: Number((hyPocket * 2).toFixed(2)),
    pocketDepthMm: Number(pocketDepth.toFixed(2)),
    totalHeightMm,
    lipHeightMm: Number((lipH + bevelSlope).toFixed(2)),
    positions: posArr,
    normals: normArr,
    indices: idxArr,
    triangleCount: idxArr.length / 3,
  };
}

export function buildBackPlateGeometry(
  settings: PrintSettings
): BackPlateGeometryData | null {
  if (!settings.backPlateEnabled || settings.frameStyle === 'front-tray') return null;

  const W = Math.max(100, Math.min(500, settings.pictureWidthMm));
  const H = Math.max(100, Math.min(500, settings.pictureHeightMm));
  return buildBackPlateRectGeometry(W, H, settings, 'Back Plate', false);
}

/**
 * Generates zero-support, 2-manifold rotating rest foot + optional bracket/hub plates
 * so framed panels can stand stably on shelves at 10°/15°/20° or fold flat.
 */
export function buildRestFootGeometries(
  settings: PrintSettings
): StandPartGeometryData[] {
  const rf = settings.restFoot;
  if (!rf || rf.style === 'none') return [];

  const W = Math.max(100, Math.min(500, settings.pictureWidthMm));
  const H = Math.max(100, Math.min(500, settings.pictureHeightMm));
  const tiltDeg = Math.max(8, Math.min(25, rf.tiltDeg || 15));
  const tiltRad = (tiltDeg * Math.PI) / 180;
  const count: 1 | 2 = rf.count === 2 ? 2 : 1;
  const hex = rf.colorHex || '#1C1F26';

  const frameBottomExtra =
    settings.frameStyle === 'rear-gallery'
      ? Math.max(14, settings.frameWidthMm * 1.6) + settings.frameClearanceMm
      : settings.frameStyle === 'rear-shadowbox'
        ? Math.max(8, settings.frameWidthMm) + settings.frameClearanceMm
        : settings.frameStyle === 'rear-beveled'
          ? Math.max(5, settings.frameWidthMm) + settings.frameClearanceMm
          : settings.frameStyle === 'front-tray'
            ? Math.max(5, settings.frameWidthMm) +
              Math.max(0.5, Math.min(1.0, settings.frameClearanceMm || 0.6))
            : 0;

  const parts: StandPartGeometryData[] = [];

  if (rf.style === 'swivel-wedge') {
    const bossLocs = getRestFootBossPositions(W, H, count, frameBottomExtra, tiltDeg);
    const useHub =
      rf.mount === 'adhesive-hub' ||
      !settings.backPlateEnabled ||
      settings.frameStyle === 'front-tray';
    const armWidth = 18;
    const collarH = 4.6;
    const innerR = 5.65;
    const outerR = 9.0;

    bossLocs.forEach((loc, idx) => {
      const partSuffix = count === 2 ? (idx === 0 ? 'Left' : 'Right') : 'Center';
      const armLen = loc.footLen;
      const standoffMm = loc.standoffMm;
      const pivotY = armLen - outerR;
      const rampTopY = roundMm4(pivotY - outerR - 1.5);
      const bEnd = roundMm4(Math.min(rampTopY - 2.0, standoffMm * Math.tan(tiltRad)));

      // Build unified 2-manifold wedge ramp + C-snap collar
      const acc = new MeshAccumulator();
      const xL = 0;
      const xR = armWidth;

      // 1) Ramp bottom cap (Z=0, [0..18] x [0..rampTopY])
      const rampBottomRect: Point2D[] = [
        { x: xL, y: 0 },
        { x: xR, y: 0 },
        { x: xR, y: rampTopY },
        { x: xL, y: rampTopY },
      ];
      addFlatCapTriangulated(acc, rampBottomRect, [], 0, false);

      // 2) Shelf-contact beveled bottom face (Z=0,y=0 -> Z=standoffMm,y=bEnd)
      pushQuadOutward(
        acc,
        [xL, 0, 0],
        [xR, 0, 0],
        [xR, bEnd, standoffMm],
        [xL, bEnd, standoffMm]
      );

      // 3) Ramp sloped top face (y=bEnd,Z=standoffMm -> y=rampTopY,Z=collarH)
      pushQuadOutward(
        acc,
        [xL, bEnd, standoffMm],
        [xR, bEnd, standoffMm],
        [xR, rampTopY, collarH],
        [xL, rampTopY, collarH]
      );

      // 4) Ramp Left & Right trapezoidal side walls
      pushQuadOutward(
        acc,
        [xL, rampTopY, 0],
        [xL, 0, 0],
        [xL, bEnd, standoffMm],
        [xL, rampTopY, collarH]
      );
      pushQuadOutward(
        acc,
        [xR, 0, 0],
        [xR, rampTopY, 0],
        [xR, rampTopY, collarH],
        [xR, bEnd, standoffMm]
      );

      // 5) Upper C-snap collar section (y=rampTopY .. armLen, Z=0..collarH)
      const cx = armWidth * 0.5;
      const cy = pivotY;
      const openHalfAngle = (52 * Math.PI) / 180; // ~256 deg wrap for firm snap retention
      const aStart = Math.PI * 0.5 + openHalfAngle;
      const aEnd = Math.PI * 2.5 - openHalfAngle;

      const collarOuterPts: Point2D[] = [
        { x: xL, y: rampTopY },
        { x: xR, y: rampTopY },
      ];
      const outerSegs = 22;
      const outStart = Math.asin(Math.max(-0.99, Math.min(0.99, (rampTopY - cy) / outerR)));
      // Trace right side from (xR, rampTopY) up to cy -> around top-right -> notch -> top-left -> down
      const outerJawA = Math.PI * 0.5 - Math.asin(Math.min(0.95, (innerR * Math.sin(openHalfAngle)) / outerR));
      const outerJawB = Math.PI * 0.5 + Math.asin(Math.min(0.95, (innerR * Math.sin(openHalfAngle)) / outerR));

      // Right outer arc from 0 to outerJawA
      collarOuterPts.push({ x: xR, y: roundMm4(cy) });
      for (let i = 1; i <= 10; i++) {
        const a = (i / 10) * outerJawA;
        collarOuterPts.push({
          x: roundMm4(cx + Math.cos(a) * outerR),
          y: roundMm4(cy + Math.sin(a) * outerR),
        });
      }
      // Inner C-bore tracing CW from jaw at outerJawA -> around bottom -> outerJawB
      const innerArcSegs = 24;
      const boreA = Math.PI * 0.5 - openHalfAngle;
      const boreB = boreA - (Math.PI * 2 - 2 * openHalfAngle);
      for (let i = 0; i <= innerArcSegs; i++) {
        const t = i / innerArcSegs;
        const a = boreA + t * (boreB - boreA);
        collarOuterPts.push({
          x: roundMm4(cx + Math.cos(a) * innerR),
          y: roundMm4(cy + Math.sin(a) * innerR),
        });
      }
      // Left outer arc from outerJawB to PI
      for (let i = 0; i <= 10; i++) {
        const a = outerJawB + (i / 10) * (Math.PI - outerJawB);
        collarOuterPts.push({
          x: roundMm4(cx + Math.cos(a) * outerR),
          y: roundMm4(cy + Math.sin(a) * outerR),
        });
      }
      void outStart;
      void aStart;
      void aEnd;
      void outerSegs;

      const cleanCollarLoop = dedupeClosePoints(collarOuterPts, 1e-4);
      addFlatCapTriangulated(acc, cleanCollarLoop, [], 0, false);
      addFlatCapTriangulated(acc, cleanCollarLoop, [], collarH, true);

      // Emit collar side walls for all segments EXCEPT the shared seam edge (xL, rampTopY) -> (xR, rampTopY)
      for (let i = 0; i < cleanCollarLoop.length; i++) {
        const pA = cleanCollarLoop[i];
        const pB = cleanCollarLoop[(i + 1) % cleanCollarLoop.length];
        const isSeam =
          Math.abs(pA.y - rampTopY) < 1e-3 &&
          Math.abs(pB.y - rampTopY) < 1e-3;
        if (isSeam) continue;
        pushQuadOutward(
          acc,
          [pA.x, pA.y, 0],
          [pB.x, pB.y, 0],
          [pB.x, pB.y, collarH],
          [pA.x, pA.y, collarH]
        );
      }

      // Compute preview transform placing pivot at (loc.worldX, surfY, loc.worldZ)
      const phi = rf.previewOpen
        ? Math.PI
        : count === 2 && idx === 0
          ? -Math.PI * 0.5
          : Math.PI * 0.5;
      const px = cx * Math.cos(phi) - cy * Math.sin(phi);
      const py = cx * Math.sin(phi) + cy * Math.cos(phi);
      const surfY = useHub ? -2.8 : 0;

      const posArr = new Float32Array(acc.positions);
      const normArr = new Float32Array(acc.normals);
      const idxArr = new Uint32Array(acc.indices);
      parts.push({
        id: `rest-foot-${idx + 1}`,
        name: `Swivel Wedge Foot (${partSuffix})`,
        plateName: count === 2 ? `Rest Foot ${partSuffix}` : 'Rest Foot',
        hex,
        widthMm: armWidth,
        heightMm: armLen,
        thicknessMm: standoffMm,
        previewTransform: {
          xMm: roundMm4(loc.worldX - px),
          yMm: surfY,
          zMm: roundMm4(loc.worldZ - py),
          rotX: Math.PI * 0.5,
          rotY: 0,
          rotZ: phi,
        },
        positions: posArr,
        normals: normArr,
        indices: idxArr,
        triangleCount: idxArr.length / 3,
      });

      if (useHub) {
        const hubSize = 24;
        const hubOuter: Point2D[] = makeRoundedRectOuterMm(hubSize, hubSize, 3.0, 4);
        const hubAcc = buildPlateWithBossesAccumulator(
          hubOuter,
          2.8,
          [{ cx: 12, cy: 12 }],
          5.4,
          6.1,
          3.8,
          1.0,
          28
        );
        const hPos = new Float32Array(hubAcc.positions);
        const hNorm = new Float32Array(hubAcc.normals);
        const hIdx = new Uint32Array(hubAcc.indices);
        parts.push({
          id: `pivot-hub-${idx + 1}`,
          name: `Pivot Hub (${partSuffix})`,
          plateName: count === 2 ? `Pivot Hub ${partSuffix}` : 'Pivot Hub',
          hex,
          widthMm: hubSize,
          heightMm: hubSize,
          thicknessMm: 7.6,
          previewTransform: {
            xMm: roundMm4(loc.worldX - 12),
            yMm: 0,
            zMm: roundMm4(loc.worldZ - 12),
            rotX: Math.PI * 0.5,
            rotY: 0,
            rotZ: 0,
          },
          positions: hPos,
          normals: hNorm,
          indices: hIdx,
          triangleCount: hIdx.length / 3,
        });
      }
    });
  } else if (rf.style === 'hinged-wing') {
    const wingH = Math.max(58, Math.min(125, Math.round(H * 0.48)));
    const wingThick = 5.4;
    const bracketH = 20;
    const pinR = 4.0;
    const collarInnerR = 4.25;
    const maxFoldWingDepth = count === 2 ? Math.max(24, Math.round(W * 0.36)) : Math.max(24, Math.round(W * 0.44));
    const wingDepth = Math.max(
      24,
      Math.min(62, maxFoldWingDepth, Math.round(wingH * Math.tan(tiltRad) * 1.15))
    );
    const pinLocalX = 6.5;
    const hingePinOffsetRear = 11.5;
    const totalWingW = roundMm4(pinLocalX + wingDepth);
    const bottomSlopeRise = roundMm4(Math.min(wingH * 0.35, wingDepth * Math.tan(tiltRad)));

    const xs = count === 1 ? [0] : [-W * 0.25, W * 0.25];
    xs.forEach((wx, idx) => {
      const partSuffix = count === 2 ? (idx === 0 ? 'Left' : 'Right') : 'Center';
      const bracketBotZ = H * 0.5 + frameBottomExtra - 18;
      const pivotWorldZ = bracketBotZ - bracketH * 0.5;
      const wingPivotY = wingH * 0.62;

      // 1) Wing geometry (printed flat on its side Z = 0..wingThick)
      // C-snap bore opens on the -X (spine) edge at (pinLocalX, wingPivotY)
      const jawHalfY = 3.2;
      const backLeftX = 0;
      const cCenterY = wingPivotY;
      const spineTopY = Math.min(wingH - 3, cCenterY + 10);
      const spineBotY = Math.max(bottomSlopeRise + 3, cCenterY - 10);

      const boreStartA = Math.PI + Math.asin(Math.min(0.92, jawHalfY / collarInnerR));
      const boreEndA = Math.PI - Math.asin(Math.min(0.92, jawHalfY / collarInnerR));
      const wingPoly: Point2D[] = [
        { x: roundMm4(pinLocalX), y: 0 },
        { x: totalWingW, y: bottomSlopeRise },
        { x: roundMm4(pinLocalX + 10), y: roundMm4(wingH) },
        { x: roundMm4(pinLocalX), y: roundMm4(wingH) },
        { x: backLeftX, y: roundMm4(spineTopY) },
        { x: backLeftX, y: roundMm4(cCenterY + jawHalfY) },
      ];
      // Inner C-snap arc tracing CCW around bore (since polygon interior is on the +X right side -> CW around pin center)
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        const a = boreEndA - t * (Math.PI * 2 - (boreStartA - boreEndA));
        wingPoly.push({
          x: roundMm4(pinLocalX + Math.cos(a) * collarInnerR),
          y: roundMm4(cCenterY + Math.sin(a) * collarInnerR),
        });
      }
      wingPoly.push({ x: backLeftX, y: roundMm4(cCenterY - jawHalfY) });
      wingPoly.push({ x: backLeftX, y: roundMm4(spineBotY) });

      const cleanWingPoly = dedupeClosePoints(wingPoly, 1e-4);
      const wAcc = new MeshAccumulator();
      addFlatCapTriangulated(wAcc, cleanWingPoly, [], 0, false);
      addFlatCapTriangulated(wAcc, cleanWingPoly, [], wingThick, true);
      addExtrudedRingWalls(wAcc, cleanWingPoly, 0, wingThick);

      const phi = rf.previewOpen
        ? Math.PI * 0.5
        : count === 2 && idx === 0
          ? 0.08
          : Math.PI - 0.08;
      const halfThick = wingThick * 0.5;
      const px = pinLocalX * Math.cos(phi) + halfThick * Math.sin(phi);
      const pz = -pinLocalX * Math.sin(phi) + halfThick * Math.cos(phi);

      const wPos = new Float32Array(wAcc.positions);
      const wNorm = new Float32Array(wAcc.normals);
      const wIdx = new Uint32Array(wAcc.indices);
      parts.push({
        id: `hinged-wing-${idx + 1}`,
        name: `Hinged Easel Wing (${partSuffix})`,
        plateName: count === 2 ? `Easel Wing ${partSuffix}` : 'Easel Wing',
        hex,
        widthMm: totalWingW,
        heightMm: wingH,
        thicknessMm: wingThick,
        previewTransform: {
          xMm: roundMm4(wx - px),
          yMm: roundMm4(-hingePinOffsetRear - pz),
          zMm: roundMm4(pivotWorldZ + wingPivotY),
          rotX: -Math.PI * 0.5,
          rotY: phi,
          rotZ: 0,
        },
        positions: wPos,
        normals: wNorm,
        indices: wIdx,
        triangleCount: wIdx.length / 3,
      });

      // 2) Vertical Hinge Bracket (20 x 15.5 x 20 mm extruded vertically along Z=0..20)
      const brW = 20;
      const brDepth = 15.5;
      const pinCy = 11.5;
      const neckHalfX = 2.8;
      const joinOffset = Math.sqrt(Math.max(0.1, pinR * pinR - neckHalfX * neckHalfX));
      const aRight = Math.atan2(-joinOffset, neckHalfX);
      const aLeft = Math.atan2(-joinOffset, -neckHalfX);
      const brPoly: Point2D[] = [
        { x: 0, y: 0 },
        { x: brW, y: 0 },
        { x: brW, y: 3.0 },
        { x: roundMm4(brW * 0.5 + neckHalfX), y: 3.0 },
      ];
      for (let i = 0; i <= 20; i++) {
        const a = aRight + (i / 20) * (Math.PI + 2 * Math.abs(aRight));
        brPoly.push({
          x: roundMm4(brW * 0.5 + Math.cos(a) * pinR),
          y: roundMm4(pinCy + Math.sin(a) * pinR),
        });
      }
      void aLeft;
      brPoly.push({ x: roundMm4(brW * 0.5 - neckHalfX), y: 3.0 });
      brPoly.push({ x: 0, y: 3.0 });

      const cleanBrPoly = dedupeClosePoints(brPoly, 1e-4);
      const bAcc = new MeshAccumulator();
      addFlatCapTriangulated(bAcc, cleanBrPoly, [], 0, false);
      addFlatCapTriangulated(bAcc, cleanBrPoly, [], bracketH, true);
      addExtrudedRingWalls(bAcc, cleanBrPoly, 0, bracketH);

      const bPos = new Float32Array(bAcc.positions);
      const bNorm = new Float32Array(bAcc.normals);
      const bIdx = new Uint32Array(bAcc.indices);
      parts.push({
        id: `hinge-bracket-${idx + 1}`,
        name: `Hinge Bracket (${partSuffix})`,
        plateName: count === 2 ? `Hinge Bracket ${partSuffix}` : 'Hinge Bracket',
        hex,
        widthMm: brW,
        heightMm: brDepth,
        thicknessMm: bracketH,
        previewTransform: {
          xMm: roundMm4(wx - brW * 0.5),
          yMm: 0,
          zMm: roundMm4(bracketBotZ),
          rotX: Math.PI,
          rotY: 0,
          rotZ: 0,
        },
        positions: bPos,
        normals: bNorm,
        indices: bIdx,
        triangleCount: bIdx.length / 3,
      });
    });
  } else if (rf.style === 'twist-pedestal') {
    const footW = 18;
    const footLen = Math.max(76, Math.min(110, Math.round(H * 0.44)));
    const footBaseH = 4.8;
    const bracketSize = 22;
    const bracketBaseH = 4.8;
    const towerTopZ = 24.0;
    const towerShiftY = roundMm4((towerTopZ - bracketBaseH) * Math.tan(tiltRad));

    const xs = count === 1 ? [0] : [-W * 0.25, W * 0.25];
    const bottomEdgeZ = H * 0.5 + frameBottomExtra;

    xs.forEach((wx, idx) => {
      const partSuffix = count === 2 ? (idx === 0 ? 'Left' : 'Right') : 'Center';

      // 1) Rotating Shelf Foot (18 x footLen x 4.8mm + central 5.4mm snap boss pin)
      const footOuter = makeRoundedRectOuterMm(footW, footLen, 5.0, 5);
      const cxF = footW * 0.5;
      const cyF = footLen * 0.5;
      const footAcc = buildPlateWithBossesAccumulator(
        footOuter,
        footBaseH,
        [{ cx: cxF, cy: cyF }],
        5.4,
        6.1,
        3.8,
        1.0,
        28
      );

      const phi = rf.previewOpen ? 0 : Math.PI * 0.5;
      const pxF = cxF * Math.cos(phi) - cyF * Math.sin(phi);
      const pyF = cxF * Math.sin(phi) + cyF * Math.cos(phi);
      const footPinWorldY = -12.0;
      const shelfFloorZ = bottomEdgeZ + footBaseH;

      const fPos = new Float32Array(footAcc.positions);
      const fNorm = new Float32Array(footAcc.normals);
      const fIdx = new Uint32Array(footAcc.indices);
      parts.push({
        id: `twist-foot-${idx + 1}`,
        name: `Twist Shelf Foot (${partSuffix})`,
        plateName: count === 2 ? `Shelf Foot ${partSuffix}` : 'Shelf Foot',
        hex,
        widthMm: footW,
        heightMm: footLen,
        thicknessMm: 9.6,
        previewTransform: {
          xMm: roundMm4(wx - pxF),
          yMm: roundMm4(footPinWorldY + pyF),
          zMm: roundMm4(shelfFloorZ),
          rotX: Math.PI,
          rotY: 0,
          rotZ: phi,
        },
        positions: fPos,
        normals: fNorm,
        indices: fIdx,
        triangleCount: fIdx.length / 3,
      });

      // 2) Tilted Frame Mount Bracket (22x22 base with front C-snap bore + upright tilted rear flange)
      const bCx = bracketSize * 0.5;
      const bCy = 9.0;
      const boreR = 5.65;
      const jawHalfX = 4.5;
      const jawAngle = Math.acos(Math.min(0.95, jawHalfX / boreR));
      const a0 = -Math.PI * 0.5 + jawAngle;
      const a1 = Math.PI * 1.5 - jawAngle;

      const brBaseOuter: Point2D[] = [
        { x: roundMm4(bCx + jawHalfX), y: 0 },
        { x: bracketSize, y: 0 },
        { x: bracketSize, y: bracketSize },
        { x: 0, y: bracketSize },
        { x: 0, y: 0 },
        { x: roundMm4(bCx - jawHalfX), y: 0 },
      ];
      // Trace C-snap arc CW from left jaw to right jaw
      for (let i = 0; i <= 22; i++) {
        const a = a1 - (i / 22) * (a1 - a0);
        brBaseOuter.push({
          x: roundMm4(bCx + Math.cos(a) * boreR),
          y: roundMm4(bCy + Math.sin(a) * boreR),
        });
      }
      const cleanBrOuter = dedupeClosePoints(brBaseOuter, 1e-4);

      const wallX0 = 2.0;
      const wallX1 = bracketSize - 2.0;
      const wallY0 = 16.5;
      const wallY1 = bracketSize - 1.5;
      // CW hole for earcut at Z = bracketBaseH
      const wallHoleCw: Point2D[] = [
        { x: wallX0, y: wallY0 },
        { x: wallX0, y: wallY1 },
        { x: wallX1, y: wallY1 },
        { x: wallX1, y: wallY0 },
      ];

      const brAcc = new MeshAccumulator();
      addFlatCapTriangulated(brAcc, cleanBrOuter, [], 0, false);
      addExtrudedRingWalls(brAcc, cleanBrOuter, 0, bracketBaseH);
      addFlatCapTriangulated(brAcc, cleanBrOuter, [wallHoleCw], bracketBaseH, true);

      // Tilted upright flange rising from wallHoleCw (CCW) at Z=bracketBaseH to shifted rect at Z=towerTopZ
      const botCcw = [...wallHoleCw].reverse();
      const topCcw = botCcw.map((p) => ({
        x: p.x,
        y: roundMm4(p.y + towerShiftY),
      }));
      for (let i = 0; i < 4; i++) {
        const a = botCcw[i];
        const b = botCcw[(i + 1) % 4];
        const c = topCcw[(i + 1) % 4];
        const d = topCcw[i];
        pushQuadOutward(
          brAcc,
          [a.x, a.y, bracketBaseH],
          [b.x, b.y, bracketBaseH],
          [c.x, c.y, towerTopZ],
          [d.x, d.y, towerTopZ]
        );
      }
      addFlatCapTriangulated(brAcc, topCcw, [], towerTopZ, true);

      const bPos = new Float32Array(brAcc.positions);
      const bNorm = new Float32Array(brAcc.normals);
      const bIdx = new Uint32Array(brAcc.indices);
      parts.push({
        id: `twist-bracket-${idx + 1}`,
        name: `Mount Bracket (${partSuffix})`,
        plateName: count === 2 ? `Mount Bracket ${partSuffix}` : 'Mount Bracket',
        hex,
        widthMm: bracketSize,
        heightMm: roundMm4(Math.max(bracketSize, wallY1 + towerShiftY)),
        thicknessMm: towerTopZ,
        previewTransform: {
          xMm: roundMm4(wx - bCx),
          yMm: roundMm4(footPinWorldY + bCy),
          zMm: roundMm4(bottomEdgeZ),
          rotX: Math.PI,
          rotY: 0,
          rotZ: 0,
        },
        positions: bPos,
        normals: bNorm,
        indices: bIdx,
        triangleCount: bIdx.length / 3,
      });
    });
  }

  return parts;
}
