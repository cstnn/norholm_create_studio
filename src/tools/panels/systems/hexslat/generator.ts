/**
 * systems/hexslat/generator.ts
 * Pure CAD Generator Backend for the 2-Half Mirrored Hexagonal Slatted Acoustic Tile System.
 *
 * Geometric specification:
 * - Each regular flat-top hexagon is physically built from 2 watertight half-trapezoid parts
 *   (`TopHalf` at z <= 0 and exact mirrored `BottomHalf` at z >= 0) joined at the center
 *   horizontal seam (0, 0) via a dual ducktail connector slot + key (|><|).
 * - Each half splits along a 60° diagonal mitre seam (Center -> V1 / V5) into:
 *   1. Primary 2/3 wing with parallel horizontal slats (`0°`)
 *   2. End 1/3 triangle wing with perpendicular vertical slats (`90°`) at equalized physical rib pitch
 * - Modular mode also embeds female dual ducktail slots on the 3 outer edges of each half
 *   (6 perimeter slots total per assembled hexagon); Standard mode keeps the 6 outer sides smooth
 *   while retaining the 2-half middle connector slot + key.
 */

import * as THREE from 'three';
import { CellData, GridConfig, LegacyAmsSplitMode } from '../../types/grid';
import {
  createDualDucktailKeyGeometry,
  createDucktailPocketsDebugGeometry,
} from '../../utils/cadPrimitives';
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

interface Pt2 {
  x: number;
  z: number;
}

interface SideContourSplit {
  cA: Pt2;
  k0: Pt2;
  k1: Pt2;
  cB: Pt2;
  k2: Pt2;
  k3: Pt2;
  hasSlot: boolean;
}

/**
 * Evaluates a symmetric 1D triangular sawtooth wave on u ∈ [0, 1] with `cycles` full ribs,
 * starting at 0 at u=0 and ending at 0 at u=1.
 */
function evalSawtooth(u: number, cycles: number, amplitude: number): number {
  const phase = Math.max(0, Math.min(1, u)) * cycles;
  const frac = phase - Math.floor(phase);
  if (Math.abs(frac) < 1e-9 || Math.abs(frac - 1) < 1e-9) return 0;
  return (frac <= 0.5 ? frac * 2 : (1 - frac) * 2) * amplitude;
}

/**
 * Computes deduplicated sorted breakpoints union on [0, 1] including all piecewise peaks/valleys
 * of two sawtooth profiles (aCycles vs bCycles) PLUS every interior crossing t* where (yA - yB) = 0.
 */
function buildUnionMitreBreakpoints(
  aCycles: number,
  bCycles: number,
  amplitude: number
): number[] {
  const raw = new Set<number>([0, 1]);
  for (let i = 1; i < 2 * aCycles; i++) raw.add(i / (2 * aCycles));
  for (let j = 1; j < 2 * bCycles; j++) raw.add(j / (2 * bCycles));

  const sorted = Array.from(raw).sort((a, b) => a - b);
  const deduped: number[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - deduped[deduped.length - 1] > 1e-8) {
      deduped.push(sorted[i]);
    }
  }

  const withCrossings: number[] = [deduped[0]];
  for (let i = 0; i < deduped.length - 1; i++) {
    const t0 = deduped[i];
    const t1 = deduped[i + 1];
    const d0 = evalSawtooth(t0, aCycles, amplitude) - evalSawtooth(t0, bCycles, amplitude);
    const d1 = evalSawtooth(t1, aCycles, amplitude) - evalSawtooth(t1, bCycles, amplitude);
    if ((d0 > 1e-7 && d1 < -1e-7) || (d0 < -1e-7 && d1 > 1e-7)) {
      const tCross = t0 + ((t1 - t0) * Math.abs(d0)) / (Math.abs(d0) + Math.abs(d1));
      if (tCross - t0 > 1e-7 && t1 - tCross > 1e-7) {
        withCrossings.push(tCross);
      }
    }
    withCrossings.push(t1);
  }
  return withCrossings;
}

/**
 * Mirrors a BufferGeometry across the XY plane (z -> -z) and flips triangle winding
 * so all outward surface normals remain strictly outward-facing and 2-manifold.
 */
