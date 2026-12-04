/**
 * systems/lattice/generator.ts
 * Pure CAD Generator Backend for the Modular Truchet Fin Lattice Wall System.
 *
 * Key geometric guarantees:
 * - Four seamless edge-port aligned square tile motifs:
 *   1. 'diagonal' — 45° corner-to-corner parallel slats
 *   2. 'chevron'  — 90° L-mitred slats meeting along the diagonal
 *   3. 'arc'      — Concentric 90° quarter-circle arcs centered on SE corner
 *   4. 'straight' — Parallel horizontal louvre slats
 * - Dual backing architecture:
 *   - 'open': Hollow open-frame grille with full-depth pass-through air channels
 *   - 'solid': Acoustic solid backing plate beneath recessed fin channels
 * - Dual modular corner joinery (Modular mode only; disabled cleanly in Standard mode):
 *   - 4-Way Interior Cross (+) Connector locking 4 adjacent tile corners
 *   - 2-Way Exterior Boundary (T-Bridge) Connector locking 2 outer perimeter tiles flush to the wall edge
 * - 100% watertight 2-manifold mesh generation via non-overlapping 2D hole triangulation (0 T-junctions).
 */

import * as THREE from 'three';
import { CellData, GridConfig, LatticePatternType, LegacyAmsSplitMode } from '../../types/grid';
import { splitWatertightGeometryAtY } from '../../utils/amsSplit';
import {
  ExportPartSpec,
  ExportTargetKind,
  PreviewMeshSpec,
  SystemExportBundle,
  SystemPreviewScene,
  SystemTelemetry,
  TelemetryChip,
  TileSystemGeneratorBackend,
} from '../types';

export interface Pt2 {
  x: number;
  z: number;
}

export function getLatticeParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(6, Math.round(config.latticeCols ?? 4)));
  const rows = Math.max(1, Math.min(4, Math.round(config.latticeRows ?? 2)));
  const tileSize = Math.max(80, Math.min(250, config.latticeTileSize ?? 140));
  const gap = Math.max(0, Math.min(2.0, config.latticeGap ?? 0.4));
  const backingMode: 'open' | 'solid' = config.latticeBackingMode === 'solid' ? 'solid' : 'open';
  const finCount = Math.max(3, Math.min(10, Math.round(config.latticeFinCount ?? 5)));
  const finThickness = Math.max(1.6, Math.min(4.0, config.latticeFinThickness ?? 2.2));
  const finHeight = Math.max(10, Math.min(35, config.latticeFinHeight ?? 20));
  const rawBase = Math.max(2, Math.min(12, config.latticeBaseThickness ?? 4));
  const activePattern: LatticePatternType = config.latticeActivePattern ?? 'arc';

  const isModular = config.mode === 'modular';
  const hasConnector = isModular && (config.showHexConnector ?? true);
  const armLen = Math.max(6, Math.min(18, config.latticeConnectorArmLen ?? 11));
  const armWidth = Math.max(3, Math.min(8, config.latticeConnectorArmWidth ?? 4.4));
  const rawConnHeight = Math.max(3, Math.min(12, config.latticeConnectorHeight ?? 6));
  const cTol = Math.max(0.05, Math.min(0.30, config.latticeConnectorTolerance ?? 0.15));

  const hSlot = hasConnector
    ? Math.min(rawConnHeight, Math.max(3.0, finHeight - 2.0))
    : 0;
  const effectiveBase =
    backingMode === 'solid'
      ? hasConnector
        ? Math.max(rawBase, hSlot + 1.5)
        : rawBase
      : 0;
  const totalHeight = backingMode === 'solid' ? effectiveBase + finHeight : finHeight;

  const splitMode: LegacyAmsSplitMode =
    config.amsSplitMode === 'elevation' ? 'elevation' : 'unified';
  const baseColor = config.amsBaseColor ?? '#cbd5e1';

  return {
    cols,
    rows,
    tileSize,
    gap,
    backingMode,
    finCount,
    finThickness,
    finHeight,
    baseThickness: effectiveBase,
    totalHeight,
    activePattern,
    isModular,
    hasConnector,
    armLen,
    armWidth,
    hSlot: hasConnector ? hSlot : 6,
    cTol,
    splitMode,
    baseColor,
  };
}

// Signed area in XZ plane: negative means CCW when viewed from +Y looking down (-Y)
function signedAreaXZ(pts: Pt2[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.z - b.x * a.z;
  }
  return area * 0.5;
}

function cleanPoly(pts: Pt2[], minEdge = 0.12): Pt2[] {
  if (pts.length < 3) return [];
  const deduped: Pt2[] = [];
  for (const p of pts) {
    if (
      deduped.length === 0 ||
      Math.hypot(p.x - deduped[deduped.length - 1].x, p.z - deduped[deduped.length - 1].z) > minEdge
    ) {
      deduped.push(p);
    }
  }
  if (
    deduped.length > 2 &&
    Math.hypot(deduped[0].x - deduped[deduped.length - 1].x, deduped[0].z - deduped[deduped.length - 1].z) <=
      minEdge
  ) {
    deduped.pop();
  }
  if (deduped.length < 3) return [];

  // Remove intermediate collinear vertices along straight segments so Earcut never emits 0-area slivers
  const simplified: Pt2[] = [];
  const n = deduped.length;
  for (let i = 0; i < n; i++) {
    const prev = deduped[(i - 1 + n) % n];
    const curr = deduped[i];
    const next = deduped[(i + 1) % n];
    const vx = next.x - prev.x;
    const vz = next.z - prev.z;
    const len = Math.hypot(vx, vz);
    if (len < 1e-6) continue;
    const perpDist = Math.abs((curr.x - prev.x) * vz - (curr.z - prev.z) * vx) / len;
    const dot = (curr.x - prev.x) * (next.x - curr.x) + (curr.z - prev.z) * (next.z - curr.z);
    if (perpDist < 0.004 && dot >= -1e-6) {
      continue;
    }
    simplified.push(curr);
  }
  if (simplified.length < 3) return [];
  return Math.abs(signedAreaXZ(simplified)) > 0.5 ? simplified : [];
}

function ensureCCWTopView(pts: Pt2[]): Pt2[] {
  return signedAreaXZ(pts) > 0 ? [...pts].reverse() : pts;
}

/**
 * Clips a convex polygon against a half-plane a*x + b*z <= c using Sutherland-Hodgman.
 */
function clipConvexHalfPlane(poly: Pt2[], a: number, b: number, c: number): Pt2[] {
  if (poly.length === 0) return [];
  const out: Pt2[] = [];
  const eps = 1e-6;
  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const dCurr = a * curr.x + b * curr.z - c;
    const dPrev = a * prev.x + b * prev.z - c;
    const inCurr = dCurr <= eps;
    const inPrev = dPrev <= eps;

    if (inCurr !== inPrev) {
      const t = dPrev / (dPrev - dCurr);
      out.push({
        x: prev.x + t * (curr.x - prev.x),
        z: prev.z + t * (curr.z - prev.z),
      });
    }
    if (inCurr) {
      out.push(curr);
    }
  }
  return out;
}

function clipConvexToPlanes(
  poly: Pt2[],
  planes: Array<{ a: number; b: number; c: number }>
): Pt2[] {
  let cur = poly;
  for (const pl of planes) {
    cur = clipConvexHalfPlane(cur, pl.a, pl.b, pl.c);
    if (cur.length < 3) return [];
  }
  return cleanPoly(cur);
}

/**
 * Builds the convex clipping planes for the tile interior opening, subtracting the rim
 * and (in Modular mode) safe triangular corner pads keeping 2.5mm clear around corner pockets.
 */
function buildInnerBoundsPlanes(
  hs: number,
  rim: number,
  hasConnector: boolean,
  cornerKeepout: number
): Array<{ a: number; b: number; c: number }> {
  const innerHalf = hs - rim;
  const planes: Array<{ a: number; b: number; c: number }> = [
    { a: 1, b: 0, c: innerHalf },
    { a: -1, b: 0, c: innerHalf },
    { a: 0, b: 1, c: innerHalf },
    { a: 0, b: -1, c: innerHalf },
  ];
  if (hasConnector) {
    const octLimit = Math.max(innerHalf * 1.1, 2 * hs - cornerKeepout);
    planes.push(
      { a: 1, b: 1, c: octLimit },
      { a: 1, b: -1, c: octLimit },
      { a: -1, b: 1, c: octLimit },
      { a: -1, b: -1, c: octLimit }
    );
  }
  return planes;
}

/**
 * Generates mutually disjoint open-channel void polygons for the chosen square tile motif.
 */
