import type { MapShape, Point2D } from '../types/map';

export function cleanLoopPoints(pts: Point2D[], minDist = 1e-4): Point2D[] {
  const out: Point2D[] = [];
  for (const p of pts) {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > minDist) {
      out.push(p);
    }
  }
  if (out.length > 2) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= minDist) {
      out.pop();
    }
  }
  return out;
}

export function polygonSignedArea(ring: Point2D[]): number {
  let area = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    area += x1 * y2 - x2 * y1;
  }
  return area * 0.5;
}

/**
 * Generates a CCW convex boundary loop centered at (0, 0) within [-halfW..+halfW] x [-halfH..+halfH].
 * Works identically in local meters or physical millimeters.
 */
export function getBoundaryPolygon2D(
  shape: MapShape,
  halfW: number,
  halfH: number,
  cornerRadius = 0,
  arcSegments = 64,
): Point2D[] {
  const hw = Math.max(1e-3, halfW);
  const hh = Math.max(1e-3, halfH);

  if (shape === 'rectangle') {
    return [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ];
  }

  if (shape === 'hexagon') {
    // Flat-top hexagon: horizontal top (y=+hh) and horizontal bottom (y=-hh)
    return [
      [hw, 0],
      [hw * 0.5, hh],
      [-hw * 0.5, hh],
      [-hw, 0],
      [-hw * 0.5, -hh],
      [hw * 0.5, -hh],
    ];
  }

  if (shape === 'circle') {
    const segs = Math.max(16, arcSegments);
    const pts: Point2D[] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push([Math.cos(a) * hw, Math.sin(a) * hh]);
    }
    return pts;
  }

  // 'rounded-square'
  const r = Math.max(0, Math.min(cornerRadius, hw * 0.48, hh * 0.48));
  if (r < 0.25) {
    return [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ];
  }
  const perCorner = Math.max(5, Math.round(arcSegments / 8));
  const corners: Array<{ cx: number; cy: number; a0: number; a1: number }> = [
    { cx: hw - r, cy: -hh + r, a0: -Math.PI * 0.5, a1: 0 },
    { cx: hw - r, cy: hh - r, a0: 0, a1: Math.PI * 0.5 },
    { cx: -hw + r, cy: hh - r, a0: Math.PI * 0.5, a1: Math.PI },
    { cx: -hw + r, cy: -hh + r, a0: Math.PI, a1: Math.PI * 1.5 },
  ];
  const pts: Point2D[] = [];
  for (const c of corners) {
    for (let i = 0; i <= perCorner; i++) {
      const a = c.a0 + (i / perCorner) * (c.a1 - c.a0);
      pts.push([c.cx + Math.cos(a) * r, c.cy + Math.sin(a) * r]);
    }
  }
  return cleanLoopPoints(pts, 1e-4);
}

/**
 * Returns an inscribed axis-aligned safe rectangle strictly inside the shape
 * so interior polygons can skip per-edge clipping in O(1).
 */
export function getInscribedSafeRect(
  shape: MapShape,
  halfW: number,
  halfH: number,
  cornerRadius = 0,
): { ix: number; iy: number } {
  if (shape === 'rectangle') {
    return { ix: halfW, iy: halfH };
  }
  if (shape === 'rounded-square') {
    const r = Math.max(0, Math.min(cornerRadius, halfW * 0.48, halfH * 0.48));
    const inset = r * (1 - Math.SQRT1_2);
    return { ix: Math.max(0, halfW - inset), iy: Math.max(0, halfH - inset) };
  }
  if (shape === 'circle') {
    return { ix: halfW * Math.SQRT1_2 * 0.96, iy: halfH * Math.SQRT1_2 * 0.96 };
  }
  // hexagon: inscribed rectangle inside vertices (±hw, 0), (±0.5*hw, ±hh)
  return { ix: halfW * 0.5, iy: halfH * 0.96 };
}

export interface ConvexClipContext {
  shape: MapShape;
  halfW: number;
  halfH: number;
  inscribedX: number;
  inscribedY: number;
  boundary: Point2D[]; // CCW convex polygon
}

export function createConvexClipContext(
  shape: MapShape,
  halfW: number,
  halfH: number,
  cornerRadius = 0,
  arcSegments = 48,
): ConvexClipContext {
  const boundary = getBoundaryPolygon2D(shape, halfW, halfH, cornerRadius, arcSegments);
  const { ix, iy } = getInscribedSafeRect(shape, halfW, halfH, cornerRadius);
  return {
    shape,
    halfW,
    halfH,
    inscribedX: ix,
    inscribedY: iy,
    boundary,
  };
}

export function pointInConvexBoundary(x: number, y: number, ctx: ConvexClipContext): boolean {
  if (Math.abs(x) > ctx.halfW + 1e-5 || Math.abs(y) > ctx.halfH + 1e-5) return false;
  if (Math.abs(x) <= ctx.inscribedX && Math.abs(y) <= ctx.inscribedY) return true;
  const poly = ctx.boundary;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[(i + 1) % n];
    if ((bx - ax) * (y - ay) - (by - ay) * (x - ax) < -1e-6) {
      return false;
    }
  }
  return true;
}

/**
 * Clips any 2D polygon against a CCW convex boundary polygon using Sutherland-Hodgman,
 * with fast AABB early-accept and early-reject.
 */
