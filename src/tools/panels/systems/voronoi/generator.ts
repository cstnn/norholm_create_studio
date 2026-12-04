/**
 * systems/voronoi/generator.ts
 * Pure CAD Generator Backend for the Voronoi Terrain Modular Wall System.
 *
 * Architecture:
 * 1. Exact Seed Distribution:
 *    - 'global' mode: wall-wide deterministic seed lattice blended by Lloyd-style
 *      regularity (0..1) + outer ghost ring for balanced border cells.
 *    - 'rotatable' mode: 4 repeatable edge-matched sibling templates
 *      ('shard' | 'canyon' | 'basalt' | 'organic') rotatable in +90° snaps.
 * 2. Analytic Bisector Half-Plane Clipping + Canonical Vertex Synchronization:
 *    - Clips exact convex Voronoi cells inside [-hs, +hs]^2.
 *    - Synchronizes all shared vertices & tile-edge bowtie neck coords (+/- wNeck/2)
 *      across adjacent polygons -> zero T-junctions, 100% 2-manifold geometry.
 * 3. Radial Ring 3D Sculpting:
 *    - Cell styles: 'planar' (faceted crystalline), 'stepped' (terraces), 'smooth' (curved).
 *    - Edge modes: 'sharp', 'chamfer', 'rounded' + Edge Bevel (0..2mm) + Cell Gap (0..2mm).
 *    - AMS Split Mode: 'unified' single body or 'elevation' two-tone Base Slab + Relief Crest.
 */

import * as THREE from 'three';
import {
  CellData,
  GridConfig,
  VoronoiCellStyle,
  VoronoiContinuityMode,
  VoronoiEdgeMode,
  VoronoiHeightDist,
  VoronoiSiblingPattern,
  VoronoiSplitMode,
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
import { VORONOI_DEFAULT_BASE_COLOR, VORONOI_DEFAULT_COLOR } from './defaults';

interface Pt2 {
  x: number;
  z: number;
}

interface VoronoiSeed {
  x: number;
  z: number;
  uRaw: number; // normalized stochastic value [0..1]
}

interface ClippedCell {
  seed: VoronoiSeed;
  pts: Pt2[];
  centroid: Pt2;
  inRadius: number;
  yRim: number;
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

function vKey(x: number, z: number): string {
  return `${Math.round(x * SNAP_PREC)},${Math.round(z * SNAP_PREC)}`;
}

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getVoronoiParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(5, Math.round(config.voronoiCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.voronoiRows ?? 3)));
  const tileSize = Math.max(100, Math.min(220, config.voronoiTileSize ?? 150));
  const gap = Math.max(0, Math.min(2.0, config.voronoiGap ?? 0.4));

  const continuityMode: VoronoiContinuityMode = config.voronoiContinuityMode ?? 'rotatable';
  const cellCount = Math.max(4, Math.min(60, Math.round(config.voronoiCellCount ?? 16)));
  const regularity = Math.max(0, Math.min(1.0, config.voronoiRegularity ?? 0.30));
  const seed = Math.round(config.voronoiSeed ?? 4827);

  const cellStyle: VoronoiCellStyle = config.voronoiCellStyle ?? 'planar';
  const heightRange = Math.max(1.0, Math.min(12.0, config.voronoiHeightRange ?? 6.0));
  const heightVariation = Math.max(0, Math.min(1.0, config.voronoiHeightVariation ?? 0.85));
  const heightDist: VoronoiHeightDist = config.voronoiHeightDist ?? 'linear';
  const terraceLevels = Math.max(2, Math.min(12, Math.round(config.voronoiTerraceLevels ?? 5)));
  const invert = Boolean(config.voronoiInvert ?? false);
  const gradientAngle = ((config.voronoiGradientAngle ?? 35) % 360 + 360) % 360;
  const gradientStrength = Math.max(0, Math.min(1.0, config.voronoiGradientStrength ?? 0.25));

  const edgeMode: VoronoiEdgeMode = config.voronoiEdgeMode ?? 'sharp';
  const edgeBevel = Math.max(0, Math.min(2.0, config.voronoiEdgeBevel ?? 0.3));
  const cellGap = Math.max(0, Math.min(2.0, config.voronoiCellGap ?? 0.0));

  const rawBase = Math.max(4.0, Math.min(15.0, config.voronoiBaseThickness ?? 7.5));
  const splitMode: VoronoiSplitMode = config.voronoiSplitMode ?? 'unified';
  const baseColor = config.voronoiBaseColor ?? VORONOI_DEFAULT_BASE_COLOR;
  const activePattern: VoronoiSiblingPattern = config.voronoiActivePattern ?? 'shard';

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
  const splitLip = splitMode === 'elevation' ? 0.8 : 0;
  const totalHeight =
    baseThickness + splitLip + (cellGap > 0 ? 0.6 : 0) + heightRange;

  return {
    cols,
    rows,
    tileSize,
    gap,
    continuityMode,
    cellCount,
    regularity,
    seed,
    cellStyle,
    heightRange,
    heightVariation,
    heightDist,
    terraceLevels,
    invert,
    gradientAngle,
    gradientStrength,
    edgeMode,
    edgeBevel,
    cellGap,
    baseThickness,
    splitLip,
    totalHeight,
    splitMode,
    baseColor,
    activePattern,
    isModular,
    hasConnector,
    cDepth,
    cNeck,
    cWidth,
    cHeight: hasConnector ? hSlot : rawCHeight,
    cTol,
  };
}

// ---------------------------------------------------------------------------
// Height Distribution & Field Evaluation
// ---------------------------------------------------------------------------

