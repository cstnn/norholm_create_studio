import * as THREE from 'three';
import {
  ELEVATION_BAND_PALETTES,
  type DimensionsConfig,
  type ElevationGrid,
  type LayerStyleConfig,
  type Point2D,
} from '../types/map';
import { sampleElevationMeters } from './elevation';
import { bufferPolylineToPolygon, signedArea } from './geo';
import {
  cleanLoopPoints,
  clipPolygonToConvex,
  clipPolylineToConvex,
  type ConvexClipContext,
} from './shapes';

export interface TerrainBandMesh {
  bandIndex: number;
  name: string;
  colorHex: string;
  geometry: THREE.BufferGeometry;
}

export interface TerrainSampler {
  hasTerrain: boolean;
  peakTerrainMm: number;
  stepHeightMm: number;
  sampleRawMmAtPhysical: (xMm: number, zMm: number) => number;
  sampleSurfaceMmAtPhysical: (xMm: number, zMm: number) => number;
}

function snapLayerMm(mm: number, enabled: boolean, minMm = 0.2): number {
  if (!enabled) return mm;
  return Math.max(minMm, Math.round(mm / 0.2) * 0.2);
}

function softCapTerrainMm(rawMm: number): number {
  if (rawMm <= 44) return rawMm;
  const excess = rawMm - 44;
  return 44 + 20 * (1 - Math.exp(-excess / 28));
}

export function createTerrainSampler(
  elevationGrid: ElevationGrid | undefined,
  scaleMmPerM: number,
  dims: DimensionsConfig,
): TerrainSampler {
  const active = dims.terrainMode !== 'flat' && Boolean(elevationGrid);
  if (!active || !elevationGrid) {
    return {
      hasTerrain: false,
      peakTerrainMm: 0,
      stepHeightMm: 0,
      sampleRawMmAtPhysical: () => 0,
      sampleSurfaceMmAtPhysical: () => 0,
    };
  }

  let peakRawMm = 0;
  for (let i = 0; i < elevationGrid.valuesMeters.length; i++) {
    const mm = softCapTerrainMm(
      elevationGrid.valuesMeters[i] * scaleMmPerM * dims.terrainExaggeration,
    );
    if (mm > peakRawMm) peakRawMm = mm;
  }

  const stepCount = Math.max(4, Math.min(14, Math.round(dims.terrainStepCount)));
  const rawStep = peakRawMm > 0.2 ? peakRawMm / stepCount : 0.4;
  const stepHeightMm =
    dims.terrainMode === 'stepped'
      ? snapLayerMm(Math.max(0.4, rawStep), dims.layerSnapEnabled, 0.4)
      : 0;
  const quantizedPeak =
    dims.terrainMode === 'stepped' ? stepCount * stepHeightMm : peakRawMm;

  const sampleRawMmAtPhysical = (xMm: number, zMm: number): number => {
    // Three.js +X = East (+xM), Three.js -Z = North (+yM)
    const xMeters = xMm / Math.max(scaleMmPerM, 1e-6);
    const yMeters = -zMm / Math.max(scaleMmPerM, 1e-6);
    const relM = sampleElevationMeters(elevationGrid, xMeters, yMeters);
    return softCapTerrainMm(relM * scaleMmPerM * dims.terrainExaggeration);
  };

  const sampleSurfaceMmAtPhysical = (xMm: number, zMm: number): number => {
    const raw = sampleRawMmAtPhysical(xMm, zMm);
    if (dims.terrainMode === 'smooth') return raw;
    const stepIdx = Math.min(stepCount, Math.floor((raw + 1e-5) / Math.max(0.2, stepHeightMm)));
    return stepIdx * stepHeightMm;
  };

  return {
    hasTerrain: true,
    peakTerrainMm: quantizedPeak,
    stepHeightMm,
    sampleRawMmAtPhysical,
    sampleSurfaceMmAtPhysical,
  };
}