function buildPatternHoles(
  pattern: LatticePatternType,
  tileSize: number,
  finCount: number,
  finThickness: number,
  rim: number,
  hasConnector: boolean,
  cornerKeepout: number
): Pt2[][] {
  const hs = tileSize / 2;
  const innerHalf = hs - rim;
  const pitch = tileSize / finCount;
  const hw = finThickness / 2;
  const planes = buildInnerBoundsPlanes(hs, rim, hasConnector, cornerKeepout);
  const holes: Pt2[][] = [];

  if (pattern === 'straight') {
    const edges = [-innerHalf];
    for (let k = 0; k < finCount; k++) {
      const zMid = -hs + (k + 0.5) * pitch;
      edges.push(zMid - hw, zMid + hw);
    }
    edges.push(innerHalf);

    for (let i = 0; i < edges.length; i += 2) {
      const z0 = Math.max(-innerHalf, edges[i]);
      const z1 = Math.min(innerHalf, edges[i + 1]);
      if (z1 - z0 > 1.2) {
        const rect: Pt2[] = [
          { x: -innerHalf, z: z0 },
          { x: -innerHalf, z: z1 },
          { x: innerHalf, z: z1 },
          { x: innerHalf, z: z0 },
        ];
        const clipped = clipConvexToPlanes(rect, planes);
        if (clipped.length >= 3) holes.push(clipped);
      }
    }
    return holes;
  }

  if (pattern === 'diagonal') {
    // Diagonal lines x + z = c_m passing cleanly through edge mid-ports u_k = -hs + (k + 0.5) * pitch
    const cList: number[] = [];
    for (let m = 0; m < 2 * finCount; m++) {
      cList.push(-tileSize + (m + 0.5) * pitch);
    }
    const hwDiag = hw * Math.SQRT2;
    const slotIntervals: Array<[number, number]> = [];
    slotIntervals.push([-2 * innerHalf, cList[0] - hwDiag]);
    for (let m = 0; m < cList.length - 1; m++) {
      slotIntervals.push([cList[m] + hwDiag, cList[m + 1] - hwDiag]);
    }
    slotIntervals.push([cList[cList.length - 1] + hwDiag, 2 * innerHalf]);

    const baseRect: Pt2[] = [
      { x: -innerHalf, z: -innerHalf },
      { x: -innerHalf, z: innerHalf },
      { x: innerHalf, z: innerHalf },
      { x: innerHalf, z: -innerHalf },
    ];

    for (const [cMin, cMax] of slotIntervals) {
      if (cMax - cMin <= 1.2 * Math.SQRT2) continue;
      const clipped = clipConvexToPlanes(baseRect, [
        ...planes,
        { a: 1, b: 1, c: cMax },
        { a: -1, b: -1, c: -cMin },
      ]);
      if (clipped.length >= 3) holes.push(clipped);
    }
    return holes;
  }

  if (pattern === 'chevron') {
    // N mitred L-ribs entering South (z = +hs) at x_k and turning 90° along x = z to exit East (x = +hs) at z_k
    const ribCenters: number[] = [];
    for (let k = 0; k < finCount; k++) {
      ribCenters.push(-hs + (k + 0.5) * pitch);
    }

    const pushClippedL = (aRaw: number, bRaw: number) => {
      const a = Math.max(-innerHalf, aRaw);
      const b = Math.min(innerHalf, bRaw);
      if (b - a <= 1.2) return;

      // Decompose L-channel into two convex rectangles meeting along z = b, clip each exactly,
      // then stitch into one simple polygon whenever their shared seam on z = b survives.
      const hRect: Pt2[] = [
        { x: a, z: a },
        { x: a, z: b },
        { x: innerHalf, z: b },
        { x: innerHalf, z: a },
      ];
      const vRect: Pt2[] = [
        { x: a, z: b },
        { x: a, z: innerHalf },
        { x: b, z: innerHalf },
        { x: b, z: b },
      ];

      const hPoly = clipConvexToPlanes(hRect, planes);
      const vPoly = clipConvexToPlanes(vRect, planes);

      if (hPoly.length < 3 && vPoly.length < 3) return;
      if (hPoly.length < 3) {
        holes.push(vPoly);
        return;
      }
      if (vPoly.length < 3) {
        holes.push(hPoly);
        return;
      }

      // Check shared edge on z = b between x in [a, b]
      const onSeam = (p: Pt2) => Math.abs(p.z - b) < 1e-3 && p.x >= a - 1e-3 && p.x <= innerHalf + 1e-3;
      const hSeamPts = hPoly.filter(onSeam).map((p) => p.x);
      const vSeamPts = vPoly.filter((p) => Math.abs(p.z - b) < 1e-3 && p.x >= a - 1e-3 && p.x <= b + 1e-3).map((p) => p.x);
      if (hSeamPts.length >= 2 && vSeamPts.length >= 2) {
        const sMin = Math.max(Math.min(...hSeamPts), Math.min(...vSeamPts));
        const sMax = Math.min(Math.max(...hSeamPts), Math.max(...vSeamPts));
        if (sMax - sMin > 0.25) {
          const hCCW = [...ensureCCWTopView(hPoly)];
          const vCCW = [...ensureCCWTopView(vPoly)];

          // Ensure exact seam vertices (sMin, b) and (sMax, b) exist on both polygons (e.g. (b, b) on hCCW's bottom edge)
          const ensureSeamPt = (poly: Pt2[], tx: number, tz: number) => {
            if (poly.some((p) => Math.hypot(p.x - tx, p.z - tz) < 0.02)) return;
            for (let i = 0; i < poly.length; i++) {
              const p0 = poly[i];
              const p1 = poly[(i + 1) % poly.length];
              if (Math.abs(p0.z - tz) < 0.02 && Math.abs(p1.z - tz) < 0.02) {
                const minX = Math.min(p0.x, p1.x);
                const maxX = Math.max(p0.x, p1.x);
                if (tx > minX + 0.02 && tx < maxX - 0.02) {
                  poly.splice(i + 1, 0, { x: tx, z: tz });
                  return;
                }
              }
            }
          };
          ensureSeamPt(hCCW, sMin, b);
          ensureSeamPt(hCCW, sMax, b);
          ensureSeamPt(vCCW, sMin, b);
          ensureSeamPt(vCCW, sMax, b);

          const idxNear = (arr: Pt2[], targetX: number, targetZ: number) => {
            let bestI = 0;
            let bestD = Infinity;
            for (let i = 0; i < arr.length; i++) {
              const d = Math.hypot(arr[i].x - targetX, arr[i].z - targetZ);
              if (d < bestD) {
                bestD = d;
                bestI = i;
              }
            }
            return bestI;
          };
          const hStart = idxNear(hCCW, sMax, b);
          const hEnd = idxNear(hCCW, sMin, b);
          const vStart = idxNear(vCCW, sMin, b);
          const vEnd = idxNear(vCCW, sMax, b);

          if (hStart !== hEnd && vStart !== vEnd) {
            const merged: Pt2[] = [];
            for (let step = 0; step < hCCW.length; step++) {
              const idx = (hStart + step) % hCCW.length;
              merged.push(hCCW[idx]);
              if (idx === hEnd) break;
            }
            for (let step = 1; step < vCCW.length; step++) {
              const idx = (vStart + step) % vCCW.length;
              if (idx === vEnd) break;
              merged.push(vCCW[idx]);
            }
            const finalPoly = cleanPoly(merged);
            if (finalPoly.length >= 3) {
              holes.push(finalPoly);
              return;
            }
          }
        }
      }

      // Disconnected tips (cut cleanly by SE corner chamfer) -> emit separate valid convex holes
      holes.push(hPoly, vPoly);
    };

    // Outer NW L-channel
    pushClippedL(-innerHalf, ribCenters[0] - hw);
    // Intermediate L-channels between adjacent ribs
    for (let k = 0; k < finCount - 1; k++) {
      pushClippedL(ribCenters[k] + hw, ribCenters[k + 1] - hw);
    }
    // Inner SE square pocket
    const seMin = ribCenters[finCount - 1] + hw;
    if (innerHalf - seMin > 1.2) {
      const seSq: Pt2[] = [
        { x: seMin, z: seMin },
        { x: seMin, z: innerHalf },
        { x: innerHalf, z: innerHalf },
        { x: innerHalf, z: seMin },
      ];
      const clipped = clipConvexToPlanes(seSq, planes);
      if (clipped.length >= 3) holes.push(clipped);
    }

    return holes;
  }

  // 'arc': Concentric 90° quarter-circle arcs centered at SE corner (+hs, +hs)
  // Radius of rib k center is R_k = (k + 0.5) * pitch, matching South & East ports 1:1.
  const octLimit = Math.max(innerHalf * 1.1, 2 * hs - cornerKeepout);

  const evalRayInterval = (theta: number): [number, number] => {
    const cx = Math.cos(theta);
    const sz = Math.sin(theta);
    let rMin = 0.05;
    let rMax = tileSize * 2;

    const applyConstraint = (a: number, b: number, c: number) => {
      // a*(hs + r*cx) + b*(hs + r*sz) <= c => r*(a*cx + b*sz) <= c - (a+b)*hs
      const coeff = a * cx + b * sz;
      const rhs = c - (a + b) * hs;
      if (Math.abs(coeff) < 1e-8) {
        if (rhs < 0) rMax = -1;
      } else if (coeff > 0) {
        rMax = Math.min(rMax, rhs / coeff);
      } else {
        rMin = Math.max(rMin, rhs / coeff);
      }
    };

    applyConstraint(1, 0, innerHalf);
    applyConstraint(-1, 0, innerHalf);
    applyConstraint(0, 1, innerHalf);
    applyConstraint(0, -1, innerHalf);
    if (hasConnector) {
      applyConstraint(1, 1, octLimit);
      applyConstraint(1, -1, octLimit);
      applyConstraint(-1, 1, octLimit);
      applyConstraint(-1, -1, octLimit);
    }

    return [rMin, rMax];
  };

  const constraintList: Array<{ a: number; b: number; c: number }> = [
    { a: 1, b: 0, c: innerHalf },
    { a: -1, b: 0, c: innerHalf },
    { a: 0, b: 1, c: innerHalf },
    { a: 0, b: -1, c: innerHalf },
  ];
  if (hasConnector) {
    constraintList.push(
      { a: 1, b: 1, c: octLimit },
      { a: 1, b: -1, c: octLimit },
      { a: -1, b: 1, c: octLimit },
      { a: -1, b: -1, c: octLimit }
    );
  }

  const addClippedAnnularSlot = (rIn: number, rOut: number) => {
    if (rOut - rIn <= 1.2) return;
    const steps = 64;
    const tStart = Math.PI;
    const tEnd = Math.PI * 1.5;

    const thetas: number[] = [];
    for (let i = 0; i <= steps; i++) {
      thetas.push(tStart + (i / steps) * (tEnd - tStart));
    }

    // Add exact circle-line intersection angles for rIn and rOut so slots terminate on exact boundary walls
    for (const rTest of [rIn, rOut]) {
      for (const pl of constraintList) {
        const mag = Math.hypot(pl.a, pl.b);
        const rhs = (pl.c - (pl.a + pl.b) * hs) / (rTest * mag);
        if (Math.abs(rhs) <= 1.0) {
          const phi = Math.atan2(pl.b, pl.a);
          const delta = Math.acos(Math.max(-1, Math.min(1, rhs)));
          for (const cand of [phi + delta, phi - delta]) {
            let t = cand;
            while (t < tStart - 1e-6) t += Math.PI * 2;
            while (t > tEnd + 1e-6) t -= Math.PI * 2;
            if (t >= tStart - 1e-6 && t <= tEnd + 1e-6) {
              thetas.push(Math.max(tStart, Math.min(tEnd, t)));
            }
          }
        }
      }
    }

    thetas.sort((a, b) => a - b);
    const uniqueThetas: number[] = [];
    for (const t of thetas) {
      if (uniqueThetas.length === 0 || t - uniqueThetas[uniqueThetas.length - 1] > 1e-4) {
        uniqueThetas.push(t);
      }
    }

    type Sample = { theta: number; r0: number; r1: number };
    let currentRun: Sample[] = [];
    const runs: Sample[][] = [];

    for (const theta of uniqueThetas) {
      const [rLow, rHigh] = evalRayInterval(theta);
      const r0 = Math.max(rIn, rLow);
      const r1 = Math.min(rOut, rHigh);
      if (r1 - r0 > 0.15) {
        currentRun.push({ theta, r0, r1 });
      } else {
        if (r1 - r0 >= -1e-4 && r1 - r0 <= 0.15 && currentRun.length > 0) {
          // Include exact pinch point where r0 === r1 for clean vertex closure on boundary
          const rMid = 0.5 * (r0 + r1);
          currentRun.push({ theta, r0: rMid, r1: rMid });
        }
        if (currentRun.length > 0) {
          runs.push(currentRun);
          currentRun = [];
        }
      }
    }
    if (currentRun.length > 0) runs.push(currentRun);

    for (const run of runs) {
      if (run.length < 3) continue;
      const poly: Pt2[] = [];
      for (let i = 0; i < run.length; i++) {
        poly.push({
          x: hs + run[i].r1 * Math.cos(run[i].theta),
          z: hs + run[i].r1 * Math.sin(run[i].theta),
        });
      }
      for (let i = run.length - 1; i >= 0; i--) {
        poly.push({
          x: hs + run[i].r0 * Math.cos(run[i].theta),
          z: hs + run[i].r0 * Math.sin(run[i].theta),
        });
      }
      const cleaned = cleanPoly(poly);
      if (cleaned.length >= 3) holes.push(cleaned);
    }
  };

  const rList: number[] = [];
  for (let k = 0; k < finCount; k++) {
    rList.push((k + 0.5) * pitch);
  }

  // Inner corner eye inside r_0 - hw
  addClippedAnnularSlot(0.5, rList[0] - hw);
  // Concentric annular channels between arcs
  for (let k = 0; k < rList.length - 1; k++) {
    addClippedAnnularSlot(rList[k] + hw, rList[k + 1] - hw);
  }
  // Outer NW corner window beyond outermost arc r_{N-1} + hw
  addClippedAnnularSlot(rList[rList.length - 1] + hw, tileSize * 1.5);

  return holes;
}