function mirrorGeometryZ(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const geom = source.clone();
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const arr = pos.array as Float32Array;
  for (let i = 0; i < arr.length; i += 9) {
    // Negate Z for all 3 vertices of triangle
    arr[i + 2] = -arr[i + 2];
    arr[i + 5] = -arr[i + 5];
    arr[i + 8] = -arr[i + 8];

    // Swap vertex 2 (i+3..i+5) and vertex 3 (i+6..i+8) to preserve CCW outward normals
    const x2 = arr[i + 3];
    const y2 = arr[i + 4];
    const z2 = arr[i + 5];
    arr[i + 3] = arr[i + 6];
    arr[i + 4] = arr[i + 7];
    arr[i + 5] = arr[i + 8];
    arr[i + 6] = x2;
    arr[i + 7] = y2;
    arr[i + 8] = z2;
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates a single 100% watertight 2-manifold Top Half-Hexagon Slatted BufferGeometry (z <= 0).
 * Always includes the centered middle female dual-ducktail slot at (0, 0) along the split seam (z = 0),
 * plus optional outer perimeter slots on the 3 outer hexagon edges when `hasOuterConnectors === true`.
 */
export function resolveHexSlatPocketDims(
  diameter: number = 180,
  baseThickness: number = 9,
  connectorDepth: number = 8.0,
  connectorNeck: number = 6.0,
  connectorWidth: number = 14.0,
  connectorHeight: number = 6.0
) {
  const D = Math.max(80, Math.min(350, diameter));
  const R = D / 2;
  const rawBase = Math.max(3, Math.min(25, baseThickness));
  const hSlot = Math.min(Math.max(3.0, connectorHeight), Math.max(3.0, rawBase - 1.5));
  const dPocket = Math.min(R * 0.25, Math.max(4.0, connectorDepth));
  const wNeck = Math.min(R * 0.25, Math.max(3.0, connectorNeck));
  const wBase = Math.min(R * 0.45, Math.max(wNeck + 2.0, connectorWidth));
  return { D, R, rawBase, hSlot, dPocket, wNeck, wBase };
}

export function createHexSlatHalfGeometry(
  diameter: number = 180,
  slatCount: number = 6,
  ribDepth: number = 6,
  baseThickness: number = 9,
  hasOuterConnectors: boolean = true,
  hasMiddleConnector: boolean = true,
  connectorDepth: number = 8.0,
  connectorNeck: number = 6.0,
  connectorWidth: number = 14.0,
  connectorHeight: number = 6.0,
  seamHalfGap: number = 0.25
): THREE.BufferGeometry {
  const { D, R, rawBase, hSlot, dPocket, wNeck, wBase } = resolveHexSlatPocketDims(
    diameter,
    baseThickness,
    connectorDepth,
    connectorNeck,
    connectorWidth,
    connectorHeight
  );
  const H = (R * Math.sqrt(3)) / 2;

  const S_h = Math.max(3, Math.min(12, Math.round(slatCount)));
  const pitchH = H / S_h;
  const halfVert = Math.max(2, Math.round(R / (2 * pitchH)));
  const S_v = halfVert * 2;
  const K_v = halfVert; // S_v / 2 ribs across [0, R/2] and [R/2, R]

  const rDepth = Math.max(2, Math.min(18, ribDepth));
  const hasAnyConn = hasOuterConnectors || hasMiddleConnector;
  const yFloor = hasAnyConn ? Math.max(rawBase, hSlot + 1.5) : Math.max(3.0, rawBase);

  const zCut = Math.max(0.02, Math.min(H * 0.15, seamHalfGap));
  const xInset = zCut / Math.sqrt(3);
  const tMin = zCut / H;

  // Canonical outer hex top-half vertices (used for outer pocket positions so neighbors stay aligned)
  const canonCorners: Pt2[] = [
    { x: R, z: 0 },
    { x: R / 2, z: -H },
    { x: -R / 2, z: -H },
    { x: -R, z: 0 },
  ];
  // Actual half-hex vertices pulled back cleanly at z = -zCut along Side 0 & Side 2
  const corners: Pt2[] = [
    { x: R - xInset, z: -zCut },
    { x: R / 2, z: -H },
    { x: -R / 2, z: -H },
    { x: -R + xInset, z: -zCut },
  ];

  const baseContour: Pt2[] = [];
  const sideSplits: SideContourSplit[] = [];

  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    const cA = corners[i];
    const cB = corners[next];
    baseContour.push(cA);

    const isMiddleEdge = i === 3;
    const hasSlot = isMiddleEdge ? hasMiddleConnector : hasOuterConnectors;

    if (hasSlot) {
      const refA = isMiddleEdge ? cA : canonCorners[i];
      const refB = isMiddleEdge ? cB : canonCorners[next];
      const mx = (refA.x + refB.x) / 2;
      const mz = (refA.z + refB.z) / 2;
      const edgeLen = Math.hypot(refB.x - refA.x, refB.z - refA.z) || 1;
      const tx = (refB.x - refA.x) / edgeLen;
      const tz = (refB.z - refA.z) / edgeLen;
      const inX = tz;
      const inZ = -tx;

      const k0: Pt2 = { x: mx - (wNeck / 2) * tx, z: mz - (wNeck / 2) * tz };
      const k1: Pt2 = { x: mx + (wNeck / 2) * tx, z: mz + (wNeck / 2) * tz };
      const k2: Pt2 = {
        x: mx + dPocket * inX + (wBase / 2) * tx,
        z: mz + dPocket * inZ + (wBase / 2) * tz,
      };
      const k3: Pt2 = {
        x: mx + dPocket * inX - (wBase / 2) * tx,
        z: mz + dPocket * inZ - (wBase / 2) * tz,
      };

      baseContour.push(k0, k3, k2, k1);
      sideSplits.push({ cA, k0, k1, cB, k2, k3, hasSlot: true });
    } else {
      sideSplits.push({ cA, k0: cA, k1: cB, cB, k2: cB, k3: cA, hasSlot: false });
    }
  }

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

  // 1. Flat Bottom Cap at Y = 0 (-Y normal)
  const botShape = new THREE.Shape();
  botShape.moveTo(baseContour[0].x, baseContour[0].z);
  for (let i = 1; i < baseContour.length; i++) {
    botShape.lineTo(baseContour[i].x, baseContour[i].z);
  }
  botShape.closePath();

  const botGeo = new THREE.ShapeGeometry(botShape);
  const botPos = botGeo.attributes.position;
  const botIdx = botGeo.index;
  if (botIdx) {
    for (let i = 0; i < botIdx.count; i += 3) {
      const a = botIdx.getX(i);
      const b = botIdx.getX(i + 1);
      const c = botIdx.getX(i + 2);
      addTriWithNormal(
        [botPos.getX(a), 0, botPos.getY(a)],
        [botPos.getX(c), 0, botPos.getY(c)],
        [botPos.getX(b), 0, botPos.getY(b)],
        [0, -1, 0]
      );
    }
  }
  botGeo.dispose();

  // 2. Lower Perimeter & Pocket Cavity Vertical Walls (Y = 0 to hSlot)
  const nContour = baseContour.length;
  for (let i = 0; i < nContour; i++) {
    const next = (i + 1) % nContour;
    const pA = baseContour[i];
    const pB = baseContour[next];

    const bA: [number, number, number] = [pA.x, 0, pA.z];
    const bB: [number, number, number] = [pB.x, 0, pB.z];
    const tB: [number, number, number] = [pB.x, hSlot, pB.z];
    const tA: [number, number, number] = [pA.x, hSlot, pA.z];

    const dx = pB.x - pA.x;
    const dz = pB.z - pA.z;
    const outX = -dz;
    const outZ = dx;

    addTriWithNormal(bA, bB, tB, [outX, 0, outZ]);
    addTriWithNormal(bA, tB, tA, [outX, 0, outZ]);
  }

  // 3. Socket Pocket Ceilings at Y = hSlot (-Y normal)
  for (const s of sideSplits) {
    if (!s.hasSlot) continue;
    const k0: [number, number, number] = [s.k0.x, hSlot, s.k0.z];
    const k1: [number, number, number] = [s.k1.x, hSlot, s.k1.z];
    const k2: [number, number, number] = [s.k2.x, hSlot, s.k2.z];
    const k3: [number, number, number] = [s.k3.x, hSlot, s.k3.z];

    addTriWithNormal(k0, k2, k1, [0, -1, 0]);
    addTriWithNormal(k0, k3, k2, [0, -1, 0]);
  }

  // Build sawtooth outer wall aligned with trimmed corners (Side 0: V0_cut->V1, Side 2: V2->V3_cut)
  const buildOuterSawtoothWall = (
    s: SideContourSplit,
    nTeeth: number,
    outNormal: [number, number, number],
    cAIsCutSide: boolean
  ) => {
    const bCA: [number, number, number] = [s.cA.x, hSlot, s.cA.z];
    const bCB: [number, number, number] = [s.cB.x, hSlot, s.cB.z];
    const canonA = cAIsCutSide ? canonCorners[0] : canonCorners[2];
    const canonB = cAIsCutSide ? canonCorners[1] : canonCorners[3];

    // Normalized u along canonA -> canonB spans [tMin, 1] when cAIsCutSide, or [0, 1 - tMin] otherwise
    const uStart = cAIsCutSide ? tMin : 0;
    const uEnd = cAIsCutSide ? 1 : 1 - tMin;

    const ptOnEdge = (uCanon: number): [number, number, number] => {
      const toothParam = cAIsCutSide ? 1 - uCanon : uCanon;
      return [
        canonA.x + uCanon * (canonB.x - canonA.x),
        yFloor + evalSawtooth(toothParam, nTeeth, rDepth),
        canonA.z + uCanon * (canonB.z - canonA.z),
      ];
    };

    // Collect top profile breakpoints in ascending order of uCanon in [uStart, uEnd]
    const uList: number[] = [uStart];
    for (let k = 0; k <= 2 * nTeeth; k++) {
      const u = k / (2 * nTeeth);
      if (u > uStart + 1e-7 && u < uEnd - 1e-7) uList.push(u);
    }
    uList.push(uEnd);
    const topPts = uList.map(ptOnEdge);
    const M = topPts.length - 1;
    const yMid = 0.5 * (hSlot + yFloor);
    const mPts: [number, number, number][] = topPts.map((tp) => [tp[0], yMid, tp[2]]);

    // Lower belt (hSlot .. yMid) connecting bottom rim [bCA, (bK0, bK1), bCB] to strictly interior mPts[1 .. M-1]
    if (M < 2) {
      if (s.hasSlot) {
        const bK0: [number, number, number] = [s.k0.x, hSlot, s.k0.z];
        const bK1: [number, number, number] = [s.k1.x, hSlot, s.k1.z];
        addTriWithNormal(bCA, bK0, topPts[0], outNormal);
        addTriWithNormal(bK0, bK1, topPts[0], outNormal);
        addTriWithNormal(bK1, topPts[1], topPts[0], outNormal);
        addTriWithNormal(bK1, bCB, topPts[1], outNormal);
      } else {
        addTriWithNormal(bCA, bCB, topPts[1], outNormal);
        addTriWithNormal(bCA, topPts[1], topPts[0], outNormal);
      }
      return;
    }

    if (s.hasSlot) {
      const bK0: [number, number, number] = [s.k0.x, hSlot, s.k0.z];
      const bK1: [number, number, number] = [s.k1.x, hSlot, s.k1.z];
      const edgeDx = canonB.x - canonA.x;
      const edgeDz = canonB.z - canonA.z;
      const edgeLenSq = edgeDx * edgeDx + edgeDz * edgeDz;
      const uK0 = ((s.k0.x - canonA.x) * edgeDx + (s.k0.z - canonA.z) * edgeDz) / edgeLenSq;
      const uK1 = ((s.k1.x - canonA.x) * edgeDx + (s.k1.z - canonA.z) * edgeDz) / edgeLenSq;

      let iL = 1;
      while (iL < M - 1 && uList[iL] < uK0) iL++;
      let iR = Math.max(iL, 1);
      while (iR < M - 1 && uList[iR] < uK1) iR++;
      const iMid = Math.floor((iL + iR) / 2);

      for (let i = 1; i < iL; i++) {
        addTriWithNormal(bCA, mPts[i + 1], mPts[i], outNormal);
      }
      addTriWithNormal(bCA, bK0, mPts[iL], outNormal);
      for (let i = iL; i < iMid; i++) {
        addTriWithNormal(bK0, mPts[i + 1], mPts[i], outNormal);
      }
      addTriWithNormal(bK0, bK1, mPts[iMid], outNormal);
      for (let i = iMid; i < iR; i++) {
        addTriWithNormal(bK1, mPts[i + 1], mPts[i], outNormal);
      }
      addTriWithNormal(bK1, bCB, mPts[iR], outNormal);
      for (let i = iR; i < M - 1; i++) {
        addTriWithNormal(bCB, mPts[i + 1], mPts[i], outNormal);
      }
    } else {
      const iMid = Math.floor(M / 2);
      for (let i = 1; i < iMid; i++) {
        addTriWithNormal(bCA, mPts[i + 1], mPts[i], outNormal);
      }
      addTriWithNormal(bCA, bCB, mPts[iMid], outNormal);
      for (let i = iMid; i < M - 1; i++) {
        addTriWithNormal(bCB, mPts[i + 1], mPts[i], outNormal);
      }
    }

    // Upper belt (yMid .. topPts[i]) — strictly non-overlapping vertical quads/end trapezoids
    addTriWithNormal(bCA, mPts[1], topPts[1], outNormal);
    addTriWithNormal(bCA, topPts[1], topPts[0], outNormal);
    for (let i = 1; i < M - 1; i++) {
      addTriWithNormal(mPts[i], mPts[i + 1], topPts[i + 1], outNormal);
      addTriWithNormal(mPts[i], topPts[i + 1], topPts[i], outNormal);
    }
    addTriWithNormal(mPts[M - 1], bCB, topPts[M], outNormal);
    addTriWithNormal(mPts[M - 1], topPts[M], topPts[M - 1], outNormal);
  };

  // Flat wall builder for Side 1 (V1 -> V2 top horizontal flat edge)
  const buildOuterFlatWall = (s: SideContourSplit, outNormal: [number, number, number]) => {
    const bCA: [number, number, number] = [s.cA.x, hSlot, s.cA.z];
    const bCB: [number, number, number] = [s.cB.x, hSlot, s.cB.z];
    const tCA: [number, number, number] = [s.cA.x, yFloor, s.cA.z];
    const tCB: [number, number, number] = [s.cB.x, yFloor, s.cB.z];

    if (s.hasSlot) {
      const bK0: [number, number, number] = [s.k0.x, hSlot, s.k0.z];
      const bK1: [number, number, number] = [s.k1.x, hSlot, s.k1.z];
      addTriWithNormal(bCA, bK0, tCA, outNormal);
      addTriWithNormal(bK0, bK1, tCA, outNormal);
      addTriWithNormal(bK1, tCB, tCA, outNormal);
      addTriWithNormal(bK1, bCB, tCB, outNormal);
    } else {
      addTriWithNormal(bCA, bCB, tCB, outNormal);
      addTriWithNormal(bCA, tCB, tCA, outNormal);
    }
  };

  // 4A. Outer 3 Side Walls of TopHalf
  buildOuterSawtoothWall(sideSplits[0], K_v, [Math.sqrt(3) / 2, 0, -0.5], true);
  buildOuterFlatWall(sideSplits[1], [0, 0, -1]);
  buildOuterSawtoothWall(sideSplits[2], S_h, [-Math.sqrt(3) / 2, 0, -0.5], false);

  // 4B. Middle Split Seam Wall along z = -zCut (Side 3: V3_cut -> V0_cut, +Z normal)
  {
    const s = sideSplits[3];
    const midNormal: [number, number, number] = [0, 0, 1];
    const bV3: [number, number, number] = [s.cA.x, hSlot, -zCut];
    const bV0: [number, number, number] = [s.cB.x, hSlot, -zCut];
    const yHcut = yFloor + evalSawtooth(tMin, S_h, rDepth);
    const pV3: [number, number, number] = [-R + xInset, yHcut, -zCut];
    const pMhoriz: [number, number, number] = [xInset, yHcut, -zCut];

    // x breakpoints across [xInset, R - xInset] for vertical wing sawtooth profile
    const xRaw: number[] = [xInset];
    for (let k = 1; k < 2 * S_v; k++) {
      const xk = (k / (2 * S_v)) * R;
      if (xk > xInset + 1e-7 && xk < R - xInset - 1e-7) xRaw.push(xk);
    }
    if (R / 2 > xInset + 1e-7 && R / 2 < R - xInset - 1e-7 && !xRaw.some((v) => Math.abs(v - R / 2) < 1e-7)) {
      xRaw.push(R / 2);
      xRaw.sort((a, b) => a - b);
    }
    xRaw.push(R - xInset);

    const splitVpts: [number, number, number][] = xRaw.map((xv) => [
      xv,
      yFloor + evalSawtooth(xv / R, S_v, rDepth),
      -zCut,
    ]);
    const pMvert = splitVpts[0];
    const yMid = 0.5 * (hSlot + yFloor);
    const mMid: [number, number, number] = [xInset, yMid, -zCut];
    const mSplit: [number, number, number][] = [
      mMid,
      ...splitVpts.slice(1, -1).map((vp): [number, number, number] => [vp[0], yMid, -zCut]),
    ];

    // Left panel [-R+xInset .. xInset]
    addTriWithNormal(bV3, pMhoriz, pV3, midNormal);
    if (Math.abs(pMhoriz[1] - pMvert[1]) > 1e-6) {
      addTriWithNormal(bV3, pMvert, pMhoriz, midNormal);
    }
    addTriWithNormal(bV3, mMid, pMvert, midNormal);

    // Upper belt across [xInset .. R - xInset] using interior mSplit nodes (keeping right edge bV0 -> splitVpts[last] unsplit)
    for (let k = 0; k < splitVpts.length - 2; k++) {
      addTriWithNormal(mSplit[k], mSplit[k + 1], splitVpts[k + 1], midNormal);
      addTriWithNormal(mSplit[k], splitVpts[k + 1], splitVpts[k], midNormal);
    }
    const lastM = mSplit[mSplit.length - 1];
    addTriWithNormal(lastM, bV0, splitVpts[splitVpts.length - 1], midNormal);
    addTriWithNormal(lastM, splitVpts[splitVpts.length - 1], splitVpts[splitVpts.length - 2], midNormal);

    // Lower belt (hSlot .. yMid) connecting [bV3, (bK0, bK1), bV0] to mSplit without overlaps
    if (s.hasSlot) {
      const bK0: [number, number, number] = [s.k0.x, hSlot, -zCut];
      const bK1: [number, number, number] = [s.k1.x, hSlot, -zCut];
      addTriWithNormal(bV3, bK0, mMid, midNormal);
      addTriWithNormal(bK0, bK1, mMid, midNormal);
      let iR = 0;
      while (iR < mSplit.length - 1 && mSplit[iR][0] < s.k1.x) iR++;
      for (let i = 0; i < iR; i++) {
        addTriWithNormal(bK1, mSplit[i + 1], mSplit[i], midNormal);
      }
      addTriWithNormal(bK1, bV0, mSplit[iR], midNormal);
      for (let i = iR; i < mSplit.length - 1; i++) {
        addTriWithNormal(bV0, mSplit[i + 1], mSplit[i], midNormal);
      }
    } else {
      addTriWithNormal(bV3, bV0, mMid, midNormal);
      for (let i = 0; i < mSplit.length - 1; i++) {
        addTriWithNormal(bV0, mSplit[i + 1], mSplit[i], midNormal);
      }
    }
  }

  // 5. Top Relief Surface (Top Half, z <= -zCut)
  const T_mitre = buildUnionMitreBreakpoints(S_h, K_v, rDepth);

  // 5A. Primary Horizontal Slatted Wing (O_cut -> V1 -> V2 -> V3_cut)
  for (let j = 0; j < 2 * S_h; j++) {
    const rawT0 = j / (2 * S_h);
    const rawT1 = (j + 1) / (2 * S_h);
    if (rawT1 <= tMin + 1e-7) continue;
    const t0 = Math.max(tMin, rawT0);
    const t1 = rawT1;

    const y0 = yFloor + evalSawtooth(t0, S_h, rDepth);
    const y1 = yFloor + evalSawtooth(t1, S_h, rDepth);

    const l0: [number, number, number] = [-R + t0 * (R / 2), y0, -t0 * H];
    const l1: [number, number, number] = [-R + t1 * (R / 2), y1, -t1 * H];

    const mitreTs = T_mitre.filter((t) => t >= t0 - 1e-9 && t <= t1 + 1e-9);
    if (mitreTs.length === 0 || Math.abs(mitreTs[0] - t0) > 1e-7) mitreTs.unshift(t0);
    else mitreTs[0] = t0;
    if (Math.abs(mitreTs[mitreTs.length - 1] - t1) > 1e-7) mitreTs.push(t1);
    else mitreTs[mitreTs.length - 1] = t1;

    const rPts: [number, number, number][] = mitreTs.map((t) => [
      t * (R / 2),
      yFloor + evalSawtooth(t, S_h, rDepth),
      -t * H,
    ]);

    for (let k = 0; k < rPts.length - 1; k++) {
      addTriWithNormal(l0, rPts[k], rPts[k + 1], [0, 1, 0]);
    }
    addTriWithNormal(l0, rPts[rPts.length - 1], l1, [0, 1, 0]);
  }

  // 5B. Secondary Vertical Slatted Wing (x ∈ [xInset, R - xInset], bottom z = -zCut)
  {
    const xBreaksSet = new Set<number>([xInset, R / 2, R - xInset]);
    for (let m = 1; m < 2 * S_v; m++) {
      const xm = (m / (2 * S_v)) * R;
      if (xm > xInset + 1e-7 && xm < R - xInset - 1e-7) xBreaksSet.add(xm);
    }
    const xBreaks = Array.from(xBreaksSet).sort((a, b) => a - b);

    for (let m = 0; m < xBreaks.length - 1; m++) {
      const x0 = xBreaks[m];
      const x1 = xBreaks[m + 1];
      if (x1 - x0 < 1e-7) continue;

      const y0 = yFloor + evalSawtooth(x0 / R, S_v, rDepth);
      const y1 = yFloor + evalSawtooth(x1 / R, S_v, rDepth);

      const b0: [number, number, number] = [x0, y0, -zCut];
      const b1: [number, number, number] = [x1, y1, -zCut];

      const isInner = x1 <= R / 2 + 1e-7;
      if (isInner) {
        const u0 = x0 / (R / 2);
        const u1 = x1 / (R / 2);
        const mitreUs = T_mitre.filter((t) => t >= u0 - 1e-9 && t <= u1 + 1e-9);
        if (mitreUs.length === 0 || Math.abs(mitreUs[0] - u0) > 1e-7) mitreUs.unshift(u0);
        else mitreUs[0] = u0;
        if (Math.abs(mitreUs[mitreUs.length - 1] - u1) > 1e-7) mitreUs.push(u1);
        else mitreUs[mitreUs.length - 1] = u1;

        const uPts: [number, number, number][] = mitreUs.map((u) => [
          u * (R / 2),
          yFloor + evalSawtooth(u, K_v, rDepth),
          -u * H,
        ]);

        if (m === 0) {
          for (let k = 0; k < uPts.length - 1; k++) {
            addTriWithNormal(uPts[k], b1, uPts[k + 1], [0, 1, 0]);
          }
        } else {
          for (let k = 0; k < uPts.length - 1; k++) {
            addTriWithNormal(b0, uPts[k + 1], uPts[k], [0, 1, 0]);
          }
          addTriWithNormal(b0, b1, uPts[uPts.length - 1], [0, 1, 0]);
        }
      } else {
        const s0 = (x0 - R / 2) / (R / 2);
        const s1 = (x1 - R / 2) / (R / 2);
        const zOut0 = -(1 - s0) * H;
        const zOut1 = -(1 - s1) * H;
        const o0: [number, number, number] = [x0, y0, zOut0];
        const o1: [number, number, number] = [x1, y1, zOut1];

        if (m === xBreaks.length - 2) {
          addTriWithNormal(b0, o1, o0, [0, 1, 0]);
        } else {
          addTriWithNormal(b0, b1, o1, [0, 1, 0]);
          addTriWithNormal(b0, o1, o0, [0, 1, 0]);
        }
      }
    }
  }

  // 5C. Vertical Diagonal Mitre Step Walls along M_cut -> V1
  const dirToVertWing: [number, number, number] = [H, 0, R / 2];
  const dirToHorizWing: [number, number, number] = [-H, 0, -R / 2];

  for (let i = 0; i < T_mitre.length - 1; i++) {
    const rawT0 = T_mitre[i];
    const rawT1 = T_mitre[i + 1];
    if (rawT1 <= tMin + 1e-7) continue;
    const t0 = Math.max(tMin, rawT0);
    const t1 = rawT1;

    const x0 = t0 * (R / 2);
    const z0 = -t0 * H;
    const x1 = t1 * (R / 2);
    const z1 = -t1 * H;

    const yH0 = yFloor + evalSawtooth(t0, S_h, rDepth);
    const yV0 = yFloor + evalSawtooth(t0, K_v, rDepth);
    const yH1 = yFloor + evalSawtooth(t1, S_h, rDepth);
    const yV1 = yFloor + evalSawtooth(t1, K_v, rDepth);

    const d0 = yH0 - yV0;
    const d1 = yH1 - yV1;
    const abs0 = Math.abs(d0);
    const abs1 = Math.abs(d1);
    if (abs0 < 1e-6 && abs1 < 1e-6) continue;

    const pH0: [number, number, number] = [x0, yH0, z0];
    const pV0: [number, number, number] = [x0, yV0, z0];
    const pH1: [number, number, number] = [x1, yH1, z1];
    const pV1: [number, number, number] = [x1, yV1, z1];

    const horizHigher = d0 + d1 > 0;
    const normalDir = horizHigher ? dirToVertWing : dirToHorizWing;

    if (abs0 < 1e-6) {
      addTriWithNormal(pH0, pH1, pV1, normalDir);
    } else if (abs1 < 1e-6) {
      addTriWithNormal(pH0, pV0, pV1, normalDir);
    } else {
      addTriWithNormal(pH0, pV0, pV1, normalDir);
      addTriWithNormal(pH0, pV1, pH1, normalDir);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates BOTH separate mirrored Half-Hexagon geometries (`topHalf` at z <= -seamHalfGap and `bottomHalf` at z >= +seamHalfGap),
 * each equipped with its middle dual-ducktail connector slot at (0, -seamHalfGap) along the center split edge.
 */
export function createHexSlatTilePairGeometries(
  diameter: number = 180,
  slatCount: number = 6,
  ribDepth: number = 6,
  baseThickness: number = 9,
  hasOuterConnectors: boolean = true,
  connectorDepth: number = 8.0,
  connectorNeck: number = 6.0,
  connectorWidth: number = 14.0,
  connectorHeight: number = 6.0,
  seamHalfGap: number = 0.25
): { topHalf: THREE.BufferGeometry; bottomHalf: THREE.BufferGeometry } {
  const topHalf = createHexSlatHalfGeometry(
    diameter,
    slatCount,
    ribDepth,
    baseThickness,
    hasOuterConnectors,
    true, // Middle connector is ALWAYS active to join the 2 halves
    connectorDepth,
    connectorNeck,
    connectorWidth,
    connectorHeight,
    seamHalfGap
  );
  const bottomHalf = mirrorGeometryZ(topHalf);
  return { topHalf, bottomHalf };
}

export interface HexClusterCoord {
  id: string;
  col: number;
  row: number;
  q: number;
  r: number;
}

/**
 * Computes axial honeycomb coordinates (flat-top orientation) for 1, 3, 7, or 10 tiles centered at origin.
 */
export function getHexSlatClusterCoords(layout: number): HexClusterCoord[] {
  const safeLayout = layout === 1 || layout === 3 || layout === 10 ? layout : 7;

  const axialList: Array<[number, number]> =
    safeLayout === 1
      ? [[0, 0]]
      : safeLayout === 3
      ? [
          [0, 0],
          [1, -1],
          [1, 0],
        ]
      : safeLayout === 7
      ? [
          [0, 0],
          [0, -1],
          [1, -1],
          [1, 0],
          [0, 1],
          [-1, 1],
          [-1, 0],
        ]
      : [
          [-1, 0],
          [-1, 1],
          [0, -1],
          [0, 0],
          [0, 1],
          [0, 2],
          [1, -2],
          [1, -1],
          [1, 0],
          [1, 1],
        ];

  return axialList.map(([q, r], idx) => ({
    id: `hexslat-${q}-${r}`,
    col: idx,
    row: 0,
    q,
    r,
  }));
}

export function getHexSlatParams(config: GridConfig) {
  const rawLayout = config.hexSlatLayout ?? 7;
  const layout = rawLayout === 1 || rawLayout === 3 || rawLayout === 10 ? rawLayout : 7;
  const diameter = Math.max(80, Math.min(350, config.hexSlatDiameter ?? 180));
  const slatCount = Math.max(3, Math.min(12, Math.round(config.hexSlatCount ?? 6)));
  const ribDepth = Math.max(2, Math.min(18, config.hexSlatDepth ?? 6));
  const baseThickness = Math.max(5, Math.min(25, config.hexSlatBaseThickness ?? 9));
  const gap = Math.max(0, Math.min(2.0, config.hexSlatGap ?? 0.5));

  const isModular = config.mode === 'modular';
  // Outer 6 perimeter connectors are Modular-only; middle half-to-half connector is ALWAYS enabled
  const hasOuterConnector = isModular && (config.showHexConnector ?? true);
  const pocket = resolveHexSlatPocketDims(
    diameter,
    baseThickness,
    config.hexConnectorDepth ?? 8.0,
    config.hexConnectorNeck ?? 6.0,
    config.hexConnectorWidth ?? 14.0,
    config.hexConnectorHeight ?? 6.0
  );
  const cTol = config.hexConnectorTolerance ?? 0.15;

  const effectiveBase = Math.max(baseThickness, pocket.hSlot + 1.5);
  const totalHeight = effectiveBase + ribDepth;

  const R = diameter / 2;
  const H = (R * Math.sqrt(3)) / 2;
  const horizPitch = H / slatCount;
  const halfSplitPreviewOffset = Math.max(0, Math.min(35, config.explodedLift ?? 0));
  const splitMode: LegacyAmsSplitMode =
    config.amsSplitMode === 'elevation' ? 'elevation' : 'unified';
  const baseColor = config.amsBaseColor ?? '#cbd5e1';

  return {
    layout,
    diameter,
    R,
    H,
    slatCount,
    ribDepth,
    baseThickness: effectiveBase,
    totalHeight,
    horizPitch,
    gap,
    isModular,
    hasOuterConnector,
    halfSplitPreviewOffset,
    cDepth: pocket.dPocket,
    cNeck: pocket.wNeck,
    cWidth: pocket.wBase,
    cHeight: pocket.hSlot,
    cTol,
    splitMode,
    baseColor,
  };
}

function getClusterWorldPositions(
  diameter: number,
  gap: number,
  layout: number
): { positions: Map<string, Pt2>; boundsWidth: number; boundsDepth: number } {
  const coords = getHexSlatClusterCoords(layout);
  const R = diameter / 2;
  const H = (R * Math.sqrt(3)) / 2;
  const centerDist = 2 * H + gap;
  const rawPts = coords.map((c) => ({
    id: c.id,
    x: centerDist * (Math.sqrt(3) / 2) * c.q,
    z: centerDist * (0.5 * c.q + c.r),
  }));

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  rawPts.forEach((pt) => {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.z < minZ) minZ = pt.z;
    if (pt.z > maxZ) maxZ = pt.z;
  });

  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;

  const map = new Map<string, Pt2>();
  rawPts.forEach((pt) => {
    map.set(pt.id, { x: pt.x - cx, z: pt.z - cz });
  });

  return {
    positions: map,
    boundsWidth: maxX - minX + diameter,
    boundsDepth: maxZ - minZ + 2 * H,
  };
}

export const hexSlatGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getHexSlatParams(config);
    const { positions, boundsWidth, boundsDepth } = getClusterWorldPositions(
      p.diameter,
      p.gap,
      p.layout
    );

    const seamHalfGap = p.gap >= 0.08 ? p.gap * 0.5 : 0.02;
    const { topHalf, bottomHalf } = createHexSlatTilePairGeometries(
      p.diameter,
      p.slatCount,
      p.ribDepth,
      p.baseThickness,
      p.hasOuterConnector,
      p.cDepth,
      p.cNeck,
      p.cWidth,
      p.cHeight,
      seamHalfGap
    );

    const splitZ = p.halfSplitPreviewOffset * 0.5;
    const meshes: PreviewMeshSpec[] = [];
    const keyGeom = createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap);

    let topPocketDebugGeom: THREE.BufferGeometry | null = null;
    let botPocketDebugGeom: THREE.BufferGeometry | null = null;
    if (config.showConnectorDebug) {
      const H = (p.R * Math.sqrt(3)) / 2;
      const canonCorners: Pt2[] = [
        { x: p.R, z: 0 },
        { x: p.R / 2, z: -H },
        { x: -p.R / 2, z: -H },
        { x: -p.R, z: 0 },
      ];
      const topPocketDefs: Array<{
        mx: number;
        mz: number;
        inX: number;
        inZ: number;
        tx: number;
        tz: number;
      }> = [];
      const botPocketDefs: typeof topPocketDefs = [];
      for (let i = 0; i < 4; i++) {
        const isMiddleEdge = i === 3;
        if (!isMiddleEdge && !p.hasOuterConnector) continue;
        if (isMiddleEdge) {
          topPocketDefs.push({ mx: 0, mz: -seamHalfGap, inX: 0, inZ: -1, tx: 1, tz: 0 });
          botPocketDefs.push({ mx: 0, mz: seamHalfGap, inX: 0, inZ: 1, tx: 1, tz: 0 });
        } else {
          const cA = canonCorners[i];
          const cB = canonCorners[(i + 1) % 4];
          const mx = (cA.x + cB.x) * 0.5;
          const mz = (cA.z + cB.z) * 0.5;
          const edgeLen = Math.hypot(cB.x - cA.x, cB.z - cA.z) || 1;
          const tx = (cB.x - cA.x) / edgeLen;
          const tz = (cB.z - cA.z) / edgeLen;
          const inX = tz;
          const inZ = -tx;
          topPocketDefs.push({ mx, mz, inX, inZ, tx, tz });
          botPocketDefs.push({ mx, mz: -mz, inX, inZ: -inZ, tx, tz: -tz });
        }
      }
      topPocketDebugGeom = createDucktailPocketsDebugGeometry(
        topPocketDefs,
        p.cDepth,
        p.cNeck,
        p.cWidth,
        p.cHeight
      );
      botPocketDebugGeom = createDucktailPocketsDebugGeometry(
        botPocketDefs,
        p.cDepth,
        p.cNeck,
        p.cWidth,
        p.cHeight
      );
    }

    const splitY = Math.max(1.8, p.baseThickness - 0.6);
    const splitTop =
      p.splitMode === 'elevation' ? splitWatertightGeometryAtY(topHalf, splitY) : null;
    const splitBot =
      p.splitMode === 'elevation' ? splitWatertightGeometryAtY(bottomHalf, splitY) : null;

    const positionedHexes: Array<{ id: string; x: number; z: number }> = [];

    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      const dir = ((cell.angleDirection ?? 0) % 6 + 6) % 6;
      const rotY = (-dir * Math.PI) / 3;
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);

      const topDx = -splitZ * sinR;
      const topDz = -splitZ * cosR;
      const botDx = splitZ * sinR;
      const botDz = splitZ * cosR;
      positionedHexes.push({ id: cell.id, x: pos.x, z: pos.z });

      const commonMaterial = {
        kind: 'color' as const,
        color: cell.color || config.activeColor || '#e2e8f0',
        metalness: 0.06,
        roughness: 0.68,
      };
      const baseMaterial = {
        kind: 'color' as const,
        color: p.baseColor,
        metalness: 0.08,
        roughness: 0.56,
      };
      const commonUserData = {
        cellId: cell.id,
        col: cell.col + 1,
        row: 1,
        height: Number(p.totalHeight.toFixed(1)),
        tierIndex: dir,
        angleDirection: dir,
      };

      if (splitTop && splitBot) {
        meshes.push({
          id: `${cell.id}-top-base`,
          geometry: splitTop.lower.clone(),
          material: baseMaterial,
          position: [pos.x + topDx, 0, pos.z + topDz],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'fixed',
          userData: commonUserData,
        });
        meshes.push({
          id: `${cell.id}-bot-base`,
          geometry: splitBot.lower.clone(),
          material: baseMaterial,
          position: [pos.x + botDx, 0, pos.z + botDz],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'fixed',
          userData: commonUserData,
        });
        meshes.push({
          id: `${cell.id}-top`,
          geometry: splitTop.upper.clone(),
          material: commonMaterial,
          position: [pos.x + topDx, config.explodedLift ?? 0, pos.z + topDz],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'vertical',
          baseY: 0,
          userData: commonUserData,
        });
        meshes.push({
          id: `${cell.id}-bot`,
          geometry: splitBot.upper.clone(),
          material: commonMaterial,
          position: [pos.x + botDx, config.explodedLift ?? 0, pos.z + botDz],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'vertical',
          baseY: 0,
          userData: commonUserData,
        });
      } else {
        meshes.push({
          id: `${cell.id}-top`,
          geometry: topHalf.clone(),
          material: commonMaterial,
          position: [pos.x + topDx, 0, pos.z + topDz],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'fixed',
          userData: commonUserData,
        });

        meshes.push({
          id: `${cell.id}-bot`,
          geometry: bottomHalf.clone(),
          material: commonMaterial,
          position: [pos.x + botDx, 0, pos.z + botDz],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'fixed',
          userData: commonUserData,
        });
      }

      if (config.showConnectorDebug && topPocketDebugGeom && botPocketDebugGeom) {
        meshes.push({
          id: `${cell.id}-debug-f-top`,
          geometry: topPocketDebugGeom.clone(),
          material: { kind: 'debug-female' },
          position: [pos.x + topDx, 0, pos.z + topDz],
          rotation: [0, rotY, 0],
          castShadow: false,
          receiveShadow: false,
          explodedBehavior: 'fixed',
        });
        meshes.push({
          id: `${cell.id}-debug-f-bot`,
          geometry: botPocketDebugGeom.clone(),
          material: { kind: 'debug-female' },
          position: [pos.x + botDx, 0, pos.z + botDz],
          rotation: [0, rotY, 0],
          castShadow: false,
          receiveShadow: false,
          explodedBehavior: 'fixed',
        });
        meshes.push({
          id: `${cell.id}-debug-m-mid`,
          geometry: keyGeom.clone(),
          material: { kind: 'debug-male' },
          position: [pos.x, 0, pos.z],
          rotation: [0, rotY + Math.PI / 2, 0],
          castShadow: false,
          receiveShadow: false,
          explodedBehavior: 'fixed',
        });
      } else if (cell.col === 0 && p.halfSplitPreviewOffset >= 3) {
        // When Inspect Split is active (split >= 3mm), show the middle bowtie key seated inside the center gap of Tile #1!
        meshes.push({
          id: `${cell.id}-midkey`,
          geometry: keyGeom.clone(),
          material: {
            kind: 'color',
            color: '#38bdf8',
            metalness: 0.3,
            roughness: 0.35,
          },
          position: [pos.x, 0, pos.z],
          rotation: [0, rotY + Math.PI / 2, 0],
          castShadow: true,
          receiveShadow: false,
          explodedBehavior: 'fixed',
        });
      }
    });

    topHalf.dispose();
    bottomHalf.dispose();
    if (splitTop) {
      splitTop.lower.dispose();
      splitTop.upper.dispose();
    }
    if (splitBot) {
      splitBot.lower.dispose();
      splitBot.upper.dispose();
    }
    topPocketDebugGeom?.dispose();
    botPocketDebugGeom?.dispose();

    if (config.showConnectorDebug && p.hasOuterConnector) {
      const neighborDist = 2 * p.H + p.gap;
      for (let i = 0; i < positionedHexes.length; i++) {
        for (let j = i + 1; j < positionedHexes.length; j++) {
          const a = positionedHexes[i];
          const b = positionedHexes[j];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const d = Math.hypot(dx, dz);
          if (Math.abs(d - neighborDist) < 0.6) {
            meshes.push({
              id: `hexslat-debug-m-outer-${a.id}-${b.id}`,
              geometry: keyGeom.clone(),
              material: { kind: 'debug-male' },
              position: [(a.x + b.x) * 0.5, 0, (a.z + b.z) * 0.5],
              rotation: [0, -Math.atan2(dz, dx), 0],
              castShadow: false,
              receiveShadow: false,
              explodedBehavior: 'fixed',
            });
          }
        }
      }
    }

    // Always display 1 standalone key next to the cluster (joins 2 halves at middle + modular siblings)
    const standaloneKeyOffset = Math.max(18, p.halfSplitPreviewOffset * 0.7 + 18);
    meshes.push({
      id: 'hexslat-key-single',
      geometry: keyGeom.clone(),
      material: config.showConnectorDebug
        ? { kind: 'debug-male' }
        : {
            kind: 'color',
            color: '#38bdf8',
            metalness: 0.3,
            roughness: 0.35,
          },
      position: [boundsWidth / 2 + standaloneKeyOffset, 0, 0],
      rotation: [0, 0, 0],
      castShadow: !config.showConnectorDebug,
      receiveShadow: false,
      explodedBehavior: 'fixed',
      baseY: 0,
    });
    keyGeom.dispose();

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
    const p = getHexSlatParams(config);
    const { positions, boundsWidth } = getClusterWorldPositions(p.diameter, p.gap, p.layout);
    const parts: ExportPartSpec[] = [];

    if (target === 'key-stl') {
      parts.push({
        name: 'Dual_Ducktail_Connector_Key',
        geometry: createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap),
        hexColor: '#38bdf8',
      });
      return {
        parts,
        filename: `norholm_hexslat_connector_key_tol_${p.cTol.toFixed(2)}mm.stl`,
      };
    }

    const splitY = Math.max(1.8, p.baseThickness - 0.6);

    if (target === 'blocks-stl') {
      const seamHalfGap = p.gap >= 0.08 ? p.gap * 0.5 : 0.02;
      // Single Hexagon Master Print Plate: 2 separate mirrored half-parts spaced cleanly + 1 middle connector key
      const { topHalf, bottomHalf } = createHexSlatTilePairGeometries(
        p.diameter,
        p.slatCount,
        p.ribDepth,
        p.baseThickness,
        p.hasOuterConnector,
        p.cDepth,
        p.cNeck,
        p.cWidth,
        p.cHeight,
        seamHalfGap
      );
      const reliefColor = cells[0]?.color || config.activeColor || '#e2e8f0';

      if (p.splitMode === 'elevation') {
        const sTop = splitWatertightGeometryAtY(topHalf, splitY);
        const sBot = splitWatertightGeometryAtY(bottomHalf, splitY);
        topHalf.dispose();
        bottomHalf.dispose();
        sTop.lower.dispose();
        sBot.lower.dispose();
        sTop.upper.translate(0, 0, -4);
        sBot.upper.translate(0, 0, 4);
        parts.push({
          name: `HexSlat_Relief_TopHalf_${p.diameter}mm_${p.slatCount}slats`,
          geometry: sTop.upper,
          hexColor: reliefColor,
        });
        parts.push({
          name: `HexSlat_Relief_BottomHalf_${p.diameter}mm_${p.slatCount}slats`,
          geometry: sBot.upper,
          hexColor: reliefColor,
        });
      } else {
        topHalf.translate(0, 0, -4);
        bottomHalf.translate(0, 0, 4);
        parts.push({
          name: `HexSlat_Half_Top_${p.diameter}mm_${p.slatCount}slats`,
          geometry: topHalf,
          hexColor: reliefColor,
        });
        parts.push({
          name: `HexSlat_Half_Bottom_${p.diameter}mm_${p.slatCount}slats`,
          geometry: bottomHalf,
          hexColor: reliefColor,
        });
      }
      parts.push({
        name: 'Dual_Ducktail_Middle_Connector_Key',
        geometry: createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap),
        position: [p.diameter / 2 + 20, 0, 0],
        hexColor: '#38bdf8',
      });

      return {
        parts,
        filename: `norholm_hexslat_2halves_with_key_${p.diameter}mm.stl`,
      };
    }

    const seamHalfGap = p.gap >= 0.08 ? p.gap * 0.5 : 0.02;
    const { topHalf, bottomHalf } = createHexSlatTilePairGeometries(
      p.diameter,
      p.slatCount,
      p.ribDepth,
      p.baseThickness,
      p.hasOuterConnector,
      p.cDepth,
      p.cNeck,
      p.cWidth,
      p.cHeight,
      seamHalfGap
    );
    const splitTop =
      p.splitMode === 'elevation' ? splitWatertightGeometryAtY(topHalf, splitY) : null;
    const splitBot =
      p.splitMode === 'elevation' ? splitWatertightGeometryAtY(bottomHalf, splitY) : null;

    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      const dir = ((cell.angleDirection ?? 0) % 6 + 6) % 6;
      const rotY = (-dir * Math.PI) / 3;
      const reliefColor = cell.color || config.activeColor || '#e2e8f0';

      if (splitTop && splitBot) {
        if (target === 'base-stl' || target === '3mf' || target === 'all-stl') {
          const tBase = splitTop.lower.clone();
          tBase.rotateY(rotY);
          tBase.translate(pos.x, 0, pos.z);
          parts.push({
            name: `HexSlat_${cell.id}_TopBase_${dir * 60}deg`,
            geometry: tBase,
            hexColor: p.baseColor,
          });
          const bBase = splitBot.lower.clone();
          bBase.rotateY(rotY);
          bBase.translate(pos.x, 0, pos.z);
          parts.push({
            name: `HexSlat_${cell.id}_BottomBase_${dir * 60}deg`,
            geometry: bBase,
            hexColor: p.baseColor,
          });
        }
        if (target === '3mf' || target === 'all-stl') {
          const tRelief = splitTop.upper.clone();
          tRelief.rotateY(rotY);
          tRelief.translate(pos.x, 0, pos.z);
          parts.push({
            name: `HexSlat_${cell.id}_TopRelief_${dir * 60}deg`,
            geometry: tRelief,
            hexColor: reliefColor,
          });
          const bRelief = splitBot.upper.clone();
          bRelief.rotateY(rotY);
          bRelief.translate(pos.x, 0, pos.z);
          parts.push({
            name: `HexSlat_${cell.id}_BottomRelief_${dir * 60}deg`,
            geometry: bRelief,
            hexColor: reliefColor,
          });
        }
      } else {
        const topGeom = topHalf.clone();
        topGeom.rotateY(rotY);
        topGeom.translate(pos.x, 0, pos.z);

        const botGeom = bottomHalf.clone();
        botGeom.rotateY(rotY);
        botGeom.translate(pos.x, 0, pos.z);

        parts.push({
          name: `HexSlat_${cell.id}_TopHalf_${dir * 60}deg`,
          geometry: topGeom,
          hexColor: reliefColor,
        });
        parts.push({
          name: `HexSlat_${cell.id}_BottomHalf_${dir * 60}deg`,
          geometry: botGeom,
          hexColor: reliefColor,
        });
      }
    });

    topHalf.dispose();
    bottomHalf.dispose();
    if (splitTop) {
      splitTop.lower.dispose();
      splitTop.upper.dispose();
    }
    if (splitBot) {
      splitBot.lower.dispose();
      splitBot.upper.dispose();
    }

    // Include standalone Dual Ducktail Key in 3MF & Complete Assembly STL (always needed for middle join!)
    if (target === '3mf' || target === 'all-stl') {
      parts.push({
        name: 'Dual_Ducktail_Connector_Key',
        geometry: createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap),
        position: [boundsWidth / 2 + 25, 0, 0],
        hexColor: '#38bdf8',
      });
    }

    return {
      parts,
      filename:
        target === '3mf'
          ? `norholm_hexslat_${p.layout}tiles_2halves_${p.diameter}mm.3mf`
          : target === 'base-stl'
          ? `norholm_hexslat_cluster_halves_${p.layout}tiles_${p.diameter}mm.stl`
          : `norholm_hexslat_assembly_${p.layout}tiles_${p.diameter}mm.stl`,
    };
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getHexSlatParams(config);
    const items: TelemetryChip[] = [
      { label: 'Cluster', value: `${p.layout} Hex (${p.layout * 2} Halves)` },
      { label: 'Hex Dia', value: `Ø${p.diameter} mm`, accent: 'cyan' },
      { label: 'Slats / Depth', value: `${p.slatCount}/half · ${p.ribDepth}mm` },
      { label: 'Center Split', value: '2 Halves + Key (|><|)', accent: 'emerald' },
      {
        label: 'Outer Edges',
        value: p.hasOuterConnector ? '6× Slots (|><|)' : 'Smooth (Standard)',
        accent: p.hasOuterConnector ? 'emerald' : 'default',
      },
      {
        label: 'Key Tol',
        value: `±${p.cTol.toFixed(2)}mm`,
        accent: 'emerald',
      },
      {
        label: 'AMS',
        value: p.splitMode === 'elevation' ? '2-Tone Split' : 'Unified',
        accent: p.splitMode === 'elevation' ? 'amber' : 'default',
      },
    ];

    return {
      items,
      dimensionsSummary: `${p.layout * 2} Halves · Ø${p.diameter}mm`,
      heightsSummary: `${p.slatCount} slats · ${p.totalHeight.toFixed(0)}mm`,
      presetsSummary: '6 Honeycomb Patterns',
      heightsSectionTitle: 'Mirrored Slat Relief',
      presetsSectionTitle: 'Honeycomb Rotation Presets',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: true,
      supportsColorPalette: true,
      customExportLabels: {
        baseTitle:
          p.splitMode === 'elevation' ? 'Base Half-Slabs Only (STL)' : 'All Cluster Half-Tiles (STL)',
        baseSubtitle:
          p.splitMode === 'elevation'
            ? `${p.layout * 2} bottom base half-slabs (${p.baseColor})`
            : `${p.layout * 2} split half-hex parts positioned as array`,
        blocksTitle:
          p.splitMode === 'elevation'
            ? 'Single Hex: Relief Halves + Key (STL)'
            : 'Single Hex: 2 Halves + Key (STL)',
        blocksSubtitle:
          p.splitMode === 'elevation'
            ? 'Upper relief TopHalf + BottomHalf + middle key'
            : `TopHalf + BottomHalf + middle connector key`,
        allTitle: 'Complete Assembly (STL)',
        allSubtitle: 'All 2-half hexagons + connector key combined',
      },
    };
  },
};