function makeShapeFromRing(outerCCW: Point2D[], holesCW?: Point2D[][]): THREE.Shape | null {
  if (outerCCW.length < 3) return null;
  const shape = new THREE.Shape();
  shape.moveTo(outerCCW[0][0], outerCCW[0][1]);
  for (let i = 1; i < outerCCW.length; i++) {
    shape.lineTo(outerCCW[i][0], outerCCW[i][1]);
  }
  shape.closePath();

  if (holesCW) {
    for (const h of holesCW) {
      if (h.length < 3) continue;
      const path = new THREE.Path();
      path.moveTo(h[0][0], h[0][1]);
      for (let i = 1; i < h.length; i++) {
        path.lineTo(h[i][0], h[i][1]);
      }
      path.closePath();
      shape.holes.push(path);
    }
  }
  return shape;
}

function ensureCCWRing(pts: Point2D[]): Point2D[] {
  return signedArea(pts) < 0 ? [...pts].reverse() : pts;
}

function ensureCWRing(pts: Point2D[]): Point2D[] {
  return signedArea(pts) > 0 ? [...pts].reverse() : pts;
}

export function buildShapedFlatBaseplate(
  boundaryCCW: Point2D[],
  mapBaseY: number,
  baseThicknessMm: number,
): THREE.BufferGeometry | null {
  const shape = makeShapeFromRing(ensureCCWRing(boundaryCCW));
  if (!shape) return null;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: baseThicknessMm,
    bevelEnabled: false,
    curveSegments: 1,
  });
  // Map shape (x, y) -> (x, +y_extrude, -y) so +y_shape is -Z (North)
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, mapBaseY, 0);
  return geo;
}

interface Tri2D {
  ax: number;
  az: number;
  ah: number;
  bx: number;
  bz: number;
  bh: number;
  cx: number;
  cz: number;
  ch: number;
}

/**
 * Clips a 2D triangle (with scalar height h) against h >= thresh, returning 0, 1, or 2 triangles.
 */
function clipTriByHeight(tri: Tri2D, thresh: number): Tri2D[] {
  const pts = [
    { x: tri.ax, z: tri.az, h: tri.ah },
    { x: tri.bx, z: tri.bz, h: tri.bh },
    { x: tri.cx, z: tri.cz, h: tri.ch },
  ];
  const inside = pts.map((p) => p.h >= thresh - 1e-6);
  const count = (inside[0] ? 1 : 0) + (inside[1] ? 1 : 0) + (inside[2] ? 1 : 0);
  if (count === 0) return [];
  if (count === 3) return [tri];

  const poly: Array<{ x: number; z: number; h: number }> = [];
  for (let i = 0; i < 3; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % 3];
    const aIn = inside[i];
    const bIn = inside[(i + 1) % 3];
    if (aIn) poly.push(a);
    if (aIn !== bIn) {
      const denom = b.h - a.h;
      const t = Math.abs(denom) > 1e-8 ? Math.max(0, Math.min(1, (thresh - a.h) / denom)) : 0;
      poly.push({
        x: a.x + t * (b.x - a.x),
        z: a.z + t * (b.z - a.z),
        h: thresh,
      });
    }
  }

  if (poly.length < 3) return [];
  const out: Tri2D[] = [];
  for (let i = 1; i + 1 < poly.length; i++) {
    const p0 = poly[0];
    const p1 = poly[i];
    const p2 = poly[i + 1];
    out.push({
      ax: p0.x,
      az: p0.z,
      ah: p0.h,
      bx: p1.x,
      bz: p1.z,
      bh: p1.h,
      cx: p2.x,
      cz: p2.z,
      ch: p2.h,
    });
  }
  return out;
}

/**
 * Converts a 2D triangulation (in XZ plane, CCW when viewed from +Y) into a watertight
 * closed 2-manifold 3D BufferGeometry between yBot and yTop(x, z, h).
 */
