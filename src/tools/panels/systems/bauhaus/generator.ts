/**
 * systems/bauhaus/generator.ts
 * Pure CAD Generator Backend for Geometric Relief Blocks (Normalized [0..1] Building Blocks).
 *
 * Architecture:
 * - Normalized coordinate engine: Every shape is authored in scale-independent [0..1] tile space
 *   (`nx`, `ny`, `size`) so scaling `tileSize` (80–250mm) scales every geometric form proportionally.
 * - Two-Tone AMS Dual-Body Solids:
 *   1. Solid Square Base Slab (`0 .. baseThickness`): Smooth perimeter in Standard mode, or 4-sided
 *      centered Dual Ducktail pockets (`|><|`) in Modular mode.
 *   2. Raised Beveled Primitive Relief (`baseThickness .. baseThickness + relief`): Crisp vertical
 *      extrusion topped with a uniform chamfered bevel (`bevelSize`), independently watertight.
 * - Six convex-decomposed geometric primitives:
 *   `circle`, `semicircle`, `quarter`, `triangle`, `rectangle`, and `bars` (2–6 parallel slats).
 */

import * as THREE from 'three';
import {
  BauhausShapeType,
  CellData,
  GridConfig,
} from '../../types/grid';
import {
  appendSquareGridBowtieDebugMeshes,
  createDualDucktailKeyGeometry,
} from '../../utils/cadPrimitives';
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
import {
  BAUHAUS_DEFAULT_BASE_COLOR,
  BAUHAUS_DEFAULT_SHAPE_COLOR,
} from './defaults';

interface Pt2 {
  x: number;
  z: number;
}

export function getBauhausParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(6, Math.round(config.bauhausCols ?? 4)));
  const rows = Math.max(1, Math.min(4, Math.round(config.bauhausRows ?? 4)));
  const tileSize = Math.max(80, Math.min(250, config.bauhausTileSize ?? 150));
  const gap = Math.max(0, Math.min(2.0, config.bauhausGap ?? 0.4));
  const rawBase = Math.max(5.0, Math.min(18.0, config.bauhausBaseThickness ?? 8.0));
  const relief = Math.max(2.0, Math.min(16.0, config.bauhausRelief ?? 8.0));
  const bevel = Math.max(0.0, Math.min(2.0, config.bauhausBevel ?? 0.8));
  const baseColor = config.bauhausBaseColor ?? BAUHAUS_DEFAULT_BASE_COLOR;
  const activeShape: BauhausShapeType = config.bauhausActiveShape ?? 'quarter';
  const selectedCellId = config.bauhausSelectedCellId ?? 'bauhaus-0-0';

  const isModular = config.mode === 'modular';
  const hasConnector = isModular && (config.showHexConnector ?? true);
  const cDepth = Math.min(tileSize * 0.16, Math.max(4.0, config.hexConnectorDepth ?? 8.0));
  const cNeck = Math.min(tileSize * 0.14, Math.max(3.0, config.hexConnectorNeck ?? 6.0));
  const cWidth = Math.min(
    tileSize * 0.30,
    (tileSize / 2 - cDepth - 3.0) * 1.6,
    Math.max(cNeck + 2.0, config.hexConnectorWidth ?? 14.0)
  );
  const rawCHeight = Math.max(3.0, Math.min(12.0, config.hexConnectorHeight ?? 5.5));
  const cTol = Math.max(0.05, Math.min(0.30, config.hexConnectorTolerance ?? 0.15));

  const hSlot = hasConnector ? Math.min(rawCHeight, Math.max(3.0, rawBase - 1.5)) : 0;
  const baseThickness = hasConnector ? Math.max(rawBase, hSlot + 1.5) : rawBase;
  const totalHeight = baseThickness + relief;

  return {
    cols,
    rows,
    tileSize,
    gap,
    baseThickness,
    relief,
    bevel,
    baseColor,
    activeShape,
    selectedCellId,
    totalHeight,
    isModular,
    hasConnector,
    cDepth,
    cNeck,
    cWidth,
    cHeight: hasConnector ? hSlot : rawCHeight,
    cTol,
  };
}

function addTriWithNormal(
  positions: number[],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  dir: [number, number, number]
) {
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
}

/**
 * Generates a 100% watertight 2-manifold Square Base Slab from y = 0 to y = baseThickness,
 * with either clean smooth perimeter walls (Standard) or 4-sided centered Dual Ducktail pockets (Modular).
 */
