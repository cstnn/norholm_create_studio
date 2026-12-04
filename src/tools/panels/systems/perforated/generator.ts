/**
 * systems/perforated/generator.ts
 * Pure CAD Generator Backend for the Perforated Gradient Modular Wall System.
 *
 * Architecture:
 * 1. Exact Conforming Sub-Cell Topology (Zero T-junctions, 100% 2-Manifold):
 *    - Interior aperture grid [-gridHalf, +gridHalf]^2 partitioned into N × N equal cells.
 *    - Outer perimeter collar [-hs, +hs]^2 bridged cleanly with exact bowtie neck vertices.
 *    - Supports Circle (24-seg), Square (8-seg), and Triangle (12-seg rotatable) apertures.
 * 2. Three Physical Constructions + Two-Tone AMS Split:
 *    - 'blind': Holes stop at clean solid backing above 4-sided bowtie slots.
 *    - 'through': Full through-perforations from top face to bed bottom, automatically
 *      keeping grid margin inside bowtie waist pockets so joinery stays 100% intact.
 *    - 'variable': Uniform opening diameter with gradient-sculpted recess depths.
 *    - AMS Split Mode ('elevation'): Contrasting solid slotted Base Tray + Through-Perforated
 *      upper Faceplate so backing color shows crisp inside every opening.
 * 3. Automatic FDM Minimum Web Thickness Enforcement:
 *    - Clamps effective opening size to <= cellPitch - minWebThickness and perimeter rims.
 */

