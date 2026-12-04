/**
 * systems/arcrelief/generator.ts
 * Pure CAD Generator Backend for the Concentric Arc Relief Modular Wall Tile System.
 *
 * Geometric specification:
 * - Solid-backed architectural relief panels (`tileSize × tileSize`, default `140×140mm`)
 *   with continuous concentric curved or linear ribs separated by crisp recessed grooves.
 * - Four seamless edge-port aligned sibling motifs:
 *   1. 'quarter'  — 90° concentric corner quarter-arcs centered on SE corner (+hs, +hs)
 *   2. 'twin'     — Opposing Truchet twin quarter-arcs from SE & NW corners
 *   3. 'arch'     — 180° concentric semi-circular arches centered on South edge midpoint (0, +hs)
 *   4. 'straight' — Concentric linear parallel flutes matching exact edge port pitch
 * - Modular Mode: 4-sided edge-mid Dual Ducktail female pockets (|><|) + standalone Bowtie Key STL
 *   with exact grid-matched perimeter vertices (0 T-junctions, 100% 2-manifold watertight).
 * - Standard Mode: Solid smooth vertical edges with zero pockets or keys.
 */

import * as THREE from 'three';
import {
  ArcReliefPatternType,
  ArcRibProfile,
  CellData,
  GridConfig,
  LegacyAmsSplitMode,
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
import { ARC_DEFAULT_COLOR } from './defaults';

interface Pt2 {
  x: number;
  z: number;
}

export function getArcReliefParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(6, Math.round(config.arcCols ?? 4)));
  const rows = Math.max(1, Math.min(4, Math.round(config.arcRows ?? 3)));
  const tileSize = Math.max(80, Math.min(250, config.arcTileSize ?? 140));
  const gap = Math.max(0, Math.min(2.0, config.arcGap ?? 0.4));
  const ribCount = Math.max(3, Math.min(7, Math.round(config.arcRibCount ?? 4)));
  const ribDepth = Math.max(2.0, Math.min(10.0, config.arcRibDepth ?? 4.5));
  const rawBase = Math.max(5.0, Math.min(18.0, config.arcBaseThickness ?? 8.0));
  const ribProfile: ArcRibProfile =
    config.arcRibProfile === 'beveled' || config.arcRibProfile === 'fluted'
      ? config.arcRibProfile
      : 'rounded';
  const grooveRatio = Math.max(0.15, Math.min(0.50, config.arcGrooveRatio ?? 0.28));
  const activePattern: ArcReliefPatternType = config.arcActivePattern ?? 'quarter';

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
  const totalHeight = baseThickness + ribDepth;
  const splitMode: LegacyAmsSplitMode =
    config.amsSplitMode === 'elevation' ? 'elevation' : 'unified';
  const baseColor = config.amsBaseColor ?? '#cbd5e1';

  return {
    cols,
    rows,
    tileSize,
    gap,
    ribCount,
    ribDepth,
    baseThickness,
    totalHeight,
    ribProfile,
    grooveRatio,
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

/**
 * Evaluates normalized concentric rib elevation [0..1] at local point (x, z) inside [-hs, +hs]^2.
 */
function evalConcentricRibHeight(
  x: number,
  z: number,
  pattern: ArcReliefPatternType,
  tileSize: number,
  ribCount: number,
  ribProfile: ArcRibProfile,
  grooveRatio: number
): number {
  const hs = tileSize / 2;
  const pitch = tileSize / ribCount;

  let d: number;
  if (pattern === 'quarter') {
    d = Math.hypot(x - hs, z - hs);
  } else if (pattern === 'twin') {
    const dSE = Math.hypot(x - hs, z - hs);
    const dNW = Math.hypot(x + hs, z + hs);
    d = Math.min(dSE, dNW);
  } else if (pattern === 'arch') {
    const oddShift = ribCount % 2 === 1 ? 0.5 * pitch : 0;
    d = Math.hypot(x, z - hs) + oddShift;
  } else {
    // 'straight': horizontal ribs spanning West (-hs) to East (+hs)
    d = z + hs;
  }

  const phase = d / pitch;
  const t = phase - Math.floor(phase);
  const halfGroove = grooveRatio * 0.5;

  if (t <= halfGroove || t >= 1 - halfGroove) {
    return 0;
  }

  const u = (t - halfGroove) / (1 - grooveRatio); // u in [0, 1] across the raised rib land
  if (ribProfile === 'fluted') {
    return 1 - Math.abs(2 * u - 1);
  }
  if (ribProfile === 'beveled') {
    return Math.min(1, 3.2 * (0.5 - Math.abs(u - 0.5)));
  }
  // 'rounded': sculpted half-round architectural relief arch
  return Math.pow(Math.sin(Math.PI * u), 0.72);
}

/**
 * Builds sorted axis coordinates spanning [-hs, +hs] that include exact pocket mouth
 * coordinates (±wNeck/2) when modular connectors are enabled (ensuring 0 T-junctions).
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
        targets.every((tgt) => Math.abs(v - tgt) >= 0.45)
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
 * Generates a 100% watertight 2-manifold Solid Concentric Arc Relief Tile BufferGeometry.
 */
export function createArcReliefTileGeometry(
  pattern: ArcReliefPatternType = 'quarter',
  tileSize: number = 140,
  ribCount: number = 4,
  ribDepth: number = 4.5,
  baseThickness: number = 8.0,
  ribProfile: ArcRibProfile = 'rounded',
  grooveRatio: number = 0.28,
  hasConnector: boolean = true,
  connectorDepth: number = 8.0,
  connectorNeck: number = 6.0,
  connectorWidth: number = 14.0,
  connectorHeight: number = 5.5
): THREE.BufferGeometry {
  const S = Math.max(80, Math.min(250, tileSize));
  const hs = S / 2;
  const N = Math.max(3, Math.min(7, Math.round(ribCount)));
  const depth = Math.max(2.0, Math.min(10.0, ribDepth));
  const rawBase = Math.max(5.0, Math.min(18.0, baseThickness));

  const hSlot = hasConnector ? Math.min(Math.max(3.0, connectorHeight), Math.max(3.0, rawBase - 1.5)) : 0;
  const effBase = hasConnector ? Math.max(rawBase, hSlot + 1.5) : rawBase;
  const yWallBottom = hasConnector ? hSlot : 0;

  const dPocket = Math.min(S * 0.16, Math.max(4.0, connectorDepth));
  const wNeck = Math.min(S * 0.14, Math.max(3.0, connectorNeck));
  const wBase = Math.min(S * 0.30, (hs - dPocket - 3.0) * 1.6, Math.max(wNeck + 2.0, connectorWidth));

  // 56x56 quads gives ~2.5mm mesh resolution across curved concentric arcs
  const SUBDIV = 56;
  const { coords, idxNegNeck, idxPosNeck } = buildMatchedGridCoords(
    hs,
    SUBDIV,
    hasConnector ? wNeck * 0.5 : null
  );
  const K = coords.length - 1;

  // Evaluate top heightfield grid
  const yGrid: number[][] = [];
  for (let i = 0; i <= K; i++) {
    const row: number[] = [];
    const x = coords[i];
    for (let j = 0; j <= K; j++) {
      const z = coords[j];
      const hNorm = evalConcentricRibHeight(x, z, pattern, S, N, ribProfile, grooveRatio);
      row.push(effBase + hNorm * depth);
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

  // 1. Top Sculpted Relief Surface (+Y normal) with alternating diagonal isotropy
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

  // Ordered CCW edges viewed from +Y:
  // Side 0 (West):  (-hs, -hs) -> (-hs, +hs), z = coords[0..K], normal [-1, 0, 0]
  // Side 1 (South): (-hs, +hs) -> (+hs, +hs), x = coords[0..K], normal [0, 0, +1]
  // Side 2 (East):  (+hs, +hs) -> (+hs, -hs), z = coords[K..0], normal [+1, 0, 0]
  // Side 3 (North): (+hs, -hs) -> (-hs, -hs), x = coords[K..0], normal [0, 0, -1]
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

  // 2. Upper Side Walls (yWallBottom to yTop) matching Top Relief perimeter 1:1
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
    // Standard Mode: smooth vertical sides all the way to Y = 0, flat fan bottom cap
    const centerBot: [number, number, number] = [0, 0, 0];
    for (const s of sides) {
      for (let m = 0; m < K; m++) {
        const a = s.pts[m];
        const b = s.pts[m + 1];
        addTriWithNormal(
          centerBot,
          [b.x, 0, b.z],
          [a.x, 0, a.z],
          [0, -1, 0]
        );
      }
    }
  } else {
    // Modular Mode: recessed 4-sided Dual Ducktail sockets + matching watertight lower walls + exact bottom strip triangulation
    const yZero = 0;
    const hwBase = wBase * 0.5;

    // 3A. Inner flat bottom square [inNW, inSW, inSE, inNE]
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
      // Note: On East/North sides, tangent reversed orientation flips neg/pos index positions
      const firstNeckIdx = Math.min(idxNegNeck, idxPosNeck);
      const lastNeckIdx = Math.max(idxNegNeck, idxPosNeck);
      // Wait: since coords is symmetric around 0, K - idxPosNeck === idxNegNeck!
      // Verify: s.pts[firstNeckIdx] is k0 along side direction, s.pts[lastNeckIdx] is k1!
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

      // Pocket ceiling at Y = hSlot (-Y normal), sharing every mouth chord [firstNeckIdx..lastNeckIdx] 1:1
      const k3Top: [number, number, number] = [k3.x, hSlot, k3.z];
      const k2Top: [number, number, number] = [k2.x, hSlot, k2.z];
      for (let m = firstNeckIdx; m < lastNeckIdx; m++) {
        const pM = s.pts[m];
        const pN = s.pts[m + 1];
        addTriWithNormal(k3Top, [pM.x, hSlot, pM.z], [pN.x, hSlot, pN.z], [0, -1, 0]);
      }
      addTriWithNormal(k3Top, [k1.x, hSlot, k1.z], k2Top, [0, -1, 0]);

      // Non-pocket lower vertical side walls [0..firstNeckIdx] & [lastNeckIdx..K] (Y=0 to Y=hSlot)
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

      // Pocket interior walls (k0->k3, k3->k2, k2->k1), outward normal pointing into pocket void
      const wallOutNormal = (a: Pt2, b: Pt2): [number, number, number] => {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        // For CCW outer contour viewed from +Y, right-hand normal of directed edge a->b points outward
        return [-dz, 0, dx];
      };
      extrudeVerticalSeg(k0, k3, wallOutNormal(k0, k3));
      extrudeVerticalSeg(k3, k2, wallOutNormal(k3, k2));
      extrudeVerticalSeg(k2, k1, wallOutNormal(k2, k1));

      // Side strip flat bottom cap at Y = 0 (-Y normal)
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
      map.set(`arcrelief-${c}-${r}`, {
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

export const arcReliefGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getArcReliefParams(config);
    const explodeGap = p.isModular ? (config.explodedLift ?? 0) * 0.25 : 0;
    const effectiveGap = p.gap + explodeGap;
    const { positions, boundsWidth, boundsDepth } = getGridWorldPositions(
      p.cols,
      p.rows,
      p.tileSize,
      effectiveGap
    );

    const splitY = Math.max(1.8, p.baseThickness - 0.6);
    const geomCache = new Map<ArcReliefPatternType, THREE.BufferGeometry>();
    const splitCache = new Map<
      ArcReliefPatternType,
      { lower: THREE.BufferGeometry; upper: THREE.BufferGeometry }
    >();
    const getMotifGeom = (pat: ArcReliefPatternType): THREE.BufferGeometry => {
      let cached = geomCache.get(pat);
      if (!cached) {
        cached = createArcReliefTileGeometry(
          pat,
          p.tileSize,
          p.ribCount,
          p.ribDepth,
          p.baseThickness,
          p.ribProfile,
          p.grooveRatio,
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
    const getSplitGeom = (pat: ArcReliefPatternType) => {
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
      const pat: ArcReliefPatternType = cell.arcPattern ?? 'quarter';
      const dir = ((cell.angleDirection ?? 0) % 4 + 4) % 4;
      dirMap.set(cell.id, dir);
      const rotY = (-dir * Math.PI) / 2;
      const reliefColor = cell.color || config.activeColor || ARC_DEFAULT_COLOR;
      const commonUserData = {
        cellId: cell.id,
        col: cell.col,
        row: cell.row,
        height: Number(p.totalHeight.toFixed(1)),
        tierIndex: dir,
        angleDirection: dir,
        arcPattern: pat,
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
            roughness: 0.72,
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
            roughness: 0.72,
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
      // Display standalone Bowtie Key beside the array (plus live seam preview when exploded)
      const standaloneOffset = Math.max(18, (config.explodedLift ?? 0) * 0.4 + 18);
      meshes.push({
        id: 'arcrelief-key-single',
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
          'arcrelief',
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
          (c, r) => `arcrelief-${c}-${r}`,
          dirMap
        );
      } else if ((config.explodedLift ?? 0) >= 4 && p.cols >= 2) {
        const pitch = p.tileSize + effectiveGap;
        const seamX = -((p.cols - 1) * pitch) / 2 + pitch * 0.5;
        const seamZ = -((p.rows - 1) * pitch) / 2;
        meshes.push({
          id: 'arcrelief-key-seam-preview',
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
    const p = getArcReliefParams(config);
    const { positions, boundsWidth } = getGridWorldPositions(
      p.cols,
      p.rows,
      p.tileSize,
      p.gap
    );
    const parts: ExportPartSpec[] = [];

    if (target === 'key-stl') {
      parts.push({
        name: 'Dual_Ducktail_Connector_Key',
        geometry: createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap),
        hexColor: '#38bdf8',
      });
      return {
        parts,
        filename: `norholm_arcrelief_bowtie_key_tol_${p.cTol.toFixed(2)}mm.stl`,
      };
    }

    const splitY = Math.max(1.8, p.baseThickness - 0.6);

    if (target === 'blocks-stl') {
      // Export 4-Motif Sample Kit: 1 of each unique motif spaced cleanly side-by-side (+ Key in Modular)
      const motifList: ArcReliefPatternType[] = ['quarter', 'twin', 'arch', 'straight'];
      const spacing = p.tileSize + 12;
      motifList.forEach((pat, idx) => {
        const g = createArcReliefTileGeometry(
          pat,
          p.tileSize,
          p.ribCount,
          p.ribDepth,
          p.baseThickness,
          p.ribProfile,
          p.grooveRatio,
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
            name: `ArcRelief_Motif_Relief_${pat}_${p.tileSize}mm`,
            geometry: upper,
            hexColor: cells[0]?.color || config.activeColor || ARC_DEFAULT_COLOR,
          });
        } else {
          g.translate((idx - 1.5) * spacing, 0, 0);
          parts.push({
            name: `ArcRelief_Motif_${pat}_${p.tileSize}mm`,
            geometry: g,
            hexColor: cells[0]?.color || config.activeColor || ARC_DEFAULT_COLOR,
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
        filename: `norholm_arcrelief_4motif_kit_${p.tileSize}mm.stl`,
      };
    }

    const geomCache = new Map<ArcReliefPatternType, THREE.BufferGeometry>();
    const splitCache = new Map<
      ArcReliefPatternType,
      { lower: THREE.BufferGeometry; upper: THREE.BufferGeometry }
    >();
    const getMotifGeom = (pat: ArcReliefPatternType): THREE.BufferGeometry => {
      let cached = geomCache.get(pat);
      if (!cached) {
        cached = createArcReliefTileGeometry(
          pat,
          p.tileSize,
          p.ribCount,
          p.ribDepth,
          p.baseThickness,
          p.ribProfile,
          p.grooveRatio,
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
    const getSplitGeom = (pat: ArcReliefPatternType) => {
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
      const pat: ArcReliefPatternType = cell.arcPattern ?? 'quarter';
      const dir = ((cell.angleDirection ?? 0) % 4 + 4) % 4;
      const rotY = (-dir * Math.PI) / 2;
      const reliefColor = cell.color || config.activeColor || ARC_DEFAULT_COLOR;

      if (p.splitMode === 'elevation') {
        const pair = getSplitGeom(pat);
        if (target === 'base-stl' || target === '3mf' || target === 'all-stl') {
          const basePart = pair.lower.clone();
          basePart.rotateY(rotY);
          basePart.translate(pos.x, 0, pos.z);
          parts.push({
            name: `ArcRelief_Base_${cell.id}_${pat}_${dir * 90}deg`,
            geometry: basePart,
            hexColor: p.baseColor,
          });
        }
        if (target === '3mf' || target === 'all-stl') {
          const reliefPart = pair.upper.clone();
          reliefPart.rotateY(rotY);
          reliefPart.translate(pos.x, 0, pos.z);
          parts.push({
            name: `ArcRelief_Relief_${cell.id}_${pat}_${dir * 90}deg`,
            geometry: reliefPart,
            hexColor: reliefColor,
          });
        }
      } else {
        const tileGeom = getMotifGeom(pat).clone();
        tileGeom.rotateY(rotY);
        tileGeom.translate(pos.x, 0, pos.z);

        parts.push({
          name: `ArcRelief_${cell.id}_${pat}_${dir * 90}deg`,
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
          ? `norholm_arcrelief_${p.cols}x${p.rows}_${p.tileSize}mm.3mf`
          : target === 'base-stl'
          ? `norholm_arcrelief_tiles_${p.cols}x${p.rows}_${p.tileSize}mm.stl`
          : `norholm_arcrelief_assembly_${p.cols}x${p.rows}_${p.tileSize}mm.stl`,
    };
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getArcReliefParams(config);
    const totalKeys = Math.max(0, (p.cols - 1) * p.rows + p.cols * (p.rows - 1));
    const items: TelemetryChip[] = [
      { label: 'Matrix', value: `${p.cols}×${p.rows} (${p.cols * p.rows} Tiles)` },
      { label: 'Tile', value: `${p.tileSize}×${p.tileSize} mm`, accent: 'cyan' },
      { label: 'Ribs / Profile', value: `${p.ribCount}/edge · ${p.ribProfile}` },
      { label: 'Depth', value: `${p.totalHeight.toFixed(1)} mm (${p.ribDepth.toFixed(1)}mm relief)` },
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
      heightsSummary: `${p.ribCount} ribs · ${p.ribProfile}`,
      presetsSummary: '6 Wall Compositions',
      heightsSectionTitle: 'Motifs & Concentric Rib Relief',
      presetsSectionTitle: 'Wall Motif Compositions',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: true,
      supportsColorPalette: true,
      customExportLabels: {
        baseTitle: p.splitMode === 'elevation' ? 'Base Slabs Only (STL)' : 'All Grid Tiles (STL)',
        baseSubtitle:
          p.splitMode === 'elevation'
            ? `${p.cols * p.rows} bottom base slabs (${p.baseColor})`
            : `${p.cols * p.rows} positioned concentric relief tiles (${p.tileSize}mm)`,
        blocksTitle:
          p.splitMode === 'elevation' ? '4-Motif Relief Kit (STL)' : '4-Motif Master Kit (STL)',
        blocksSubtitle:
          p.splitMode === 'elevation'
            ? '1× Quarter, Twin, Arch & Straight relief caps + Key'
            : '1× Quarter, Twin, Arch & Straight sample kit + Key',
        allTitle: 'Complete Assembly (STL)',
        allSubtitle: p.hasConnector
          ? 'All relief wall tiles + bowtie connector key combined'
          : 'Combined watertight architectural relief wall STL',
      },
    };
  },
};