interface CornerPocketData {
  baseContour: Pt2[];
  topContour: Pt2[];
  pocketCeilings: Pt2[][];
}

export function resolveLatticePocketDims(
  tileSize: number,
  armLen: number,
  armWidth: number
) {
  const hs = Math.max(80, Math.min(250, tileSize)) * 0.5;
  const L_tile = Math.min(armLen, hs * 0.35);
  const L_neck_tile = L_tile * 0.55;
  const wN_tile = Math.min(armWidth * 0.45, 3.0);
  const wH_tile = Math.min(armWidth * 0.68, 4.5);
  return { hs, L_tile, L_neck_tile, wN_tile, wH_tile };
}

function buildCornerPocketContours(
  hs: number,
  hasConnector: boolean,
  armLen: number,
  armWidth: number
): CornerPocketData {
  // Base 4 corners in CCW order viewed from +Y: NW -> SW -> SE -> NE
  const c0: Pt2 = { x: -hs, z: -hs };
  const c1: Pt2 = { x: -hs, z: hs };
  const c2: Pt2 = { x: hs, z: hs };
  const c3: Pt2 = { x: hs, z: -hs };

  if (!hasConnector) {
    return {
      baseContour: [c0, c1, c2, c3],
      topContour: [c0, c1, c2, c3],
      pocketCeilings: [],
    };
  }

  const L = Math.min(armLen, hs * 0.35);
  const L_neck = L * 0.55;
  const wN = Math.min(armWidth * 0.45, 3.0);
  const wH = Math.min(armWidth * 0.68, 4.5);

  const corners: Array<{ p: Pt2; u: Pt2; v: Pt2 }> = [
    { p: c0, u: { x: 1, z: 0 }, v: { x: 0, z: 1 } },
    { p: c1, u: { x: 0, z: -1 }, v: { x: 1, z: 0 } },
    { p: c2, u: { x: -1, z: 0 }, v: { x: 0, z: -1 } },
    { p: c3, u: { x: 0, z: 1 }, v: { x: -1, z: 0 } },
  ];

  const baseContour: Pt2[] = [];
  const topContour: Pt2[] = [];
  const pocketCeilings: Pt2[][] = [];

  for (const corner of corners) {
    const pt = (alpha: number, beta: number): Pt2 => ({
      x: corner.p.x + alpha * corner.u.x + beta * corner.v.x,
      z: corner.p.z + alpha * corner.u.z + beta * corner.v.z,
    });

    const pEntry = pt(L, 0);
    const pExit = pt(0, L);

    // Top contour includes the corner and both exact pocket mouth points (zero T-junctions!)
    topContour.push(pEntry, corner.p, pExit);

    // Recessed L-dovetail quarter-cross pocket inside tile base
    const pocketInner: Pt2[] = [
      pt(L, wH),
      pt(L_neck, wH),
      pt(L_neck, wN),
      pt(wN, wN),
      pt(wN, L_neck),
      pt(wH, L_neck),
      pt(wH, L),
    ];

    baseContour.push(pEntry, ...pocketInner, pExit);

    pocketCeilings.push(ensureCCWTopView([corner.p, pEntry, ...pocketInner, pExit]));
  }

  return {
    baseContour: ensureCCWTopView(baseContour),
    topContour: ensureCCWTopView(topContour),
    pocketCeilings,
  };
}

/**
 * Builds visual debug mating surfaces (yellow) for the 4 corner L-pockets of a lattice tile.
 */