export function clipPolygonToConvex(
  ring: Point2D[],
  ctx: ConvexClipContext,
  minArea = 1e-3,
): Point2D[] {
  if (ring.length < 3) return [];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  if (maxX < -ctx.halfW || minX > ctx.halfW || maxY < -ctx.halfH || minY > ctx.halfH) {
    return [];
  }
  if (
    minX >= -ctx.inscribedX &&
    maxX <= ctx.inscribedX &&
    minY >= -ctx.inscribedY &&
    maxY <= ctx.inscribedY
  ) {
    return ring;
  }

  let output = ring;
  const clip = ctx.boundary;
  const n = clip.length;

  for (let i = 0; i < n; i++) {
    if (output.length < 3) return [];
    const [ax, ay] = clip[i];
    const [bx, by] = clip[(i + 1) % n];
    const ex = bx - ax;
    const ey = by - ay;

    const next: Point2D[] = [];
    let s = output[output.length - 1];
    let sCross = ex * (s[1] - ay) - ey * (s[0] - ax);
    let sIn = sCross >= -1e-6;

    for (let j = 0; j < output.length; j++) {
      const e = output[j];
      const eCross = ex * (e[1] - ay) - ey * (e[0] - ax);
      const eIn = eCross >= -1e-6;

      if (eIn) {
        if (!sIn) {
          const denom = sCross - eCross;
          const t = Math.abs(denom) > 1e-12 ? sCross / denom : 0;
          next.push([s[0] + t * (e[0] - s[0]), s[1] + t * (e[1] - s[1])]);
        }
        next.push(e);
      } else if (sIn) {
        const denom = sCross - eCross;
        const t = Math.abs(denom) > 1e-12 ? sCross / denom : 0;
        next.push([s[0] + t * (e[0] - s[0]), s[1] + t * (e[1] - s[1])]);
      }

      s = e;
      sCross = eCross;
      sIn = eIn;
    }
    output = next;
  }

  const cleaned = cleanLoopPoints(output, 1e-3);
  if (cleaned.length < 3 || Math.abs(polygonSignedArea(cleaned)) < minArea) return [];
  return cleaned;
}

/**
 * Cyrus-Beck polyline clipping against a CCW convex boundary polygon.
 */
export function clipPolylineToConvex(
  points: Point2D[],
  ctx: ConvexClipContext,
): Point2D[][] {
  if (points.length < 2) return [];
  const runs: Point2D[][] = [];
  let current: Point2D[] = [];
  const clip = ctx.boundary;
  const n = clip.length;

  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const dx = x1 - x0;
    const dy = y1 - y0;

    let t0 = 0;
    let t1 = 1;
    let visible = true;

    for (let e = 0; e < n; e++) {
      const [ax, ay] = clip[e];
      const [bx, by] = clip[(e + 1) % n];
      // Inward normal for CCW edge A->B is (-(by-ay), bx-ax)
      const nx = -(by - ay);
      const ny = bx - ax;
      const num = nx * (ax - x0) + ny * (ay - y0); // <= 0 means P0 is inside
      const den = nx * dx + ny * dy; // > 0 means moving inward, < 0 means moving outward

      if (Math.abs(den) < 1e-10) {
        if (num > 1e-6) {
          visible = false;
          break;
        }
      } else {
        const t = num / den;
        if (den > 0) {
          if (t > t1) {
            visible = false;
            break;
          }
          if (t > t0) t0 = t;
        } else {
          if (t < t0) {
            visible = false;
            break;
          }
          if (t < t1) t1 = t;
        }
      }
    }

    if (visible && t0 <= t1 + 1e-7) {
      const sx = x0 + t0 * dx;
      const sy = y0 + t0 * dy;
      const ex = x0 + t1 * dx;
      const ey = y0 + t1 * dy;
      if (current.length === 0) {
        current.push([sx, sy], [ex, ey]);
      } else {
        const last = current[current.length - 1];
        if (Math.hypot(last[0] - sx, last[1] - sy) < 0.05) {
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

/**
 * Offsets a CCW convex polygon inward or outward by `offset` (positive = outward, negative = inward)
 * using mitered vertex normals.
 */
export function offsetConvexPolygon(
  ccwPoly: Point2D[],
  offset: number,
  maxMiterRatio = 2.2,
): Point2D[] {
  const n = ccwPoly.length;
  if (n < 3) return [];
  const out: Point2D[] = [];
  for (let i = 0; i < n; i++) {
    const prev = ccwPoly[(i - 1 + n) % n];
    const curr = ccwPoly[i];
    const next = ccwPoly[(i + 1) % n];

    let e1x = curr[0] - prev[0];
    let e1y = curr[1] - prev[1];
    const l1 = Math.hypot(e1x, e1y) || 1;
    e1x /= l1;
    e1y /= l1;

    let e2x = next[0] - curr[0];
    let e2y = next[1] - curr[1];
    const l2 = Math.hypot(e2x, e2y) || 1;
    e2x /= l2;
    e2y /= l2;

    // Outward normals for CCW edges are (ey, -ex)
    const n1x = e1y;
    const n1y = -e1x;
    const n2x = e2y;
    const n2y = -e2x;

    let mx = n1x + n2x;
    let my = n1y + n2y;
    const mLen = Math.hypot(mx, my);
    if (mLen < 1e-6) {
      out.push([curr[0] + n1x * offset, curr[1] + n1y * offset]);
    } else {
      mx /= mLen;
      my /= mLen;
      const cosHalf = Math.max(1 / maxMiterRatio, mx * n1x + my * n1y);
      const scale = offset / cosHalf;
      out.push([curr[0] + mx * scale, curr[1] + my * scale]);
    }
  }
  return out;
}
