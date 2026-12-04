/**
 * systems/wave/generator.ts
 * Pure CAD Generator Backend for the Parametric Wave Field Modular Wall Tile System.
 *
 * Features:
 * - Dual continuity engine:
 *   1. Global Wave Field ('global'): Evaluates one continuous mathematical surface across
 *      the full wall matrix (with C2-smooth seeded FBM organic noise) so ridges connect
 *      seamlessly across tile borders.
 *   2. Rotatable Siblings ('rotatable'): 4 repeatable edge-matched sibling wave motifs
 *      ('diagonal', 'ripple', 'cross', 'flow') that rotate 0°/90°/180°/270° cleanly.
 * - Adjustable Smoothness (0% distinct raised bands with flat valleys -> 100% smooth rolling waves)
 *   combined with 4 Relief Styles (Raised, Recessed, Symmetric, Layered Terraces).
 * - Optional Two-Tone AMS Base + Crest Elevation Split (independently watertight Base Slab
 *   + Sculpted Wave Relief Cap) alongside Unified single-piece tile export.
 * - Modular Mode: 4-sided centered Dual Ducktail slots (|><|) + standalone Bowtie Key STL
 *   with exact grid-matched perimeter vertices (0 T-junctions, 100% 2-manifold watertight).
 */

import * as THREE from 'three';
import {
  CellData,
  GridConfig,
  WaveContinuityMode,
  WaveReliefStyle,
  WaveSiblingPattern,
  WaveSplitMode,
  WaveType,
} from '../../types/grid';
import {
  appendSquareGridBowtieDebugMeshes,
  createDualDucktailKeyGeometry,
} from '../../utils/cadPrimitives';
import { createBauhausBaseSlabGeometry } from '../bauhaus/generator';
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
import { WAVE_DEFAULT_BASE_COLOR, WAVE_DEFAULT_COLOR } from './defaults';

interface Pt2 {
  x: number;
  z: number;
}

export function getWaveParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(6, Math.round(config.waveCols ?? 3)));
  const rows = Math.max(1, Math.min(4, Math.round(config.waveRows ?? 3)));
  const tileSize = Math.max(80, Math.min(250, config.waveTileSize ?? 150));
  const gap = Math.max(0, Math.min(2.0, config.waveGap ?? 0.4));

  const continuityMode: WaveContinuityMode =
    config.waveContinuityMode === 'rotatable' ? 'rotatable' : 'global';
  const waveType: WaveType =
    config.waveType === 'cosine' ||
    config.waveType === 'multi' ||
    config.waveType === 'ripple' ||
    config.waveType === 'cross'
      ? config.waveType
      : 'sine';
  const reliefStyle: WaveReliefStyle =
    config.waveReliefStyle === 'recessed' ||
    config.waveReliefStyle === 'symmetric' ||
    config.waveReliefStyle === 'layered'
      ? config.waveReliefStyle
      : 'raised';

  const amplitude = Math.max(0.5, Math.min(8.0, config.waveAmplitude ?? 4.0));
  const frequency = Math.max(1.0, Math.min(10.0, config.waveFrequency ?? 3.0));
  const direction = Math.max(0, Math.min(180, config.waveDirection ?? 30));
  const phase = Math.max(0, Math.min(360, config.wavePhase ?? 45));
  const smoothness = Math.max(0.0, Math.min(1.0, config.waveSmoothness ?? 0.80));
  const randomness = Math.max(0.0, Math.min(1.0, config.waveRandomness ?? 0.20));
  const seed = Math.round(config.waveSeed ?? 101);
  const rawBase = Math.max(3.0, Math.min(15.0, config.waveBaseThickness ?? 7.5));
  const splitMode: WaveSplitMode =
    config.waveSplitMode === 'elevation' ? 'elevation' : 'unified';
  const baseColor = config.waveBaseColor ?? WAVE_DEFAULT_BASE_COLOR;
  const activePattern: WaveSiblingPattern = config.waveActivePattern ?? 'diagonal';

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
  const splitLip = splitMode === 'elevation' ? 0.8 : 0.0;
  const totalHeight = baseThickness + splitLip + amplitude * (1 + randomness * 0.25);

  return {
    cols,
    rows,
    tileSize,
    gap,
    continuityMode,
    waveType,
    reliefStyle,
    amplitude,
    frequency,
    direction,
    phase,
    smoothness,
    randomness,
    seed,
    baseThickness,
    splitMode,
    splitLip,
    baseColor,
    activePattern,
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

// Deterministic C2-smooth 2D value noise (zero external deps, continuous across tile seams)
function hash2(ix: number, iz: number, seed: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothValueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;

  // Quintic Hermite blend for C2 continuity
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);

  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);

  const v = a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  return v * 2 - 1;
}

function fbm2D(x: number, z: number, seed: number): number {
  return (
    0.66 * smoothValueNoise2D(x, z, seed) +
    0.34 * smoothValueNoise2D(x * 2.13 + 5.7, z * 2.13 - 3.9, seed + 19)
  );
}