function buildClosedSlabFromTris2D(
  tris: Tri2D[],
  yBot: number,
  topHeightFromH: (h: number) => number,
): THREE.BufferGeometry | null {
  if (tris.length === 0) return null;

  const positions: number[] = [];
  const pushTri = (
    x1: number, y1: number, z1: number,
    x2: number, y2: number, z2: number,
    x3: number, y3: number, z3: number,
  ) => {
    positions.push(x1, y1, z1, x2, y2, z2, x3, y3, z3);
  };

  // Track directed half-edges in 2D (quantized) to find boundary edges for vertical skirt walls
  const qKey = (x: number, z: number) => `${Math.round(x * 10000)},${Math.round(z * 10000)}`;
  const edgeMap = new Map<
    string,
    { ax: number; az: number; ah: number; bx: number; bz: number; bh: number; count: number }
  >();

  const registerEdge = (
    ax: number, az: number, ah: number,
    bx: number, bz: number, bh: number,
  ) => {
    const ka = qKey(ax, az);
    const kb = qKey(bx, bz);
    if (ka === kb) return;
    const revKey = `${kb}->${ka}`;
    const existingRev = edgeMap.get(revKey);
    if (existingRev && existingRev.count > 0) {
      existingRev.count--;
      if (existingRev.count === 0) edgeMap.delete(revKey);
      return;
    }
    const fwdKey = `${ka}->${kb}`;
    const existingFwd = edgeMap.get(fwdKey);
    if (existingFwd) {
      existingFwd.count++;
    } else {
      edgeMap.set(fwdKey, { ax, az, ah, bx, bz, bh, count: 1 });
    }
  };

  for (const t of tris) {
    // Ensure triangle in XZ has upward (+Y) winding: (b - a) x (c - a) has negative Y?
    // Wait: in Three.js Y-up, cross((bx-ax, 0, bz-az), (cx-ax, 0, cz-az)).y = (bz-az)*(cx-ax) - (bx-ax)*(cz-az)
    const crossY = (t.bz - t.az) * (t.cx - t.ax) - (t.bx - t.ax) * (t.cz - t.az);
    if (Math.abs(crossY) < 1e-8) continue;

    let ax = t.ax, az = t.az, ah = t.ah;
    let bx = t.bx, bz = t.bz, bh = t.bh;
    let cx = t.cx, cz = t.cz, ch = t.ch;
    if (crossY < 0) {
      // Swap B and C so normal points +Y
      [bx, cx] = [cx, bx];
      [bz, cz] = [cz, bz];
      [bh, ch] = [ch, bh];
    }

    const yaTop = Math.max(yBot + 0.02, topHeightFromH(ah));
    const ybTop = Math.max(yBot + 0.02, topHeightFromH(bh));
    const ycTop = Math.max(yBot + 0.02, topHeightFromH(ch));

    // Top surface (+Y normal)
    pushTri(ax, yaTop, az, bx, ybTop, bz, cx, ycTop, cz);
    // Bottom surface (-Y normal)
    pushTri(ax, yBot, az, cx, yBot, cz, bx, yBot, bz);

    registerEdge(ax, az, ah, bx, bz, bh);
    registerEdge(bx, bz, bh, cx, cz, ch);
    registerEdge(cx, cz, ch, ax, az, ah);
  }

  // Build watertight vertical skirt walls for all remaining boundary edges
  for (const edge of edgeMap.values()) {
    if (edge.count <= 0) continue;
    const yaTop = Math.max(yBot + 0.02, topHeightFromH(edge.ah));
    const ybTop = Math.max(yBot + 0.02, topHeightFromH(edge.bh));
    // For CCW triangle viewed from +Y, boundary edge a -> b has outward normal (a->b) x +Y:
    // outward tri: (aTop, aBot, bBot) and (aTop, bBot, bTop)
    pushTri(edge.ax, yaTop, edge.az, edge.ax, yBot, edge.az, edge.bx, yBot, edge.bz);
    pushTri(edge.ax, yaTop, edge.az, edge.bx, yBot, edge.bz, edge.bx, ybTop, edge.bz);
  }

  if (positions.length < 9) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates the base grid of 2D triangles clipped cleanly to the target convex map shape.
 * Coordinates are in physical XZ mm (where y_shape = -z_mm).
 */
function buildClippedShapeTriangles(
  boundaryCtxShapeXY: ConvexClipContext,
  physicalW: number,
  physicalH: number,
  sampleRawMm: (xMm: number, zMm: number) => number,
  gridRes = 64,
): Tri2D[] {
  const hw = physicalW * 0.5;
  const hh = physicalH * 0.5;
  const dx = physicalW / gridRes;
  const dy = physicalH / gridRes;

  const hGrid = new Float32Array((gridRes + 1) * (gridRes + 1));
  for (let r = 0; r <= gridRes; r++) {
    const sy = -hh + r * dy; // shape Y (North = +hh -> z = -sy)
    const zMm = -sy;
    for (let c = 0; c <= gridRes; c++) {
      const sx = -hw + c * dx;
      hGrid[r * (gridRes + 1) + c] = sampleRawMm(sx, zMm);
    }
  }

  const tris: Tri2D[] = [];

  for (let r = 0; r < gridRes; r++) {
    const y0 = -hh + r * dy;
    const y1 = y0 + dy;
    for (let c = 0; c < gridRes; c++) {
      const x0 = -hw + c * dx;
      const x1 = x0 + dx;

      const quadShape: Point2D[] = [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ];
      const clipped = clipPolygonToConvex(quadShape, boundaryCtxShapeXY, 1e-4);
      if (clipped.length < 3) continue;

      const heights = clipped.map(([sx, sy]) => {
        // Fast sample inside grid cell when inside bounds
        const u = Math.max(0, Math.min(gridRes, (sx + hw) / dx));
        const v = Math.max(0, Math.min(gridRes, (sy + hh) / dy));
        const ic = Math.min(gridRes - 1, Math.floor(u));
        const ir = Math.min(gridRes - 1, Math.floor(v));
        const fc = u - ic;
        const fv = v - ir;
        const h00 = hGrid[ir * (gridRes + 1) + ic];
        const h10 = hGrid[ir * (gridRes + 1) + ic + 1];
        const h01 = hGrid[(ir + 1) * (gridRes + 1) + ic];
        const h11 = hGrid[(ir + 1) * (gridRes + 1) + ic + 1];
        const hA = h00 + (h10 - h00) * fc;
        const hB = h01 + (h11 - h01) * fc;
        return hA + (hB - hA) * fv;
      });

      for (let k = 1; k + 1 < clipped.length; k++) {
        tris.push({
          ax: clipped[0][0],
          az: -clipped[0][1],
          ah: heights[0],
          bx: clipped[k][0],
          bz: -clipped[k][1],
          bh: heights[k],
          cx: clipped[k + 1][0],
          cz: -clipped[k + 1][1],
          ch: heights[k + 1],
        });
      }
    }
  }

  return tris;
}

/**
 * Extracts closed Marching Squares contour rings at threshold `thresh` on a scalar field
 * with an outer -1e6 guard border so every loop is closed and self-consistent.
 */
function extractMarchingSquaresLoops(
  physicalW: number,
  physicalH: number,
  sampleRawMm: (xMm: number, zMm: number) => number,
  thresh: number,
  gridRes = 68,
): { outerRings: Point2D[][]; holeRings: Point2D[][] } {
  const hw = physicalW * 0.5;
  const hh = physicalH * 0.5;
  const padded = gridRes + 3; // 1 extra sentinel cell around all 4 edges
  const stepX = physicalW / gridRes;
  const stepY = physicalH / gridRes;

  const field = new Float32Array(padded * padded);
  field.fill(-1e6);

  for (let r = 1; r <= gridRes + 1; r++) {
    const sy = -hh + (r - 1) * stepY;
    const zMm = -sy;
    for (let c = 1; c <= gridRes + 1; c++) {
      const sx = -hw + (c - 1) * stepX;
      field[r * padded + c] = sampleRawMm(sx, zMm);
    }
  }

  const coordX = (c: number) => -hw + (c - 1) * stepX;
  const coordY = (r: number) => -hh + (r - 1) * stepY;

  interface Seg {
    ax: number;
    ay: number;
    bx: number;
    by: number;
    used: boolean;
  }
  const segs: Seg[] = [];

  const interp = (x1: number, y1: number, v1: number, x2: number, y2: number, v2: number): [number, number] => {
    const dv = v2 - v1;
    const t = Math.abs(dv) > 1e-8 ? Math.max(0.001, Math.min(0.999, (thresh - v1) / dv)) : 0.5;
    return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
  };

  for (let r = 0; r < padded - 1; r++) {
    const y0 = coordY(r);
    const y1 = coordY(r + 1);
    for (let c = 0; c < padded - 1; c++) {
      const x0 = coordX(c);
      const x1 = coordX(c + 1);

      const v0 = field[r * padded + c]; // BL
      const v1 = field[r * padded + c + 1]; // BR
      const v2 = field[(r + 1) * padded + c + 1]; // TR
      const v3 = field[(r + 1) * padded + c]; // TL

      const b0 = v0 >= thresh ? 1 : 0;
      const b1 = v1 >= thresh ? 2 : 0;
      const b2 = v2 >= thresh ? 4 : 0;
      const b3 = v3 >= thresh ? 8 : 0;
      const mask = b0 | b1 | b2 | b3;
      if (mask === 0 || mask === 15) continue;

      const eBot = () => interp(x0, y0, v0, x1, y0, v1);
      const eRight = () => interp(x1, y0, v1, x1, y1, v2);
      const eTop = () => interp(x1, y1, v2, x0, y1, v3);
      const eLeft = () => interp(x0, y1, v3, x0, y0, v0);

      // Directed edges keep >= thresh on the LEFT so outer contours trace CCW
      const pushSeg = (pA: [number, number], pB: [number, number]) => {
        if (Math.hypot(pA[0] - pB[0], pA[1] - pB[1]) > 1e-5) {
          segs.push({ ax: pA[0], ay: pA[1], bx: pB[0], by: pB[1], used: false });
        }
      };

      switch (mask) {
        case 1:
          pushSeg(eBot(), eLeft());
          break;
        case 2:
          pushSeg(eRight(), eBot());
          break;
        case 3:
          pushSeg(eRight(), eLeft());
          break;
        case 4:
          pushSeg(eTop(), eRight());
          break;
        case 5: {
          const avg = 0.25 * (v0 + v1 + v2 + v3);
          if (avg >= thresh) {
            pushSeg(eTop(), eLeft());
            pushSeg(eBot(), eRight());
          } else {
            pushSeg(eBot(), eLeft());
            pushSeg(eTop(), eRight());
          }
          break;
        }
        case 6:
          pushSeg(eTop(), eBot());
          break;
        case 7:
          pushSeg(eTop(), eLeft());
          break;
        case 8:
          pushSeg(eLeft(), eTop());
          break;
        case 9:
          pushSeg(eBot(), eTop());
          break;
        case 10: {
          const avg = 0.25 * (v0 + v1 + v2 + v3);
          if (avg >= thresh) {
            pushSeg(eRight(), eTop());
            pushSeg(eLeft(), eBot());
          } else {
            pushSeg(eRight(), eBot());
            pushSeg(eLeft(), eTop());
          }
          break;
        }
        case 11:
          pushSeg(eRight(), eTop());
          break;
        case 12:
          pushSeg(eLeft(), eRight());
          break;
        case 13:
          pushSeg(eBot(), eRight());
          break;
        case 14:
          pushSeg(eLeft(), eBot());
          break;
      }
    }
  }

  // Chain segments into closed loops via start-point hash map
  const keyOf = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
  const startBuckets = new Map<string, number[]>();
  for (let i = 0; i < segs.length; i++) {
    const k = keyOf(segs[i].ax, segs[i].ay);
    const arr = startBuckets.get(k);
    if (arr) arr.push(i);
    else startBuckets.set(k, [i]);
  }

  const outerRings: Point2D[][] = [];
  const holeRings: Point2D[][] = [];

  for (let i = 0; i < segs.length; i++) {
    if (segs[i].used) continue;
    segs[i].used = true;
    const loop: Point2D[] = [
      [segs[i].ax, segs[i].ay],
      [segs[i].bx, segs[i].by],
    ];
    let curX = segs[i].bx;
    let curY = segs[i].by;
    const startX = segs[i].ax;
    const startY = segs[i].ay;

    let guard = 0;
    while (guard++ < segs.length + 4) {
      if (Math.hypot(curX - startX, curY - startY) < 1e-3 && loop.length >= 3) break;
      const bucket = startBuckets.get(keyOf(curX, curY));
      let nextIdx = -1;
      if (bucket) {
        for (const cand of bucket) {
          if (!segs[cand].used) {
            nextIdx = cand;
            break;
          }
        }
      }
      if (nextIdx === -1) break;
      segs[nextIdx].used = true;
      curX = segs[nextIdx].bx;
      curY = segs[nextIdx].by;
      loop.push([curX, curY]);
    }

    const cleaned = cleanLoopPoints(loop, 0.05);
    if (cleaned.length < 3) continue;
    const area = signedArea(cleaned);
    if (Math.abs(area) < 1.2) continue;
    if (area > 0) outerRings.push(cleaned);
    else holeRings.push(cleaned);
  }

  return { outerRings, holeRings };
}

function pointInRing(pt: Point2D, ring: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect =
      yi > pt[1] !== yj > pt[1] &&
      pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Generates smooth or stepped terrain geometry (optionally split into discrete horizontal
 * elevation band parts for single-color-per-layer AMS printing) plus optional contour rings.
 */
export function buildTerrainAndContourMeshes(
  boundaryCtxShapeXY: ConvexClipContext,
  physicalW: number,
  physicalH: number,
  mapBaseY: number,
  baseThicknessMm: number,
  sampler: TerrainSampler,
  dims: DimensionsConfig,
  layers: LayerStyleConfig,
): {
  bandMeshes: TerrainBandMesh[];
  contourGeos: THREE.BufferGeometry[];
  elevationBandCount: number;
} {
  const bandMeshes: TerrainBandMesh[] = [];
  const contourGeos: THREE.BufferGeometry[] = [];

  if (!sampler.hasTerrain || dims.terrainMode === 'flat') {
    const baseGeo = buildShapedFlatBaseplate(
      boundaryCtxShapeXY.boundary,
      mapBaseY,
      baseThicknessMm,
    );
    if (baseGeo) {
      bandMeshes.push({
        bandIndex: 0,
        name: 'Baseplate',
        colorHex: layers.baseColor,
        geometry: baseGeo,
      });
    }
    return { bandMeshes, contourGeos, elevationBandCount: 1 };
  }

  const palette = ELEVATION_BAND_PALETTES[layers.elevationBandPalette].colors;
  const bandColors = layers.elevationBandsEnabled ? palette : [layers.baseColor];
  const baseTopY = mapBaseY + baseThicknessMm;
  const gridRes = dims.simplifyForPrint ? 48 : 64;

  if (dims.terrainMode === 'smooth') {
    const allTris = buildClippedShapeTriangles(
      boundaryCtxShapeXY,
      physicalW,
      physicalH,
      sampler.sampleRawMmAtPhysical,
      gridRes,
    );

    if (!layers.elevationBandsEnabled || bandColors.length <= 1) {
      const geo = buildClosedSlabFromTris2D(
        allTris,
        mapBaseY,
        (h) => baseTopY + h,
      );
      if (geo) {
        bandMeshes.push({
          bandIndex: 0,
          name: 'Terrain Base',
          colorHex: layers.baseColor,
          geometry: geo,
        });
      }
    } else {
      const numBands = bandColors.length;
      const bandSpan = Math.max(0.4, sampler.peakTerrainMm / numBands);

      for (let b = 0; b < numBands; b++) {
        const tBot = b === 0 ? 0 : b * bandSpan;
        const tTop = b === numBands - 1 ? 1e6 : (b + 1) * bandSpan;
        const slicedTris: Tri2D[] = [];
        for (const tri of allTris) {
          if (b === 0) {
            slicedTris.push(tri);
          } else {
            slicedTris.push(...clipTriByHeight(tri, tBot));
          }
        }
        const yBot = b === 0 ? mapBaseY : baseTopY + tBot;
        const geo = buildClosedSlabFromTris2D(
          slicedTris,
          yBot,
          (h) => (b === numBands - 1 ? baseTopY + h : baseTopY + Math.min(tTop, h)),
        );
        if (geo) {
          bandMeshes.push({
            bandIndex: b,
            name: b === 0 ? 'Base & Band 1' : `Elevation Band ${b + 1}`,
            colorHex: bandColors[b],
            geometry: geo,
          });
        }
      }
    }
  } else {
    // 'stepped' topographic strata mode
    const stepCount = Math.max(4, Math.min(14, Math.round(dims.terrainStepCount)));
    const stepH = sampler.stepHeightMm;

    // Step 0: full shaped baseplate
    const basePlateGeo = buildShapedFlatBaseplate(
      boundaryCtxShapeXY.boundary,
      mapBaseY,
      baseThicknessMm,
    );
    if (basePlateGeo) {
      bandMeshes.push({
        bandIndex: 0,
        name: layers.elevationBandsEnabled ? 'Base & Band 1' : 'Terrain Base',
        colorHex: bandColors[0],
        geometry: basePlateGeo,
      });
    }

    const geosByBand = new Map<number, THREE.BufferGeometry[]>();
    for (let s = 1; s <= stepCount; s++) {
      const thresh = s * stepH * 0.88;
      const { outerRings, holeRings } = extractMarchingSquaresLoops(
        physicalW,
        physicalH,
        sampler.sampleRawMmAtPhysical,
        thresh,
        gridRes,
      );

      const clippedOuters: Point2D[][] = [];
      for (const ring of outerRings) {
        const clipped = clipPolygonToConvex(ring, boundaryCtxShapeXY, 0.8);
        if (clipped.length >= 3) clippedOuters.push(ensureCCWRing(clipped));
      }
      if (clippedOuters.length === 0) continue;

      const clippedHoles: Point2D[][] = [];
      for (const h of holeRings) {
        const clipped = clipPolygonToConvex(h, boundaryCtxShapeXY, 0.8);
        if (clipped.length >= 3) clippedHoles.push(ensureCWRing(clipped));
      }

      const bandIdx = layers.elevationBandsEnabled
        ? Math.min(bandColors.length - 1, Math.floor((s / (stepCount + 0.01)) * bandColors.length))
        : 0;

      const stepBottomY = baseTopY + (s - 1) * stepH;
      for (const outer of clippedOuters) {
        const assignedHoles = clippedHoles.filter((h) => pointInRing(h[0], outer));
        const shape = makeShapeFromRing(outer, assignedHoles);
        if (!shape) continue;
        try {
          const slab = new THREE.ExtrudeGeometry(shape, {
            depth: stepH + 0.04,
            bevelEnabled: false,
            curveSegments: 1,
          });
          slab.rotateX(-Math.PI / 2);
          slab.translate(0, stepBottomY - 0.04, 0);
          const list = geosByBand.get(bandIdx);
          if (list) list.push(slab);
          else geosByBand.set(bandIdx, [slab]);
        } catch {
          // Skip degenerate contour rings
        }
      }
    }

    // Merge steps sharing the same color band
    for (const [bandIdx, geos] of Array.from(geosByBand.entries()).sort((a, b) => a[0] - b[0])) {
      if (bandIdx === 0 && bandMeshes.length === 1) {
        // Merge into Terrain Base / Band 1
        const all = [bandMeshes[0].geometry, ...geos];
        const merged = mergeBufferGeosSafe(all);
        all.forEach((g) => g.dispose());
        if (merged) bandMeshes[0].geometry = merged;
      } else {
        const merged = mergeBufferGeosSafe(geos);
        geos.forEach((g) => g.dispose());
        if (merged) {
          bandMeshes.push({
            bandIndex: bandIdx,
            name: `Elevation Band ${bandIdx + 1}`,
            colorHex: bandColors[bandIdx],
            geometry: merged,
          });
        }
      }
    }
  }

  // Optional Topographic Contour Rings (raised 0.45mm iso-elevation lines)
  if (layers.contourRingsEnabled && sampler.peakTerrainMm > 0.5) {
    const contourCount =
      dims.terrainMode === 'stepped'
        ? Math.max(4, Math.min(14, Math.round(dims.terrainStepCount)))
        : 7;
    const contourInterval = sampler.peakTerrainMm / (contourCount + 0.5);
    const contourHeightMm = dims.layerSnapEnabled ? 0.6 : 0.48;
    const contourWidthHalfMm = 0.28; // 0.56 mm printable width for 0.4 mm nozzle

    for (let cIdx = 1; cIdx <= contourCount; cIdx++) {
      const thresh =
        dims.terrainMode === 'stepped'
          ? cIdx * sampler.stepHeightMm * 0.88
          : cIdx * contourInterval;
      const { outerRings, holeRings } = extractMarchingSquaresLoops(
        physicalW,
        physicalH,
        sampler.sampleRawMmAtPhysical,
        thresh,
        56,
      );
      const allRings = [...outerRings, ...holeRings];
      for (const ring of allRings) {
        const closedLoop = [...ring, ring[0]];
        const runs = clipPolylineToConvex(closedLoop, boundaryCtxShapeXY);
        for (const run of runs) {
          if (run.length < 2) continue;
          const poly = bufferPolylineToPolygon(run, contourWidthHalfMm);
          const clippedPoly = clipPolygonToConvex(poly, boundaryCtxShapeXY, 0.2);
          if (clippedPoly.length < 3) continue;
          const shape = makeShapeFromRing(ensureCCWRing(clippedPoly));
          if (!shape) continue;
          try {
            const yHeight =
              dims.terrainMode === 'stepped'
                ? baseTopY + cIdx * sampler.stepHeightMm
                : baseTopY + thresh;
            const embed = 0.45;
            const geo = new THREE.ExtrudeGeometry(shape, {
              depth: contourHeightMm + embed,
              bevelEnabled: false,
              curveSegments: 1,
            });
            geo.rotateX(-Math.PI / 2);
            geo.translate(0, Math.max(mapBaseY + 0.3, yHeight - embed), 0);
            contourGeos.push(geo);
          } catch {
            // Skip degenerate ribbon
          }
        }
      }
    }
  }

  return {
    bandMeshes,
    contourGeos,
    elevationBandCount: Math.max(1, bandMeshes.length),
  };
}

function mergeBufferGeosSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  let totalVerts = 0;
  const nonIdx: THREE.BufferGeometry[] = [];
  for (const g of geos) {
    const pos = g.attributes.position;
    if (!pos || pos.count < 3) continue;
    const ni = g.index ? g.toNonIndexed() : g;
    if (!ni.attributes.normal) ni.computeVertexNormals();
    totalVerts += ni.attributes.position.count;
    nonIdx.push(ni);
  }
  if (nonIdx.length === 0) return null;
  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const ni of nonIdx) {
    const p = ni.attributes.position.array as Float32Array;
    const n = ni.attributes.normal.array as Float32Array;
    posArr.set(p, offset * 3);
    normArr.set(n, offset * 3);
    offset += ni.attributes.position.count;
    if (ni !== geos[0] && !geos.includes(ni)) ni.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  return merged;
}