function applyDistributionCurve(u: number, dist: VoronoiHeightDist): number {
  const c = Math.max(0, Math.min(1, u));
  if (dist === 'ease-in') return c * c;
  if (dist === 'ease-out') return 1 - (1 - c) * (1 - c);
  if (dist === 'custom') {
    // High-contrast S-curve emphasizing peaks & valleys
    const p = Math.pow(c, 0.88);
    return 0.5 - 0.5 * Math.cos(Math.PI * p);
  }
  return c;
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

// ---------------------------------------------------------------------------
// Exact 2D Voronoi Seed Lattices (Global & Rotatable Siblings)
// ---------------------------------------------------------------------------

const globalSeedCache = new Map<string, VoronoiSeed[]>();

function getGlobalWallSeeds(
  cols: number,
  rows: number,
  tileSize: number,
  cellCountPerTile: number,
  regularity: number,
  seed: number
): VoronoiSeed[] {
  const key = `${cols}|${rows}|${tileSize}|${cellCountPerTile}|${regularity.toFixed(2)}|${seed}`;
  const cached = globalSeedCache.get(key);
  if (cached) return cached;

  const wallW = cols * tileSize;
  const wallD = rows * tileSize;
  const avgArea = (tileSize * tileSize) / cellCountPerTile;
  const avgStep = Math.sqrt(avgArea);

  // Pad 1 ring outside wall boundaries so perimeter cells clip evenly without skinny wedges
  const pad = avgStep * 1.4;
  const extW = wallW + 2 * pad;
  const extD = wallD + 2 * pad;

  const nx = Math.max(3, Math.round(extW / avgStep));
  const nz = Math.max(3, Math.round(extD / (avgStep * 0.88)));
  const dx = extW / nx;
  const dz = extD / nz;

  const rng = mulberry32(seed);
  const jitterAmt = (1 - regularity) * 0.92;
  const seeds: VoronoiSeed[] = [];

  for (let j = 0; j < nz; j++) {
    const stagger = (j % 2 === 1 ? 0.5 : 0) * dx * (0.35 + 0.65 * regularity);
    for (let i = 0; i < nx; i++) {
      const regX = -extW * 0.5 + (i + 0.5) * dx + stagger - (j % 2 === 1 ? 0.25 * dx : 0);
      const regZ = -extD * 0.5 + (j + 0.5) * dz;

      // Wild random offsets within neighboring zone when regularity is low
      const rx = regX + (rng() - 0.5) * dx * (1.25 * jitterAmt);
      const rz = regZ + (rng() - 0.5) * dz * (1.25 * jitterAmt);

      seeds.push({
        x: (1 - regularity) * rx + regularity * regX,
        z: (1 - regularity) * rz + regularity * regZ,
        uRaw: rng(),
      });
    }
  }

  // Light 1-step relaxation blend when regularity >= 0.45 for clean cellular balance
  if (regularity >= 0.45 && seeds.length > 0) {
    const relaxMix = Math.min(0.65, (regularity - 0.45) * 1.15);
    const hsW = extW * 0.5;
    const hsD = extD * 0.5;
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      if (Math.abs(s.x) > hsW - dx || Math.abs(s.z) > hsD - dz) continue;
      let poly: Pt2[] = [
        { x: s.x - avgStep * 2, z: s.z - avgStep * 2 },
        { x: s.x - avgStep * 2, z: s.z + avgStep * 2 },
        { x: s.x + avgStep * 2, z: s.z + avgStep * 2 },
        { x: s.x + avgStep * 2, z: s.z - avgStep * 2 },
      ];
      const maxR2 = (avgStep * 3.2) ** 2;
      for (let k = 0; k < seeds.length; k++) {
        if (k === i) continue;
        const o = seeds[k];
        const ddx = o.x - s.x;
        const ddz = o.z - s.z;
        if (ddx * ddx + ddz * ddz > maxR2) continue;
        poly = clipPolyByBisector(poly, s, o);
        if (poly.length < 3) break;
      }
      if (poly.length >= 3) {
        const c = computePolyCentroid(poly);
        s.x = s.x * (1 - relaxMix) + c.x * relaxMix;
        s.z = s.z * (1 - relaxMix) + c.z * relaxMix;
      }
    }
  }

  if (globalSeedCache.size > 32) globalSeedCache.clear();
  globalSeedCache.set(key, seeds);
  return seeds;
}

/**
 * Generates deterministic periodic/edge-harmonized Voronoi seeds for any of the 4
 * repeatable rotatable sibling motifs ('shard', 'canyon', 'basalt', 'organic').
 */
function getRotatableSiblingSeeds(
  tileSize: number,
  cellCount: number,
  regularity: number,
  seed: number,
  motif: VoronoiSiblingPattern
): { interiorSeeds: VoronoiSeed[]; boundarySeeds: VoronoiSeed[] } {
  const hs = tileSize * 0.5;
  const motifSalt =
    motif === 'shard' ? 113 : motif === 'canyon' ? 277 : motif === 'basalt' ? 439 : 617;
  const rng = mulberry32(seed + motifSalt);

  // Effective regularity boost for columnar basalt vs sharper irregular shard
  const effReg =
    motif === 'basalt'
      ? Math.min(1, regularity * 0.5 + 0.45)
      : motif === 'shard'
      ? Math.max(0, regularity * 0.65)
      : regularity;

  const gx = Math.max(2, Math.round(Math.sqrt(cellCount)));
  const gz = Math.max(2, Math.ceil(cellCount / gx));
  const stepX = tileSize / gx;
  const stepZ = tileSize / gz;
  const jitter = (1 - effReg) * 0.85;

  const interiorSeeds: VoronoiSeed[] = [];

  let count = 0;
  for (let j = 0; j < gz; j++) {
    const rowShift = motif === 'basalt' && j % 2 === 1 ? 0.45 * stepX : 0;
    for (let i = 0; i < gx; i++) {
      if (count >= cellCount) break;
      let regX = -hs + (i + 0.5) * stepX + rowShift - (motif === 'basalt' && j % 2 === 1 ? 0.22 * stepX : 0);
      let regZ = -hs + (j + 0.5) * stepZ;

      let jx = (rng() - 0.5) * stepX * jitter;
      let jz = (rng() - 0.5) * stepZ * jitter;

      // Motif-specific geometric character
      if (motif === 'shard') {
        // Pull slightly along diagonal to elongate facets diagonally
        const diagPull = (regX + regZ) * 0.14 * (1 - effReg * 0.5);
        jx += diagPull * 0.45;
        jz -= diagPull * 0.45;
      } else if (motif === 'canyon') {
        // Compress slightly across diagonal canyon spine
        const dAxis = (regX - regZ) / tileSize;
        jx -= dAxis * stepX * 0.22;
        jz += dAxis * stepZ * 0.22;
      }

      const x = Math.max(-hs * 0.94, Math.min(hs * 0.94, regX + jx));
      const z = Math.max(-hs * 0.94, Math.min(hs * 0.94, regZ + jz));

      let uRaw = rng();
      if (motif === 'canyon') {
        // Diagonal recessed riverbed channel cutting NE <-> SW with raised flanking ridges
        const diagDist = Math.abs(x - z) / (tileSize * 0.7);
        const ridgeProfile = Math.min(1, diagDist * 1.45);
        uRaw = 0.25 * uRaw + 0.75 * ridgeProfile;
      } else if (motif === 'shard') {
        // Crisp diagonal ramp with high crystalline contrast
        const diagRamp = 0.5 + 0.5 * ((x + z) / (tileSize * 1.1));
        const boosted = uRaw < 0.5 ? uRaw * 0.55 : 0.45 + uRaw * 0.55;
        uRaw = 0.55 * boosted + 0.45 * Math.max(0, Math.min(1, diagRamp));
      } else if (motif === 'basalt') {
        // Rhythmic quantized-feel stepped column variations
        uRaw = 0.12 + 0.85 * uRaw;
      } else {
        // Organic balanced cluster with warm central mound swell
        const radial = Math.max(0, 1 - Math.hypot(x, z) / (tileSize * 0.78));
        uRaw = 0.62 * uRaw + 0.38 * radial;
      }

      interiorSeeds.push({ x, z, uRaw: Math.max(0, Math.min(1, uRaw)) });
      count++;
    }
  }

  // Exact mirror ghost seeds across +-hs (with symmetric 4-way periodicity bias)
  // so no exterior seed intrudes into [-hs, +hs]^2 and border ridges are crisp.
  const boundarySeeds: VoronoiSeed[] = [];
  for (let i = 0; i < interiorSeeds.length; i++) {
    const s = interiorSeeds[i];
    if (s.x < -hs * 0.45) boundarySeeds.push({ x: -2 * hs - s.x, z: s.z, uRaw: 0.42 });
    if (s.x > hs * 0.45) boundarySeeds.push({ x: 2 * hs - s.x, z: s.z, uRaw: 0.42 });
    if (s.z < -hs * 0.45) boundarySeeds.push({ x: s.x, z: -2 * hs - s.z, uRaw: 0.42 });
    if (s.z > hs * 0.45) boundarySeeds.push({ x: s.x, z: 2 * hs - s.z, uRaw: 0.42 });
  }

  return { interiorSeeds, boundarySeeds };
}