export function createBauhausBaseSlabGeometry(
  tileSize: number = 150,
  baseThickness: number = 8.0,
  hasConnector: boolean = true,
  connectorDepth: number = 8.0,
  connectorNeck: number = 6.0,
  connectorWidth: number = 14.0,
  connectorHeight: number = 5.5
): THREE.BufferGeometry {
  const S = Math.max(80, Math.min(250, tileSize));
  const hs = S / 2;
  const rawBase = Math.max(3.0, Math.min(18.0, baseThickness));
  const hSlot = hasConnector
    ? Math.min(Math.max(3.0, connectorHeight), Math.max(3.0, rawBase - 1.5))
    : 0;
  const effBase = hasConnector ? Math.max(rawBase, hSlot + 1.5) : rawBase;

  const dPocket = Math.min(S * 0.16, Math.max(4.0, connectorDepth));
  const wNeck = Math.min(S * 0.14, Math.max(3.0, connectorNeck));
  const wBase = Math.min(S * 0.30, (hs - dPocket - 3.0) * 1.6, Math.max(wNeck + 2.0, connectorWidth));

  const positions: number[] = [];

  if (!hasConnector) {
    const geom = new THREE.BoxGeometry(S, effBase, S);
    geom.translate(0, effBase / 2, 0);
    return geom;
  }

  // Modular mode: exact polygon prism with 4-sided centered ducktail pockets on y ∈ [0, hSlot]
  const nw: Pt2 = { x: -hs, z: -hs };
  const sw: Pt2 = { x: -hs, z: hs };
  const se: Pt2 = { x: hs, z: hs };
  const ne: Pt2 = { x: hs, z: -hs };

  const rIn = hs - dPocket - 1.5;
  const inNW: Pt2 = { x: -rIn, z: -rIn };
  const inSW: Pt2 = { x: -rIn, z: rIn };
  const inSE: Pt2 = { x: rIn, z: rIn };
  const inNE: Pt2 = { x: rIn, z: -rIn };

  // Center bottom cap (y = 0)
  addTriWithNormal(positions, [inNW.x, 0, inNW.z], [inSW.x, 0, inSW.z], [inSE.x, 0, inSE.z], [0, -1, 0]);
  addTriWithNormal(positions, [inNW.x, 0, inNW.z], [inSE.x, 0, inSE.z], [inNE.x, 0, inNE.z], [0, -1, 0]);

  const hn = wNeck * 0.5;
  const hb = wBase * 0.5;

  const sideDefs: Array<{
    a: Pt2;
    b: Pt2;
    outNorm: [number, number, number];
    inDir: Pt2;
    tangent: Pt2;
    inA: Pt2;
    inB: Pt2;
  }> = [
    { a: nw, b: sw, outNorm: [-1, 0, 0], inDir: { x: 1, z: 0 }, tangent: { x: 0, z: 1 }, inA: inNW, inB: inSW },
    { a: sw, b: se, outNorm: [0, 0, 1], inDir: { x: 0, z: -1 }, tangent: { x: 1, z: 0 }, inA: inSW, inB: inSE },
    { a: se, b: ne, outNorm: [1, 0, 0], inDir: { x: -1, z: 0 }, tangent: { x: 0, z: -1 }, inA: inSE, inB: inNE },
    { a: ne, b: nw, outNorm: [0, 0, -1], inDir: { x: 0, z: 1 }, tangent: { x: -1, z: 0 }, inA: inNE, inB: inNW },
  ];

  const extrudeQuad = (p1: Pt2, p2: Pt2, yBot: number, yTop: number, norm: [number, number, number]) => {
    const b1: [number, number, number] = [p1.x, yBot, p1.z];
    const b2: [number, number, number] = [p2.x, yBot, p2.z];
    const t2: [number, number, number] = [p2.x, yTop, p2.z];
    const t1: [number, number, number] = [p1.x, yTop, p1.z];
    addTriWithNormal(positions, b1, b2, t2, norm);
    addTriWithNormal(positions, b1, t2, t1, norm);
  };

  const cTop: [number, number, number] = [0, effBase, 0];

  for (const s of sideDefs) {
    const mx = (s.a.x + s.b.x) * 0.5;
    const mz = (s.a.z + s.b.z) * 0.5;
    const k0: Pt2 = { x: mx - hn * s.tangent.x, z: mz - hn * s.tangent.z };
    const k1: Pt2 = { x: mx + hn * s.tangent.x, z: mz + hn * s.tangent.z };
    const k2: Pt2 = {
      x: mx + dPocket * s.inDir.x + hb * s.tangent.x,
      z: mz + dPocket * s.inDir.z + hb * s.tangent.z,
    };
    const k3: Pt2 = {
      x: mx + dPocket * s.inDir.x - hb * s.tangent.x,
      z: mz + dPocket * s.inDir.z - hb * s.tangent.z,
    };

    // Top cap fan matching s.a -> k0 -> k1 -> s.b perimeter vertices 1:1 (0 T-junctions)
    addTriWithNormal(positions, cTop, [s.a.x, effBase, s.a.z], [k0.x, effBase, k0.z], [0, 1, 0]);
    addTriWithNormal(positions, cTop, [k0.x, effBase, k0.z], [k1.x, effBase, k1.z], [0, 1, 0]);
    addTriWithNormal(positions, cTop, [k1.x, effBase, k1.z], [s.b.x, effBase, s.b.z], [0, 1, 0]);

    // Upper solid perimeter wall (hSlot .. effBase) — matches top cap & lower waist 1:1
    extrudeQuad(s.a, k0, hSlot, effBase, s.outNorm);
    extrudeQuad(k0, k1, hSlot, effBase, s.outNorm);
    extrudeQuad(k1, s.b, hSlot, effBase, s.outNorm);

    // Lower solid perimeter segments (0 .. hSlot)
    extrudeQuad(s.a, k0, 0, hSlot, s.outNorm);
    extrudeQuad(k1, s.b, 0, hSlot, s.outNorm);

    // Pocket roof at y = hSlot (facing -Y)
    addTriWithNormal(
      positions,
      [k0.x, hSlot, k0.z],
      [k1.x, hSlot, k1.z],
      [k2.x, hSlot, k2.z],
      [0, -1, 0]
    );
    addTriWithNormal(
      positions,
      [k0.x, hSlot, k0.z],
      [k2.x, hSlot, k2.z],
      [k3.x, hSlot, k3.z],
      [0, -1, 0]
    );

    // Pocket vertical inner walls (0 .. hSlot)
    const wallNorm = (p1: Pt2, p2: Pt2): [number, number, number] => [-(p2.z - p1.z), 0, p2.x - p1.x];
    extrudeQuad(k0, k3, 0, hSlot, wallNorm(k0, k3));
    extrudeQuad(k3, k2, 0, hSlot, wallNorm(k3, k2));
    extrudeQuad(k2, k1, 0, hSlot, wallNorm(k2, k1));

    // Bottom cap strip around pocket (y = 0, facing -Y)
    addTriWithNormal(positions, [s.inA.x, 0, s.inA.z], [k0.x, 0, k0.z], [s.a.x, 0, s.a.z], [0, -1, 0]);
    addTriWithNormal(positions, [s.inA.x, 0, s.inA.z], [k3.x, 0, k3.z], [k0.x, 0, k0.z], [0, -1, 0]);
    addTriWithNormal(positions, [s.inA.x, 0, s.inA.z], [k2.x, 0, k2.z], [k3.x, 0, k3.z], [0, -1, 0]);
    addTriWithNormal(positions, [s.inA.x, 0, s.inA.z], [s.inB.x, 0, s.inB.z], [k2.x, 0, k2.z], [0, -1, 0]);
    addTriWithNormal(positions, [s.inB.x, 0, s.inB.z], [k1.x, 0, k1.z], [k2.x, 0, k2.z], [0, -1, 0]);
    addTriWithNormal(positions, [s.inB.x, 0, s.inB.z], [s.b.x, 0, s.b.z], [k1.x, 0, k1.z], [0, -1, 0]);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Appends a closed, 100% 2-manifold convex prism with optional uniform 45° top edge bevel.
 */
function appendBeveledConvexPrism(
  positions: number[],
  poly: Pt2[],
  yBase: number,
  relief: number,
  bevelSize: number
) {
  const n = poly.length;
  if (n < 3) return;

  // Compute centroid strictly inside convex polygon
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < n; i++) {
    cx += poly[i].x;
    cz += poly[i].z;
  }
  cx /= n;
  cz /= n;

  // Compute inward edge normals + minimum inradius to clamp bevel safely
  const inwardNormals: Pt2[] = [];
  let minInradius = Infinity;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    let nx = -dz / len;
    let nz = dx / len;
    const dist = (cx - a.x) * nx + (cz - a.z) * nz;
    if (dist < 0) {
      nx = -nx;
      nz = -nz;
      minInradius = Math.min(minInradius, -dist);
    } else {
      minInradius = Math.min(minInradius, dist);
    }
    inwardNormals.push({ x: nx, z: nz });
  }

  const effBevel = Math.min(
    Math.max(0, bevelSize),
    relief * 0.45,
    minInradius * 0.35
  );
  const hasBevel = effBevel >= 0.04;
  const yTop = yBase + relief;
  const yShoulder = hasBevel ? yTop - effBevel : yTop;

  // Build inset top polygon by intersecting inward-shifted edge lines
  let topPoly: Pt2[] = poly;
  if (hasBevel) {
    topPoly = [];
    for (let i = 0; i < n; i++) {
      const prevIdx = (i - 1 + n) % n;
      const n1 = inwardNormals[prevIdx];
      const n2 = inwardNormals[i];
      const p1 = poly[prevIdx];
      const p2 = poly[i];

      const c1 = p1.x * n1.x + p1.z * n1.z + effBevel;
      const c2 = p2.x * n2.x + p2.z * n2.z + effBevel;
      const det = n1.x * n2.z - n1.z * n2.x;

      if (Math.abs(det) < 1e-5) {
        topPoly.push({
          x: poly[i].x + n2.x * effBevel,
          z: poly[i].z + n2.z * effBevel,
        });
      } else {
        const ix = (c1 * n2.z - n1.z * c2) / det;
        const iz = (n1.x * c2 - c1 * n2.x) / det;
        topPoly.push({ x: ix, z: iz });
      }
    }
  }

  // Bottom cap (y = yBase, normal -Y)
  const cBot: [number, number, number] = [cx, yBase, cz];
  const cTop: [number, number, number] = [cx, yTop, cz];

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const pA = poly[i];
    const pB = poly[j];
    const tA = topPoly[i];
    const tB = topPoly[j];
    const outN = inwardNormals[i];
    const sideOut: [number, number, number] = [-outN.x, 0, -outN.z];

    // 1. Bottom cap triangle
    addTriWithNormal(positions, cBot, [pB.x, yBase, pB.z], [pA.x, yBase, pA.z], [0, -1, 0]);

    // 2. Vertical side wall quad
    const bA: [number, number, number] = [pA.x, yBase, pA.z];
    const bB: [number, number, number] = [pB.x, yBase, pB.z];
    const sB: [number, number, number] = [pB.x, yShoulder, pB.z];
    const sA: [number, number, number] = [pA.x, yShoulder, pA.z];
    addTriWithNormal(positions, bA, bB, sB, sideOut);
    addTriWithNormal(positions, bA, sB, sA, sideOut);

    // 3. Top bevel skirt + flat top cap
    if (hasBevel) {
      const topA: [number, number, number] = [tA.x, yTop, tA.z];
      const topB: [number, number, number] = [tB.x, yTop, tB.z];
      const bevelDir: [number, number, number] = [-outN.x, 1, -outN.z];
      addTriWithNormal(positions, sA, sB, topB, bevelDir);
      addTriWithNormal(positions, sA, topB, topA, bevelDir);
      addTriWithNormal(positions, cTop, topA, topB, [0, 1, 0]);
    } else {
      addTriWithNormal(positions, cTop, sA, sB, [0, 1, 0]);
    }
  }
}

