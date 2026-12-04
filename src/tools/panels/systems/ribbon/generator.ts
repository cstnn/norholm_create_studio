/**
 * systems/ribbon/generator.ts
 * Pure CAD Generator Backend for the Fluted Ribbon Tracks Modular Wall Tile System.
 *
 * Geometric specification:
 * - Solid-backed stone/plaster relief tiles (`tileSize × tileSize`, default `140×140mm`)
 *   featuring raised high-frequency fluted tracks stepped cleanly above a smooth recessed base slab.
 * - Four seamless edge-port aligned motifs:
 *   1. 'ribbon'   — Sweeping 90° Curved Ribbon band (`r ∈ [hs - hw, hs + hw]` around SE corner)
 *   2. 'fan'      — Raised Corner Fan island (`r <= hs + hw` anchored in SE corner)
 *   3. 'split'    — Perpendicular Split Flute T-junction with bare stone negative quadrants
 *   4. 'straight' — Centered Straight Track band spanning West-to-East (`|z| <= hw`)
 * - Shared global groove pitch (`tileSize / grooveCount`) ensures fine flutes match ridge-for-ridge
 *   across rotated sibling tile seams.
 * - Modular Mode: 4-sided edge-mid Dual Ducktail pockets (|><|) + standalone Bowtie Key STL
 *   with exact grid-matched perimeter vertices (0 T-junctions, 100% 2-manifold watertight).
 * - Standard Mode: Clean straight edges with zero pockets or keys.
 */

import * as THREE from 'three';
import {
  CellData,
  GridConfig,
  LegacyAmsSplitMode,
  RibbonGrooveProfile,
  RibbonPatternType,
} from '../../types/grid';
import {
  appendSquareGridBowtieDebugMeshes,
  createDualDucktailKeyGeometry,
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
import { RIBBON_DEFAULT_COLOR } from './defaults';

interface Pt2 {
  x: number;
  z: number;
}

export function getRibbonParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(6, Math.round(config.ribbonCols ?? 4)));
  const rows = Math.max(1, Math.min(4, Math.round(config.ribbonRows ?? 4)));
  const tileSize = Math.max(80, Math.min(250, config.ribbonTileSize ?? 140));
  const gap = Math.max(0, Math.min(2.0, config.ribbonGap ?? 0.4));
  const trackWidth = Math.max(0.40, Math.min(0.85, config.ribbonTrackWidth ?? 0.56));
  const grooveCount = Math.max(8, Math.min(28, Math.round(config.ribbonGrooveCount ?? 16)));
  const amplitude = Math.max(1.0, Math.min(6.0, config.ribbonAmplitude ?? 2.4));
  const bandStep = Math.max(0.5, Math.min(5.0, config.ribbonBandStep ?? 2.0));
  const rawBase = Math.max(5.0, Math.min(18.0, config.ribbonBaseThickness ?? 8.0));
  const grooveProfile: RibbonGrooveProfile =
    config.ribbonGrooveProfile === 'vcut' || config.ribbonGrooveProfile === 'square'
      ? config.ribbonGrooveProfile
      : 'rounded';
  const activePattern: RibbonPatternType = config.ribbonActivePattern ?? 'ribbon';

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
  const totalHeight = baseThickness + bandStep + amplitude;
  const splitMode: LegacyAmsSplitMode =
    config.amsSplitMode === 'elevation' ? 'elevation' : 'unified';
  const baseColor = config.amsBaseColor ?? '#cbd5e1';

  return {
    cols,
    rows,
    tileSize,
    gap,
    trackWidth,
    grooveCount,
    amplitude,
    bandStep,
    baseThickness,
    totalHeight,
    grooveProfile,
    activePattern,
    isModular,
    hasConnector,
    cDepth,
    cNeck,
    cWidth,
    cHeight: hasConnector ? hSlot : rawCHeight,
    cTol,
    splitMode,
    baseColor,
  };
}