import * as THREE from 'three';
import {
  CellData,
  GridConfig,
  PerforatedConstruction,
  PerforatedContinuityMode,
  PerforatedGradientType,
  PerforatedShape,
  PerforatedSiblingPattern,
  PerforatedSplitMode,
} from '../../types/grid';
import {
  ALL_FILAMENTS,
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
import {
  PERFORATED_DEFAULT_BASE_COLOR,
  PERFORATED_DEFAULT_COLOR,
} from './defaults';

interface Pt2 {
  x: number;
  z: number;
}

const SNAP_PREC = 10000;

function snapNum(v: number, hs?: number): number {
  if (hs !== undefined) {
    if (Math.abs(v - hs) < 5e-4) return hs;
    if (Math.abs(v + hs) < 5e-4) return -hs;
  }
  const r = Math.round(v * SNAP_PREC) / SNAP_PREC;
  return Object.is(r, -0) ? 0 : r;
}

function hash2D(ix: number, iz: number, seed: number): number {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0;
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

export function getPerforatedParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(5, Math.round(config.perforatedCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.perforatedRows ?? 3)));
  const tileSize = Math.max(100, Math.min(220, config.perforatedTileSize ?? 150));
  const gap = Math.max(0, Math.min(2.0, config.perforatedGap ?? 0.4));

  const continuityMode: PerforatedContinuityMode = config.perforatedContinuityMode ?? 'rotatable';
  const shape: PerforatedShape = config.perforatedShape ?? 'circle';
  const gradientType: PerforatedGradientType = config.perforatedGradientType ?? 'linear';
  const construction: PerforatedConstruction = config.perforatedConstruction ?? 'blind';

  const divisions = Math.max(4, Math.min(18, Math.round(config.perforatedDivisions ?? 10)));
  const rawMin = Math.max(1.5, Math.min(16.0, config.perforatedMinOpening ?? 2.0));
  const rawMax = Math.max(rawMin + 0.5, Math.min(28.0, config.perforatedMaxOpening ?? 17.0));
  const direction = ((config.perforatedDirection ?? 45) % 360 + 360) % 360;
  const randomness = Math.max(0, Math.min(1.0, config.perforatedRandomness ?? 0.0));
  const seed = Math.round(config.perforatedSeed ?? 2048);
  const invert = Boolean(config.perforatedInvert ?? false);

  const rawPanelThickness = Math.max(6.0, Math.min(18.0, config.perforatedPanelThickness ?? 10.0));
  const rawPocketDepth = Math.max(1.5, Math.min(12.0, config.perforatedPocketDepth ?? 4.5));
  const minWeb = Math.max(0.8, Math.min(4.0, config.perforatedMinWeb ?? 1.6));
  const rimChamfer = Math.max(0.0, Math.min(1.5, config.perforatedRimChamfer ?? 0.25));

  const splitMode: PerforatedSplitMode = config.perforatedSplitMode ?? 'unified';
  const baseColor = config.perforatedBaseColor ?? PERFORATED_DEFAULT_BASE_COLOR;
  const activePattern: PerforatedSiblingPattern = config.perforatedActivePattern ?? 'diagonal';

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

  const hSlot = hasConnector ? Math.min(rawCHeight, Math.max(3.0, rawPanelThickness - 2.5)) : 0;
  const panelThickness = hasConnector
    ? Math.max(rawPanelThickness, hSlot + 2.5)
    : rawPanelThickness;

  // In split mode, base slab sits below [0..baseThickness], upper perforated plate sits above
  const baseThickness =
    splitMode === 'elevation'
      ? hasConnector
        ? Math.max(5.5, hSlot + 1.5, Math.min(8.0, panelThickness * 0.52))
        : Math.max(4.0, Math.min(7.5, panelThickness * 0.48))
      : panelThickness;

  const reliefThickness = Math.max(2.2, rawPocketDepth);
  const totalHeight = splitMode === 'elevation' ? baseThickness + reliefThickness : panelThickness;

  const minFloorRequired = hasConnector ? hSlot + 1.2 : 1.6;
  const maxAllowedBlindDepth = Math.max(1.2, panelThickness - minFloorRequired);
  const effPocketDepth =
    construction === 'through'
      ? panelThickness
      : Math.min(rawPocketDepth, maxAllowedBlindDepth);

  // Outer perimeter rim margin protects FDM perimeter strength + bowtie pockets in through mode
  const hs = tileSize * 0.5;
  const baseMargin = Math.max(minWeb * 1.8, Math.min(6.0, tileSize * 0.036));
  const rInBox = hs - cDepth - 1.5;
  const gridHalf =
    splitMode === 'unified' && construction === 'through' && hasConnector
      ? Math.min(hs - baseMargin, rInBox - 0.6)
      : hs - baseMargin;

  const cellPitch = (gridHalf * 2) / divisions;
  // Minimum web thickness enforcement: two neighboring holes inside adjacent cells leave >= minWeb wall
  const maxSafeOpening = Math.max(1.2, cellPitch - minWeb);
  const clampedMinOpening = Math.min(rawMin, maxAllowedClamp(maxSafeOpening));
  const clampedMaxOpening = Math.min(rawMax, maxSafeOpening);
  const isWebClamped = rawMax > maxSafeOpening + 0.05 || rawMin > maxSafeOpening + 0.05;

  return {
    cols,
    rows,
    tileSize,
    gap,
    continuityMode,
    shape,
    gradientType,
    construction,
    divisions,
    rawMin,
    rawMax,
    clampedMinOpening,
    clampedMaxOpening,
    maxSafeOpening,
    isWebClamped,
    cellPitch,
    gridHalf,
    direction,
    randomness,
    seed,
    invert,
    panelThickness,
    pocketDepth: rawPocketDepth,
    effPocketDepth,
    minWeb,
    rimChamfer,
    splitMode,
    baseColor,
    activePattern,
    baseThickness,
    reliefThickness,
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

function maxAllowedClamp(maxSafe: number): number {
  return Math.max(1.0, maxSafe - 0.4);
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

function signedArea2XZ(p1: Pt2, p2: Pt2, p3: Pt2): number {
  return (p2.x - p1.x) * (p3.z - p1.z) - (p2.z - p1.z) * (p3.x - p1.x);
}

/**
 * Evaluates normalized gradient value u ∈ [0..1] for cell center.
 */
function evaluateApertureU(
  localX: number,
  localZ: number,
  tileCenterX: number,
  tileCenterZ: number,
  gridHalf: number,
  wallHalfX: number,
  wallHalfZ: number,
  continuityMode: PerforatedContinuityMode,
  siblingPattern: PerforatedSiblingPattern,
  gradientType: PerforatedGradientType,
  directionDeg: number,
  randomness: number,
  seed: number,
  invert: boolean
): number {
  const rad = (directionDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  // Screen / wall diagonal 45° maps bottom-left (-X, +Z) -> top-right (+X, -Z) nicely
  const dz = -Math.sin(rad);

  let u = 0.5;

  if (continuityMode === 'global') {
    const wx = tileCenterX + localX;
    const wz = tileCenterZ + localZ;
    const spanX = Math.max(1e-3, wallHalfX);
    const spanZ = Math.max(1e-3, wallHalfZ);

    if (gradientType === 'radial') {
      const dist = Math.hypot(wx, wz);
      const maxD = Math.hypot(spanX, spanZ);
      u = Math.max(0, Math.min(1, 1 - dist / maxD));
    } else if (gradientType === 'corner') {
      const cxCorner = (dx >= 0 ? 1 : -1) * spanX;
      const czCorner = (dz >= 0 ? 1 : -1) * spanZ;
      const dist = Math.hypot(wx - cxCorner, wz - czCorner);
      const maxD = Math.hypot(2 * spanX, 2 * spanZ);
      u = Math.max(0, Math.min(1, 1 - dist / maxD));
    } else {
      const maxProj = Math.abs(dx) * spanX + Math.abs(dz) * spanZ;
      const proj = wx * dx + wz * dz;
      u = Math.max(0, Math.min(1, 0.5 + proj / Math.max(1e-3, 2 * maxProj)));
    }
  } else {
    // Rotatable sibling tile space normalized over [-1..1]^2
    const nx = localX / Math.max(1e-3, gridHalf);
    const nz = localZ / Math.max(1e-3, gridHalf);

    if (siblingPattern === 'corner') {
      // Corner Flare anchored at top-right (+1, -1) or directional quadrant for 4-tile medallions
      const ax = dx >= 0 ? 1 : -1;
      const az = dz >= 0 ? 1 : -1;
      const dist = Math.hypot(nx - ax, nz - az);
      u = Math.max(0, Math.min(1, 1 - dist / Math.SQRT2 / 2));
    } else if (siblingPattern === 'radial') {
      // Center Halo concentric pattern
      const dist = Math.hypot(nx, nz) / Math.SQRT2;
      u = Math.max(0, Math.min(1, 1 - dist));
    } else if (siblingPattern === 'split') {
      // Twin Band Wave symmetric ridge along diagonal axis
      const maxP = Math.abs(dx) + Math.abs(dz);
      const pNorm = (nx * dx + nz * dz) / Math.max(1e-3, maxP);
      u = Math.max(0, Math.min(1, 1 - Math.abs(pNorm)));
    } else {
      // 'diagonal' (Default matching screenshot gradient explorer!)
      if (gradientType === 'radial') {
        const dist = Math.hypot(nx, nz) / Math.SQRT2;
        u = Math.max(0, Math.min(1, 1 - dist));
      } else if (gradientType === 'corner') {
        const ax = dx >= 0 ? 1 : -1;
        const az = dz >= 0 ? 1 : -1;
        const dist = Math.hypot(nx - ax, nz - az);
        u = Math.max(0, Math.min(1, 1 - dist / (2 * Math.SQRT2)));
      } else {
        const maxP = Math.abs(dx) + Math.abs(dz);
        const pNorm = (nx * dx + nz * dz) / Math.max(1e-3, maxP);
        u = Math.max(0, Math.min(1, 0.5 + 0.5 * pNorm));
      }
    }
  }

  if (randomness > 0.001) {
    const keyX = continuityMode === 'global' ? Math.round((tileCenterX + localX) * 10) : Math.round(localX * 10);
    const keyZ = continuityMode === 'global' ? Math.round((tileCenterZ + localZ) * 10) : Math.round(localZ * 10);
    const rnd = hash2D(keyX, keyZ, seed) * 2 - 1; // [-1, 1]
    u = Math.max(0, Math.min(1, u + rnd * randomness * 0.48));
  }

  if (invert) {
    u = 1 - u;
  }

  return Math.max(0, Math.min(1, u));
}

/**
 * Generates an ordered loop of 2D vertices around (cx, cz) in CCW order matching
 * [NW -> SW -> SE -> NE] in XZ (`x = cx + r*cos(phi), z = cz - r*sin(phi)`).
 */
function buildOpeningLoop(
  cx: number,
  cz: number,
  sizeDiameter: number,
  shape: PerforatedShape,
  directionDeg: number
): Pt2[] {
  const r = sizeDiameter * 0.5;
  const pts: Pt2[] = [];

  if (shape === 'square') {
    // 8 points (4 corners + 4 midpoints) ordered NW -> W -> SW -> S -> SE -> E -> NE -> N
    const coords: Array<[number, number]> = [
      [-r, -r],
      [-r, 0],
      [-r, r],
      [0, r],
      [r, r],
      [r, 0],
      [r, -r],
      [0, -r],
    ];
    for (let i = 0; i < coords.length; i++) {
      pts.push({
        x: snapNum(cx + coords[i][0]),
        z: snapNum(cz + coords[i][1]),
      });
    }
    return pts;
  }

  if (shape === 'triangle') {
    // Equilateral triangle circumscribed in radius r * 1.12 (visually balanced vs circle/square)
    // Subdivide each of 3 sides into 4 segments -> 12 points for clean corner triangulation
    const triR = r * 1.10;
    const basePhi = ((directionDeg + 90) * Math.PI) / 180;
    const corners: Pt2[] = [];
    for (let v = 0; v < 3; v++) {
      const phi = basePhi + (v * 2 * Math.PI) / 3;
      corners.push({
        x: cx + triR * Math.cos(phi),
        z: cz - triR * Math.sin(phi),
      });
    }
    const subPerSide = 4;
    for (let v = 0; v < 3; v++) {
      const a = corners[v];
      const b = corners[(v + 1) % 3];
      for (let s = 0; s < subPerSide; s++) {
        const t = s / subPerSide;
        pts.push({
          x: snapNum(a.x * (1 - t) + b.x * t),
          z: snapNum(a.z * (1 - t) + b.z * t),
        });
      }
    }
    return pts;
  }

  // 'circle' — 24 segments divisible by 4 aligning with NW, SW, SE, NE
  const K = 24;
  for (let k = 0; k < K; k++) {
    const phi = (3 * Math.PI) / 4 + (k / K) * Math.PI * 2;
    pts.push({
      x: snapNum(cx + r * Math.cos(phi)),
      z: snapNum(cz - r * Math.sin(phi)),
    });
  }
  return pts;
}

/**
 * Bridges a sub-cell box [NW, SW, SE, NE] cleanly to any strictly interior convex loop P[0..K-1]
 * on horizontal plane yPlane with normal (+Y or -Y).
 * Uses outer-wall support vertices s[0..3] ensuring zero crossed edges and zero T-junctions.
 */
function emitCellCornerToLoopBridge(
  positions: number[],
  corners: [Pt2, Pt2, Pt2, Pt2], // [NW, SW, SE, NE]
  loop: Pt2[],
  cx: number,
  cz: number,
  yPlane: number,
  normalDir: [number, number, number]
) {
  const K = loop.length;
  const x0 = corners[0].x;
  const x1 = corners[2].x;
  const z0 = corners[0].z;
  const z1 = corners[2].z;

  // Find extreme boundary anchor on loop for each of the 4 cell walls:
  // 0: West wall (C0->C1, min x, tie-break closest z to cz)
  // 1: South wall (C1->C2, max z, tie-break closest x to cx)
  // 2: East wall (C2->C3, max x, tie-break closest z to cz)
  // 3: North wall (C3->C0, min z, tie-break closest x to cx)
  const anchors: [number, number, number, number] = [0, 0, 0, 0];
  const scoreWall = (w: number, p: Pt2): [number, number] => {
    if (w === 0) return [p.x, Math.abs(p.z - cz)];
    if (w === 1) return [-p.z, Math.abs(p.x - cx)];
    if (w === 2) return [-p.x, Math.abs(p.z - cz)];
    return [p.z, Math.abs(p.x - cx)];
  };

  for (let w = 0; w < 4; w++) {
    let bestIdx = 0;
    let bestScore = scoreWall(w, loop[0]);
    for (let k = 1; k < K; k++) {
      const sc = scoreWall(w, loop[k]);
      if (sc[0] < bestScore[0] - 1e-4 || (Math.abs(sc[0] - bestScore[0]) <= 1e-4 && sc[1] < bestScore[1])) {
        bestScore = sc;
        bestIdx = k;
      }
    }
    anchors[w] = bestIdx;
  }

  // Ensure bounding walls inside [x0..x1] x [z0..z1] emit exact non-degenerate triangles
  const emitTri = (a: Pt2, b: Pt2, c: Pt2) => {
    if (Math.abs(signedArea2XZ(a, b, c)) < 1e-6) return;
    addTriWithNormal(
      positions,
      [a.x, yPlane, a.z],
      [b.x, yPlane, b.z],
      [c.x, yPlane, c.z],
      normalDir
    );
  };

  // 4 Side span triangles (C[w], C[(w+1)%4], loop[anchors[w]])
  for (let w = 0; w < 4; w++) {
    emitTri(corners[w], corners[(w + 1) % 4], loop[anchors[w]]);
  }

  // 4 Corner fans bridging corner C[(w+1)%4] to loop arc from anchors[w] to anchors[(w+1)%4]
  // Note: West wall C0->C1 ends at C1 (SW), South wall C1->C2 starts at C1 (SW).
  // Let's make sure the loop runs CCW matching West -> South -> East -> North!
  for (let w = 0; w < 4; w++) {
    const cornerIdx = (w + 1) % 4;
    const cornerPt = corners[cornerIdx];
    const startIdx = anchors[w];
    const endIdx = anchors[(w + 1) % 4];
    let cur = startIdx;
    let safety = 0;
    while (cur !== endIdx && safety < K + 2) {
      const next = (cur + 1) % K;
      emitTri(cornerPt, loop[cur], loop[next]);
      cur = next;
      safety++;
    }
  }
}

/**
 * Bridges a side strip of the tile perimeter collar between outerSide (coord along outer edge -O..+O)
 * and innerSide (coord along inner grid boundary -G..+G) using monotone two-pointer triangulation.
 */
function bridgePerimeterSideStrip(
  positions: number[],
  outerPts: Pt2[],
  innerPts: Pt2[],
  outerCoord: (p: Pt2) => number,
  innerCoord: (p: Pt2) => number,
  O: number,
  G: number,
  yPlane: number,
  normalDir: [number, number, number]
) {
  let i = 0;
  let j = 0;
  const maxI = outerPts.length - 1;
  const maxJ = innerPts.length - 1;

  while (i < maxI || j < maxJ) {
    if (i === maxI) {
      addTriWithNormal(
        positions,
        [outerPts[i].x, yPlane, outerPts[i].z],
        [innerPts[j].x, yPlane, innerPts[j].z],
        [innerPts[j + 1].x, yPlane, innerPts[j + 1].z],
        normalDir
      );
      j++;
    } else if (j === maxJ) {
      addTriWithNormal(
        positions,
        [outerPts[i].x, yPlane, outerPts[i].z],
        [outerPts[i + 1].x, yPlane, outerPts[i + 1].z],
        [innerPts[j].x, yPlane, innerPts[j].z],
        normalDir
      );
      i++;
    } else {
      const tOuterNext = (outerCoord(outerPts[i + 1]) + O) / (2 * O);
      const tInnerNext = (innerCoord(innerPts[j + 1]) + G) / (2 * G);
      if (tOuterNext <= tInnerNext) {
        addTriWithNormal(
          positions,
          [outerPts[i].x, yPlane, outerPts[i].z],
          [outerPts[i + 1].x, yPlane, outerPts[i + 1].z],
          [innerPts[j].x, yPlane, innerPts[j].z],
          normalDir
        );
        i++;
      } else {
        addTriWithNormal(
          positions,
          [outerPts[i].x, yPlane, outerPts[i].z],
          [innerPts[j].x, yPlane, innerPts[j].z],
          [innerPts[j + 1].x, yPlane, innerPts[j + 1].z],
          normalDir
        );
        j++;
      }
    }
  }
}

export interface PerforatedTileBuildOpts {
  tileSize: number;
  divisions: number;
  gridHalf: number;
  shape: PerforatedShape;
  gradientType: PerforatedGradientType;
  construction: PerforatedConstruction;
  continuityMode: PerforatedContinuityMode;
  siblingPattern: PerforatedSiblingPattern;
  minOpening: number;
  maxOpening: number;
  direction: number;
  randomness: number;
  seed: number;
  invert: boolean;
  panelThickness: number;
  pocketDepth: number;
  minWeb: number;
  rimChamfer: number;
  yWallBottom: number;
  yTop: number;
  hasConnector: boolean;
  cDepth: number;
  cNeck: number;
  cWidth: number;
  cHeight: number;
  tileCenterX: number;
  tileCenterZ: number;
  wallHalfX: number;
  wallHalfZ: number;
  isSplitFaceplate?: boolean;
}

/**
 * Generates a 100% watertight 2-manifold Perforated Gradient Tile geometry.
 */
export function createPerforatedTileGeometry(opts: PerforatedTileBuildOpts): THREE.BufferGeometry {
  const S = Math.max(80, Math.min(250, opts.tileSize));
  const hs = S * 0.5;
  const N = opts.divisions;
  const G = opts.gridHalf;
  const cellPitch = (2 * G) / N;
  const cellHalf = cellPitch * 0.5;

  const dPocket = Math.min(S * 0.16, Math.max(4.0, opts.cDepth));
  const wNeck = Math.min(S * 0.14, Math.max(3.0, opts.cNeck));
  const wBase = Math.min(S * 0.30, (hs - dPocket - 3.0) * 1.6, Math.max(wNeck + 2.0, opts.cWidth));
  const hSlot = opts.hasConnector
    ? Math.min(Math.max(3.0, opts.cHeight), Math.max(3.0, opts.yTop - 2.5))
    : 0;
  const yWallBottom = opts.hasConnector ? hSlot : opts.yWallBottom;
  const yTop = opts.yTop;

  const positions: number[] = [];

  // Shared inner grid coordinates [-G .. +G] snapped strictly
  const xs: number[] = [];
  const zs: number[] = [];
  for (let i = 0; i <= N; i++) {
    const val = snapNum(-G + (i / N) * 2 * G);
    xs.push(val);
    zs.push(val);
  }

  // -------------------------------------------------------------------------
  // 1. Emit N x N Sub-Cells (Top Bridge + Chamfer + Pocket Walls + Underside)
  // -------------------------------------------------------------------------
  const throughMode =
    opts.isSplitFaceplate
      ? opts.construction === 'through' || opts.construction === 'blind'
      : opts.construction === 'through';

  const maxPocketDepthAllowed = Math.max(
    0.8,
    yTop - (opts.isSplitFaceplate ? yWallBottom + 0.6 : opts.hasConnector ? hSlot + 1.0 : 1.4)
  );
  const clampedPocketDepth = Math.min(opts.pocketDepth, maxPocketDepthAllowed);
  const yHoleBottom = throughMode ? (opts.hasConnector ? 0 : yWallBottom) : 0;

  for (let ir = 0; ir < N; ir++) {
    const z0 = zs[ir];
    const z1 = zs[ir + 1];
    const cz = snapNum((z0 + z1) * 0.5);

    for (let ic = 0; ic < N; ic++) {
      const x0 = xs[ic];
      const x1 = xs[ic + 1];
      const cx = snapNum((x0 + x1) * 0.5);

      const corners: [Pt2, Pt2, Pt2, Pt2] = [
        { x: x0, z: z0 }, // NW
        { x: x0, z: z1 }, // SW
        { x: x1, z: z1 }, // SE
        { x: x1, z: z0 }, // NE
      ];

      const u = evaluateApertureU(
        cx,
        cz,
        opts.tileCenterX,
        opts.tileCenterZ,
        G,
        opts.wallHalfX,
        opts.wallHalfZ,
        opts.continuityMode,
        opts.siblingPattern,
        opts.gradientType,
        opts.direction,
        opts.randomness,
        opts.seed,
        opts.invert
      );

      // Determine opening diameter & pocket depth
      const maxOpeningSafe = Math.max(1.0, cellPitch - opts.minWeb);
      let openSize: number;
      let cellDepth: number;

      if (opts.construction === 'variable') {
        openSize = Math.min(maxOpeningSafe, (opts.minOpening + opts.maxOpening) * 0.5);
        cellDepth = clampedPocketDepth * (0.20 + 0.80 * u);
      } else {
        openSize = Math.min(
          maxOpeningSafe,
          opts.minOpening + (opts.maxOpening - opts.minOpening) * u
        );
        cellDepth = clampedPocketDepth;
      }

      if (openSize < 0.8 || cellDepth < 0.35) {
        // Solid flat cell quad
        addTriWithNormal(
          positions,
          [x0, yTop, z0],
          [x0, yTop, z1],
          [x1, yTop, z1],
          [0, 1, 0]
        );
        addTriWithNormal(
          positions,
          [x0, yTop, z0],
          [x1, yTop, z1],
          [x1, yTop, z0],
          [0, 1, 0]
        );
        if (throughMode) {
          addTriWithNormal(
            positions,
            [x0, yHoleBottom, z0],
            [x1, yHoleBottom, z1],
            [x0, yHoleBottom, z1],
            [0, -1, 0]
          );
          addTriWithNormal(
            positions,
            [x0, yHoleBottom, z0],
            [x1, yHoleBottom, z0],
            [x1, yHoleBottom, z1],
            [0, -1, 0]
          );
        }
        continue;
      }

      const loop = buildOpeningLoop(cx, cz, openSize, opts.shape, opts.direction);
      const K = loop.length;

      // Optional Top Rim Chamfer
      let maxExtent = 0;
      for (let k = 0; k < K; k++) {
        maxExtent = Math.max(maxExtent, Math.abs(loop[k].x - cx), Math.abs(loop[k].z - cz));
      }
      const limitExtent = cellHalf - Math.max(0.35, opts.minWeb * 0.45);
      const chamferInset =
        opts.rimChamfer > 0.04 && maxExtent < limitExtent - 0.05
          ? Math.min(opts.rimChamfer, limitExtent - maxExtent, throughMode ? 1.5 : cellDepth * 0.42)
          : 0;

      const hasChamfer = chamferInset > 0.04;
      const chamferLoop: Pt2[] = hasChamfer
        ? loop.map((p) => {
            const sc = (maxExtent + chamferInset) / Math.max(1e-4, maxExtent);
            return {
              x: snapNum(cx + (p.x - cx) * sc),
              z: snapNum(cz + (p.z - cz) * sc),
            };
          })
        : loop;

      const yWallTop = hasChamfer ? yTop - chamferInset : yTop;

      // 1a. Top flat frame bridging [NW, SW, SE, NE] -> top opening loop
      emitCellCornerToLoopBridge(positions, corners, chamferLoop, cx, cz, yTop, [0, 1, 0]);

      // 1b. Optional 45° chamfer bevel collar
      if (hasChamfer) {
        for (let k = 0; k < K; k++) {
          const nk = (k + 1) % K;
          const a = chamferLoop[k];
          const b = chamferLoop[nk];
          const c = loop[nk];
          const d = loop[k];
          // Outward inward normal faces toward (cx, cz) & +Y
          const mx = (a.x + b.x) * 0.5;
          const mz = (a.z + b.z) * 0.5;
          const dir: [number, number, number] = [cx - mx, chamferInset, cz - mz];
          addTriWithNormal(positions, [a.x, yTop, a.z], [b.x, yTop, b.z], [c.x, yWallTop, c.z], dir);
          addTriWithNormal(positions, [a.x, yTop, a.z], [c.x, yWallTop, c.z], [d.x, yWallTop, d.z], dir);
        }
      }

      // 1c. Vertical Inner Pocket / Bore Wall
      const yBottomLoop = throughMode ? yHoleBottom : yTop - cellDepth;
      for (let k = 0; k < K; k++) {
        const nk = (k + 1) % K;
        const a = loop[k];
        const b = loop[nk];
        const mx = (a.x + b.x) * 0.5;
        const mz = (a.z + b.z) * 0.5;
        // Normal points inward toward hole center (cx, cz)
        const dir: [number, number, number] = [cx - mx, 0, cz - mz];
        addTriWithNormal(
          positions,
          [a.x, yWallTop, a.z],
          [b.x, yWallTop, b.z],
          [b.x, yBottomLoop, b.z],
          dir
        );
        addTriWithNormal(
          positions,
          [a.x, yWallTop, a.z],
          [b.x, yBottomLoop, b.z],
          [a.x, yBottomLoop, a.z],
          dir
        );
      }

      // 1d. Blind Floor Cap OR Through-Hole Bottom Bridge
      if (!throughMode) {
        const centerPt: [number, number, number] = [cx, yBottomLoop, cz];
        for (let k = 0; k < K; k++) {
          const nk = (k + 1) % K;
          addTriWithNormal(
            positions,
            [loop[k].x, yBottomLoop, loop[k].z],
            [loop[nk].x, yBottomLoop, loop[nk].z],
            centerPt,
            [0, 1, 0]
          );
        }
      } else {
        emitCellCornerToLoopBridge(
          positions,
          corners,
          loop,
          cx,
          cz,
          yHoleBottom,
          [0, -1, 0]
        );
      }
    }
  }

  // -------------------------------------------------------------------------
  // 2. Ordered Outer Perimeter Collar & Side Walls (+ 4-Sided Bowtie Pockets)
  // -------------------------------------------------------------------------
  const hn = snapNum(wNeck * 0.5);
  const makeSideOuterPts = (
    fixedAxis: 'x' | 'z',
    fixedVal: number,
    start: number,
    end: number
  ): Pt2[] => {
    const dir = end >= start ? 1 : -1;
    const coords = [start];
    if (opts.hasConnector) {
      coords.push(-dir * hn, dir * hn);
    }
    coords.push(end);
    return coords.map((v) =>
      fixedAxis === 'x' ? { x: fixedVal, z: snapNum(v) } : { x: snapNum(v), z: fixedVal }
    );
  };

  const westOuter = makeSideOuterPts('x', -hs, -hs, hs);
  const southOuter = makeSideOuterPts('z', hs, -hs, hs);
  const eastOuter = makeSideOuterPts('x', hs, hs, -hs);
  const northOuter = makeSideOuterPts('z', -hs, hs, -hs);

  const westInner = zs.map((z) => ({ x: -G, z }));
  const southInner = xs.map((x) => ({ x, z: G }));
  const eastInner = [...zs].reverse().map((z) => ({ x: G, z }));
  const northInner = [...xs].reverse().map((x) => ({ x, z: -G }));

  // Top Perimeter Collar connecting [-hs, +hs]^2 to [-G, +G]^2
  bridgePerimeterSideStrip(positions, westOuter, westInner, (p) => p.z, (p) => p.z, hs, G, yTop, [0, 1, 0]);
  bridgePerimeterSideStrip(positions, southOuter, southInner, (p) => p.x, (p) => p.x, hs, G, yTop, [0, 1, 0]);
  bridgePerimeterSideStrip(positions, eastOuter, eastInner, (p) => -p.z, (p) => -p.z, hs, G, yTop, [0, 1, 0]);
  bridgePerimeterSideStrip(positions, northOuter, northInner, (p) => -p.x, (p) => -p.x, hs, G, yTop, [0, 1, 0]);

  const rInBox = hs - dPocket - 1.5;
  const inNW: Pt2 = { x: -rInBox, z: -rInBox };
  const inSW: Pt2 = { x: -rInBox, z: rInBox };
  const inSE: Pt2 = { x: rInBox, z: rInBox };
  const inNE: Pt2 = { x: rInBox, z: -rInBox };

  interface SideDef {
    pts: Pt2[];
    innerGridPts: Pt2[];
    outNormal: [number, number, number];
    inDir: Pt2;
    tangent: Pt2;
    inCornerA: Pt2;
    inCornerB: Pt2;
    coordVal: (p: Pt2) => number;
  }

  const sides: SideDef[] = [
    {
      pts: westOuter,
      innerGridPts: westInner,
      outNormal: [-1, 0, 0],
      inDir: { x: 1, z: 0 },
      tangent: { x: 0, z: 1 },
      inCornerA: inNW,
      inCornerB: inSW,
      coordVal: (p) => p.z,
    },
    {
      pts: southOuter,
      innerGridPts: southInner,
      outNormal: [0, 0, 1],
      inDir: { x: 0, z: -1 },
      tangent: { x: 1, z: 0 },
      inCornerA: inSW,
      inCornerB: inSE,
      coordVal: (p) => p.x,
    },
    {
      pts: eastOuter,
      innerGridPts: eastInner,
      outNormal: [1, 0, 0],
      inDir: { x: -1, z: 0 },
      tangent: { x: 0, z: -1 },
      inCornerA: inSE,
      inCornerB: inNE,
      coordVal: (p) => -p.z,
    },
    {
      pts: northOuter,
      innerGridPts: northInner,
      outNormal: [0, 0, -1],
      inDir: { x: 0, z: 1 },
      tangent: { x: -1, z: 0 },
      inCornerA: inNE,
      inCornerB: inNW,
      coordVal: (p) => -p.x,
    },
  ];

  // Upper side walls matching exact outer perimeter points down to yWallBottom
  for (let si = 0; si < 4; si++) {
    const s = sides[si];
    for (let m = 0; m < s.pts.length - 1; m++) {
      const a = s.pts[m];
      const b = s.pts[m + 1];
      addTriWithNormal(
        positions,
        [a.x, yWallBottom, a.z],
        [b.x, yWallBottom, b.z],
        [b.x, yTop, b.z],
        s.outNormal
      );
      addTriWithNormal(
        positions,
        [a.x, yWallBottom, a.z],
        [b.x, yTop, b.z],
        [a.x, yTop, a.z],
        s.outNormal
      );
    }
  }

  // Bottom face + 4-Sided Bowtie Waist
  if (!opts.hasConnector) {
    if (throughMode) {
      // Bottom perimeter collar at yWallBottom bridging outer perimeter -> inner grid [-G, +G]^2
      bridgePerimeterSideStrip(positions, westOuter, westInner, (p) => p.z, (p) => p.z, hs, G, yWallBottom, [0, -1, 0]);
      bridgePerimeterSideStrip(positions, southOuter, southInner, (p) => p.x, (p) => p.x, hs, G, yWallBottom, [0, -1, 0]);
      bridgePerimeterSideStrip(positions, eastOuter, eastInner, (p) => -p.z, (p) => -p.z, hs, G, yWallBottom, [0, -1, 0]);
      bridgePerimeterSideStrip(positions, northOuter, northInner, (p) => -p.x, (p) => -p.x, hs, G, yWallBottom, [0, -1, 0]);
    } else {
      addTriWithNormal(positions, [-hs, yWallBottom, -hs], [hs, yWallBottom, -hs], [hs, yWallBottom, hs], [0, -1, 0]);
      addTriWithNormal(positions, [-hs, yWallBottom, -hs], [hs, yWallBottom, hs], [-hs, yWallBottom, hs], [0, -1, 0]);
    }
  } else {
    const yZero = 0;
    const hwBase = wBase * 0.5;

    if (throughMode) {
      // Through mode: inner bowtie box [-rInBox..+rInBox]^2 lies strictly outside [-G..+G]^2!
      // Bridge [-rInBox..+rInBox]^2 -> [-G..+G]^2 at y = 0 cleanly with 4 side strips
      bridgePerimeterSideStrip(
        positions,
        [inNW, inSW],
        westInner,
        (p) => p.z,
        (p) => p.z,
        rInBox,
        G,
        yZero,
        [0, -1, 0]
      );
      bridgePerimeterSideStrip(
        positions,
        [inSW, inSE],
        southInner,
        (p) => p.x,
        (p) => p.x,
        rInBox,
        G,
        yZero,
        [0, -1, 0]
      );
      bridgePerimeterSideStrip(
        positions,
        [inSE, inNE],
        eastInner,
        (p) => -p.z,
        (p) => -p.z,
        rInBox,
        G,
        yZero,
        [0, -1, 0]
      );
      bridgePerimeterSideStrip(
        positions,
        [inNE, inNW],
        northInner,
        (p) => -p.x,
        (p) => -p.x,
        rInBox,
        G,
        yZero,
        [0, -1, 0]
      );
    } else {
      // Blind/Variable: solid bottom inside [-rInBox, +rInBox]^2
      addTriWithNormal(positions, [inNW.x, yZero, inNW.z], [inSW.x, yZero, inSW.z], [inSE.x, yZero, inSE.z], [0, -1, 0]);
      addTriWithNormal(positions, [inNW.x, yZero, inNW.z], [inSE.x, yZero, inSE.z], [inNE.x, yZero, inNE.z], [0, -1, 0]);
    }

    for (let si = 0; si < 4; si++) {
      const s = sides[si];
      const idxNeg = s.pts.findIndex((p) => Math.abs(s.coordVal(p) + hn) < 2e-3);
      const idxPos = s.pts.findIndex((p) => Math.abs(s.coordVal(p) - hn) < 2e-3);
      const firstNeckIdx = Math.min(idxNeg, idxPos);
      const lastNeckIdx = Math.max(idxNeg, idxPos);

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

      const extrudeVerticalSeg = (a: Pt2, b: Pt2, norm: [number, number, number]) => {
        const bA: [number, number, number] = [a.x, yZero, a.z];
        const bB: [number, number, number] = [b.x, yZero, b.z];
        const tB: [number, number, number] = [b.x, hSlot, b.z];
        const tA: [number, number, number] = [a.x, hSlot, a.z];
        addTriWithNormal(positions, bA, bB, tB, norm);
        addTriWithNormal(positions, bA, tB, tA, norm);
      };

      const pInA: [number, number, number] = [s.inCornerA.x, yZero, s.inCornerA.z];
      const pInB: [number, number, number] = [s.inCornerB.x, yZero, s.inCornerB.z];
      const k3Top: [number, number, number] = [k3.x, hSlot, k3.z];
      const k2Top: [number, number, number] = [k2.x, hSlot, k2.z];
      const pK0: [number, number, number] = [k0.x, yZero, k0.z];
      const pK1: [number, number, number] = [k1.x, yZero, k1.z];
      const pK2: [number, number, number] = [k2.x, yZero, k2.z];
      const pK3: [number, number, number] = [k3.x, yZero, k3.z];

      for (let m = 0; m < s.pts.length - 1; m++) {
        const a = s.pts[m];
        const b = s.pts[m + 1];
        if (m < firstNeckIdx) {
          extrudeVerticalSeg(a, b, s.outNormal);
          addTriWithNormal(positions, pInA, [b.x, yZero, b.z], [a.x, yZero, a.z], [0, -1, 0]);
        } else if (m >= lastNeckIdx) {
          extrudeVerticalSeg(a, b, s.outNormal);
          addTriWithNormal(positions, pInB, [b.x, yZero, b.z], [a.x, yZero, a.z], [0, -1, 0]);
        } else {
          addTriWithNormal(positions, k3Top, [a.x, hSlot, a.z], [b.x, hSlot, b.z], [0, -1, 0]);
        }
      }
      addTriWithNormal(positions, k3Top, [k1.x, hSlot, k1.z], k2Top, [0, -1, 0]);

      const wallOutNormal = (a: Pt2, b: Pt2): [number, number, number] => [
        -(b.z - a.z),
        0,
        b.x - a.x,
      ];
      extrudeVerticalSeg(k0, k3, wallOutNormal(k0, k3));
      extrudeVerticalSeg(k3, k2, wallOutNormal(k3, k2));
      extrudeVerticalSeg(k2, k1, wallOutNormal(k2, k1));

      addTriWithNormal(positions, pInA, pK3, pK0, [0, -1, 0]);
      addTriWithNormal(positions, pInA, pK2, pK3, [0, -1, 0]);
      addTriWithNormal(positions, pInA, pInB, pK2, [0, -1, 0]);
      addTriWithNormal(positions, pInB, pK1, pK2, [0, -1, 0]);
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
      map.set(`perforated-${c}-${r}`, {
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

function resolvePerforatedTileColor(config: GridConfig, cell: CellData): string {
  if (config.colorAssignmentMode === 'by-angle') {
    const count = Math.max(2, Math.min(ALL_FILAMENTS.length, config.colorCount || 4));
    const idx = (cell.angleDirection ?? 0) % count;
    return ALL_FILAMENTS[idx] ?? PERFORATED_DEFAULT_COLOR;
  }
  return cell.color || config.activeColor || PERFORATED_DEFAULT_COLOR;
}

export const perforatedGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getPerforatedParams(config);
    const explodeGap = p.isModular ? (config.explodedLift ?? 0) * 0.25 : 0;
    const effectiveGap = p.gap + explodeGap;
    const { positions, boundsWidth, boundsDepth } = getGridWorldPositions(
      p.cols,
      p.rows,
      p.tileSize,
      effectiveGap
    );

    const wallHalfX = boundsWidth * 0.5;
    const wallHalfZ = boundsDepth * 0.5;

    const baseSlabGeom =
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

    const meshes: PreviewMeshSpec[] = [];
    const dirMap = new Map<string, number>();

    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;

      const motif: PerforatedSiblingPattern = cell.perforatedPattern ?? 'diagonal';
      const dir = p.continuityMode === 'rotatable' ? (cell.angleDirection ?? 0) % 4 : 0;
      const rotY = (-dir * Math.PI) / 2;
      dirMap.set(cell.id, dir);

      const tileColor = resolvePerforatedTileColor(config, cell);

      if (p.splitMode === 'elevation' && baseSlabGeom) {
        meshes.push({
          id: `${cell.id}-base`,
          geometry: baseSlabGeom.clone(),
          material: { kind: 'color', color: p.baseColor, roughness: 0.45, metalness: 0.08 },
          position: [pos.x, 0, pos.z],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'fixed',
          baseY: 0,
        });

        const faceplateGeom = createPerforatedTileGeometry({
          tileSize: p.tileSize,
          divisions: p.divisions,
          gridHalf: p.gridHalf,
          shape: p.shape,
          gradientType: p.gradientType,
          construction: p.construction,
          continuityMode: p.continuityMode,
          siblingPattern: motif,
          minOpening: p.clampedMinOpening,
          maxOpening: p.clampedMaxOpening,
          direction: p.direction,
          randomness: p.randomness,
          seed: p.seed,
          invert: p.invert,
          panelThickness: p.panelThickness,
          pocketDepth: p.effPocketDepth,
          minWeb: p.minWeb,
          rimChamfer: p.rimChamfer,
          yWallBottom: p.baseThickness,
          yTop: p.baseThickness + p.reliefThickness,
          hasConnector: false,
          cDepth: p.cDepth,
          cNeck: p.cNeck,
          cWidth: p.cWidth,
          cHeight: p.cHeight,
          tileCenterX: pos.x,
          tileCenterZ: pos.z,
          wallHalfX,
          wallHalfZ,
          isSplitFaceplate: true,
        });

        meshes.push({
          id: cell.id,
          geometry: faceplateGeom,
          material: { kind: 'color', color: tileColor, roughness: 0.36, metalness: 0.08 },
          position: [pos.x, 0, pos.z],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'vertical',
          baseY: 0,
          userData: {
            cellId: cell.id,
            col: cell.col,
            row: cell.row,
            height: Number(p.totalHeight.toFixed(1)),
            tierIndex: dir,
            patternType: motif,
          },
        });
      } else {
        const solidGeom = createPerforatedTileGeometry({
          tileSize: p.tileSize,
          divisions: p.divisions,
          gridHalf: p.gridHalf,
          shape: p.shape,
          gradientType: p.gradientType,
          construction: p.construction,
          continuityMode: p.continuityMode,
          siblingPattern: motif,
          minOpening: p.clampedMinOpening,
          maxOpening: p.clampedMaxOpening,
          direction: p.direction,
          randomness: p.randomness,
          seed: p.seed,
          invert: p.invert,
          panelThickness: p.panelThickness,
          pocketDepth: p.effPocketDepth,
          minWeb: p.minWeb,
          rimChamfer: p.rimChamfer,
          yWallBottom: 0,
          yTop: p.panelThickness,
          hasConnector: p.hasConnector,
          cDepth: p.cDepth,
          cNeck: p.cNeck,
          cWidth: p.cWidth,
          cHeight: p.cHeight,
          tileCenterX: pos.x,
          tileCenterZ: pos.z,
          wallHalfX,
          wallHalfZ,
          isSplitFaceplate: false,
        });

        meshes.push({
          id: cell.id,
          geometry: solidGeom,
          material: { kind: 'color', color: tileColor, roughness: 0.36, metalness: 0.08 },
          position: [pos.x, 0, pos.z],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'fixed',
          baseY: 0,
          userData: {
            cellId: cell.id,
            col: cell.col,
            row: cell.row,
            height: Number(p.totalHeight.toFixed(1)),
            tierIndex: dir,
            patternType: motif,
          },
        });
      }
    });

    if (baseSlabGeom) baseSlabGeom.dispose();

    // Seam Bowtie Keys in Modular Mode
    if (p.hasConnector && p.isModular) {
      const keyGeom = createDualDucktailKeyGeometry(
        p.cDepth,
        p.cWidth,
        p.cNeck,
        p.cHeight,
        p.cTol,
        p.gap
      );
      const isDebug = Boolean(config.showConnectorDebug);
      const standaloneOffset = Math.max(18, (config.explodedLift ?? 0) * 0.4 + 18);

      meshes.push({
        id: 'perforated-key-single',
        geometry: keyGeom.clone(),
        material: isDebug
          ? { kind: 'debug-male' }
          : { kind: 'color', color: '#38bdf8', roughness: 0.35, metalness: 0.25 },
        position: [boundsWidth / 2 + standaloneOffset, 0, 0],
        rotation: [0, 0, 0],
        castShadow: true,
        receiveShadow: false,
        explodedBehavior: 'fixed',
      });

      if (isDebug) {
        appendSquareGridBowtieDebugMeshes(
          meshes,
          'perforated',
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
          (c, r) => `perforated-${c}-${r}`,
          dirMap
        );
      } else if ((config.explodedLift ?? 0) >= 4 && p.cols >= 2) {
        const pitch = p.tileSize + effectiveGap;
        const seamX = -((p.cols - 1) * pitch) / 2 + pitch * 0.5;
        const seamZ = -((p.rows - 1) * pitch) / 2;
        meshes.push({
          id: 'perforated-key-seam-preview',
          geometry: keyGeom.clone(),
          material: { kind: 'color', color: '#38bdf8', roughness: 0.35, metalness: 0.25 },
          position: [seamX, 0, seamZ],
          rotation: [0, 0, 0],
          castShadow: true,
          receiveShadow: false,
          explodedBehavior: 'fixed',
        });
      }

      keyGeom.dispose();
    }

    return { meshes, boundsWidth, boundsDepth };
  },

  buildExportParts(
    config: GridConfig,
    cells: CellData[],
    target: ExportTargetKind
  ): SystemExportBundle {
    const p = getPerforatedParams(config);
    const { positions, boundsWidth, boundsDepth } = getGridWorldPositions(
      p.cols,
      p.rows,
      p.tileSize,
      p.gap
    );
    const wallHalfX = boundsWidth * 0.5;
    const wallHalfZ = boundsDepth * 0.5;

    if (target === 'key-stl') {
      const keyGeom = createDualDucktailKeyGeometry(
        p.cDepth,
        p.cWidth,
        p.cNeck,
        p.cHeight,
        p.cTol,
        p.gap
      );
      return {
        parts: [{ name: 'Perforated_Bowtie_Key', geometry: keyGeom, hexColor: '#38bdf8' }],
        filename: `norholm_perforated_bowtie_key_tol_${p.cTol.toFixed(2)}mm.stl`,
      };
    }

    const parts: ExportPartSpec[] = [];
    const includeBases = target === '3mf' || target === 'base-stl' || target === 'all-stl';
    const includeFaceplates = target === '3mf' || target === 'blocks-stl' || target === 'all-stl';

    const baseSlabGeom =
      p.splitMode === 'elevation' && includeBases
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

    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      const motif: PerforatedSiblingPattern = cell.perforatedPattern ?? 'diagonal';
      const dir = p.continuityMode === 'rotatable' ? (cell.angleDirection ?? 0) % 4 : 0;
      const rotY = (-dir * Math.PI) / 2;
      const tileColor = resolvePerforatedTileColor(config, cell);

      if (p.splitMode === 'elevation') {
        if (includeBases && baseSlabGeom) {
          const bg = baseSlabGeom.clone();
          if (rotY !== 0) bg.rotateY(rotY);
          bg.translate(pos.x, 0, pos.z);
          parts.push({
            name: `Perforated_Base_${cell.col + 1}x${cell.row + 1}`,
            geometry: bg,
            hexColor: p.baseColor,
          });
        }
        if (includeFaceplates) {
          const faceplateGeom = createPerforatedTileGeometry({
            tileSize: p.tileSize,
            divisions: p.divisions,
            gridHalf: p.gridHalf,
            shape: p.shape,
            gradientType: p.gradientType,
            construction: p.construction,
            continuityMode: p.continuityMode,
            siblingPattern: motif,
            minOpening: p.clampedMinOpening,
            maxOpening: p.clampedMaxOpening,
            direction: p.direction,
            randomness: p.randomness,
            seed: p.seed,
            invert: p.invert,
            panelThickness: p.panelThickness,
            pocketDepth: p.effPocketDepth,
            minWeb: p.minWeb,
            rimChamfer: p.rimChamfer,
            yWallBottom: p.baseThickness,
            yTop: p.baseThickness + p.reliefThickness,
            hasConnector: false,
            cDepth: p.cDepth,
            cNeck: p.cNeck,
            cWidth: p.cWidth,
            cHeight: p.cHeight,
            tileCenterX: pos.x,
            tileCenterZ: pos.z,
            wallHalfX,
            wallHalfZ,
            isSplitFaceplate: true,
          });
          if (rotY !== 0) faceplateGeom.rotateY(rotY);
          faceplateGeom.translate(pos.x, 0, pos.z);
          parts.push({
            name: `Perforated_Faceplate_${cell.col + 1}x${cell.row + 1}`,
            geometry: faceplateGeom,
            hexColor: tileColor,
          });
        }
      } else {
        const solidGeom = createPerforatedTileGeometry({
          tileSize: p.tileSize,
          divisions: p.divisions,
          gridHalf: p.gridHalf,
          shape: p.shape,
          gradientType: p.gradientType,
          construction: p.construction,
          continuityMode: p.continuityMode,
          siblingPattern: motif,
          minOpening: p.clampedMinOpening,
          maxOpening: p.clampedMaxOpening,
          direction: p.direction,
          randomness: p.randomness,
          seed: p.seed,
          invert: p.invert,
          panelThickness: p.panelThickness,
          pocketDepth: p.effPocketDepth,
          minWeb: p.minWeb,
          rimChamfer: p.rimChamfer,
          yWallBottom: 0,
          yTop: p.panelThickness,
          hasConnector: p.hasConnector,
          cDepth: p.cDepth,
          cNeck: p.cNeck,
          cWidth: p.cWidth,
          cHeight: p.cHeight,
          tileCenterX: pos.x,
          tileCenterZ: pos.z,
          wallHalfX,
          wallHalfZ,
          isSplitFaceplate: false,
        });
        if (rotY !== 0) solidGeom.rotateY(rotY);
        solidGeom.translate(pos.x, 0, pos.z);
        parts.push({
          name: `Perforated_Tile_${cell.col + 1}x${cell.row + 1}`,
          geometry: solidGeom,
          hexColor: tileColor,
        });
      }
    });

    if (baseSlabGeom) baseSlabGeom.dispose();

    if (p.hasConnector && (target === '3mf' || target === 'all-stl')) {
      parts.push({
        name: 'Dual_Ducktail_Connector_Key',
        geometry: createDualDucktailKeyGeometry(
          p.cDepth,
          p.cWidth,
          p.cNeck,
          p.cHeight,
          p.cTol,
          p.gap
        ),
        position: [boundsWidth / 2 + 24, 0, 0],
        hexColor: '#38bdf8',
      });
    }

    const baseName = `norholm_perforated_${p.cols}x${p.rows}_${p.shape}_${p.construction}_${p.tileSize}mm`;
    const suffix = target === '3mf' ? '.3mf' : `_${target}.stl`;
    return { parts, filename: `${baseName}${suffix}` };
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getPerforatedParams(config);
    const totalW = Math.round(p.cols * p.tileSize + (p.cols - 1) * p.gap);
    const totalD = Math.round(p.rows * p.tileSize + (p.rows - 1) * p.gap);
    const totalKeys = p.hasConnector ? (p.cols - 1) * p.rows + p.cols * (p.rows - 1) : 0;

    const items: TelemetryChip[] = [
      { label: 'Matrix', value: `${p.cols}×${p.rows} (${p.cols * p.rows} tiles)` },
      { label: 'Grid', value: `${p.divisions}×${p.divisions} ${p.shape}`, accent: 'cyan' },
      {
        label: 'Apertures',
        value: `${p.clampedMinOpening.toFixed(1)}–${p.clampedMaxOpening.toFixed(1)}mm`,
        accent: 'amber',
      },
      {
        label: 'Mode',
        value:
          p.construction === 'through'
            ? 'Through-Holes'
            : p.construction === 'variable'
            ? 'Variable Depth'
            : 'Blind Recesses',
      },
      {
        label: 'Wall',
        value: `${totalW}×${totalD}×${p.totalHeight.toFixed(1)}mm`,
      },
    ];
    if (p.hasConnector) {
      items.push({ label: 'Bowties', value: `${totalKeys}× |><|`, accent: 'emerald' });
    }

    return {
      items,
      dimensionsSummary: `${p.cols}×${p.rows} (${p.tileSize}mm)`,
      heightsSummary: `${p.divisions}×${p.divisions} · ${p.construction}`,
      presetsSummary: p.continuityMode === 'rotatable' ? 'Siblings +90°' : 'Global Sweep',
      heightsSectionTitle: 'Apertures, Gradient & FDM Web',
      presetsSectionTitle: 'Sibling Arrangements & Presets',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: p.splitMode === 'elevation' || p.hasConnector,
      supportsColorPalette: true,
      customExportLabels: {
        baseTitle: p.splitMode === 'elevation' ? 'Base Trays Only (STL)' : 'Tiles Only (STL)',
        baseSubtitle:
          p.splitMode === 'elevation'
            ? `${p.cols * p.rows} slotted backing trays`
            : `${p.cols * p.rows} perforated gradient tiles`,
        blocksTitle:
          p.splitMode === 'elevation' ? 'Upper Faceplates (STL)' : 'Tiles Only (STL)',
        blocksSubtitle:
          p.splitMode === 'elevation'
            ? `${p.cols * p.rows} through-perforated AMS faceplates`
            : `${p.cols * p.rows} perforated tiles`,
        allTitle: 'Complete Assembly (STL)',
        allSubtitle: 'All tiles & bowtie seam keys combined',
      },
    };
  },
};