// ---------------------------------------------------------------------------
// Exact Polygon Half-Plane Clipping & Centroid Helpers
// ---------------------------------------------------------------------------

function clipPolyByBisector(poly: Pt2[], s: VoronoiSeed, other: VoronoiSeed): Pt2[] {
  const nx = other.x - s.x;
  const nz = other.z - s.z;
  const len2 = nx * nx + nz * nz;
  if (len2 < 1e-10) return poly;

  const mx = 0.5 * (s.x + other.x);
  const mz = 0.5 * (s.z + other.z);

  const signedDist = (p: Pt2) => (p.x - mx) * nx + (p.z - mz) * nz;
  const out: Pt2[] = [];

  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = signedDist(a);
    const db = signedDist(b);
    const aIn = da <= 1e-8;
    const bIn = db <= 1e-8;

    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const denom = da - db;
      const t = Math.abs(denom) > 1e-12 ? da / denom : 0.5;
      out.push({ x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) });
    } else if (!aIn && bIn) {
      const denom = da - db;
      const t = Math.abs(denom) > 1e-12 ? da / denom : 0.5;
      out.push({ x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) });
      out.push(b);
    }
  }
  return out;
}

function computePolyCentroid(poly: Pt2[]): Pt2 {
  let sx = 0;
  let sz = 0;
  for (let i = 0; i < poly.length; i++) {
    sx += poly[i].x;
    sz += poly[i].z;
  }
  const inv = 1 / Math.max(1, poly.length);
  return { x: sx * inv, z: sz * inv };
}

function computeSignedArea2(poly: Pt2[]): number {
  let area2 = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area2 += a.x * b.z - b.x * a.z;
  }
  return area2;
}

function computeInscribedRadius(poly: Pt2[], c: Pt2): number {
  let minDist = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ex = b.x - a.x;
    const ez = b.z - a.z;
    const len = Math.hypot(ex, ez);
    if (len < 1e-7) continue;
    const d = Math.abs((c.x - a.x) * ez - (c.z - a.z) * ex) / len;
    if (d < minDist) minDist = d;
  }
  return minDist === Infinity ? 1.0 : minDist;
}

// ---------------------------------------------------------------------------
// Main Tile Geometry Builder (Conforming Watertight 2-Manifold)
// ---------------------------------------------------------------------------

export interface VoronoiTileBuildOpts {
  col: number;
  row: number;
  cols: number;
  rows: number;
  tileSize: number;
  continuityMode: VoronoiContinuityMode;
  motif: VoronoiSiblingPattern;
  cellCount: number;
  regularity: number;
  seed: number;
  cellStyle: VoronoiCellStyle;
  heightRange: number;
  heightVariation: number;
  heightDist: VoronoiHeightDist;
  terraceLevels: number;
  invert: boolean;
  gradientAngle: number;
  gradientStrength: number;
  edgeMode: VoronoiEdgeMode;
  edgeBevel: number;
  cellGap: number;
  yWallBottom: number;
  yFloor: number;
  hasConnector: boolean;
  cDepth: number;
  cNeck: number;
  cWidth: number;
  cHeight: number;
}

function evaluateCellElevationNorm(
  seed: VoronoiSeed,
  wx: number,
  wz: number,
  refHalfW: number,
  refHalfD: number,
  opts: VoronoiTileBuildOpts
): number {
  const rad = (opts.gradientAngle * Math.PI) / 180;
  const gdx = Math.cos(rad);
  const gdz = Math.sin(rad);
  const maxSpan = Math.hypot(refHalfW, refHalfD);
  const gradNorm = maxSpan > 1e-5 ? 0.5 + 0.5 * ((wx * gdx + wz * gdz) / maxSpan) : 0.5;

  // Height variation scales spread around midpoint 0.5
  const stochCentered = 0.5 + (seed.uRaw - 0.5) * opts.heightVariation;
  let u =
    (1 - opts.gradientStrength) * stochCentered + opts.gradientStrength * gradNorm;

  u = applyDistributionCurve(u, opts.heightDist);
  if (opts.invert) u = 1 - u;

  if (opts.cellStyle === 'stepped') {
    const N = Math.max(2, opts.terraceLevels);
    const L = Math.min(N - 1, Math.max(0, Math.round(u * (N - 1))));
    u = L / (N - 1);
  }
  return Math.max(0, Math.min(1, u));
}