function createLatticePocketsDebugGeometry(
  tileSize: number,
  armLen: number,
  armWidth: number,
  hSlot: number
): THREE.BufferGeometry {
  const { hs, L_tile, L_neck_tile, wN_tile, wH_tile } = resolveLatticePocketDims(
    tileSize,
    armLen,
    armWidth
  );
  const corners: Array<{ p: Pt2; u: Pt2; v: Pt2 }> = [
    { p: { x: -hs, z: -hs }, u: { x: 1, z: 0 }, v: { x: 0, z: 1 } },
    { p: { x: -hs, z: hs }, u: { x: 0, z: -1 }, v: { x: 1, z: 0 } },
    { p: { x: hs, z: hs }, u: { x: -1, z: 0 }, v: { x: 0, z: -1 } },
    { p: { x: hs, z: -hs }, u: { x: 0, z: 1 }, v: { x: -1, z: 0 } },
  ];

  const positions: number[] = [];
  const pushTri = (
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    dir: [number, number, number]
  ) => {
    const ax = p2[0] - p1[0];
    const ay = p2[1] - p1[1];
    const az = p2[2] - p1[2];
    const bx = p3[0] - p1[0];
    const by = p3[1] - p1[1];
    const bz = p3[2] - p1[2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    if (nx * dir[0] + ny * dir[1] + nz * dir[2] < 0) {
      positions.push(...p1, ...p3, ...p2);
    } else {
      positions.push(...p1, ...p2, ...p3);
    }
  };

  for (const corner of corners) {
    const pt = (alpha: number, beta: number): Pt2 => ({
      x: corner.p.x + alpha * corner.u.x + beta * corner.v.x,
      z: corner.p.z + alpha * corner.u.z + beta * corner.v.z,
    });
    const wallPts: Pt2[] = [
      pt(L_tile, 0),
      pt(L_tile, wH_tile),
      pt(L_neck_tile, wH_tile),
      pt(L_neck_tile, wN_tile),
      pt(wN_tile, wN_tile),
      pt(wN_tile, L_neck_tile),
      pt(wH_tile, L_neck_tile),
      pt(wH_tile, L_tile),
      pt(0, L_tile),
    ];

    // Inner pocket walls facing into pocket void (outward from tile solid)
    for (let i = 0; i < wallPts.length - 1; i++) {
      const a = wallPts[i];
      const b = wallPts[i + 1];
      const nrm: [number, number, number] = [-(b.z - a.z), 0, b.x - a.x];
      pushTri([a.x, 0, a.z], [b.x, 0, b.z], [b.x, hSlot, b.z], nrm);
      pushTri([a.x, 0, a.z], [b.x, hSlot, b.z], [a.x, hSlot, a.z], nrm);
    }

    // Pocket ceiling at y = hSlot facing -Y
    const ceilLoop = ensureCCWTopView([corner.p, ...wallPts]);
    const v2 = ceilLoop.map((q) => new THREE.Vector2(q.x, q.z));
    if (THREE.ShapeUtils.isClockWise(v2)) v2.reverse();
    const tris = THREE.ShapeUtils.triangulateShape(v2, []);
    for (const [i0, i1, i2] of tris) {
      pushTri(
        [v2[i0].x, hSlot, v2[i0].y],
        [v2[i1].x, hSlot, v2[i1].y],
        [v2[i2].x, hSlot, v2[i2].y],
        [0, -1, 0]
      );
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates a 100% watertight 2-manifold Square Truchet Fin Lattice Tile BufferGeometry.
 */
export function createLatticeTileGeometry(
  pattern: LatticePatternType = 'arc',
  tileSize: number = 140,
  finCount: number = 5,
  finThickness: number = 2.2,
  finHeight: number = 20,
  backingMode: 'open' | 'solid' = 'open',
  baseThickness: number = 4,
  hasConnector: boolean = true,
  armLen: number = 11,
  armWidth: number = 4.4,
  connectorHeight: number = 6
): THREE.BufferGeometry {
  const S = Math.max(80, Math.min(250, tileSize));
  const hs = S / 2;
  const N = Math.max(3, Math.min(10, Math.round(finCount)));
  const tFin = Math.max(1.6, Math.min(4.0, finThickness));
  const rim = Math.max(2.6, tFin + 0.6);
  const fHeight = Math.max(10, Math.min(35, finHeight));

  const hSlot = hasConnector ? Math.min(Math.max(3.0, connectorHeight), Math.max(3.0, fHeight - 2.0)) : 0;
  const effBase =
    backingMode === 'solid'
      ? hasConnector
        ? Math.max(baseThickness, hSlot + 1.5)
        : Math.max(2.0, baseThickness)
      : 0;
  const yTop = backingMode === 'solid' ? effBase + fHeight : fHeight;

  const wH = Math.min(armWidth * 0.68, 4.5);
  const L = Math.min(armLen, hs * 0.35);
  const cornerKeepout = Math.max(L + wH + 2.5, L + rim + 1.5);

  const { baseContour, topContour, pocketCeilings } = buildCornerPocketContours(
    hs,
    hasConnector,
    L,
    armWidth
  );

  const rawHoles = buildPatternHoles(
    pattern,
    S,
    N,
    tFin,
    rim,
    hasConnector,
    cornerKeepout
  );
  const holes = rawHoles.map((h) => ensureCCWTopView(h));

  const positions: number[] = [];

  const addTriWithNormal = (
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    dir: [number, number, number]
  ) => {
    const ax = p2[0] - p1[0];
    const ay = p2[1] - p1[1];
    const az = p2[2] - p1[2];
    const bx = p3[0] - p1[0];
    const by = p3[1] - p1[1];
    const bz = p3[2] - p1[2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    const dot = nx * dir[0] + ny * dir[1] + nz * dir[2];
    if (dot < 0) {
      positions.push(...p1, ...p3, ...p2);
    } else {
      positions.push(...p1, ...p2, ...p3);
    }
  };

  const triangulateCap = (
    outer: Pt2[],
    holeList: Pt2[][],
    yLevel: number,
    normalY: 1 | -1
  ) => {
    const contourV2 = outer.map((p) => new THREE.Vector2(p.x, p.z));
    if (THREE.ShapeUtils.isClockWise(contourV2)) {
      contourV2.reverse();
    }
    const holesV2 = holeList.map((h) => {
      const hv = h.map((p) => new THREE.Vector2(p.x, p.z));
      if (!THREE.ShapeUtils.isClockWise(hv)) {
        hv.reverse();
      }
      return hv;
    });
    const tris = THREE.ShapeUtils.triangulateShape(contourV2, holesV2).map(
      (t) => [t[0], t[1], t[2]] as [number, number, number]
    );
    const allPts: THREE.Vector2[] = [...contourV2];
    for (const hv of holesV2) {
      allPts.push(...hv);
    }

    // Resolve any collinear 0-area triangles emitted by Earcut along bridged chamfer/edge boundaries
    const triArea2 = (t: [number, number, number]) => {
      const p0 = allPts[t[0]];
      const p1 = allPts[t[1]];
      const p2 = allPts[t[2]];
      return Math.abs((p1.x - p0.x) * (p2.y - p0.y) - (p2.x - p0.x) * (p1.y - p0.y));
    };

    for (let pass = 0; pass < 128; pass++) {
      const degenIdx = tris.findIndex((t) => triArea2(t) < 1e-6);
      if (degenIdx < 0) break;
      const [i0, i1, i2] = tris[degenIdx];
      tris.splice(degenIdx, 1);
      const pts = [allPts[i0], allPts[i1], allPts[i2]];
      const d01 = pts[0].distanceTo(pts[1]);
      const d12 = pts[1].distanceTo(pts[2]);
      const d20 = pts[2].distanceTo(pts[0]);

      let endA = i0;
      let mid = i1;
      let endB = i2;
      if (d01 >= d12 && d01 >= d20) {
        endA = i0;
        endB = i1;
        mid = i2;
      } else if (d12 >= d01 && d12 >= d20) {
        endA = i1;
        endB = i2;
        mid = i0;
      }

      if (mid === endA || mid === endB) continue;

      // Split any existing triangle sharing undirected edge {endA, endB} at mid
      for (let ti = tris.length - 1; ti >= 0; ti--) {
        const t = tris[ti];
        const idxA = t.indexOf(endA);
        const idxB = t.indexOf(endB);
        if (idxA !== -1 && idxB !== -1) {
          const thirdIdx = 3 - idxA - idxB;
          const opp = t[thirdIdx];
          if (opp !== mid) {
            tris.splice(ti, 1, [endA, mid, opp], [mid, endB, opp]);
          }
        }
      }
    }

    for (let ti = tris.length - 1; ti >= 0; ti--) {
      if (triArea2(tris[ti]) < 1e-8) tris.splice(ti, 1);
    }

    // Stitch any collinear allPts vertices skipped by Earcut's filterPoints back into spanned boundary edges (count === 1)
    let splitChanged = true;
    for (let guard = 0; guard < 128 && splitChanged; guard++) {
      splitChanged = false;
      const edgeFreq = new Map<string, number>();
      const ek = (u: number, v: number) => (u < v ? `${u}_${v}` : `${v}_${u}`);
      for (const t of tris) {
        for (let e = 0; e < 3; e++) {
          const k = ek(t[e], t[(e + 1) % 3]);
          edgeFreq.set(k, (edgeFreq.get(k) ?? 0) + 1);
        }
      }

      for (let ti = 0; ti < tris.length; ti++) {
        const t = tris[ti];
        let foundSplit = false;
        for (let e = 0; e < 3; e++) {
          const iA = t[e];
          const iB = t[(e + 1) % 3];
          if ((edgeFreq.get(ek(iA, iB)) ?? 0) !== 1) continue;
          const iOpp = t[(e + 2) % 3];
          const pA = allPts[iA];
          const pB = allPts[iB];
          const abx = pB.x - pA.x;
          const aby = pB.y - pA.y;
          const abLenSq = abx * abx + aby * aby;
          if (abLenSq < 1e-8) continue;
          const abLen = Math.sqrt(abLenSq);

          for (let pi = 0; pi < allPts.length; pi++) {
            if (pi === iA || pi === iB || pi === iOpp) continue;
            const p = allPts[pi];
            const apx = p.x - pA.x;
            const apy = p.y - pA.y;
            const proj = (apx * abx + apy * aby) / abLenSq;
            if (proj <= 1e-4 || proj >= 1 - 1e-4) continue;
            const perp = Math.abs(apx * aby - apy * abx) / abLen;
            if (perp < 1e-4 && p.distanceTo(pA) > 1e-3 && p.distanceTo(pB) > 1e-3) {
              tris.splice(ti, 1, [iA, pi, iOpp], [pi, iB, iOpp]);
              splitChanged = true;
              foundSplit = true;
              break;
            }
          }
          if (foundSplit) break;
        }
        if (foundSplit) break;
      }
    }

    for (const [a, b, c] of tris) {
      if (triArea2([a, b, c]) < 1e-8) continue;
      addTriWithNormal(
        [allPts[a].x, yLevel, allPts[a].y],
        [allPts[b].x, yLevel, allPts[b].y],
        [allPts[c].x, yLevel, allPts[c].y],
        [0, normalY, 0]
      );
    }
  };

  /**
   * Exact zero-Earcut-bridging cap builder for 'diagonal' pattern:
   * Triangulates the interior diagonal fins as convex polygons and subdivides the outer frame
   * into 4 side strips + 4 corner pads matching every hole/fin mouth vertex 1:1.
   */
  const triangulateDiagonalCap = (
    outerContour: Pt2[],
    yLevel: number,
    normalY: 1 | -1
  ) => {
    const innerHalf = hs - rim;
    const pitch = S / N;
    const hwDiag = (tFin / 2) * Math.SQRT2;
    const octLimit = Math.max(innerHalf * 1.1, 2 * hs - cornerKeepout);
    const zLim = hasConnector ? octLimit - innerHalf : innerHalf;
    const planes = buildInnerBoundsPlanes(hs, rim, hasConnector, cornerKeepout);

    const baseRect: Pt2[] = [
      { x: -innerHalf, z: -innerHalf },
      { x: -innerHalf, z: innerHalf },
      { x: innerHalf, z: innerHalf },
      { x: innerHalf, z: -innerHalf },
    ];

    // 1. Triangulate every solid diagonal fin as a convex fan,
    // expanding first/last fin cleanly to ±2*innerHalf if the tiny corner slot was skipped by holes
    const cList: number[] = [];
    for (let m = 0; m < 2 * N; m++) {
      cList.push(-S + (m + 0.5) * pitch);
    }
    const skipFirstHole = (cList[0] - hwDiag) - (-2 * innerHalf) <= 1.2 * Math.SQRT2;
    const skipLastHole = (2 * innerHalf) - (cList[cList.length - 1] + hwDiag) <= 1.2 * Math.SQRT2;

    const finPolys: Pt2[][] = [];
    for (let m = 0; m < 2 * N; m++) {
      const cMin = m === 0 && skipFirstHole ? -2 * innerHalf : cList[m] - hwDiag;
      const cMax = m === 2 * N - 1 && skipLastHole ? 2 * innerHalf : cList[m] + hwDiag;
      const fin = clipConvexToPlanes(baseRect, [
        ...planes,
        { a: 1, b: 1, c: cMax },
        { a: -1, b: -1, c: -cMin },
      ]);
      if (fin.length >= 3) {
        finPolys.push(fin);
        for (let i = 1; i < fin.length - 1; i++) {
          addTriWithNormal(
            [fin[0].x, yLevel, fin[0].z],
            [fin[i].x, yLevel, fin[i].z],
            [fin[i + 1].x, yLevel, fin[i + 1].z],
            [0, normalY, 0]
          );
        }
      }
    }

    // Collect all vertices along the 4 straight sides + 4 corner chamfers of innerBounds
    const allBoundaryPts: Pt2[] = [];
    const pushUnique = (p: Pt2) => {
      if (!allBoundaryPts.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 0.02)) {
        allBoundaryPts.push(p);
      }
    };
    for (const h of holes) h.forEach(pushUnique);
    for (const f of finPolys) f.forEach(pushUnique);

    // Ensure exact corner endpoints of innerBounds exist
    pushUnique({ x: -innerHalf, z: -zLim });
    pushUnique({ x: -innerHalf, z: zLim });
    pushUnique({ x: -zLim, z: innerHalf });
    pushUnique({ x: zLim, z: innerHalf });
    pushUnique({ x: innerHalf, z: zLim });
    pushUnique({ x: innerHalf, z: -zLim });
    pushUnique({ x: zLim, z: -innerHalf });
    pushUnique({ x: -zLim, z: -innerHalf });

    const eps = 0.02;
    const westPts = allBoundaryPts
      .filter((p) => Math.abs(p.x + innerHalf) < eps && p.z >= -zLim - eps && p.z <= zLim + eps)
      .sort((a, b) => a.z - b.z);
    const eastPts = allBoundaryPts
      .filter((p) => Math.abs(p.x - innerHalf) < eps && p.z >= -zLim - eps && p.z <= zLim + eps)
      .sort((a, b) => a.z - b.z);
    const northPts = allBoundaryPts
      .filter((p) => Math.abs(p.z + innerHalf) < eps && p.x >= -zLim - eps && p.x <= zLim + eps)
      .sort((a, b) => a.x - b.x);
    const southPts = allBoundaryPts
      .filter((p) => Math.abs(p.z - innerHalf) < eps && p.x >= -zLim - eps && p.x <= zLim + eps)
      .sort((a, b) => a.x - b.x);

    const fanStrip = (outerA: Pt2, outerB: Pt2, innerSorted: Pt2[]) => {
      for (let i = 0; i < innerSorted.length - 1; i++) {
        addTriWithNormal(
          [outerA.x, yLevel, outerA.z],
          [innerSorted[i].x, yLevel, innerSorted[i].z],
          [innerSorted[i + 1].x, yLevel, innerSorted[i + 1].z],
          [0, normalY, 0]
        );
      }
      const last = innerSorted[innerSorted.length - 1];
      addTriWithNormal(
        [outerA.x, yLevel, outerA.z],
        [last.x, yLevel, last.z],
        [outerB.x, yLevel, outerB.z],
        [0, normalY, 0]
      );
    };

    if (!hasConnector) {
      // Pure straight outer rim + 4 corner squares (endpoints included in west/east/north/south)
      fanStrip({ x: -hs, z: -hs }, { x: -hs, z: hs }, westPts);
      fanStrip({ x: -hs, z: hs }, { x: hs, z: hs }, southPts);
      fanStrip({ x: hs, z: hs }, { x: hs, z: -hs }, [...eastPts].reverse());
      fanStrip({ x: hs, z: -hs }, { x: -hs, z: -hs }, [...northPts].reverse());
      return;
    }

    // Modular mode with corner pockets:
    // 4 straight side strips spanning [-zLim, +zLim] cleanly (disjoint from all corner pockets since zLim < hs - L!)
    fanStrip({ x: -hs, z: -zLim }, { x: -hs, z: zLim }, westPts);
    fanStrip({ x: -zLim, z: hs }, { x: zLim, z: hs }, southPts);
    fanStrip({ x: hs, z: zLim }, { x: hs, z: -zLim }, [...eastPts].reverse());
    fanStrip({ x: zLim, z: -hs }, { x: -zLim, z: -hs }, [...northPts].reverse());

    // 4 corner pads (NW, SW, SE, NE):
    // Build a 0.4mm collar trapezoid for the chamfer points + triangulate remaining 0-hole pad cleanly
    const seamPts = [
      { x: -hs, z: -zLim },
      { x: -hs, z: zLim },
      { x: -zLim, z: hs },
      { x: zLim, z: hs },
      { x: hs, z: zLim },
      { x: hs, z: -zLim },
      { x: zLim, z: -hs },
      { x: -zLim, z: -hs },
    ];

    const cornerDefs = [
      {
        sx: -1,
        sz: -1,
        chamferPts: allBoundaryPts
          .filter((p) => Math.abs(-p.x - p.z - octLimit) < eps)
          .sort((a, b) => a.x - b.x), // (-innerHalf,-zLim) -> (-zLim,-innerHalf)
        cStart: { x: -innerHalf, z: -zLim },
        cEnd: { x: -zLim, z: -innerHalf },
        dStart: { x: -innerHalf - 0.4, z: -zLim - 0.4 },
        dEnd: { x: -zLim - 0.4, z: -innerHalf - 0.4 },
        outerEdgeA: { x: -hs, z: -zLim },
        outerEdgeB: { x: -zLim, z: -hs },
      },
      {
        sx: -1,
        sz: 1,
        chamferPts: allBoundaryPts
          .filter((p) => Math.abs(-p.x + p.z - octLimit) < eps)
          .sort((a, b) => a.x - b.x), // (-innerHalf,zLim) -> (-zLim,innerHalf)
        cStart: { x: -innerHalf, z: zLim },
        cEnd: { x: -zLim, z: innerHalf },
        dStart: { x: -innerHalf - 0.4, z: zLim + 0.4 },
        dEnd: { x: -zLim - 0.4, z: innerHalf + 0.4 },
        outerEdgeA: { x: -zLim, z: hs },
        outerEdgeB: { x: -hs, z: zLim },
      },
      {
        sx: 1,
        sz: 1,
        chamferPts: allBoundaryPts
          .filter((p) => Math.abs(p.x + p.z - octLimit) < eps)
          .sort((a, b) => b.x - a.x), // (innerHalf,zLim) -> (zLim,innerHalf)
        cStart: { x: innerHalf, z: zLim },
        cEnd: { x: zLim, z: innerHalf },
        dStart: { x: innerHalf + 0.4, z: zLim + 0.4 },
        dEnd: { x: zLim + 0.4, z: innerHalf + 0.4 },
        outerEdgeA: { x: hs, z: zLim },
        outerEdgeB: { x: zLim, z: hs },
      },
      {
        sx: 1,
        sz: -1,
        chamferPts: allBoundaryPts
          .filter((p) => Math.abs(p.x - p.z - octLimit) < eps)
          .sort((a, b) => b.x - a.x), // (innerHalf,-zLim) -> (zLim,-innerHalf)
        cStart: { x: innerHalf, z: -zLim },
        cEnd: { x: zLim, z: -innerHalf },
        dStart: { x: innerHalf + 0.4, z: -zLim - 0.4 },
        dEnd: { x: zLim + 0.4, z: -innerHalf - 0.4 },
        outerEdgeA: { x: zLim, z: -hs },
        outerEdgeB: { x: hs, z: -zLim },
      },
    ];

    void seamPts;

    for (const cd of cornerDefs) {
      // Ensure ordered chamferPts includes exact cStart -> ... -> cEnd
      const cList = [...cd.chamferPts];
      if (Math.hypot(cList[0].x - cd.cStart.x, cList[0].z - cd.cStart.z) > 0.05) {
        cList.unshift(cd.cStart);
      } else {
        cList[0] = cd.cStart;
      }
      if (Math.hypot(cList[cList.length - 1].x - cd.cEnd.x, cList[cList.length - 1].z - cd.cEnd.z) > 0.05) {
        cList.push(cd.cEnd);
      } else {
        cList[cList.length - 1] = cd.cEnd;
      }

      // Collar trapezoid [dStart, cList..., dEnd]
      for (let i = 0; i < cList.length - 1; i++) {
        addTriWithNormal(
          [cd.dStart.x, yLevel, cd.dStart.z],
          [cList[i].x, yLevel, cList[i].z],
          [cList[i + 1].x, yLevel, cList[i + 1].z],
          [0, normalY, 0]
        );
      }
      addTriWithNormal(
        [cd.dStart.x, yLevel, cd.dStart.z],
        [cList[cList.length - 1].x, yLevel, cList[cList.length - 1].z],
        [cd.dEnd.x, yLevel, cd.dEnd.z],
        [0, normalY, 0]
      );

      // Extract corner vertices from outerContour in that quadrant
      const qPts = outerContour.filter(
        (p) => p.x * cd.sx >= zLim - eps && p.z * cd.sz >= zLim - eps
      );
      // Order qPts cleanly around the corner from outerEdgeA -> corner -> outerEdgeB
      // Wait: outerContour is already ordered! Find contiguous quadrant slice in outerContour.
      const inQ = outerContour.map(
        (p) => p.x * cd.sx >= zLim - eps && p.z * cd.sz >= zLim - eps
      );
      let startIdx = -1;
      for (let i = 0; i < inQ.length; i++) {
        if (inQ[i] && !inQ[(i - 1 + inQ.length) % inQ.length]) {
          startIdx = i;
          break;
        }
      }
      const padLoop: Pt2[] = [];
      if (startIdx >= 0) {
        for (let k = 0; k < outerContour.length; k++) {
          const idx = (startIdx + k) % outerContour.length;
          if (!inQ[idx]) break;
          padLoop.push(outerContour[idx]);
        }
      } else {
        padLoop.push(...qPts);
      }

      // Add the two side-seam endpoints (dStart, dEnd) and (cStart, cEnd) matching the side strips
      // Wait: the side strips meet the corner pad at:
      // seam 1: outer(-hs, -zLim) -> cStart(-innerHalf, -zLim)
      // seam 2: cEnd(-zLim, -innerHalf) -> outer(-zLim, -hs)
      // Notice our collar covers [dStart..cStart..cEnd..dEnd], leaving tiny corner triangles
      // (outerA, cStart, dStart) and (outerB, dEnd, cEnd) plus the padLoop!
      // Let's check which end of padLoop is outerEdgeA vs outerEdgeB:
      if (padLoop.length >= 2) {
        const first = padLoop[0];
        const last = padLoop[padLoop.length - 1];
        // Determine whether first is closer to dStart or dEnd
        const distFirstToDStart = Math.hypot(first.x - cd.dStart.x, first.z - cd.dStart.z);
        const distFirstToDEnd = Math.hypot(first.x - cd.dEnd.x, first.z - cd.dEnd.z);
        if (distFirstToDStart < distFirstToDEnd) {
          // first -> ... -> last runs from dStart side to dEnd side
          padLoop.push(cd.dEnd, cd.dStart);
          // Connect seam triangles between side strip endpoint outer and d/c
          addTriWithNormal(
            [first.x, yLevel, first.z],
            [cd.cStart.x, yLevel, cd.cStart.z],
            [cd.dStart.x, yLevel, cd.dStart.z],
            [0, normalY, 0]
          );
          addTriWithNormal(
            [last.x, yLevel, last.z],
            [cd.dEnd.x, yLevel, cd.dEnd.z],
            [cd.cEnd.x, yLevel, cd.cEnd.z],
            [0, normalY, 0]
          );
        } else {
          // first -> ... -> last runs from dEnd side to dStart side
          padLoop.push(cd.dStart, cd.dEnd);
          addTriWithNormal(
            [last.x, yLevel, last.z],
            [cd.cStart.x, yLevel, cd.cStart.z],
            [cd.dStart.x, yLevel, cd.dStart.z],
            [0, normalY, 0]
          );
          addTriWithNormal(
            [first.x, yLevel, first.z],
            [cd.dEnd.x, yLevel, cd.dEnd.z],
            [cd.cEnd.x, yLevel, cd.cEnd.z],
            [0, normalY, 0]
          );
        }
        triangulateCap(padLoop, [], yLevel, normalY);
      }
    }
  };

  const extrudeLoopWall = (
    loop: Pt2[],
    y0: number,
    y1: number,
    inwardHole: boolean
  ) => {
    const n = loop.length;
    for (let i = 0; i < n; i++) {
      const a = loop[i];
      const b = loop[(i + 1) % n];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const normal: [number, number, number] = inwardHole ? [dz, 0, -dx] : [-dz, 0, dx];
      const bA: [number, number, number] = [a.x, y0, a.z];
      const bB: [number, number, number] = [b.x, y0, b.z];
      const tB: [number, number, number] = [b.x, y1, b.z];
      const tA: [number, number, number] = [a.x, y1, a.z];
      addTriWithNormal(bA, bB, tB, normal);
      addTriWithNormal(bA, tB, tA, normal);
    }
  };

  // For 'diagonal' + hasConnector, insert exact straight-strip seam points (±hs, ±zLim) / (±zLim, ±hs)
  // onto outer contours so corner pads & side strips share exact vertices with perimeter walls.
  let effBaseContour = baseContour;
  let effTopContour = topContour;
  if (pattern === 'diagonal' && hasConnector) {
    const innerHalf = hs - rim;
    const octLimit = Math.max(innerHalf * 1.1, 2 * hs - cornerKeepout);
    const zLim = octLimit - innerHalf;
    const insertSeamPoints = (contour: Pt2[]): Pt2[] => {
      const out: Pt2[] = [];
      const targets: Pt2[] = [
        { x: -hs, z: -zLim },
        { x: -hs, z: zLim },
        { x: -zLim, z: hs },
        { x: zLim, z: hs },
        { x: hs, z: zLim },
        { x: hs, z: -zLim },
        { x: zLim, z: -hs },
        { x: -zLim, z: -hs },
      ];
      for (let i = 0; i < contour.length; i++) {
        const a = contour[i];
        const b = contour[(i + 1) % contour.length];
        out.push(a);
        const abLen = Math.hypot(b.x - a.x, b.z - a.z);
        if (abLen < 0.1) continue;
        // Find targets lying strictly on open segment (a, b)
        const onSeg: Array<{ p: Pt2; t: number }> = [];
        for (const tp of targets) {
          const t = ((tp.x - a.x) * (b.x - a.x) + (tp.z - a.z) * (b.z - a.z)) / (abLen * abLen);
          if (t > 1e-4 && t < 1 - 1e-4) {
            const px = a.x + t * (b.x - a.x);
            const pz = a.z + t * (b.z - a.z);
            if (Math.hypot(px - tp.x, pz - tp.z) < 0.01) {
              onSeg.push({ p: tp, t });
            }
          }
        }
        onSeg.sort((u, v) => u.t - v.t);
        for (const s of onSeg) out.push(s.p);
      }
      return out;
    };
    effBaseContour = insertSeamPoints(baseContour);
    effTopContour = insertSeamPoints(topContour);
  }

  const emitCapWithHoles = (outer: Pt2[], yLevel: number, normalY: 1 | -1) => {
    if (pattern === 'diagonal') {
      triangulateDiagonalCap(outer, yLevel, normalY);
    } else {
      triangulateCap(outer, holes, yLevel, normalY);
    }
  };

  if (backingMode === 'open') {
    emitCapWithHoles(effBaseContour, 0, -1);
    emitCapWithHoles(effTopContour, yTop, 1);

    if (hasConnector) {
      extrudeLoopWall(effBaseContour, 0, hSlot, false);
      for (const ceil of pocketCeilings) {
        triangulateCap(ceil, [], hSlot, -1);
      }
      extrudeLoopWall(effTopContour, hSlot, yTop, false);
    } else {
      extrudeLoopWall(effBaseContour, 0, yTop, false);
    }

    for (const h of holes) {
      extrudeLoopWall(h, 0, yTop, true);
    }
  } else {
    triangulateCap(effBaseContour, [], 0, -1);
    emitCapWithHoles(effTopContour, yTop, 1);

    if (hasConnector) {
      extrudeLoopWall(effBaseContour, 0, hSlot, false);
      for (const ceil of pocketCeilings) {
        triangulateCap(ceil, [], hSlot, -1);
      }
      extrudeLoopWall(effTopContour, hSlot, yTop, false);
    } else {
      extrudeLoopWall(effBaseContour, 0, yTop, false);
    }

    for (const h of holes) {
      triangulateCap(h, [], effBase, 1);
      extrudeLoopWall(h, effBase, yTop, true);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

function extrudeSimplePolygonXZ(rawPts: Pt2[], height: number): THREE.BufferGeometry {
  const pts = ensureCCWTopView(rawPts);
  const v2 = pts.map((p) => new THREE.Vector2(p.x, p.z));
  if (THREE.ShapeUtils.isClockWise(v2)) {
    v2.reverse();
  }
  const tris = THREE.ShapeUtils.triangulateShape(v2, []).map(
    (t) => [t[0], t[1], t[2]] as [number, number, number]
  );

  const triArea2 = (t: [number, number, number]) => {
    const p0 = v2[t[0]];
    const p1 = v2[t[1]];
    const p2 = v2[t[2]];
    return Math.abs((p1.x - p0.x) * (p2.y - p0.y) - (p2.x - p0.x) * (p1.y - p0.y));
  };
  for (let pass = 0; pass < 32; pass++) {
    const degenIdx = tris.findIndex((t) => triArea2(t) < 1e-6);
    if (degenIdx < 0) break;
    const [i0, i1, i2] = tris[degenIdx];
    tris.splice(degenIdx, 1);
    const d01 = v2[i0].distanceTo(v2[i1]);
    const d12 = v2[i1].distanceTo(v2[i2]);
    const d20 = v2[i2].distanceTo(v2[i0]);
    let endA = i0;
    let mid = i1;
    let endB = i2;
    if (d01 >= d12 && d01 >= d20) {
      endA = i0;
      endB = i1;
      mid = i2;
    } else if (d12 >= d01 && d12 >= d20) {
      endA = i1;
      endB = i2;
      mid = i0;
    }
    if (mid === endA || mid === endB) continue;
    for (let ti = tris.length - 1; ti >= 0; ti--) {
      const t = tris[ti];
      const idxA = t.indexOf(endA);
      const idxB = t.indexOf(endB);
      if (idxA !== -1 && idxB !== -1) {
        const opp = t[3 - idxA - idxB];
        if (opp !== mid) {
          tris.splice(ti, 1, [endA, mid, opp], [mid, endB, opp]);
        }
      }
    }
  }

  const positions: number[] = [];

  const pushTri = (
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    dir: [number, number, number]
  ) => {
    const ax = p2[0] - p1[0];
    const ay = p2[1] - p1[1];
    const az = p2[2] - p1[2];
    const bx = p3[0] - p1[0];
    const by = p3[1] - p1[1];
    const bz = p3[2] - p1[2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    if (nx * nx + ny * ny + nz * nz < 1e-12) return;
    if (nx * dir[0] + ny * dir[1] + nz * dir[2] < 0) {
      positions.push(...p1, ...p3, ...p2);
    } else {
      positions.push(...p1, ...p2, ...p3);
    }
  };

  for (const [a, b, c] of tris) {
    if (triArea2([a, b, c]) < 1e-8) continue;
    const pa = v2[a];
    const pb = v2[b];
    const pc = v2[c];
    pushTri([pa.x, 0, pa.y], [pb.x, 0, pb.y], [pc.x, 0, pc.y], [0, -1, 0]);
    pushTri([pa.x, height, pa.y], [pb.x, height, pb.y], [pc.x, height, pc.y], [0, 1, 0]);
  }

  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const nrm: [number, number, number] = [-dz, 0, dx];
    pushTri([a.x, 0, a.z], [b.x, 0, b.z], [b.x, height, b.z], nrm);
    pushTri([a.x, 0, a.z], [b.x, height, b.z], [a.x, height, a.z], nrm);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds the 4-Way Interior Corner Cross (+) Connector locking 4 adjacent tile corners.
 */
export function createLatticeCrossConnectorGeometry(
  gap: number = 0.4,
  armLen: number = 11,
  armWidth: number = 4.4,
  connectorHeight: number = 6,
  tolerance: number = 0.15,
  tileSize: number = 140
): THREE.BufferGeometry {
  const { L_tile, L_neck_tile, wN_tile, wH_tile } = resolveLatticePocketDims(
    tileSize,
    armLen,
    armWidth
  );
  const hg = Math.max(0, gap) * 0.5;
  const wN = Math.max(0.5, hg + wN_tile - tolerance);
  const wH = Math.max(wN + 0.3, hg + wH_tile - tolerance);
  const step = Math.max(wN + 0.4, hg + L_neck_tile + tolerance);
  const L = Math.max(step + 0.4, hg + L_tile - tolerance);
  const h = Math.max(1.5, connectorHeight - Math.max(0.35, tolerance));

  const armDirs = [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2];
  const pts: Pt2[] = [];

  for (const ang of armDirs) {
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const rot = (x: number, y: number): Pt2 => ({
      x: x * cos - y * sin,
      z: x * sin + y * cos,
    });
    pts.push(
      rot(wN, -wN),
      rot(step, -wN),
      rot(step, -wH),
      rot(L, -wH),
      rot(L, wH),
      rot(step, wH),
      rot(step, wN)
    );
  }

  return extrudeSimplePolygonXZ(pts, h);
}

/**
 * Builds the 2-Way Exterior Boundary (T-Bridge) Connector locking 2 adjacent perimeter tiles
 * with a razor-flush outer face (z_local = +hg -> z_world = boundary edge, extending inward into both tiles).
 */
export function createLatticeEdgeConnectorGeometry(
  gap: number = 0.4,
  armLen: number = 11,
  armWidth: number = 4.4,
  connectorHeight: number = 6,
  tolerance: number = 0.15,
  tileSize: number = 140
): THREE.BufferGeometry {
  const { L_tile, L_neck_tile, wN_tile, wH_tile } = resolveLatticePocketDims(
    tileSize,
    armLen,
    armWidth
  );
  const hg = Math.max(0, gap) * 0.5;
  const wN = Math.max(0.5, hg + wN_tile - tolerance);
  const wH = Math.max(wN + 0.3, hg + wH_tile - tolerance);
  const step = Math.max(wN + 0.4, hg + L_neck_tile + tolerance);
  const L = Math.max(step + 0.4, hg + L_tile - tolerance);
  const h = Math.max(1.5, connectorHeight - Math.max(0.35, tolerance));

  // T-bridge sits flush along local outer edge line z_local = +hg and extends into +Z interior
  // Note: wN, wH, step, L already include +hg from seam/wall center! Do NOT add zEdge again.
  const zEdge = hg;
  const poly: Pt2[] = [
    { x: -L, z: zEdge },
    { x: L, z: zEdge },
    { x: L, z: wH },
    { x: step, z: wH },
    { x: step, z: wN },
    { x: wN, z: wN },
    { x: wN, z: step },
    { x: wH, z: step },
    { x: wH, z: L },
    { x: -wH, z: L },
    { x: -wH, z: step },
    { x: -wN, z: step },
    { x: -wN, z: wN },
    { x: -step, z: wN },
    { x: -step, z: wH },
    { x: -L, z: wH },
  ];

  return extrudeSimplePolygonXZ(poly, h);
}

export function getLatticeGridPlacement(
  cols: number,
  rows: number,
  tileSize: number,
  gap: number
) {
  const step = tileSize + gap;
  const totalW = cols * tileSize + (cols - 1) * gap;
  const totalD = rows * tileSize + (rows - 1) * gap;

  const getTileCenter = (col: number, row: number) => ({
    x: -totalW / 2 + tileSize / 2 + col * step,
    z: -totalD / 2 + tileSize / 2 + row * step,
  });

  // Interior 4-way corner joints: (cols - 1) * (rows - 1)
  const interiorJoints: Array<{ x: number; z: number; id: string }> = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      interiorJoints.push({
        id: `cross-${c}-${r}`,
        x: -totalW / 2 + (c + 1) * step - gap / 2,
        z: -totalD / 2 + (r + 1) * step - gap / 2,
      });
    }
  }

  // Exterior 2-way perimeter edge joints (rotY orients T-bridge inward from outer edge)
  const edgeJoints: Array<{ x: number; z: number; rotY: number; id: string }> = [];
  for (let c = 0; c < cols - 1; c++) {
    const jx = -totalW / 2 + (c + 1) * step - gap / 2;
    // Top (North) outer edge (z = -totalD / 2): inward is +Z (rotY = 0)
    edgeJoints.push({ id: `edge-n-${c}`, x: jx, z: -totalD / 2 - gap / 2, rotY: 0 });
    // Bottom (South) outer edge (z = +totalD / 2): inward is -Z (rotY = Math.PI)
    edgeJoints.push({ id: `edge-s-${c}`, x: jx, z: totalD / 2 + gap / 2, rotY: Math.PI });
  }
  for (let r = 0; r < rows - 1; r++) {
    const jz = -totalD / 2 + (r + 1) * step - gap / 2;
    // Left (West) outer edge (x = -totalW / 2): inward is +X (rotY = Math.PI / 2)
    edgeJoints.push({
      id: `edge-w-${r}`,
      x: -totalW / 2 - gap / 2,
      z: jz,
      rotY: Math.PI / 2,
    });
    // Right (East) outer edge (x = +totalW / 2): inward is -X (rotY = -Math.PI / 2)
    edgeJoints.push({
      id: `edge-e-${r}`,
      x: totalW / 2 + gap / 2,
      z: jz,
      rotY: -Math.PI / 2,
    });
  }

  return { totalW, totalD, getTileCenter, interiorJoints, edgeJoints };
}

export const latticeGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getLatticeParams(config);
    const { totalW, totalD, getTileCenter, interiorJoints, edgeJoints } = getLatticeGridPlacement(
      p.cols,
      p.rows,
      p.tileSize,
      p.gap
    );

    const splitY = Math.max(
      1.5,
      p.backingMode === 'solid'
        ? p.baseThickness - 0.6
        : p.hasConnector
        ? Math.min(p.finHeight - 1.8, p.hSlot + 0.75)
        : Math.min(p.finHeight - 1.8, 4.0)
    );

    // Cache one BufferGeometry (or split pair) per unique motif pattern
    const patternCache = new Map<LatticePatternType, THREE.BufferGeometry>();
    const splitCache = new Map<
      LatticePatternType,
      { lower: THREE.BufferGeometry; upper: THREE.BufferGeometry }
    >();
    const getTileGeom = (pattern: LatticePatternType) => {
      let cached = patternCache.get(pattern);
      if (!cached) {
        cached = createLatticeTileGeometry(
          pattern,
          p.tileSize,
          p.finCount,
          p.finThickness,
          p.finHeight,
          p.backingMode,
          p.baseThickness,
          p.hasConnector,
          p.armLen,
          p.armWidth,
          p.hSlot
        );
        patternCache.set(pattern, cached);
      }
      return cached;
    };
    const getSplitGeom = (pattern: LatticePatternType) => {
      let pair = splitCache.get(pattern);
      if (!pair) {
        const res = splitWatertightGeometryAtY(getTileGeom(pattern), splitY);
        pair = { lower: res.lower, upper: res.upper };
        splitCache.set(pattern, pair);
      }
      return pair;
    };

    const meshes: PreviewMeshSpec[] = [];
    cells.forEach((cell) => {
      if (cell.col >= p.cols || cell.row >= p.rows) return;
      const pattern = cell.patternType ?? 'arc';
      const dir = ((cell.angleDirection ?? 0) % 4 + 4) % 4;
      const rotY = (-dir * Math.PI) / 2;
      const center = getTileCenter(cell.col, cell.row);
      const reliefColor = cell.color || config.activeColor || '#e2e8f0';
      const commonUserData = {
        cellId: cell.id,
        col: cell.col,
        row: cell.row,
        height: Number(p.totalHeight.toFixed(1)),
        tierIndex: dir,
        angleDirection: dir,
        patternType: pattern,
      };

      if (p.splitMode === 'elevation') {
        const pair = getSplitGeom(pattern);
        meshes.push({
          id: `${cell.id}-base`,
          geometry: pair.lower.clone(),
          material: {
            kind: 'color',
            color: p.baseColor,
            metalness: 0.1,
            roughness: 0.55,
          },
          position: [center.x, 0, center.z],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'fixed',
          userData: commonUserData,
        });
        meshes.push({
          id: cell.id,
          geometry: pair.upper.clone(),
          material: {
            kind: 'color',
            color: reliefColor,
            metalness: 0.08,
            roughness: 0.62,
          },
          position: [center.x, config.explodedLift ?? 0, center.z],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'vertical',
          baseY: 0,
          userData: commonUserData,
        });
      } else {
        meshes.push({
          id: cell.id,
          geometry: getTileGeom(pattern).clone(),
          material: {
            kind: 'color',
            color: reliefColor,
            metalness: 0.08,
            roughness: 0.62,
          },
          position: [center.x, 0, center.z],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'fixed',
          userData: commonUserData,
        });
      }
    });

    patternCache.forEach((g) => g.dispose());
    splitCache.forEach((pair) => {
      pair.lower.dispose();
      pair.upper.dispose();
    });

    if (p.hasConnector) {
      const isDebug = Boolean(config.showConnectorDebug);
      const liftY = -(config.explodedLift ?? 0) * 0.6;

      if (isDebug) {
        const pocketDebugGeom = createLatticePocketsDebugGeometry(
          p.tileSize,
          p.armLen,
          p.armWidth,
          p.hSlot
        );
        cells.forEach((cell) => {
          if (cell.col >= p.cols || cell.row >= p.rows) return;
          const dir = ((cell.angleDirection ?? 0) % 4 + 4) % 4;
          const rotY = (-dir * Math.PI) / 2;
          const center = getTileCenter(cell.col, cell.row);
          meshes.push({
            id: `lattice-debug-f-${cell.id}`,
            geometry: pocketDebugGeom.clone(),
            material: { kind: 'debug-female' },
            position: [center.x, 0, center.z],
            rotation: [0, rotY, 0],
            castShadow: false,
            receiveShadow: false,
            explodedBehavior: 'fixed',
          });
        });
        pocketDebugGeom.dispose();
      }

      if (interiorJoints.length > 0) {
        const crossGeom = createLatticeCrossConnectorGeometry(
          p.gap,
          p.armLen,
          p.armWidth,
          p.hSlot,
          p.cTol,
          p.tileSize
        );
        interiorJoints.forEach((j) => {
          meshes.push({
            id: j.id,
            geometry: crossGeom.clone(),
            material: isDebug
              ? { kind: 'debug-male' }
              : {
                  kind: 'color',
                  color: '#38bdf8',
                  metalness: 0.25,
                  roughness: 0.35,
                },
            position: [j.x, liftY, j.z],
            rotation: [0, 0, 0],
            castShadow: !isDebug,
            receiveShadow: false,
            explodedBehavior: 'fixed',
            baseY: 0,
          });
        });
        crossGeom.dispose();
      }

      if (edgeJoints.length > 0) {
        const edgeGeom = createLatticeEdgeConnectorGeometry(
          p.gap,
          p.armLen,
          p.armWidth,
          p.hSlot,
          p.cTol,
          p.tileSize
        );
        edgeJoints.forEach((j) => {
          meshes.push({
            id: j.id,
            geometry: edgeGeom.clone(),
            material: isDebug
              ? { kind: 'debug-male' }
              : {
                  kind: 'color',
                  color: '#f59e0b',
                  metalness: 0.25,
                  roughness: 0.35,
                },
            position: [j.x, liftY, j.z],
            rotation: [0, j.rotY, 0],
            castShadow: !isDebug,
            receiveShadow: false,
            explodedBehavior: 'fixed',
            baseY: 0,
          });
        });
        edgeGeom.dispose();
      }
    }

    return {
      meshes,
      boundsWidth: totalW,
      boundsDepth: totalD,
    };
  },

  buildExportParts(
    config: GridConfig,
    cells: CellData[],
    target: ExportTargetKind
  ): SystemExportBundle {
    const p = getLatticeParams(config);
    const { totalW, getTileCenter, interiorJoints, edgeJoints } = getLatticeGridPlacement(
      p.cols,
      p.rows,
      p.tileSize,
      p.gap
    );
    const parts: ExportPartSpec[] = [];

    if (target === 'key-stl') {
      // Export Standalone Connector Kit: 1× 4-Way Cross (+) + 1× 2-Way Boundary (T)
      parts.push({
        name: 'Lattice_4Way_Interior_Cross_Clip',
        geometry: createLatticeCrossConnectorGeometry(
          p.gap,
          p.armLen,
          p.armWidth,
          p.hSlot,
          p.cTol,
          p.tileSize
        ),
        position: [-20, 0, 0],
        hexColor: '#38bdf8',
      });
      parts.push({
        name: 'Lattice_2Way_Exterior_Boundary_Clip',
        geometry: createLatticeEdgeConnectorGeometry(
          p.gap,
          p.armLen,
          p.armWidth,
          p.hSlot,
          p.cTol,
          p.tileSize
        ),
        position: [20, 0, 0],
        hexColor: '#f59e0b',
      });
      return {
        parts,
        filename: `norholm_lattice_connector_kit_tol_${p.cTol.toFixed(2)}mm.stl`,
      };
    }

    const splitY = Math.max(
      1.5,
      p.backingMode === 'solid'
        ? p.baseThickness - 0.6
        : p.hasConnector
        ? Math.min(p.finHeight - 1.8, p.hSlot + 0.75)
        : Math.min(p.finHeight - 1.8, 4.0)
    );

    if (target === 'blocks-stl') {
      const masterGeom = createLatticeTileGeometry(
        p.activePattern,
        p.tileSize,
        p.finCount,
        p.finThickness,
        p.finHeight,
        p.backingMode,
        p.baseThickness,
        p.hasConnector,
        p.armLen,
        p.armWidth,
        p.hSlot
      );
      if (p.splitMode === 'elevation') {
        const { lower, upper } = splitWatertightGeometryAtY(masterGeom, splitY);
        masterGeom.dispose();
        lower.dispose();
        parts.push({
          name: `Lattice_Master_Relief_${p.activePattern}_${p.backingMode}_${p.tileSize}mm`,
          geometry: upper,
          hexColor: cells[0]?.color || config.activeColor || '#e2e8f0',
        });
      } else {
        parts.push({
          name: `Lattice_Master_${p.activePattern}_${p.backingMode}_${p.tileSize}mm`,
          geometry: masterGeom,
          hexColor: cells[0]?.color || config.activeColor || '#e2e8f0',
        });
      }
      return {
        parts,
        filename: `norholm_lattice_master_${p.activePattern}_${p.tileSize}mm.stl`,
      };
    }

    const patternCache = new Map<LatticePatternType, THREE.BufferGeometry>();
    const splitCache = new Map<
      LatticePatternType,
      { lower: THREE.BufferGeometry; upper: THREE.BufferGeometry }
    >();
    const getBaseGeom = (pattern: LatticePatternType) => {
      let cached = patternCache.get(pattern);
      if (!cached) {
        cached = createLatticeTileGeometry(
          pattern,
          p.tileSize,
          p.finCount,
          p.finThickness,
          p.finHeight,
          p.backingMode,
          p.baseThickness,
          p.hasConnector,
          p.armLen,
          p.armWidth,
          p.hSlot
        );
        patternCache.set(pattern, cached);
      }
      return cached;
    };
    const getSplitGeom = (pattern: LatticePatternType) => {
      let pair = splitCache.get(pattern);
      if (!pair) {
        const res = splitWatertightGeometryAtY(getBaseGeom(pattern), splitY);
        pair = { lower: res.lower, upper: res.upper };
        splitCache.set(pattern, pair);
      }
      return pair;
    };

    cells.forEach((cell) => {
      if (cell.col >= p.cols || cell.row >= p.rows) return;
      const pattern = cell.patternType ?? 'arc';
      const dir = ((cell.angleDirection ?? 0) % 4 + 4) % 4;
      const rotY = (-dir * Math.PI) / 2;
      const center = getTileCenter(cell.col, cell.row);
      const reliefColor = cell.color || config.activeColor || '#e2e8f0';

      if (p.splitMode === 'elevation') {
        const pair = getSplitGeom(pattern);
        if (target === 'base-stl' || target === '3mf' || target === 'all-stl') {
          const basePart = pair.lower.clone();
          basePart.rotateY(rotY);
          basePart.translate(center.x, 0, center.z);
          parts.push({
            name: `Lattice_Base_${cell.col}_${cell.row}_${pattern}_${dir * 90}deg`,
            geometry: basePart,
            hexColor: p.baseColor,
          });
        }
        if (target === '3mf' || target === 'all-stl') {
          const reliefPart = pair.upper.clone();
          reliefPart.rotateY(rotY);
          reliefPart.translate(center.x, 0, center.z);
          parts.push({
            name: `Lattice_Relief_${cell.col}_${cell.row}_${pattern}_${dir * 90}deg`,
            geometry: reliefPart,
            hexColor: reliefColor,
          });
        }
      } else {
        const tileGeom = getBaseGeom(pattern).clone();
        tileGeom.rotateY(rotY);
        tileGeom.translate(center.x, 0, center.z);

        parts.push({
          name: `Lattice_${cell.col}_${cell.row}_${pattern}_${dir * 90}deg`,
          geometry: tileGeom,
          hexColor: reliefColor,
        });
      }
    });
    patternCache.forEach((g) => g.dispose());
    splitCache.forEach((pair) => {
      pair.lower.dispose();
      pair.upper.dispose();
    });

    if (p.hasConnector && (target === '3mf' || target === 'all-stl')) {
      if (interiorJoints.length > 0) {
        const crossGeom = createLatticeCrossConnectorGeometry(
          p.gap,
          p.armLen,
          p.armWidth,
          p.hSlot,
          p.cTol,
          p.tileSize
        );
        interiorJoints.forEach((j, idx) => {
          const g = crossGeom.clone();
          g.translate(j.x, 0, j.z);
          parts.push({
            name: `Connector_4Way_Cross_${idx + 1}`,
            geometry: g,
            hexColor: '#38bdf8',
          });
        });
        crossGeom.dispose();
      }

      if (edgeJoints.length > 0) {
        const edgeGeom = createLatticeEdgeConnectorGeometry(
          p.gap,
          p.armLen,
          p.armWidth,
          p.hSlot,
          p.cTol,
          p.tileSize
        );
        edgeJoints.forEach((j, idx) => {
          const g = edgeGeom.clone();
          g.rotateY(j.rotY);
          g.translate(j.x, 0, j.z);
          parts.push({
            name: `Connector_2Way_Edge_${idx + 1}`,
            geometry: g,
            hexColor: '#f59e0b',
          });
        });
        edgeGeom.dispose();
      }

      // If single 1x1 tile, include sample connector kit outside the tile bounds
      if (interiorJoints.length === 0 && edgeJoints.length === 0) {
        parts.push({
          name: 'Connector_4Way_Cross_Sample',
          geometry: createLatticeCrossConnectorGeometry(
            p.gap,
            p.armLen,
            p.armWidth,
            p.hSlot,
            p.cTol,
            p.tileSize
          ),
          position: [totalW / 2 + 24, 0, -16],
          hexColor: '#38bdf8',
        });
        parts.push({
          name: 'Connector_2Way_Edge_Sample',
          geometry: createLatticeEdgeConnectorGeometry(
            p.gap,
            p.armLen,
            p.armWidth,
            p.hSlot,
            p.cTol,
            p.tileSize
          ),
          position: [totalW / 2 + 24, 0, 16],
          hexColor: '#f59e0b',
        });
      }
    }

    return {
      parts,
      filename:
        target === '3mf'
          ? `norholm_lattice_${p.cols}x${p.rows}_${p.backingMode}.3mf`
          : target === 'base-stl'
          ? `norholm_lattice_tiles_${p.cols}x${p.rows}_${p.backingMode}.stl`
          : `norholm_lattice_assembly_${p.cols}x${p.rows}_${p.backingMode}.stl`,
    };
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getLatticeParams(config);
    const totalTiles = p.cols * p.rows;
    const crossCount = Math.max(0, (p.cols - 1) * (p.rows - 1));
    const edgeCount = 2 * Math.max(0, p.cols - 1) + 2 * Math.max(0, p.rows - 1);

    const items: TelemetryChip[] = [
      { label: 'Grid Matrix', value: `${p.cols}×${p.rows} (${totalTiles} Tiles)` },
      { label: 'Tile Size', value: `${p.tileSize}×${p.tileSize}mm`, accent: 'cyan' },
      {
        label: 'Backing',
        value: p.backingMode === 'open' ? 'Hollow Grille' : `Solid (${p.baseThickness}mm)`,
        accent: 'amber',
      },
      { label: 'Fins / Depth', value: `${p.finCount}/edge · ${p.totalHeight.toFixed(0)}mm` },
      {
        label: 'Joinery',
        value: p.hasConnector ? `${crossCount}× (+) · ${edgeCount}× (T)` : 'Smooth (Standard)',
        accent: p.hasConnector ? 'emerald' : 'default',
      },
    ];

    if (p.hasConnector) {
      items.push({
        label: 'Clip Tol',
        value: `±${p.cTol.toFixed(2)}mm`,
        accent: 'emerald',
      });
    }

    items.push({
      label: 'AMS',
      value: p.splitMode === 'elevation' ? '2-Tone Split' : 'Unified',
      accent: p.splitMode === 'elevation' ? 'amber' : 'default',
    });

    return {
      items,
      dimensionsSummary: `${p.cols}×${p.rows} · ${p.tileSize}mm (${p.backingMode})`,
      heightsSummary: `${p.finCount} fins · ${p.totalHeight.toFixed(0)}mm`,
      presetsSummary: '6 Wall Compositions',
      heightsSectionTitle: 'Fin Relief & Tile Pattern',
      presetsSectionTitle: 'Wall Pattern Presets',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: p.hasConnector || p.splitMode === 'elevation',
      supportsColorPalette: true,
      customExportLabels: {
        baseTitle: p.splitMode === 'elevation' ? 'Base Slabs Only (STL)' : 'All Wall Tiles (STL)',
        baseSubtitle:
          p.splitMode === 'elevation'
            ? `${totalTiles}× bottom base layers (${p.baseColor})`
            : `${totalTiles}× positioned ${p.backingMode}-frame lattice tiles`,
        blocksTitle:
          p.splitMode === 'elevation' ? 'Master Relief Layer (STL)' : 'Master Single Tile (STL)',
        blocksSubtitle:
          p.splitMode === 'elevation'
            ? `1× upper fin relief cap (${p.activePattern})`
            : `1× ${p.activePattern} motif (${p.tileSize}mm) printable tile`,
        allTitle: 'Complete Wall Assembly (STL)',
        allSubtitle: p.hasConnector
          ? `Tiles + ${crossCount}× 4-way (+) & ${edgeCount}× 2-way (T) clips`
          : `Combined watertight ${p.cols}×${p.rows} lattice tiles`,
      },
    };
  },
};