function clampVal(v: number, min: number, max: number): number {
  return min > max ? (min + max) * 0.5 : Math.max(min, Math.min(max, v));
}

/**
 * Generates watertight raised beveled primitive solid(s) in normalized [0..1] tile coordinates.
 */
export function createBauhausPrimitiveGeometry(
  shape: BauhausShapeType = 'quarter',
  tileSize: number = 150,
  nx: number = 0.5,
  ny: number = 0.5,
  size: number = 1.0,
  relief: number = 8.0,
  bevelSize: number = 0.8,
  baseThickness: number = 8.0,
  barCount: number = 4
): THREE.BufferGeometry {
  const S = Math.max(80, Math.min(250, tileSize));
  const hs = S * 0.5;
  const safeMargin = Math.max(2.5, 0.045 * S);
  const scl = Math.max(0.40, Math.min(1.40, size));
  const rel = Math.max(2.0, Math.min(16.0, relief));
  const bev = Math.max(0.0, Math.min(2.0, bevelSize));
  const yBase = baseThickness;

  const rawCx = (Math.max(0.15, Math.min(0.85, nx)) - 0.5) * S;
  const rawCz = (Math.max(0.15, Math.min(0.85, ny)) - 0.5) * S;

  const positions: number[] = [];

  if (shape === 'circle') {
    const r = Math.min(hs - safeMargin, Math.max(4.0, 0.25 * scl * S));
    const cx = clampVal(rawCx, -hs + safeMargin + r, hs - safeMargin - r);
    const cz = clampVal(rawCz, -hs + safeMargin + r, hs - safeMargin - r);
    const segs = 36;
    const poly: Pt2[] = [];
    for (let i = 0; i < segs; i++) {
      const theta = (i / segs) * Math.PI * 2;
      poly.push({ x: cx + r * Math.cos(theta), z: cz + r * Math.sin(theta) });
    }
    appendBeveledConvexPrism(positions, poly, yBase, rel, bev);
  } else if (shape === 'semicircle') {
    const R = Math.min((hs - safeMargin) * 0.96, Math.max(6.0, 0.43 * scl * S));
    const cx = clampVal(rawCx, -hs + safeMargin + R, hs - safeMargin - R);
    const cz = clampVal(rawCz, -hs + safeMargin + 0.5 * R, hs - safeMargin - 0.5 * R);
    const zFlat = cz + 0.5 * R;
    const segs = 24;
    const poly: Pt2[] = [];
    // Flat chord from left to right, then arc from 0 to -PI (bulging North -Z)
    for (let i = 0; i <= segs; i++) {
      const theta = (i / segs) * Math.PI;
      poly.push({
        x: cx + R * Math.cos(theta),
        z: zFlat - R * Math.sin(theta),
      });
    }
    appendBeveledConvexPrism(positions, poly, yBase, rel, bev);
  } else if (shape === 'quarter') {
    const L = Math.min(S - 2 * safeMargin, Math.max(10.0, 0.86 * scl * S));
    const hL = L * 0.5;
    const cx = clampVal(rawCx, -hs + safeMargin + hL, hs - safeMargin - hL);
    const cz = clampVal(rawCz, -hs + safeMargin + hL, hs - safeMargin - hL);
    const cornerX = cx - hL;
    const cornerZ = cz + hL;
    const segs = 24;
    const poly: Pt2[] = [{ x: cornerX, z: cornerZ }];
    // Arc from top-left (-PI/2) to bottom-right (0)
    for (let i = 0; i <= segs; i++) {
      const theta = -Math.PI * 0.5 + (i / segs) * (Math.PI * 0.5);
      poly.push({
        x: cornerX + L * Math.cos(theta),
        z: cornerZ + L * Math.sin(theta),
      });
    }
    appendBeveledConvexPrism(positions, poly, yBase, rel, bev);
  } else if (shape === 'triangle') {
    const L = Math.min(S - 2 * safeMargin, Math.max(10.0, 0.86 * scl * S));
    const hL = L * 0.5;
    const cx = clampVal(rawCx, -hs + safeMargin + hL, hs - safeMargin - hL);
    const cz = clampVal(rawCz, -hs + safeMargin + hL, hs - safeMargin - hL);
    const poly: Pt2[] = [
      { x: cx - hL, z: cz + hL },
      { x: cx + hL, z: cz + hL },
      { x: cx + hL, z: cz - hL },
    ];
    appendBeveledConvexPrism(positions, poly, yBase, rel, bev);
  } else if (shape === 'rectangle') {
    const hw = Math.min(hs - safeMargin, Math.max(5.0, 0.36 * scl * S));
    const hd = Math.min(hs - safeMargin, Math.max(5.0, 0.43 * scl * S));
    const cx = clampVal(rawCx, -hs + safeMargin + hw, hs - safeMargin - hw);
    const cz = clampVal(rawCz, -hs + safeMargin + hd, hs - safeMargin - hd);
    const poly: Pt2[] = [
      { x: cx - hw, z: cz + hd },
      { x: cx + hw, z: cz + hd },
      { x: cx + hw, z: cz - hd },
      { x: cx - hw, z: cz - hd },
    ];
    appendBeveledConvexPrism(positions, poly, yBase, rel, bev);
  } else {
    // 'bars': N evenly spaced vertical parallel bars
    const count = Math.max(2, Math.min(6, Math.round(barCount)));
    const L = Math.min(S - 2 * safeMargin, Math.max(14.0, 0.86 * scl * S));
    const hL = L * 0.5;
    const cx = clampVal(rawCx, -hs + safeMargin + hL, hs - safeMargin - hL);
    const cz = clampVal(rawCz, -hs + safeMargin + hL, hs - safeMargin - hL);
    const totalW = L * 0.88;
    const slotW = totalW / count;
    const barHalfW = Math.max(2.0, slotW * 0.28);

    for (let b = 0; b < count; b++) {
      const bx = cx - totalW * 0.5 + (b + 0.5) * slotW;
      const poly: Pt2[] = [
        { x: bx - barHalfW, z: cz + hL },
        { x: bx + barHalfW, z: cz + hL },
        { x: bx + barHalfW, z: cz - hL },
        { x: bx - barHalfW, z: cz - hL },
      ];
      appendBeveledConvexPrism(positions, poly, yBase, rel, bev);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

function getGridWorldPositions(
  cols: number,
  rows: number,
  tileSize: number,
  gap: number
): { positions: Map<string, Pt2>; boundsWidth: number; boundsDepth: number } {
  const pitch = tileSize + gap;
  const startX = -((cols - 1) * pitch) / 2;
  const startZ = -((rows - 1) * pitch) / 2;
  const map = new Map<string, Pt2>();

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      map.set(`bauhaus-${c}-${r}`, {
        x: startX + c * pitch,
        z: startZ + r * pitch,
      });
    }
  }

  return {
    positions: map,
    boundsWidth: cols * tileSize + (cols - 1) * gap,
    boundsDepth: rows * tileSize + (rows - 1) * gap,
  };
}

export const bauhausGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getBauhausParams(config);
    const explodeGap = p.isModular ? (config.explodedLift ?? 0) * 0.25 : 0;
    const effectiveGap = p.gap + explodeGap;
    const { positions, boundsWidth, boundsDepth } = getGridWorldPositions(
      p.cols,
      p.rows,
      p.tileSize,
      effectiveGap
    );

    const baseSlabGeom = createBauhausBaseSlabGeometry(
      p.tileSize,
      p.baseThickness,
      p.hasConnector,
      p.cDepth,
      p.cNeck,
      p.cWidth,
      p.cHeight
    );

    const primCache = new Map<string, THREE.BufferGeometry>();
    const getPrimGeom = (cell: CellData): THREE.BufferGeometry => {
      const shape: BauhausShapeType = cell.bauhausShape ?? 'quarter';
      const nx = cell.bauhausNx ?? 0.5;
      const ny = cell.bauhausNy ?? 0.5;
      const size = cell.bauhausSize ?? 1.0;
      const relief = cell.bauhausRelief ?? p.relief;
      const barCount = cell.bauhausBarCount ?? 4;
      const key = `${shape}|${nx.toFixed(3)}|${ny.toFixed(3)}|${size.toFixed(3)}|${relief.toFixed(2)}|${barCount}`;
      let cached = primCache.get(key);
      if (!cached) {
        cached = createBauhausPrimitiveGeometry(
          shape,
          p.tileSize,
          nx,
          ny,
          size,
          relief,
          p.bevel,
          p.baseThickness,
          barCount
        );
        primCache.set(key, cached);
      }
      return cached;
    };

    const meshes: PreviewMeshSpec[] = [];
    const dirMap = new Map<string, number>();

    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      const shape: BauhausShapeType = cell.bauhausShape ?? 'quarter';
      const dir = ((cell.angleDirection ?? 0) % 4 + 4) % 4;
      dirMap.set(cell.id, dir);
      const rotY = (-dir * Math.PI) / 2;
      const cellRelief = cell.bauhausRelief ?? p.relief;
      const cellMaxH = Number((p.baseThickness + cellRelief).toFixed(1));

      // 1. Solid Backing Base Slab (carries cellId for full-tile raycasting & hover glow)
      meshes.push({
        id: cell.id,
        geometry: baseSlabGeom.clone(),
        material: {
          kind: 'color',
          color: p.baseColor,
          metalness: 0.03,
          roughness: 0.80,
        },
        position: [pos.x, 0, pos.z],
        rotation: [0, rotY, 0],
        castShadow: true,
        receiveShadow: true,
        explodedBehavior: 'fixed',
        userData: {
          cellId: cell.id,
          col: cell.col,
          row: cell.row,
          height: cellMaxH,
          tierIndex: dir,
          angleDirection: dir,
          bauhausShape: shape,
        },
      });

      // 2. Raised Beveled Geometric Primitive Solid (independent AMS color + exploded separation)
      meshes.push({
        id: `${cell.id}-prim`,
        geometry: getPrimGeom(cell).clone(),
        material: {
          kind: 'color',
          color: cell.color || BAUHAUS_DEFAULT_SHAPE_COLOR,
          metalness: 0.05,
          roughness: 0.62,
        },
        position: [pos.x, 0, pos.z],
        rotation: [0, rotY, 0],
        castShadow: true,
        receiveShadow: true,
        explodedBehavior: 'vertical',
        baseY: 0,
      });
    });

    baseSlabGeom.dispose();
    primCache.forEach((g) => g.dispose());

    if (p.hasConnector && p.isModular) {
      const keyGeom = createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap);
      const isDebug = Boolean(config.showConnectorDebug);
      const standaloneOffset = Math.max(18, (config.explodedLift ?? 0) * 0.4 + 18);
      meshes.push({
        id: 'bauhaus-key-single',
        geometry: keyGeom.clone(),
        material: isDebug
          ? { kind: 'debug-male' }
          : {
              kind: 'color',
              color: '#38bdf8',
              metalness: 0.28,
              roughness: 0.35,
            },
        position: [boundsWidth / 2 + standaloneOffset, 0, 0],
        rotation: [0, 0, 0],
        castShadow: true,
        receiveShadow: false,
        explodedBehavior: 'fixed',
      });

      if (isDebug) {
        appendSquareGridBowtieDebugMeshes(
          meshes,
          'bauhaus',
          p.tileSize,
          p.cDepth,
          p.cNeck,
          p.cWidth,
          p.cHeight,
          p.cTol,
          p.gap,
          p.cols,
          p.rows,
          positions,
          (c, r) => `bauhaus-${c}-${r}`,
          dirMap
        );
      } else if ((config.explodedLift ?? 0) >= 4 && p.cols >= 2) {
        const pitch = p.tileSize + effectiveGap;
        const seamX = -((p.cols - 1) * pitch) / 2 + pitch * 0.5;
        const seamZ = -((p.rows - 1) * pitch) / 2;
        meshes.push({
          id: 'bauhaus-key-seam-preview',
          geometry: keyGeom.clone(),
          material: {
            kind: 'color',
            color: '#38bdf8',
            metalness: 0.28,
            roughness: 0.35,
          },
          position: [seamX, 0, seamZ],
          rotation: [0, 0, 0],
          castShadow: true,
          receiveShadow: false,
          explodedBehavior: 'fixed',
        });
      }

      keyGeom.dispose();
    }

    return {
      meshes,
      boundsWidth,
      boundsDepth,
    };
  },

  buildExportParts(
    config: GridConfig,
    cells: CellData[],
    target: ExportTargetKind
  ): SystemExportBundle {
    const p = getBauhausParams(config);
    const { positions, boundsWidth } = getGridWorldPositions(p.cols, p.rows, p.tileSize, p.gap);
    const parts: ExportPartSpec[] = [];

    if (target === 'key-stl') {
      parts.push({
        name: 'Dual_Ducktail_Connector_Key',
        geometry: createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap),
        hexColor: '#38bdf8',
      });
      return {
        parts,
        filename: `norholm_bauhaus_bowtie_key_tol_${p.cTol.toFixed(2)}mm.stl`,
      };
    }

    const baseSlabGeom = createBauhausBaseSlabGeometry(
      p.tileSize,
      p.baseThickness,
      p.hasConnector,
      p.cDepth,
      p.cNeck,
      p.cWidth,
      p.cHeight
    );

    const includeBases = target === '3mf' || target === 'base-stl' || target === 'all-stl';
    const includePrims = target === '3mf' || target === 'blocks-stl' || target === 'all-stl';

    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      const shape: BauhausShapeType = cell.bauhausShape ?? 'quarter';
      const dir = ((cell.angleDirection ?? 0) % 4 + 4) % 4;
      const rotY = (-dir * Math.PI) / 2;

      if (includeBases) {
        const bg = baseSlabGeom.clone();
        bg.rotateY(rotY);
        bg.translate(pos.x, 0, pos.z);
        parts.push({
          name: `Base_${cell.id}_${dir * 90}deg`,
          geometry: bg,
          hexColor: p.baseColor,
        });
      }

      if (includePrims) {
        const pg = createBauhausPrimitiveGeometry(
          shape,
          p.tileSize,
          cell.bauhausNx ?? 0.5,
          cell.bauhausNy ?? 0.5,
          cell.bauhausSize ?? 1.0,
          cell.bauhausRelief ?? p.relief,
          p.bevel,
          p.baseThickness,
          cell.bauhausBarCount ?? 4
        );
        pg.rotateY(rotY);
        pg.translate(pos.x, 0, pos.z);
        parts.push({
          name: `Shape_${cell.id}_${shape}_${dir * 90}deg`,
          geometry: pg,
          hexColor: cell.color || BAUHAUS_DEFAULT_SHAPE_COLOR,
        });
      }
    });

    baseSlabGeom.dispose();

    if (p.hasConnector && (target === '3mf' || target === 'all-stl')) {
      parts.push({
        name: 'Dual_Ducktail_Connector_Key',
        geometry: createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap),
        position: [boundsWidth / 2 + 24, 0, 0],
        hexColor: '#38bdf8',
      });
    }

    return {
      parts,
      filename:
        target === '3mf'
          ? `norholm_bauhaus_${p.cols}x${p.rows}_${p.tileSize}mm.3mf`
          : target === 'base-stl'
          ? `norholm_bauhaus_bases_${p.cols}x${p.rows}_${p.tileSize}mm.stl`
          : target === 'blocks-stl'
          ? `norholm_bauhaus_shapes_${p.cols}x${p.rows}_${p.tileSize}mm.stl`
          : `norholm_bauhaus_assembly_${p.cols}x${p.rows}_${p.tileSize}mm.stl`,
    };
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getBauhausParams(config);
    const totalKeys = Math.max(0, (p.cols - 1) * p.rows + p.cols * (p.rows - 1));
    const items: TelemetryChip[] = [
      { label: 'Matrix', value: `${p.cols}×${p.rows} (${p.cols * p.rows} Tiles)` },
      { label: 'Tile', value: `${p.tileSize}×${p.tileSize} mm`, accent: 'cyan' },
      { label: 'Grid Space', value: 'Normalized [0..1]' },
      { label: 'Relief', value: `${p.relief.toFixed(1)}mm · Bevel ${p.bevel.toFixed(1)}mm` },
      {
        label: 'Joinery',
        value: p.hasConnector ? `4× Slots (|><|) · ${totalKeys} Keys` : 'Smooth (Standard)',
        accent: p.hasConnector ? 'emerald' : 'default',
      },
    ];

    if (p.hasConnector) {
      items.push({
        label: 'Key Tol',
        value: `±${p.cTol.toFixed(2)}mm`,
        accent: 'emerald',
      });
    }

    return {
      items,
      dimensionsSummary: `${p.cols}×${p.rows} · ${p.tileSize}mm`,
      heightsSummary: `${p.relief.toFixed(1)}mm · 0..1 Space`,
      presetsSummary: '6 Block Walls',
      heightsSectionTitle: 'Primitives & Normalized Editor',
      presetsSectionTitle: 'Architectural Compositions',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: true,
      supportsColorPalette: true,
      customExportLabels: {
        baseTitle: 'Base Tile Slabs Only (STL)',
        baseSubtitle: `${p.cols * p.rows} backing slabs (${p.baseThickness.toFixed(1)}mm)`,
        blocksTitle: 'Raised Geometric Shapes Only (STL)',
        blocksSubtitle: `${p.cols * p.rows} beveled AMS relief solids`,
        allTitle: 'Complete Assembly (STL)',
        allSubtitle: p.hasConnector
          ? 'Base slabs + raised shapes + bowtie key combined'
          : 'Combined watertight geometric relief wall STL',
      },
    };
  },
};