function evalGrooveWave(dist: number, pitch: number, profile: RibbonGrooveProfile): number {
  const phase = dist / pitch;
  const frac = phase - Math.floor(phase);
  if (profile === 'vcut') {
    return 1 - Math.abs(2 * frac - 1);
  }
  if (profile === 'square') {
    return frac >= 0.2 && frac <= 0.8 ? 1 : 0;
  }
  // 'rounded': smooth carved U-flutes with crisp peaks
  return Math.pow(0.5 * (1 - Math.cos(2 * Math.PI * frac)), 0.78);
}

/**
 * Evaluates surface elevation offset above `baseThickness` at (x, z) inside [-hs, +hs]^2.
 * Returns 0 on smooth recessed stone background zones, or `bandStep + amplitude * wave`
 * on raised fluted tracks.
 */
function evalRibbonSurfaceOffset(
  x: number,
  z: number,
  pattern: RibbonPatternType,
  tileSize: number,
  trackWidth: number,
  grooveCount: number,
  amplitude: number,
  bandStep: number,
  grooveProfile: RibbonGrooveProfile
): number {
  const hs = tileSize * 0.5;
  const hw = trackWidth * tileSize * 0.5;
  const pitch = tileSize / grooveCount;

  if (pattern === 'straight') {
    if (Math.abs(z) > hw) return 0;
    return bandStep + amplitude * evalGrooveWave(Math.abs(z), pitch, grooveProfile);
  }

  if (pattern === 'ribbon') {
    const r = Math.hypot(x - hs, z - hs);
    const rIn = Math.max(2.0, hs - hw);
    const rOut = hs + hw;
    if (r < rIn || r > rOut) return 0;
    return bandStep + amplitude * evalGrooveWave(Math.abs(r - hs), pitch, grooveProfile);
  }

  if (pattern === 'fan') {
    const r = Math.hypot(x - hs, z - hs);
    const rMax = hs + hw;
    if (r > rMax) return 0;
    return bandStep + amplitude * evalGrooveWave(Math.abs(r - hs), pitch, grooveProfile);
  }

  // 'split': Perpendicular Split Flute T-junction
  // Full vertical track along x in [-hw, +hw] meeting a left horizontal spur along z in [-hw, +hw], x < -hw
  if (Math.abs(x) <= hw) {
    return bandStep + amplitude * evalGrooveWave(Math.abs(x), pitch, grooveProfile);
  }
  if (x < -hw && Math.abs(z) <= hw) {
    return bandStep + amplitude * evalGrooveWave(Math.abs(z), pitch, grooveProfile);
  }
  return 0;
}

/**
 * Builds sorted axis coordinates spanning [-hs, +hs] including exact pocket mouth coordinates (±wNeck/2).
 */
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
 * Generates a 100% watertight 2-manifold Solid Fluted Ribbon Track Tile BufferGeometry.
 */