function buildVoronoiCellsForTile(
  opts: VoronoiTileBuildOpts,
  hs: number,
  wNeck: number
): {
  cells: ClippedCell[];
  allVerts: Map<string, Pt2>;
  maxTileU: number;
  localSeeds: VoronoiSeed[];
  seedYRims: number[];
} {
  const avgCellArea = (opts.tileSize * opts.tileSize) / opts.cellCount;
  const searchRadius = Math.sqrt(avgCellArea) * 4.5;

  let localSeeds: VoronoiSeed[] = [];

  if (opts.continuityMode === 'global') {
    const globalSeeds = getGlobalWallSeeds(
      opts.cols,
      opts.rows,
      opts.tileSize,
      opts.cellCount,
      opts.regularity,
      opts.seed
    );
    const ox = (opts.col - (opts.cols - 1) * 0.5) * opts.tileSize;
    const oz = (opts.row - (opts.rows - 1) * 0.5) * opts.tileSize;
    const reach = hs + searchRadius * 1.4;
    localSeeds = globalSeeds
      .filter((gs) => Math.abs(gs.x - ox) <= reach && Math.abs(gs.z - oz) <= reach)
      .map((gs) => ({ x: gs.x - ox, z: gs.z - oz, uRaw: gs.uRaw }));
  } else {
    const { interiorSeeds, boundarySeeds } = getRotatableSiblingSeeds(
      opts.tileSize,
      opts.cellCount,
      opts.regularity,
      opts.seed,
      opts.motif
    );
    localSeeds = [...interiorSeeds, ...boundarySeeds];
  }

  const squareBox: Pt2[] = [
    { x: -hs, z: -hs },
    { x: -hs, z: hs },
    { x: hs, z: hs },
    { x: hs, z: -hs },
  ];

  const wallHalfW =
    opts.continuityMode === 'global' ? opts.cols * opts.tileSize * 0.5 : hs;
  const wallHalfD =
    opts.continuityMode === 'global' ? opts.rows * opts.tileSize * 0.5 : hs;
  const worldOffsetX =
    opts.continuityMode === 'global' ? (opts.col - (opts.cols - 1) * 0.5) * opts.tileSize : 0;
  const worldOffsetZ =
    opts.continuityMode === 'global' ? (opts.row - (opts.rows - 1) * 0.5) * opts.tileSize : 0;

  const rawCells: ClippedCell[] = [];
  const allVerts = new Map<string, Pt2>();
  let maxTileU = 0;
  const gapFloorLift = opts.cellGap > 0 ? 0.6 : 0;

  const seedUs = localSeeds.map((s) =>
    evaluateCellElevationNorm(
      s,
      worldOffsetX + s.x,
      worldOffsetZ + s.z,
      wallHalfW,
      wallHalfD,
      opts
    )
  );
  const seedYRims = seedUs.map((u) => opts.yFloor + gapFloorLift + u * opts.heightRange);

  const registerVert = (pt: Pt2): Pt2 => {
    const sx = snapNum(pt.x, hs);
    const sz = snapNum(pt.z, hs);
    const key = vKey(sx, sz);
    let existing = allVerts.get(key);
    if (!existing) {
      existing = { x: sx, z: sz };
      allVerts.set(key, existing);
    }
    return existing;
  };

  // Pre-register square corners + optional bowtie neck border points so every perimeter
  // Voronoi cell edge automatically splits identically to the bowtie pocket & corners
  for (const c of squareBox) registerVert(c);
  if (opts.hasConnector) {
    const hn = snapNum(wNeck * 0.5);
    registerVert({ x: -hs, z: -hn });
    registerVert({ x: -hs, z: hn });
    registerVert({ x: -hn, z: hs });
    registerVert({ x: hn, z: hs });
    registerVert({ x: hs, z: hn });
    registerVert({ x: hs, z: -hn });
    registerVert({ x: hn, z: -hs });
    registerVert({ x: -hn, z: -hs });
  }

  // Note: clip every seed whose Voronoi cell intersects [-hs, +hs]^2
  const clipCount = localSeeds.length;
  for (let i = 0; i < clipCount; i++) {
    const s = localSeeds[i];
    // Quick outer skip for far ghost seeds
    if (Math.abs(s.x) > hs + searchRadius || Math.abs(s.z) > hs + searchRadius) continue;

    let poly: Pt2[] = squareBox.map((p) => ({ ...p }));
    for (let j = 0; j < localSeeds.length; j++) {
      if (j === i) continue;
      const o = localSeeds[j];
      if (Math.abs(o.x - s.x) > searchRadius * 1.4 || Math.abs(o.z - s.z) > searchRadius * 1.4) {
        continue;
      }
      poly = clipPolyByBisector(poly, s, o);
      if (poly.length < 3) break;
    }
    if (poly.length < 3) continue;

    // Snap first without mutating allVerts, clean consecutive duplicates
    const preClean: Pt2[] = [];
    for (let m = 0; m < poly.length; m++) {
      const sx = snapNum(poly[m].x, hs);
      const sz = snapNum(poly[m].z, hs);
      if (
        preClean.length === 0 ||
        Math.hypot(sx - preClean[preClean.length - 1].x, sz - preClean[preClean.length - 1].z) > 1e-3
      ) {
        preClean.push({ x: sx, z: sz });
      }
    }
    if (
      preClean.length > 2 &&
      Math.hypot(preClean[0].x - preClean[preClean.length - 1].x, preClean[0].z - preClean[preClean.length - 1].z) <= 1e-3
    ) {
      preClean.pop();
    }
    if (preClean.length < 3) continue;

    const area2 = computeSignedArea2(preClean);
    if (Math.abs(area2) < 1e-4) continue;
    // Guarantee consistent CCW order in XZ (area2 > 0)
    if (area2 < 0) preClean.reverse();

    const centroid = computePolyCentroid(preClean);
    const inRadius = computeInscribedRadius(preClean, centroid);
    if (inRadius < 1e-4) continue;

    const cleaned = preClean.map((pt) => registerVert(pt));

    const u = seedUs[i];
    if (u > maxTileU) maxTileU = u;
    const yRim = seedYRims[i];

    rawCells.push({
      seed: s,
      pts: cleaned,
      centroid,
      inRadius,
      yRim,
    });
  }

  // Insert collinear vertices from allVerts along every cell boundary segment so
  // adjacent polygons and perimeter walls share bit-for-bit identical ordered edge vertices
  const vertList = Array.from(allVerts.values());
  for (let ci = 0; ci < rawCells.length; ci++) {
    const cell = rawCells[ci];
    const expanded: Pt2[] = [];
    const M = cell.pts.length;
    for (let m = 0; m < M; m++) {
      const a = cell.pts[m];
      const b = cell.pts[(m + 1) % M];
      expanded.push(a);

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len2 = dx * dx + dz * dz;
      const len = Math.sqrt(len2);
      if (len < 1e-3) continue;

      const mids: Array<{ pt: Pt2; t: number }> = [];
      for (let vi = 0; vi < vertList.length; vi++) {
        const q = vertList[vi];
        const qx = q.x - a.x;
        const qz = q.z - a.z;
        const t = (qx * dx + qz * dz) / len2;
        if (t <= 1e-4 || t >= 1 - 1e-4) continue;
        const perp = Math.abs(qx * dz - qz * dx) / len;
        if (perp < 2.5e-3) {
          mids.push({ pt: q, t });
        }
      }
      if (mids.length > 0) {
        mids.sort((p, q) => p.t - q.t);
        for (let k = 0; k < mids.length; k++) {
          const cand = mids[k].pt;
          const prev = expanded[expanded.length - 1];
          if (Math.hypot(cand.x - prev.x, cand.z - prev.z) > 1e-3) {
            expanded.push(cand);
          }
        }
      }
    }
    cell.pts = expanded;
  }

  return { cells: rawCells, allVerts, maxTileU, localSeeds, seedYRims };
}