export interface WaveEvalOptions {
  continuityMode: WaveContinuityMode;
  waveType: WaveType;
  reliefStyle: WaveReliefStyle;
  siblingPattern: WaveSiblingPattern;
  col: number;
  row: number;
  cols: number;
  rows: number;
  tileSize: number;
  amplitude: number;
  frequency: number;
  directionDeg: number;
  phaseDeg: number;
  smoothness: number;
  randomness: number;
  seed: number;
}

/**
 * Evaluates wave elevation height above baseline [0 .. ~amplitude * 1.25] at tile-local (lx, lz).
 */
export function evaluateWaveHeight(lx: number, lz: number, opts: WaveEvalOptions): number {
  const {
    continuityMode,
    waveType,
    reliefStyle,
    siblingPattern,
    col,
    row,
    cols,
    rows,
    tileSize,
    amplitude,
    frequency,
    directionDeg,
    phaseDeg,
    smoothness,
    randomness,
    seed,
  } = opts;

  const theta = (directionDeg * Math.PI) / 180;
  const phi = (phaseDeg * Math.PI) / 180;
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  let raw = 0;
  let ampMod = 1.0;

  if (continuityMode === 'global') {
    const worldX = (col - (cols - 1) * 0.5) * tileSize + lx;
    const worldZ = (row - (rows - 1) * 0.5) * tileSize + lz;
    const ux = worldX / tileSize;
    const vz = worldZ / tileSize;

    const warp = randomness > 0 ? randomness * 0.42 * fbm2D(ux * 0.9 + 1.3, vz * 0.9 - 0.7, seed) : 0;
    ampMod =
      randomness > 0
        ? 1.0 + randomness * 0.25 * fbm2D(ux * 0.6 - 3.1, vz * 0.6 + 2.4, seed + 41)
        : 1.0;

    if (waveType === 'cosine') {
      const proj = ux * cosT + vz * sinT;
      raw = Math.cos(2 * Math.PI * (frequency * proj + warp) + phi);
    } else if (waveType === 'multi') {
      const p1 = ux * cosT + vz * sinT;
      const p2 = ux * Math.cos(theta + 0.72) + vz * Math.sin(theta + 0.72);
      raw =
        0.62 * Math.sin(2 * Math.PI * (frequency * p1 + warp) + phi) +
        0.38 * Math.sin(2 * Math.PI * (frequency * 1.65 * p2 - warp * 0.65) + phi * 1.3);
    } else if (waveType === 'ripple') {
      const r = Math.hypot(ux, vz);
      raw = Math.sin(2 * Math.PI * (frequency * r + warp) - phi);
    } else if (waveType === 'cross') {
      const p1 = ux * cosT + vz * sinT;
      const p2 = -ux * sinT + vz * cosT;
      raw =
        0.5 *
        (Math.sin(2 * Math.PI * (frequency * p1 + warp) + phi) +
          Math.sin(2 * Math.PI * (frequency * p2 + warp * 0.8) + phi));
    } else {
      // 'sine'
      const proj = ux * cosT + vz * sinT;
      raw = Math.sin(2 * Math.PI * (frequency * proj + warp) + phi);
    }
  } else {
    // 'rotatable': edge-aligned repeatable sibling patterns in [-0.5 .. 0.5]^2 tile coords
    const nx = lx / tileSize;
    const nz = lz / tileSize;
    const fInt = Math.max(1, Math.round(frequency));
    const warp = randomness > 0 ? randomness * 0.24 * fbm2D(nx * 1.6, nz * 1.6, seed) : 0;
    ampMod =
      randomness > 0 ? 1.0 + randomness * 0.16 * fbm2D(nx * 1.2 + 2.0, nz * 1.2 - 1.5, seed + 29) : 1.0;

    if (siblingPattern === 'ripple') {
      const rCorner = Math.hypot(nx - 0.5, nz - 0.5);
      raw = Math.cos(2 * Math.PI * (fInt * rCorner + warp) + phi);
    } else if (siblingPattern === 'cross') {
      raw =
        0.5 *
        (Math.cos(2 * Math.PI * (fInt * nx + warp * 0.5) + phi) +
          Math.cos(2 * Math.PI * (fInt * nz + warp * 0.5) + phi));
    } else if (siblingPattern === 'flow') {
      const sCurve = 0.5 * (nx + nz) + 0.20 * Math.sin(Math.PI * (nx - nz));
      raw = Math.sin(2 * Math.PI * (fInt * sCurve + warp) + phi);
    } else {
      // 'diagonal': invariant along East<->West and South<->North under +90° CW sibling rotation!
      raw = Math.cos(2 * Math.PI * (fInt * (nx + nz) + warp) + phi);
    }
  }

  // Smoothness blending: 1.0 = smooth rolling sinusoid, 0.0 = distinct raised bands + flat valleys
  const rolling = Math.max(0, Math.min(1, 0.5 * (raw + 1)));
  const banded = raw <= 0 ? 0 : Math.pow(Math.min(1, raw), 1.35);
  const u = (1 - smoothness) * banded + smoothness * rolling;

  // Relief style sculpting
  let shaped = u;
  if (reliefStyle === 'raised') {
    shaped = Math.pow(u, 0.78);
  } else if (reliefStyle === 'recessed') {
    shaped = 1 - Math.pow(u, 0.78);
  } else if (reliefStyle === 'layered') {
    const levels = 5;
    const scaled = u * levels;
    const bandIdx = Math.min(levels - 1, Math.floor(scaled));
    const frac = scaled - bandIdx;
    // Crisp flat terrace plateau (78% of step) + smooth bevel riser (22% of step)
    const riser = frac > 0.78 ? (frac - 0.78) / 0.22 : 0;
    const smoothRiser = riser * riser * (3 - 2 * riser);
    shaped = (bandIdx + smoothRiser) / levels;
  }

  return Math.max(0, amplitude * shaped * Math.max(0.5, ampMod));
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

function buildMatchedGridCoords(
  hs: number,
  subdivisions: number,
  neckHalf: number | null
): { coords: number[]; idxNegNeck: number; idxPosNeck: number } {
  const pts: number[] = [];
  for (let i = 0; i <= subdivisions; i++) {
    pts.push(-hs + (i / subdivisions) * (2 * hs));
  }

  if (neckHalf !== null) {
    const targets = [-neckHalf, neckHalf];
    const filtered = pts.filter(
      (v) =>
        Math.abs(v) > hs - 0.5 ||
        targets.every((tgt) => Math.abs(v - tgt) >= 0.40)
    );
    filtered.push(-neckHalf, neckHalf);
    filtered.sort((a, b) => a - b);
    const idxNegNeck = filtered.findIndex((v) => Math.abs(v + neckHalf) < 1e-6);
    const idxPosNeck = filtered.findIndex((v) => Math.abs(v - neckHalf) < 1e-6);
    return { coords: filtered, idxNegNeck, idxPosNeck };
  }

  return { coords: pts, idxNegNeck: -1, idxPosNeck: -1 };
}

/**
 * Generates a 100% watertight 2-manifold Unified Parametric Wave Tile BufferGeometry
 * (from y = 0 up to baseThickness + waveHeight, with optional 4-sided ducktail pockets).
 */
export function createWaveTileGeometry(
  evalOpts: WaveEvalOptions,
  baseThickness: number = 7.5,
  hasConnector: boolean = true,
  connectorDepth: number = 8.0,
  connectorNeck: number = 6.0,
  connectorWidth: number = 14.0,
  connectorHeight: number = 5.5
): THREE.BufferGeometry {
  const S = Math.max(80, Math.min(250, evalOpts.tileSize));
  const hs = S / 2;
  const rawBase = Math.max(3.0, Math.min(15.0, baseThickness));
  const hSlot = hasConnector
    ? Math.min(Math.max(3.0, connectorHeight), Math.max(3.0, rawBase - 1.5))
    : 0;
  const effBase = hasConnector ? Math.max(rawBase, hSlot + 1.5) : rawBase;
  const yWallBottom = hasConnector ? hSlot : 0;

  const dPocket = Math.min(S * 0.16, Math.max(4.0, connectorDepth));
  const wNeck = Math.min(S * 0.14, Math.max(3.0, connectorNeck));
  const wBase = Math.min(
    S * 0.30,
    (hs - dPocket - 3.0) * 1.6,
    Math.max(wNeck + 2.0, connectorWidth)
  );

  const SUBDIV = 76;
  const { coords, idxNegNeck, idxPosNeck } = buildMatchedGridCoords(
    hs,
    SUBDIV,
    hasConnector ? wNeck * 0.5 : null
  );
  const K = coords.length - 1;

  const yGrid: number[][] = [];
  for (let i = 0; i <= K; i++) {
    const row: number[] = [];
    const x = coords[i];
    for (let j = 0; j <= K; j++) {
      const z = coords[j];
      row.push(effBase + evaluateWaveHeight(x, z, evalOpts));
    }
    yGrid.push(row);
  }

  const positions: number[] = [];

  // 1. Top Sculpted Wave Surface (+Y normal)
  for (let i = 0; i < K; i++) {
    const x0 = coords[i];
    const x1 = coords[i + 1];
    for (let j = 0; j < K; j++) {
      const z0 = coords[j];
      const z1 = coords[j + 1];
      const p00: [number, number, number] = [x0, yGrid[i][j], z0];
      const p10: [number, number, number] = [x1, yGrid[i + 1][j], z0];
      const p01: [number, number, number] = [x0, yGrid[i][j + 1], z1];
      const p11: [number, number, number] = [x1, yGrid[i + 1][j + 1], z1];

      if ((i + j) % 2 === 0) {
        addTriWithNormal(positions, p00, p01, p11, [0, 1, 0]);
        addTriWithNormal(positions, p00, p11, p10, [0, 1, 0]);
      } else {
        addTriWithNormal(positions, p00, p01, p10, [0, 1, 0]);
        addTriWithNormal(positions, p10, p01, p11, [0, 1, 0]);
      }
    }
  }

  interface SideDef {
    pts: Pt2[];
    yTops: number[];
    outNormal: [number, number, number];
    inDir: Pt2;
    tangent: Pt2;
    inCornerA: Pt2;
    inCornerB: Pt2;
  }

  const rIn = hs - dPocket - 1.5;
  const inNW: Pt2 = { x: -rIn, z: -rIn };
  const inSW: Pt2 = { x: -rIn, z: rIn };
  const inSE: Pt2 = { x: rIn, z: rIn };
  const inNE: Pt2 = { x: rIn, z: -rIn };

  const westPts: Pt2[] = coords.map((z) => ({ x: -hs, z }));
  const westYs: number[] = coords.map((_, j) => yGrid[0][j]);

  const southPts: Pt2[] = coords.map((x) => ({ x, z: hs }));
  const southYs: number[] = coords.map((_, i) => yGrid[i][K]);

  const eastPts: Pt2[] = [...coords].reverse().map((z) => ({ x: hs, z }));
  const eastYs: number[] = coords.map((_, j) => yGrid[K][K - j]);

  const northPts: Pt2[] = [...coords].reverse().map((x) => ({ x, z: -hs }));
  const northYs: number[] = coords.map((_, i) => yGrid[K - i][0]);

  const sides: SideDef[] = [
    {
      pts: westPts,
      yTops: westYs,
      outNormal: [-1, 0, 0],
      inDir: { x: 1, z: 0 },
      tangent: { x: 0, z: 1 },
      inCornerA: inNW,
      inCornerB: inSW,
    },
    {
      pts: southPts,
      yTops: southYs,
      outNormal: [0, 0, 1],
      inDir: { x: 0, z: -1 },
      tangent: { x: 1, z: 0 },
      inCornerA: inSW,
      inCornerB: inSE,
    },
    {
      pts: eastPts,
      yTops: eastYs,
      outNormal: [1, 0, 0],
      inDir: { x: -1, z: 0 },
      tangent: { x: 0, z: -1 },
      inCornerA: inSE,
      inCornerB: inNE,
    },
    {
      pts: northPts,
      yTops: northYs,
      outNormal: [0, 0, -1],
      inDir: { x: 0, z: 1 },
      tangent: { x: -1, z: 0 },
      inCornerA: inNE,
      inCornerB: inNW,
    },
  ];

  // 2. Upper Side Walls matching Top Relief perimeter 1:1
  for (const s of sides) {
    for (let m = 0; m < K; m++) {
      const a = s.pts[m];
      const b = s.pts[m + 1];
      const yA = s.yTops[m];
      const yB = s.yTops[m + 1];
      const bA: [number, number, number] = [a.x, yWallBottom, a.z];
      const bB: [number, number, number] = [b.x, yWallBottom, b.z];
      const tB: [number, number, number] = [b.x, yB, b.z];
      const tA: [number, number, number] = [a.x, yA, a.z];
      addTriWithNormal(positions, bA, bB, tB, s.outNormal);
      addTriWithNormal(positions, bA, tB, tA, s.outNormal);
    }
  }

  // 3. Lower Waist & Flat Bottom Cap
  if (!hasConnector) {
    const centerBot: [number, number, number] = [0, 0, 0];
    for (const s of sides) {
      for (let m = 0; m < K; m++) {
        const a = s.pts[m];
        const b = s.pts[m + 1];
        addTriWithNormal(positions, centerBot, [b.x, 0, b.z], [a.x, 0, a.z], [0, -1, 0]);
      }
    }
  } else {
    const yZero = 0;
    const hwBase = wBase * 0.5;

    addTriWithNormal(
      positions,
      [inNW.x, yZero, inNW.z],
      [inSW.x, yZero, inSW.z],
      [inSE.x, yZero, inSE.z],
      [0, -1, 0]
    );
    addTriWithNormal(
      positions,
      [inNW.x, yZero, inNW.z],
      [inSE.x, yZero, inSE.z],
      [inNE.x, yZero, inNE.z],
      [0, -1, 0]
    );

    for (const s of sides) {
      const firstNeckIdx = Math.min(idxNegNeck, idxPosNeck);
      const lastNeckIdx = Math.max(idxNegNeck, idxPosNeck);
      const k0 = s.pts[firstNeckIdx];
      const k1 = s.pts[lastNeckIdx];
      const mx = (k0.x + k1.x) * 0.5;
      const mz = (k0.z + k1.z) * 0.5;

      const k2: Pt2 = {
        x: mx + dPocket * s.inDir.x + hwBase * s.tangent.x,
        z: mz + dPocket * s.inDir.z + hwBase * s.tangent.z,
      };
      const k3: Pt2 = {
        x: mx + dPocket * s.inDir.x - hwBase * s.tangent.x,
        z: mz + dPocket * s.inDir.z - hwBase * s.tangent.z,
      };

      const k3Top: [number, number, number] = [k3.x, hSlot, k3.z];
      const k2Top: [number, number, number] = [k2.x, hSlot, k2.z];
      for (let m = firstNeckIdx; m < lastNeckIdx; m++) {
        const pM = s.pts[m];
        const pN = s.pts[m + 1];
        addTriWithNormal(positions, k3Top, [pM.x, hSlot, pM.z], [pN.x, hSlot, pN.z], [0, -1, 0]);
      }
      addTriWithNormal(positions, k3Top, [k1.x, hSlot, k1.z], k2Top, [0, -1, 0]);

      const extrudeVerticalSeg = (a: Pt2, b: Pt2, norm: [number, number, number]) => {
        const bA: [number, number, number] = [a.x, yZero, a.z];
        const bB: [number, number, number] = [b.x, yZero, b.z];
        const tB: [number, number, number] = [b.x, hSlot, b.z];
        const tA: [number, number, number] = [a.x, hSlot, a.z];
        addTriWithNormal(positions, bA, bB, tB, norm);
        addTriWithNormal(positions, bA, tB, tA, norm);
      };

      for (let m = 0; m < firstNeckIdx; m++) {
        extrudeVerticalSeg(s.pts[m], s.pts[m + 1], s.outNormal);
      }
      for (let m = lastNeckIdx; m < K; m++) {
        extrudeVerticalSeg(s.pts[m], s.pts[m + 1], s.outNormal);
      }

      const wallOutNormal = (a: Pt2, b: Pt2): [number, number, number] => {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        return [-dz, 0, dx];
      };
      extrudeVerticalSeg(k0, k3, wallOutNormal(k0, k3));
      extrudeVerticalSeg(k3, k2, wallOutNormal(k3, k2));
      extrudeVerticalSeg(k2, k1, wallOutNormal(k2, k1));

      const pInA: [number, number, number] = [s.inCornerA.x, yZero, s.inCornerA.z];
      const pInB: [number, number, number] = [s.inCornerB.x, yZero, s.inCornerB.z];
      const pK0: [number, number, number] = [k0.x, yZero, k0.z];
      const pK1: [number, number, number] = [k1.x, yZero, k1.z];
      const pK2: [number, number, number] = [k2.x, yZero, k2.z];
      const pK3: [number, number, number] = [k3.x, yZero, k3.z];

      for (let m = 0; m < firstNeckIdx; m++) {
        addTriWithNormal(
          positions,
          pInA,
          [s.pts[m + 1].x, yZero, s.pts[m + 1].z],
          [s.pts[m].x, yZero, s.pts[m].z],
          [0, -1, 0]
        );
      }
      addTriWithNormal(positions, pInA, pK3, pK0, [0, -1, 0]);
      addTriWithNormal(positions, pInA, pK2, pK3, [0, -1, 0]);
      addTriWithNormal(positions, pInA, pInB, pK2, [0, -1, 0]);
      addTriWithNormal(positions, pInB, pK1, pK2, [0, -1, 0]);
      for (let m = lastNeckIdx; m < K; m++) {
        addTriWithNormal(
          positions,
          pInB,
          [s.pts[m + 1].x, yZero, s.pts[m + 1].z],
          [s.pts[m].x, yZero, s.pts[m].z],
          [0, -1, 0]
        );
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates an independently watertight 2-manifold Sculpted Wave Relief Cap
 * sitting flush on `y = baseThickness` with minimum structural lip `splitLip` (0.8mm)
 * for two-tone AMS Base + Crest splitting.
 */
export function createWaveReliefCapGeometry(
  evalOpts: WaveEvalOptions,
  baseThickness: number = 7.5,
  splitLip: number = 0.8
): THREE.BufferGeometry {
  const S = Math.max(80, Math.min(250, evalOpts.tileSize));
  const hs = S / 2;
  const yFloor = baseThickness;
  const SUBDIV = 76;

  const coords: number[] = [];
  for (let i = 0; i <= SUBDIV; i++) {
    coords.push(-hs + (i / SUBDIV) * S);
  }
  const K = SUBDIV;

  const yGrid: number[][] = [];
  for (let i = 0; i <= K; i++) {
    const row: number[] = [];
    const x = coords[i];
    for (let j = 0; j <= K; j++) {
      const z = coords[j];
      row.push(yFloor + splitLip + evaluateWaveHeight(x, z, evalOpts));
    }
    yGrid.push(row);
  }

  const positions: number[] = [];

  // 1. Top Sculpted Wave Surface (+Y normal)
  for (let i = 0; i < K; i++) {
    const x0 = coords[i];
    const x1 = coords[i + 1];
    for (let j = 0; j < K; j++) {
      const z0 = coords[j];
      const z1 = coords[j + 1];
      const p00: [number, number, number] = [x0, yGrid[i][j], z0];
      const p10: [number, number, number] = [x1, yGrid[i + 1][j], z0];
      const p01: [number, number, number] = [x0, yGrid[i][j + 1], z1];
      const p11: [number, number, number] = [x1, yGrid[i + 1][j + 1], z1];

      if ((i + j) % 2 === 0) {
        addTriWithNormal(positions, p00, p01, p11, [0, 1, 0]);
        addTriWithNormal(positions, p00, p11, p10, [0, 1, 0]);
      } else {
        addTriWithNormal(positions, p00, p01, p10, [0, 1, 0]);
        addTriWithNormal(positions, p10, p01, p11, [0, 1, 0]);
      }
    }
  }

  const sides: Array<{
    pts: Pt2[];
    yTops: number[];
    outNormal: [number, number, number];
  }> = [
    {
      pts: coords.map((z) => ({ x: -hs, z })),
      yTops: coords.map((_, j) => yGrid[0][j]),
      outNormal: [-1, 0, 0],
    },
    {
      pts: coords.map((x) => ({ x, z: hs })),
      yTops: coords.map((_, i) => yGrid[i][K]),
      outNormal: [0, 0, 1],
    },
    {
      pts: [...coords].reverse().map((z) => ({ x: hs, z })),
      yTops: coords.map((_, j) => yGrid[K][K - j]),
      outNormal: [1, 0, 0],
    },
    {
      pts: [...coords].reverse().map((x) => ({ x, z: -hs })),
      yTops: coords.map((_, i) => yGrid[K - i][0]),
      outNormal: [0, 0, -1],
    },
  ];

  // 2. Perimeter side walls + Flat bottom cap fanned cleanly from [0, yFloor, 0]
  const centerBot: [number, number, number] = [0, yFloor, 0];
  for (const s of sides) {
    for (let m = 0; m < K; m++) {
      const a = s.pts[m];
      const b = s.pts[m + 1];
      const yA = s.yTops[m];
      const yB = s.yTops[m + 1];
      const bA: [number, number, number] = [a.x, yFloor, a.z];
      const bB: [number, number, number] = [b.x, yFloor, b.z];
      const tB: [number, number, number] = [b.x, yB, b.z];
      const tA: [number, number, number] = [a.x, yA, a.z];

      addTriWithNormal(positions, bA, bB, tB, s.outNormal);
      addTriWithNormal(positions, bA, tB, tA, s.outNormal);
      addTriWithNormal(positions, centerBot, bB, bA, [0, -1, 0]);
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
      map.set(`wave-${c}-${r}`, {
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

export const waveGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getWaveParams(config);
    const explodeGap = p.isModular ? (config.explodedLift ?? 0) * 0.25 : 0;
    const effectiveGap = p.gap + explodeGap;
    const { positions, boundsWidth, boundsDepth } = getGridWorldPositions(
      p.cols,
      p.rows,
      p.tileSize,
      effectiveGap
    );

    const meshes: PreviewMeshSpec[] = [];
    const dirMap = new Map<string, number>();

    const splitBaseGeom =
      p.splitMode === 'elevation'
        ? createBauhausBaseSlabGeometry(
            p.tileSize,
            p.baseThickness,
            p.hasConnector,
            p.cDepth,
            p.cNeck,
            p.cWidth,
            p.cHeight
          )
        : null;

    const rotatableCache = new Map<WaveSiblingPattern, THREE.BufferGeometry>();
    const getCellGeom = (cell: CellData): THREE.BufferGeometry => {
      const siblingPat: WaveSiblingPattern = cell.wavePattern ?? 'diagonal';
      const evalOpts: WaveEvalOptions = {
        continuityMode: p.continuityMode,
        waveType: p.waveType,
        reliefStyle: p.reliefStyle,
        siblingPattern: siblingPat,
        col: cell.col,
        row: cell.row,
        cols: p.cols,
        rows: p.rows,
        tileSize: p.tileSize,
        amplitude: p.amplitude,
        frequency: p.frequency,
        directionDeg: p.direction,
        phaseDeg: p.phase,
        smoothness: p.smoothness,
        randomness: p.randomness,
        seed: p.seed,
      };

      if (p.continuityMode === 'rotatable') {
        let cached = rotatableCache.get(siblingPat);
        if (!cached) {
          cached =
            p.splitMode === 'elevation'
              ? createWaveReliefCapGeometry(evalOpts, p.baseThickness, p.splitLip)
              : createWaveTileGeometry(
                  evalOpts,
                  p.baseThickness,
                  p.hasConnector,
                  p.cDepth,
                  p.cNeck,
                  p.cWidth,
                  p.cHeight
                );
          rotatableCache.set(siblingPat, cached);
        }
        return cached.clone();
      }

      return p.splitMode === 'elevation'
        ? createWaveReliefCapGeometry(evalOpts, p.baseThickness, p.splitLip)
        : createWaveTileGeometry(
            evalOpts,
            p.baseThickness,
            p.hasConnector,
            p.cDepth,
            p.cNeck,
            p.cWidth,
            p.cHeight
          );
    };

    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      const siblingPat: WaveSiblingPattern = cell.wavePattern ?? 'diagonal';
      const dir = ((cell.angleDirection ?? 0) % 4 + 4) % 4;
      dirMap.set(cell.id, dir);
      const rotY = (-dir * Math.PI) / 2;
      const tileColor = cell.color || config.activeColor || WAVE_DEFAULT_COLOR;

      if (p.splitMode === 'elevation' && splitBaseGeom) {
        // 1. Base Slab (carries cellId for full-tile hover/click raycasting)
        meshes.push({
          id: cell.id,
          geometry: splitBaseGeom.clone(),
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
            height: Number(p.totalHeight.toFixed(1)),
            tierIndex: dir,
            angleDirection: dir,
            patternType: p.continuityMode === 'rotatable' ? siblingPat : p.waveType,
          },
        });

        // 2. Raised Wave Relief Cap (lifts vertically in Exploded view)
        meshes.push({
          id: `${cell.id}-cap`,
          geometry: getCellGeom(cell),
          material: {
            kind: 'color',
            color: tileColor,
            metalness: 0.04,
            roughness: 0.66,
          },
          position: [pos.x, 0, pos.z],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'vertical',
          baseY: 0,
        });
      } else {
        // Unified Single-Solid Tile
        meshes.push({
          id: cell.id,
          geometry: getCellGeom(cell),
          material: {
            kind: 'color',
            color: tileColor,
            metalness: 0.04,
            roughness: 0.72,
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
            height: Number(p.totalHeight.toFixed(1)),
            tierIndex: dir,
            angleDirection: dir,
            patternType: p.continuityMode === 'rotatable' ? siblingPat : p.waveType,
          },
        });
      }
    });

    splitBaseGeom?.dispose();
    rotatableCache.forEach((g) => g.dispose());

    if (p.hasConnector && p.isModular) {
      const keyGeom = createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap);
      const isDebug = Boolean(config.showConnectorDebug);
      const standaloneOffset = Math.max(18, (config.explodedLift ?? 0) * 0.4 + 18);
      meshes.push({
        id: 'wave-key-single',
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
          'wave',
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
          (c, r) => `wave-${c}-${r}`,
          dirMap
        );
      } else if ((config.explodedLift ?? 0) >= 4 && p.cols >= 2) {
        const pitch = p.tileSize + effectiveGap;
        const seamX = -((p.cols - 1) * pitch) / 2 + pitch * 0.5;
        const seamZ = -((p.rows - 1) * pitch) / 2;
        meshes.push({
          id: 'wave-key-seam-preview',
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
    const p = getWaveParams(config);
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
        filename: `norholm_wave_bowtie_key_tol_${p.cTol.toFixed(2)}mm.stl`,
      };
    }

    const buildEvalOpts = (cell: CellData): WaveEvalOptions => ({
      continuityMode: p.continuityMode,
      waveType: p.waveType,
      reliefStyle: p.reliefStyle,
      siblingPattern: cell.wavePattern ?? 'diagonal',
      col: cell.col,
      row: cell.row,
      cols: p.cols,
      rows: p.rows,
      tileSize: p.tileSize,
      amplitude: p.amplitude,
      frequency: p.frequency,
      directionDeg: p.direction,
      phaseDeg: p.phase,
      smoothness: p.smoothness,
      randomness: p.randomness,
      seed: p.seed,
    });

    if (p.splitMode === 'elevation') {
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
      const includeCaps = target === '3mf' || target === 'blocks-stl' || target === 'all-stl';

      cells.forEach((cell) => {
        const pos = positions.get(cell.id);
        if (!pos) return;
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

        if (includeCaps) {
          const cg = createWaveReliefCapGeometry(buildEvalOpts(cell), p.baseThickness, p.splitLip);
          cg.rotateY(rotY);
          cg.translate(pos.x, 0, pos.z);
          parts.push({
            name: `WaveCap_${cell.id}_${dir * 90}deg`,
            geometry: cg,
            hexColor: cell.color || config.activeColor || WAVE_DEFAULT_COLOR,
          });
        }
      });

      baseSlabGeom.dispose();
    } else {
      if (target === 'blocks-stl' && p.continuityMode === 'rotatable') {
        const motifs: WaveSiblingPattern[] = ['diagonal', 'ripple', 'cross', 'flow'];
        const spacing = p.tileSize + 12;
        motifs.forEach((pat, idx) => {
          const g = createWaveTileGeometry(
            {
              continuityMode: 'rotatable',
              waveType: p.waveType,
              reliefStyle: p.reliefStyle,
              siblingPattern: pat,
              col: 0,
              row: 0,
              cols: 1,
              rows: 1,
              tileSize: p.tileSize,
              amplitude: p.amplitude,
              frequency: p.frequency,
              directionDeg: p.direction,
              phaseDeg: p.phase,
              smoothness: p.smoothness,
              randomness: p.randomness,
              seed: p.seed,
            },
            p.baseThickness,
            p.hasConnector,
            p.cDepth,
            p.cNeck,
            p.cWidth,
            p.cHeight
          );
          g.translate((idx - 1.5) * spacing, 0, 0);
          parts.push({
            name: `Wave_Motif_${pat}_${p.tileSize}mm`,
            geometry: g,
            hexColor: cells[0]?.color || WAVE_DEFAULT_COLOR,
          });
        });

        if (p.hasConnector) {
          parts.push({
            name: 'Dual_Ducktail_Connector_Key',
            geometry: createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap),
            position: [2.2 * spacing, 0, 0],
            hexColor: '#38bdf8',
          });
        }

        return {
          parts,
          filename: `norholm_wave_4motif_kit_${p.tileSize}mm.stl`,
        };
      }

      cells.forEach((cell) => {
        const pos = positions.get(cell.id);
        if (!pos) return;
        const dir = ((cell.angleDirection ?? 0) % 4 + 4) % 4;
        const rotY = (-dir * Math.PI) / 2;

        const g = createWaveTileGeometry(
          buildEvalOpts(cell),
          p.baseThickness,
          p.hasConnector,
          p.cDepth,
          p.cNeck,
          p.cWidth,
          p.cHeight
        );
        g.rotateY(rotY);
        g.translate(pos.x, 0, pos.z);
        parts.push({
          name: `Wave_${cell.id}_${dir * 90}deg`,
          geometry: g,
          hexColor: cell.color || config.activeColor || WAVE_DEFAULT_COLOR,
        });
      });
    }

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
          ? `norholm_wave_${p.cols}x${p.rows}_${p.tileSize}mm.3mf`
          : target === 'base-stl'
          ? `norholm_wave_bases_${p.cols}x${p.rows}_${p.tileSize}mm.stl`
          : target === 'blocks-stl'
          ? `norholm_wave_caps_${p.cols}x${p.rows}_${p.tileSize}mm.stl`
          : `norholm_wave_assembly_${p.cols}x${p.rows}_${p.tileSize}mm.stl`,
    };
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getWaveParams(config);
    const totalKeys = Math.max(0, (p.cols - 1) * p.rows + p.cols * (p.rows - 1));
    const items: TelemetryChip[] = [
      { label: 'Matrix', value: `${p.cols}×${p.rows} (${p.cols * p.rows} Tiles)` },
      { label: 'Tile', value: `${p.tileSize}×${p.tileSize} mm`, accent: 'cyan' },
      {
        label: 'Field',
        value: p.continuityMode === 'global' ? `Global (${p.waveType})` : 'Rotatable Siblings',
      },
      {
        label: 'Wave',
        value: `${p.amplitude.toFixed(1)}mm · ${p.frequency.toFixed(1)} cyc · ${Math.round(p.smoothness * 100)}% smooth`,
      },
      {
        label: 'Joinery',
        value: p.hasConnector ? `4× Slots (|><|) · ${totalKeys} Keys` : 'Smooth (Standard)',
        accent: p.hasConnector ? 'emerald' : 'default',
      },
    ];

    if (p.splitMode === 'elevation') {
      items.push({ label: 'AMS', value: 'Base + Crest Split', accent: 'amber' });
    }

    return {
      items,
      dimensionsSummary: `${p.cols}×${p.rows} · ${p.tileSize}mm`,
      heightsSummary: `${p.amplitude.toFixed(1)}mm · ${p.frequency.toFixed(1)} cyc`,
      presetsSummary: '6 Wave Walls',
      heightsSectionTitle: 'Wave Engine & AMS Profile',
      presetsSectionTitle: 'Wave Compositions',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: true,
      supportsColorPalette: true,
      customExportLabels:
        p.splitMode === 'elevation'
          ? {
              baseTitle: 'Base Slabs Only (STL)',
              baseSubtitle: `${p.cols * p.rows} backing slabs (${p.baseThickness.toFixed(1)}mm)`,
              blocksTitle: 'Wave Relief Caps Only (STL)',
              blocksSubtitle: `${p.cols * p.rows} sculpted two-tone wave caps`,
              allTitle: 'Complete Assembly (STL)',
              allSubtitle: p.hasConnector
                ? 'Base slabs + wave caps + bowtie key combined'
                : 'Combined watertight split wave wall STL',
            }
          : {
              baseTitle: 'All Grid Tiles (STL)',
              baseSubtitle: `${p.cols * p.rows} sculpted wave tiles (${p.tileSize}mm)`,
              blocksTitle:
                p.continuityMode === 'rotatable'
                  ? '4-Motif Sibling Kit (STL)'
                  : 'All Wave Tiles (STL)',
              blocksSubtitle:
                p.continuityMode === 'rotatable'
                  ? '1× Diagonal, Ripple, Cross & Flow sample kit + Key'
                  : 'Unified continuous wall relief tiles',
              allTitle: 'Complete Assembly (STL)',
              allSubtitle: p.hasConnector
                ? 'All wave tiles + bowtie connector key combined'
                : 'Combined watertight wave wall STL',
            },
    };
  },
};