export function createRibbonTileGeometry(
  pattern: RibbonPatternType = 'ribbon',
  tileSize: number = 140,
  trackWidth: number = 0.56,
  grooveCount: number = 16,
  amplitude: number = 2.4,
  bandStep: number = 2.0,
  baseThickness: number = 8.0,
  grooveProfile: RibbonGrooveProfile = 'rounded',
  hasConnector: boolean = true,
  connectorDepth: number = 8.0,
  connectorNeck: number = 6.0,
  connectorWidth: number = 14.0,
  connectorHeight: number = 5.5
): THREE.BufferGeometry {
  const S = Math.max(80, Math.min(250, tileSize));
  const hs = S / 2;
  const W = Math.max(0.40, Math.min(0.85, trackWidth));
  const G = Math.max(8, Math.min(28, Math.round(grooveCount)));
  const amp = Math.max(1.0, Math.min(6.0, amplitude));
  const stepH = Math.max(0.5, Math.min(5.0, bandStep));
  const rawBase = Math.max(5.0, Math.min(18.0, baseThickness));

  const hSlot = hasConnector ? Math.min(Math.max(3.0, connectorHeight), Math.max(3.0, rawBase - 1.5)) : 0;
  const effBase = hasConnector ? Math.max(rawBase, hSlot + 1.5) : rawBase;
  const yWallBottom = hasConnector ? hSlot : 0;

  const dPocket = Math.min(S * 0.16, Math.max(4.0, connectorDepth));
  const wNeck = Math.min(S * 0.14, Math.max(3.0, connectorNeck));
  const wBase = Math.min(S * 0.30, (hs - dPocket - 3.0) * 1.6, Math.max(wNeck + 2.0, connectorWidth));

  // 80x80 quads (~1.75mm spacing on 140mm tile) captures high-frequency fine flutes cleanly
  const SUBDIV = 80;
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
      const dy = evalRibbonSurfaceOffset(x, z, pattern, S, W, G, amp, stepH, grooveProfile);
      row.push(effBase + dy);
    }
    yGrid.push(row);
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

  // 1. Top Sculpted Relief Surface (+Y normal)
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
        addTriWithNormal(p00, p01, p11, [0, 1, 0]);
        addTriWithNormal(p00, p11, p10, [0, 1, 0]);
      } else {
        addTriWithNormal(p00, p01, p10, [0, 1, 0]);
        addTriWithNormal(p10, p01, p11, [0, 1, 0]);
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
      addTriWithNormal(bA, bB, tB, s.outNormal);
      addTriWithNormal(bA, tB, tA, s.outNormal);
    }
  }

  // 3. Lower Waist & Flat Bottom Cap
  if (!hasConnector) {
    const centerBot: [number, number, number] = [0, 0, 0];
    for (const s of sides) {
      for (let m = 0; m < K; m++) {
        const a = s.pts[m];
        const b = s.pts[m + 1];
        addTriWithNormal(centerBot, [b.x, 0, b.z], [a.x, 0, a.z], [0, -1, 0]);
      }
    }
  } else {
    const yZero = 0;
    const hwBase = wBase * 0.5;

    addTriWithNormal(
      [inNW.x, yZero, inNW.z],
      [inSW.x, yZero, inSW.z],
      [inSE.x, yZero, inSE.z],
      [0, -1, 0]
    );
    addTriWithNormal(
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
        addTriWithNormal(k3Top, [pM.x, hSlot, pM.z], [pN.x, hSlot, pN.z], [0, -1, 0]);
      }
      addTriWithNormal(k3Top, [k1.x, hSlot, k1.z], k2Top, [0, -1, 0]);

      const extrudeVerticalSeg = (a: Pt2, b: Pt2, norm: [number, number, number]) => {
        const bA: [number, number, number] = [a.x, yZero, a.z];
        const bB: [number, number, number] = [b.x, yZero, b.z];
        const tB: [number, number, number] = [b.x, hSlot, b.z];
        const tA: [number, number, number] = [a.x, hSlot, a.z];
        addTriWithNormal(bA, bB, tB, norm);
        addTriWithNormal(bA, tB, tA, norm);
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
          pInA,
          [s.pts[m + 1].x, yZero, s.pts[m + 1].z],
          [s.pts[m].x, yZero, s.pts[m].z],
          [0, -1, 0]
        );
      }
      addTriWithNormal(pInA, pK3, pK0, [0, -1, 0]);
      addTriWithNormal(pInA, pK2, pK3, [0, -1, 0]);
      addTriWithNormal(pInA, pInB, pK2, [0, -1, 0]);
      addTriWithNormal(pInB, pK1, pK2, [0, -1, 0]);
      for (let m = lastNeckIdx; m < K; m++) {
        addTriWithNormal(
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
      map.set(`ribbon-${c}-${r}`, {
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

export const ribbonGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getRibbonParams(config);
    const explodeGap = p.isModular ? (config.explodedLift ?? 0) * 0.25 : 0;
    const effectiveGap = p.gap + explodeGap;
    const { positions, boundsWidth, boundsDepth } = getGridWorldPositions(
      p.cols,
      p.rows,
      p.tileSize,
      effectiveGap
    );

    const splitY = Math.max(1.8, p.baseThickness + Math.min(0.25, p.bandStep * 0.4));
    const geomCache = new Map<RibbonPatternType, THREE.BufferGeometry>();
    const splitCache = new Map<
      RibbonPatternType,
      { lower: THREE.BufferGeometry; upper: THREE.BufferGeometry }
    >();
    const getMotifGeom = (pat: RibbonPatternType): THREE.BufferGeometry => {
      let cached = geomCache.get(pat);
      if (!cached) {
        cached = createRibbonTileGeometry(
          pat,
          p.tileSize,
          p.trackWidth,
          p.grooveCount,
          p.amplitude,
          p.bandStep,
          p.baseThickness,
          p.grooveProfile,
          p.hasConnector,
          p.cDepth,
          p.cNeck,
          p.cWidth,
          p.cHeight
        );
        geomCache.set(pat, cached);
      }
      return cached;
    };
    const getSplitGeom = (pat: RibbonPatternType) => {
      let pair = splitCache.get(pat);
      if (!pair) {
        const res = splitWatertightGeometryAtY(getMotifGeom(pat), splitY);
        pair = { lower: res.lower, upper: res.upper };
        splitCache.set(pat, pair);
      }
      return pair;
    };

    const meshes: PreviewMeshSpec[] = [];
    const dirMap = new Map<string, number>();

    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      const pat: RibbonPatternType = cell.ribbonPattern ?? 'ribbon';
      const dir = ((cell.angleDirection ?? 0) % 4 + 4) % 4;
      dirMap.set(cell.id, dir);
      const rotY = (-dir * Math.PI) / 2;
      const reliefColor = cell.color || config.activeColor || RIBBON_DEFAULT_COLOR;
      const commonUserData = {
        cellId: cell.id,
        col: cell.col,
        row: cell.row,
        height: Number(p.totalHeight.toFixed(1)),
        tierIndex: dir,
        angleDirection: dir,
        ribbonPattern: pat,
      };

      if (p.splitMode === 'elevation') {
        const pair = getSplitGeom(pat);
        meshes.push({
          id: `${cell.id}-base`,
          geometry: pair.lower.clone(),
          material: {
            kind: 'color',
            color: p.baseColor,
            metalness: 0.08,
            roughness: 0.56,
          },
          position: [pos.x, 0, pos.z],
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
            metalness: 0.04,
            roughness: 0.78,
          },
          position: [pos.x, config.explodedLift ?? 0, pos.z],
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
          geometry: getMotifGeom(pat).clone(),
          material: {
            kind: 'color',
            color: reliefColor,
            metalness: 0.04,
            roughness: 0.78,
          },
          position: [pos.x, 0, pos.z],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'fixed',
          userData: commonUserData,
        });
      }
    });

    geomCache.forEach((g) => g.dispose());
    splitCache.forEach((pair) => {
      pair.lower.dispose();
      pair.upper.dispose();
    });

    if (p.hasConnector && p.isModular) {
      const keyGeom = createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap);
      const isDebug = Boolean(config.showConnectorDebug);
      const standaloneOffset = Math.max(18, (config.explodedLift ?? 0) * 0.4 + 18);
      meshes.push({
        id: 'ribbon-key-single',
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
          'ribbon',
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
          (c, r) => `ribbon-${c}-${r}`,
          dirMap
        );
      } else if ((config.explodedLift ?? 0) >= 4 && p.cols >= 2) {
        const pitch = p.tileSize + effectiveGap;
        const seamX = -((p.cols - 1) * pitch) / 2 + pitch * 0.5;
        const seamZ = -((p.rows - 1) * pitch) / 2;
        meshes.push({
          id: 'ribbon-key-seam-preview',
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
    const p = getRibbonParams(config);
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
        filename: `norholm_ribbon_bowtie_key_tol_${p.cTol.toFixed(2)}mm.stl`,
      };
    }

    const splitY = Math.max(1.8, p.baseThickness + Math.min(0.25, p.bandStep * 0.4));

    if (target === 'blocks-stl') {
      const motifList: RibbonPatternType[] = ['ribbon', 'fan', 'split', 'straight'];
      const spacing = p.tileSize + 12;
      motifList.forEach((pat, idx) => {
        const g = createRibbonTileGeometry(
          pat,
          p.tileSize,
          p.trackWidth,
          p.grooveCount,
          p.amplitude,
          p.bandStep,
          p.baseThickness,
          p.grooveProfile,
          p.hasConnector,
          p.cDepth,
          p.cNeck,
          p.cWidth,
          p.cHeight
        );
        if (p.splitMode === 'elevation') {
          const { lower, upper } = splitWatertightGeometryAtY(g, splitY);
          g.dispose();
          lower.dispose();
          upper.translate((idx - 1.5) * spacing, 0, 0);
          parts.push({
            name: `Ribbon_Motif_Tracks_${pat}_${p.tileSize}mm`,
            geometry: upper,
            hexColor: cells[0]?.color || config.activeColor || RIBBON_DEFAULT_COLOR,
          });
        } else {
          g.translate((idx - 1.5) * spacing, 0, 0);
          parts.push({
            name: `Ribbon_Motif_${pat}_${p.tileSize}mm`,
            geometry: g,
            hexColor: cells[0]?.color || config.activeColor || RIBBON_DEFAULT_COLOR,
          });
        }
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
        filename: `norholm_ribbon_4motif_kit_${p.tileSize}mm.stl`,
      };
    }

    const geomCache = new Map<RibbonPatternType, THREE.BufferGeometry>();
    const splitCache = new Map<
      RibbonPatternType,
      { lower: THREE.BufferGeometry; upper: THREE.BufferGeometry }
    >();
    const getMotifGeom = (pat: RibbonPatternType): THREE.BufferGeometry => {
      let cached = geomCache.get(pat);
      if (!cached) {
        cached = createRibbonTileGeometry(
          pat,
          p.tileSize,
          p.trackWidth,
          p.grooveCount,
          p.amplitude,
          p.bandStep,
          p.baseThickness,
          p.grooveProfile,
          p.hasConnector,
          p.cDepth,
          p.cNeck,
          p.cWidth,
          p.cHeight
        );
        geomCache.set(pat, cached);
      }
      return cached;
    };
    const getSplitGeom = (pat: RibbonPatternType) => {
      let pair = splitCache.get(pat);
      if (!pair) {
        const res = splitWatertightGeometryAtY(getMotifGeom(pat), splitY);
        pair = { lower: res.lower, upper: res.upper };
        splitCache.set(pat, pair);
      }
      return pair;
    };

    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      const pat: RibbonPatternType = cell.ribbonPattern ?? 'ribbon';
      const dir = ((cell.angleDirection ?? 0) % 4 + 4) % 4;
      const rotY = (-dir * Math.PI) / 2;
      const reliefColor = cell.color || config.activeColor || RIBBON_DEFAULT_COLOR;

      if (p.splitMode === 'elevation') {
        const pair = getSplitGeom(pat);
        if (target === 'base-stl' || target === '3mf' || target === 'all-stl') {
          const basePart = pair.lower.clone();
          basePart.rotateY(rotY);
          basePart.translate(pos.x, 0, pos.z);
          parts.push({
            name: `Ribbon_StoneBase_${cell.id}_${pat}_${dir * 90}deg`,
            geometry: basePart,
            hexColor: p.baseColor,
          });
        }
        if (target === '3mf' || target === 'all-stl') {
          const reliefPart = pair.upper.clone();
          reliefPart.rotateY(rotY);
          reliefPart.translate(pos.x, 0, pos.z);
          parts.push({
            name: `Ribbon_FlutedTrack_${cell.id}_${pat}_${dir * 90}deg`,
            geometry: reliefPart,
            hexColor: reliefColor,
          });
        }
      } else {
        const tileGeom = getMotifGeom(pat).clone();
        tileGeom.rotateY(rotY);
        tileGeom.translate(pos.x, 0, pos.z);

        parts.push({
          name: `Ribbon_${cell.id}_${pat}_${dir * 90}deg`,
          geometry: tileGeom,
          hexColor: reliefColor,
        });
      }
    });

    geomCache.forEach((g) => g.dispose());
    splitCache.forEach((pair) => {
      pair.lower.dispose();
      pair.upper.dispose();
    });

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
          ? `norholm_ribbon_${p.cols}x${p.rows}_${p.tileSize}mm.3mf`
          : target === 'base-stl'
          ? `norholm_ribbon_tiles_${p.cols}x${p.rows}_${p.tileSize}mm.stl`
          : `norholm_ribbon_assembly_${p.cols}x${p.rows}_${p.tileSize}mm.stl`,
    };
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getRibbonParams(config);
    const totalKeys = Math.max(0, (p.cols - 1) * p.rows + p.cols * (p.rows - 1));
    const bandGrooves = Math.max(2, Math.round(p.grooveCount * p.trackWidth));
    const items: TelemetryChip[] = [
      { label: 'Matrix', value: `${p.cols}×${p.rows} (${p.cols * p.rows} Tiles)` },
      { label: 'Tile', value: `${p.tileSize}×${p.tileSize} mm`, accent: 'cyan' },
      { label: 'Grooves', value: `${bandGrooves}/band (${p.grooveCount}/tile) · ${p.amplitude.toFixed(1)}mm` },
      { label: 'Track Step', value: `+${p.bandStep.toFixed(1)}mm (${p.totalHeight.toFixed(1)}mm max)` },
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

    items.push({
      label: 'AMS',
      value: p.splitMode === 'elevation' ? '2-Tone Split' : 'Unified',
      accent: p.splitMode === 'elevation' ? 'amber' : 'default',
    });

    return {
      items,
      dimensionsSummary: `${p.cols}×${p.rows} · ${p.tileSize}mm`,
      heightsSummary: `${p.grooveCount} grooves · ${p.amplitude.toFixed(1)}mm`,
      presetsSummary: '6 Track Compositions',
      heightsSectionTitle: 'Motifs & Raised Fluted Tracks',
      presetsSectionTitle: 'Wall Track Compositions',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: true,
      supportsColorPalette: true,
      customExportLabels: {
        baseTitle: p.splitMode === 'elevation' ? 'Stone Base Slabs (STL)' : 'All Grid Tiles (STL)',
        baseSubtitle:
          p.splitMode === 'elevation'
            ? `${p.cols * p.rows} stone backing slabs (${p.baseColor})`
            : `${p.cols * p.rows} positioned fluted ribbon tiles (${p.tileSize}mm)`,
        blocksTitle:
          p.splitMode === 'elevation' ? '4-Motif Track Relief Kit (STL)' : '4-Motif Master Kit (STL)',
        blocksSubtitle:
          p.splitMode === 'elevation'
            ? '1× Ribbon, Fan, Split & Straight fluted tracks + Key'
            : '1× Ribbon, Fan, Split & Straight sample kit + Key',
        allTitle: 'Complete Assembly (STL)',
        allSubtitle: p.hasConnector
          ? 'All fluted ribbon tiles + bowtie connector key combined'
          : 'Combined watertight fluted ribbon wall STL',
      },
    };
  },
};