export function createVoronoiTileGeometry(opts: VoronoiTileBuildOpts): {
  geometry: THREE.BufferGeometry;
  maxTileU: number;
} {
  const S = Math.max(80, Math.min(250, opts.tileSize));
  const hs = S * 0.5;
  const hSlot = opts.hasConnector ? Math.min(Math.max(3.0, opts.cHeight), Math.max(3.0, opts.yFloor - 1.5)) : 0;
  const yWallBottom = opts.hasConnector ? hSlot : opts.yWallBottom;

  const dPocket = Math.min(S * 0.16, Math.max(4.0, opts.cDepth));
  const wNeck = Math.min(S * 0.14, Math.max(3.0, opts.cNeck));
  const wBase = Math.min(S * 0.30, (hs - dPocket - 3.0) * 1.6, Math.max(wNeck + 2.0, opts.cWidth));

  const { cells, allVerts, maxTileU, localSeeds, seedYRims } = buildVoronoiCellsForTile(
    opts,
    hs,
    wNeck
  );

  // Compute canonical shared boundary vertex height yOuter(v)
  const vertexHeightMap = new Map<string, { sum: number; count: number }>();
  if (opts.continuityMode === 'rotatable' && opts.cellGap <= 0) {
    for (let ci = 0; ci < cells.length; ci++) {
      const cell = cells[ci];
      for (let m = 0; m < cell.pts.length; m++) {
        const k = vKey(cell.pts[m].x, cell.pts[m].z);
        const entry = vertexHeightMap.get(k);
        if (entry) {
          entry.sum += cell.yRim;
          entry.count += 1;
        } else {
          vertexHeightMap.set(k, { sum: cell.yRim, count: 1 });
        }
      }
    }
  }

  const getOuterY = (pt: Pt2): number => {
    if (opts.cellGap > 0) return opts.yFloor;
    if (opts.continuityMode === 'global') {
      // Exact wall-wide Voronoi boundary continuity: average all nearest global seeds within 0.05mm tie
      let minD = Infinity;
      const dists = new Float64Array(localSeeds.length);
      for (let i = 0; i < localSeeds.length; i++) {
        const d = Math.hypot(pt.x - localSeeds[i].x, pt.z - localSeeds[i].z);
        dists[i] = d;
        if (d < minD) minD = d;
      }
      let sum = 0;
      let count = 0;
      for (let i = 0; i < localSeeds.length; i++) {
        if (dists[i] <= minD + 0.05) {
          sum += seedYRims[i];
          count++;
        }
      }
      return count > 0 ? sum / count : opts.yFloor;
    }
    const entry = vertexHeightMap.get(vKey(pt.x, pt.z));
    return entry && entry.count > 0 ? entry.sum / entry.count : opts.yFloor;
  };

  const positions: number[] = [];

  // -------------------------------------------------------------------------
  // 1. Emit Top Voronoi Relief Geometry per Clipped Cell (Conforming Rings)
  // -------------------------------------------------------------------------
  for (let ci = 0; ci < cells.length; ci++) {
    const cell = cells[ci];
    const M = cell.pts.length;
    const C = cell.centroid;
    const rIn = cell.inRadius;

    interface RingSpec {
      t: number; // radial interpolation toward centroid [0 .. <1]
      ys: number[];
    }
    const rings: RingSpec[] = [];

    const outerYs = cell.pts.map((p) => getOuterY(p));
    rings.push({ t: 0, ys: outerYs });

    // Cell Channel Gap ring on floor
    let tCursor = 0;
    if (opts.cellGap > 0) {
      const gapInset = Math.min(rIn * 0.40, opts.cellGap * 0.5);
      tCursor = gapInset / Math.max(1e-4, rIn);
      if (tCursor > 0.008) {
        rings.push({
          t: tCursor,
          ys: new Array(M).fill(opts.yFloor),
        });
      } else {
        tCursor = 0;
      }
    }

    const availR = rIn * (1 - tCursor);

    if (opts.cellStyle === 'smooth') {
      // Smooth curved dome/basin across 5 Hermite rings
      const subRings = 5;
      const shoulderFrac = opts.edgeMode === 'rounded' ? 0.92 : opts.edgeMode === 'chamfer' ? 0.85 : 0.72;
      const startYs = rings[rings.length - 1].ys;
      for (let sr = 1; sr <= subRings; sr++) {
        const frac = sr / (subRings + 1);
        const tRing = tCursor + (1 - tCursor) * frac * shoulderFrac;
        const smoothBlend = frac * frac * (3 - 2 * frac);
        const ys = startYs.map((yo) => yo + (cell.yRim - yo) * smoothBlend);
        rings.push({ t: tRing, ys });
      }
    } else if (opts.cellStyle === 'stepped') {
      // Stepped plateau: outer bevel/vertical riser up to flat horizontal terrace cap
      const bevelTarget =
        opts.edgeMode === 'sharp'
          ? Math.max(0.24, opts.edgeBevel * 0.5)
          : opts.edgeMode === 'chamfer'
          ? Math.max(0.55, opts.edgeBevel * 0.9)
          : Math.max(0.75, opts.edgeBevel * 1.1);
      const bevelInset = Math.min(availR * 0.48, bevelTarget);
      const tBevel = tCursor + bevelInset / Math.max(1e-4, rIn);

      if (opts.edgeMode === 'rounded') {
        const startYs = rings[rings.length - 1].ys;
        for (let sr = 1; sr <= 3; sr++) {
          const f = sr / 3;
          const tR = tCursor + (tBevel - tCursor) * f;
          const b = Math.sin(f * Math.PI * 0.5);
          rings.push({ t: tR, ys: startYs.map((yo) => yo + (cell.yRim - yo) * b) });
        }
      } else if (opts.cellGap > 0 && opts.edgeMode === 'sharp' && opts.edgeBevel <= 0.05) {
        // Vertical riser at tCursor followed by horizontal plateau
        rings.push({ t: tCursor, ys: new Array(M).fill(cell.yRim) });
      } else {
        rings.push({ t: Math.min(0.92, tBevel), ys: new Array(M).fill(cell.yRim) });
      }
    } else {
      // Planar (Faceted Crystalline — Default)
      if (opts.cellGap > 0) {
        if (opts.edgeMode === 'sharp' && opts.edgeBevel <= 0.05) {
          // Crisp vertical cell island wall at tCursor
          rings.push({ t: tCursor, ys: new Array(M).fill(cell.yRim) });
        } else if (opts.edgeMode === 'rounded') {
          const bevInset = Math.min(availR * 0.45, Math.max(0.6, opts.edgeBevel * 1.1));
          const tBev = tCursor + bevInset / Math.max(1e-4, rIn);
          const startYs = rings[rings.length - 1].ys;
          for (let sr = 1; sr <= 3; sr++) {
            const f = sr / 3;
            const b = Math.sin(f * Math.PI * 0.5);
            rings.push({
              t: tCursor + (tBev - tCursor) * f,
              ys: startYs.map((yo) => yo + (cell.yRim - yo) * b * 0.88),
            });
          }
        } else {
          // Chamfer or beveled wall rising to rim
          const bevInset = Math.min(availR * 0.45, Math.max(0.4, opts.edgeBevel * 0.9));
          const tBev = tCursor + bevInset / Math.max(1e-4, rIn);
          rings.push({ t: Math.min(0.9, tBev), ys: new Array(M).fill(cell.yRim * 0.95 + opts.yFloor * 0.05) });
        }
      } else if (opts.edgeBevel > 0.05 || opts.edgeMode !== 'sharp') {
        const bevTarget =
          opts.edgeMode === 'rounded'
            ? Math.max(0.65, opts.edgeBevel * 1.15)
            : opts.edgeMode === 'chamfer'
            ? Math.max(0.45, opts.edgeBevel * 0.9)
            : opts.edgeBevel * 0.55;
        const bevInset = Math.min(availR * 0.46, bevTarget);
        const tBev = bevInset / Math.max(1e-4, rIn);
        if (tBev > 0.015) {
          if (opts.edgeMode === 'rounded') {
            for (let sr = 1; sr <= 2; sr++) {
              const f = sr / 2;
              const b = Math.sin(f * Math.PI * 0.5);
              rings.push({
                t: tBev * f,
                ys: outerYs.map((yo) => yo + (cell.yRim - yo) * 0.55 * b),
              });
            }
          } else {
            rings.push({
              t: Math.min(0.88, tBev),
              ys: outerYs.map((yo) => yo + (cell.yRim - yo) * 0.45),
            });
          }
        }
      }
    }

    const getRingPt = (ringT: number, m: number): Pt2 => {
      if (ringT <= 0) return cell.pts[m];
      return {
        x: cell.pts[m].x * (1 - ringT) + C.x * ringT,
        z: cell.pts[m].z * (1 - ringT) + C.z * ringT,
      };
    };

    // Emit ring quads
    for (let r = 0; r < rings.length - 1; r++) {
      const rA = rings[r];
      const rB = rings[r + 1];
      const isVerticalWall = Math.abs(rB.t - rA.t) < 1e-6;

      for (let m = 0; m < M; m++) {
        const n = (m + 1) % M;
        const a0 = getRingPt(rA.t, m);
        const a1 = getRingPt(rA.t, n);
        const b0 = getRingPt(rB.t, m);
        const b1 = getRingPt(rB.t, n);

        const pA0: [number, number, number] = [a0.x, rA.ys[m], a0.z];
        const pA1: [number, number, number] = [a1.x, rA.ys[n], a1.z];
        const pB1: [number, number, number] = [b1.x, rB.ys[n], b1.z];
        const pB0: [number, number, number] = [b0.x, rB.ys[m], b0.z];

        if (isVerticalWall) {
          // Outward horizontal normal pointing from centroid C away across edge (a0, a1)
          const ex = a1.x - a0.x;
          const ez = a1.z - a0.z;
          let nx = -ez;
          let nz = ex;
          const midX = (a0.x + a1.x) * 0.5;
          const midZ = (a0.z + a1.z) * 0.5;
          if (nx * (midX - C.x) + nz * (midZ - C.z) < 0) {
            nx = -nx;
            nz = -nz;
          }
          addTriWithNormal(positions, pA0, pA1, pB1, [nx, 0, nz]);
          addTriWithNormal(positions, pA0, pB1, pB0, [nx, 0, nz]);
        } else {
          addTriWithNormal(positions, pA0, pA1, pB1, [0, 1, 0]);
          addTriWithNormal(positions, pA0, pB1, pB0, [0, 1, 0]);
        }
      }
    }

    // Center cap fan to centroid C at cell.yRim
    const lastRing = rings[rings.length - 1];
    const centerPt: [number, number, number] = [C.x, cell.yRim, C.z];
    for (let m = 0; m < M; m++) {
      const n = (m + 1) % M;
      const p0 = getRingPt(lastRing.t, m);
      const p1 = getRingPt(lastRing.t, n);
      addTriWithNormal(
        positions,
        [p0.x, lastRing.ys[m], p0.z],
        [p1.x, lastRing.ys[n], p1.z],
        centerPt,
        [0, 1, 0]
      );
    }
  }

  // -------------------------------------------------------------------------
  // 2. Collect Ordered Tile Perimeter Sides & Emit Side Walls + Bowtie Pockets
  // -------------------------------------------------------------------------
  const vertArray = Array.from(allVerts.values());
  const EPS_EDGE = 5e-4;

  const westPts = vertArray
    .filter((v) => Math.abs(v.x + hs) < EPS_EDGE)
    .sort((a, b) => a.z - b.z);
  const southPts = vertArray
    .filter((v) => Math.abs(v.z - hs) < EPS_EDGE)
    .sort((a, b) => a.x - b.x);
  const eastPts = vertArray
    .filter((v) => Math.abs(v.x - hs) < EPS_EDGE)
    .sort((a, b) => b.z - a.z);
  const northPts = vertArray
    .filter((v) => Math.abs(v.z + hs) < EPS_EDGE)
    .sort((a, b) => b.x - a.x);

  const rInBox = hs - dPocket - 1.5;
  const inNW: Pt2 = { x: -rInBox, z: -rInBox };
  const inSW: Pt2 = { x: -rInBox, z: rInBox };
  const inSE: Pt2 = { x: rInBox, z: rInBox };
  const inNE: Pt2 = { x: rInBox, z: -rInBox };

  interface SideDef {
    pts: Pt2[];
    outNormal: [number, number, number];
    inDir: Pt2;
    tangent: Pt2;
    inCornerA: Pt2;
    inCornerB: Pt2;
    coordVal: (p: Pt2) => number;
  }

  const sides: SideDef[] = [
    {
      pts: westPts,
      outNormal: [-1, 0, 0],
      inDir: { x: 1, z: 0 },
      tangent: { x: 0, z: 1 },
      inCornerA: inNW,
      inCornerB: inSW,
      coordVal: (p) => p.z,
    },
    {
      pts: southPts,
      outNormal: [0, 0, 1],
      inDir: { x: 0, z: -1 },
      tangent: { x: 1, z: 0 },
      inCornerA: inSW,
      inCornerB: inSE,
      coordVal: (p) => p.x,
    },
    {
      pts: eastPts,
      outNormal: [1, 0, 0],
      inDir: { x: -1, z: 0 },
      tangent: { x: 0, z: -1 },
      inCornerA: inSE,
      inCornerB: inNE,
      coordVal: (p) => -p.z,
    },
    {
      pts: northPts,
      outNormal: [0, 0, -1],
      inDir: { x: 0, z: 1 },
      tangent: { x: -1, z: 0 },
      inCornerA: inNE,
      inCornerB: inNW,
      coordVal: (p) => -p.x,
    },
  ];

  // Upper side walls matching exact perimeter vertex chain down to yWallBottom
  for (let si = 0; si < 4; si++) {
    const s = sides[si];
    for (let m = 0; m < s.pts.length - 1; m++) {
      const a = s.pts[m];
      const b = s.pts[m + 1];
      const yTopA = getOuterY(a);
      const yTopB = getOuterY(b);
      addTriWithNormal(
        positions,
        [a.x, yWallBottom, a.z],
        [b.x, yWallBottom, b.z],
        [b.x, yTopB, b.z],
        s.outNormal
      );
      addTriWithNormal(
        positions,
        [a.x, yWallBottom, a.z],
        [b.x, yTopB, b.z],
        [a.x, yTopA, a.z],
        s.outNormal
      );
    }
  }

  // Lower waist + flat bottom cap (with 4-sided bowtie pockets when Modular)
  if (!opts.hasConnector) {
    const centerBot: [number, number, number] = [0, yWallBottom, 0];
    for (let si = 0; si < 4; si++) {
      const s = sides[si];
      for (let m = 0; m < s.pts.length - 1; m++) {
        const a = s.pts[m];
        const b = s.pts[m + 1];
        addTriWithNormal(
          positions,
          centerBot,
          [b.x, yWallBottom, b.z],
          [a.x, yWallBottom, a.z],
          [0, -1, 0]
        );
      }
    }
  } else {
    const yZero = 0;
    const hwBase = wBase * 0.5;
    const hn = snapNum(wNeck * 0.5);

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
  return { geometry: geom, maxTileU };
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
      map.set(`voronoi-${c}-${r}`, {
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

function resolveVoronoiTileColor(
  config: GridConfig,
  cell: CellData
): string {
  if (config.colorAssignmentMode === 'by-angle') {
    const count = Math.max(2, Math.min(ALL_FILAMENTS.length, config.colorCount || 4));
    const idx = (cell.angleDirection ?? 0) % count;
    return ALL_FILAMENTS[idx] ?? VORONOI_DEFAULT_COLOR;
  }
  return cell.color || config.activeColor || VORONOI_DEFAULT_COLOR;
}

export const voronoiGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getVoronoiParams(config);
    const explodeGap = p.isModular ? (config.explodedLift ?? 0) * 0.25 : 0;
    const effectiveGap = p.gap + explodeGap;
    const { positions, boundsWidth, boundsDepth } = getGridWorldPositions(
      p.cols,
      p.rows,
      p.tileSize,
      effectiveGap
    );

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
      const motif: VoronoiSiblingPattern = cell.voronoiPattern ?? 'shard';
      const dir = p.continuityMode === 'rotatable' ? (cell.angleDirection ?? 0) % 4 : 0;
      const rotY = (-dir * Math.PI) / 2;
      dirMap.set(cell.id, dir);

      const tileColor = resolveVoronoiTileColor(config, cell);

      const buildOpts: VoronoiTileBuildOpts = {
        col: cell.col,
        row: cell.row,
        cols: p.cols,
        rows: p.rows,
        tileSize: p.tileSize,
        continuityMode: p.continuityMode,
        motif,
        cellCount: p.cellCount,
        regularity: p.regularity,
        seed: p.seed,
        cellStyle: p.cellStyle,
        heightRange: p.heightRange,
        heightVariation: p.heightVariation,
        heightDist: p.heightDist,
        terraceLevels: p.terraceLevels,
        invert: p.invert,
        gradientAngle: p.gradientAngle,
        gradientStrength: p.gradientStrength,
        edgeMode: p.edgeMode,
        edgeBevel: p.edgeBevel,
        cellGap: p.cellGap,
        yWallBottom: p.splitMode === 'elevation' ? p.baseThickness : 0,
        yFloor: p.splitMode === 'elevation' ? p.baseThickness + p.splitLip : p.baseThickness,
        hasConnector: p.splitMode === 'elevation' ? false : p.hasConnector,
        cDepth: p.cDepth,
        cNeck: p.cNeck,
        cWidth: p.cWidth,
        cHeight: p.cHeight,
      };

      const { geometry: reliefGeom, maxTileU } = createVoronoiTileGeometry(buildOpts);
      const maxH = Number(
        (
          buildOpts.yFloor +
          (p.cellGap > 0 ? 0.6 : 0) +
          maxTileU * p.heightRange
        ).toFixed(1)
      );
      const patternDesc =
        p.continuityMode === 'rotatable' ? `${motif} · ${p.cellStyle}` : `global · ${p.cellStyle}`;

      if (p.splitMode === 'elevation' && baseSlabGeom) {
        meshes.push({
          id: `${cell.id}-base`,
          geometry: baseSlabGeom.clone(),
          material: {
            kind: 'color',
            color: p.baseColor,
            metalness: 0.03,
            roughness: 0.78,
          },
          position: [pos.x, 0, pos.z],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'fixed',
        });

        meshes.push({
          id: cell.id,
          geometry: reliefGeom,
          material: {
            kind: 'color',
            color: tileColor,
            metalness: 0.04,
            roughness: 0.68,
          },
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
            height: maxH,
            tierIndex: dir,
            angleDirection: dir,
            patternType: patternDesc,
          },
        });
      } else {
        meshes.push({
          id: cell.id,
          geometry: reliefGeom,
          material: {
            kind: 'color',
            color: tileColor,
            metalness: 0.03,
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
            height: maxH,
            tierIndex: dir,
            angleDirection: dir,
            patternType: patternDesc,
          },
        });
      }
    });

    baseSlabGeom?.dispose();

    if (p.hasConnector && p.isModular) {
      const keyGeom = createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap);
      const isDebug = Boolean(config.showConnectorDebug);
      const standaloneOffset = Math.max(18, (config.explodedLift ?? 0) * 0.4 + 18);
      meshes.push({
        id: 'voronoi-key-single',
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
          'voronoi',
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
          (c, r) => `voronoi-${c}-${r}`,
          dirMap
        );
      } else if ((config.explodedLift ?? 0) >= 4 && p.cols >= 2) {
        const pitch = p.tileSize + effectiveGap;
        const seamX = -((p.cols - 1) * pitch) / 2 + pitch * 0.5;
        const seamZ = -((p.rows - 1) * pitch) / 2;
        meshes.push({
          id: 'voronoi-key-seam-preview',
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
    const p = getVoronoiParams(config);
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
        filename: `norholm_voronoi_bowtie_key_tol_${p.cTol.toFixed(2)}mm.stl`,
      };
    }

    const includeBases = target === '3mf' || target === 'base-stl' || target === 'all-stl';
    const includeCrests = target === '3mf' || target === 'blocks-stl' || target === 'all-stl';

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
      const motif: VoronoiSiblingPattern = cell.voronoiPattern ?? 'shard';
      const dir = p.continuityMode === 'rotatable' ? (cell.angleDirection ?? 0) % 4 : 0;
      const rotY = (-dir * Math.PI) / 2;
      const tileColor = resolveVoronoiTileColor(config, cell);

      if (p.splitMode === 'elevation') {
        if (includeBases && baseSlabGeom) {
          const bg = baseSlabGeom.clone();
          if (rotY !== 0) bg.rotateY(rotY);
          bg.translate(pos.x, 0, pos.z);
          parts.push({
            name: `Voronoi_Base_${cell.id}`,
            geometry: bg,
            hexColor: p.baseColor,
          });
        }
        if (includeCrests) {
          const { geometry: cg } = createVoronoiTileGeometry({
            col: cell.col,
            row: cell.row,
            cols: p.cols,
            rows: p.rows,
            tileSize: p.tileSize,
            continuityMode: p.continuityMode,
            motif,
            cellCount: p.cellCount,
            regularity: p.regularity,
            seed: p.seed,
            cellStyle: p.cellStyle,
            heightRange: p.heightRange,
            heightVariation: p.heightVariation,
            heightDist: p.heightDist,
            terraceLevels: p.terraceLevels,
            invert: p.invert,
            gradientAngle: p.gradientAngle,
            gradientStrength: p.gradientStrength,
            edgeMode: p.edgeMode,
            edgeBevel: p.edgeBevel,
            cellGap: p.cellGap,
            yWallBottom: p.baseThickness,
            yFloor: p.baseThickness + p.splitLip,
            hasConnector: false,
            cDepth: p.cDepth,
            cNeck: p.cNeck,
            cWidth: p.cWidth,
            cHeight: p.cHeight,
          });
          if (rotY !== 0) cg.rotateY(rotY);
          cg.translate(pos.x, 0, pos.z);
          parts.push({
            name: `Voronoi_Crest_${cell.id}`,
            geometry: cg,
            hexColor: tileColor,
          });
        }
      } else {
        const { geometry: g } = createVoronoiTileGeometry({
          col: cell.col,
          row: cell.row,
          cols: p.cols,
          rows: p.rows,
          tileSize: p.tileSize,
          continuityMode: p.continuityMode,
          motif,
          cellCount: p.cellCount,
          regularity: p.regularity,
          seed: p.seed,
          cellStyle: p.cellStyle,
          heightRange: p.heightRange,
          heightVariation: p.heightVariation,
          heightDist: p.heightDist,
          terraceLevels: p.terraceLevels,
          invert: p.invert,
          gradientAngle: p.gradientAngle,
          gradientStrength: p.gradientStrength,
          edgeMode: p.edgeMode,
          edgeBevel: p.edgeBevel,
          cellGap: p.cellGap,
          yWallBottom: 0,
          yFloor: p.baseThickness,
          hasConnector: p.hasConnector,
          cDepth: p.cDepth,
          cNeck: p.cNeck,
          cWidth: p.cWidth,
          cHeight: p.cHeight,
        });
        if (rotY !== 0) g.rotateY(rotY);
        g.translate(pos.x, 0, pos.z);
        parts.push({
          name: `Voronoi_${cell.id}`,
          geometry: g,
          hexColor: tileColor,
        });
      }
    });

    baseSlabGeom?.dispose();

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
          ? `norholm_voronoi_${p.cols}x${p.rows}_${p.cellCount}cells.3mf`
          : target === 'base-stl'
          ? `norholm_voronoi_bases_${p.cols}x${p.rows}.stl`
          : target === 'blocks-stl'
          ? `norholm_voronoi_relief_${p.cols}x${p.rows}.stl`
          : `norholm_voronoi_assembly_${p.cols}x${p.rows}.stl`,
    };
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getVoronoiParams(config);
    const totalKeys = Math.max(0, (p.cols - 1) * p.rows + p.cols * (p.rows - 1));

    const items: TelemetryChip[] = [
      { label: 'Matrix', value: `${p.cols}×${p.rows} (${p.cols * p.rows} Tiles)` },
      { label: 'Tile', value: `${p.tileSize}×${p.tileSize} mm`, accent: 'cyan' },
      {
        label: 'Cells',
        value: `${p.cellCount}/tile · R=${p.regularity.toFixed(2)} · #${p.seed}`,
      },
      {
        label: 'Relief',
        value: `${p.cellStyle} · ${p.invert ? '-' : ''}${p.heightRange.toFixed(1)}mm · ${p.edgeMode}`,
      },
      {
        label: 'Joinery',
        value: p.hasConnector ? `4× Slots (|><|) · ${totalKeys} Keys` : 'Smooth (Standard)',
        accent: p.hasConnector ? 'emerald' : 'default',
      },
    ];

    if (p.splitMode === 'elevation') {
      items.push({ label: 'AMS', value: 'Base+Crest Split', accent: 'amber' });
    }

    return {
      items,
      dimensionsSummary: `${p.cols}×${p.rows} · ${p.tileSize}mm`,
      heightsSummary: `${p.cellStyle} · ${p.cellCount} Cells · ${p.heightRange.toFixed(1)}mm`,
      presetsSummary: '7 Terrain Styles',
      heightsSectionTitle: 'Voronoi Cells, Relief & Edges',
      presetsSectionTitle: 'Voronoi Presets & Motifs',
      supportsRandomizer: true,
      supportsInteractiveClick: true,
      supportsExplodedView: true,
      supportsColorPalette: true,
      customExportLabels:
        p.splitMode === 'elevation'
          ? {
              baseTitle: 'Slotted Base Slabs Only (STL)',
              baseSubtitle: `${p.cols * p.rows} backing slabs (${p.baseThickness.toFixed(1)}mm)`,
              blocksTitle: 'Voronoi Relief Plates Only (STL)',
              blocksSubtitle: `${p.cols * p.rows} upper Voronoi caps (${p.cellStyle})`,
              allTitle: 'Complete Assembly (STL)',
              allSubtitle: p.hasConnector
                ? 'Base slabs + Voronoi relief caps + bowtie key'
                : 'Combined watertight Voronoi relief STL',
            }
          : {
              baseTitle: 'All Voronoi Tiles (STL)',
              baseSubtitle: `${p.cols * p.rows} unified tiles (${p.tileSize}mm)`,
              blocksTitle: 'Voronoi Relief Caps (STL)',
              blocksSubtitle: `${p.cellStyle} cells · ${p.edgeMode} edges`,
              allTitle: 'Complete Assembly (STL)',
              allSubtitle: p.hasConnector
                ? 'All Voronoi tiles + bowtie key combined'
                : 'Combined watertight Voronoi STL',
            },
    };
  },
};
