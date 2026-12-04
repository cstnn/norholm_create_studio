/**
 * systems/topo/generator.ts
 * Pure CAD Generator Backend for Continuous Procedural Topographic Contours.
 *
 * Architecture:
 * - Continuous global procedural height field across connected tile grids (1×1 to 5×5):
 *     h(x, z) = Σ_{i=1..P} a_i * exp(-||p - p_i||^2 / (2 * σ_i^2)) + n(x, z) * R
 *   Normalized cleanly across the global wall envelope so all N discrete terraces
 *   remain balanced across any peak count, radius, or seed.
 * - Conforming Multi-Threshold Marching-Triangles / Iso-Contour Mesher:
 *   Splits base triangle cells along exact canonical scalar thresholds t_k so
 *   adjacent tiles share bit-identical border crossings, curved terraces remain
 *   silky smooth (no jagged heightmap stair-stepping), and every output STL/3MF solid
 *   has zero T-junctions and 0 non-manifold edges.
 * - Edge Treatments: 'vertical' (crisp architectural risers) & 'chamfer' (beveled steps).
 * - AMS Two-Tone Split: Optional Base + Crest elevation split at terrace cutoff K.
 * - Joinery: Standard (smooth borders) or Modular (4-sided centered dual-ducktail slots
 *   with Fit Debug M/F verification & standalone bowtie key STL).
 */

import * as THREE from 'three';
import {
  CellData,
  GridConfig,
  TopoBoundaryMode,
  TopoEdgeProfile,
  TopoFalloff,
  TopoPeakLayout,
  TopoSplitMode,
  TopoSymmetry,
} from '../../types/grid';
import {
  ALL_FILAMENTS,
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
import { TOPO_DEFAULT_BASE_COLOR, TOPO_DEFAULT_COLOR } from './defaults';

interface Pt2 {
  x: number;
  z: number;
}

interface Pt2H {
  x: number;
  z: number;
  h: number;
}

interface PeakDef {
  cx: number;
  cz: number;
  weight: number;
  sx: number;
  sz: number;
  cosT: number;
  sinT: number;
}

export interface TopoEvalOptions {
  cols: number;
  rows: number;
  tileSize: number;
  peakLayout: TopoPeakLayout;
  symmetry: TopoSymmetry;
  basin: boolean;
  boundaryMode: TopoBoundaryMode;
  peakCount: number;
  peakRadius: number;
  peakStrength: number;
  smoothness: number;
  randomness: number;
  seed: number;
  falloff: TopoFalloff;
}

export interface TopoMeshOptions {
  col: number;
  row: number;
  evalOpts: TopoEvalOptions;
  terraceCount: number;
  totalRelief: number;
  edgeProfile: TopoEdgeProfile;
  chamferAmount: number;
  baseThickness: number;
  splitMode: TopoSplitMode;
  splitTerrace: number;
  hasConnector: boolean;
  cDepth: number;
  cNeck: number;
  cWidth: number;
  cHeight: number;
}

export function getTopoParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(5, Math.round(config.topoCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.topoRows ?? 3)));
  const tileSize = Math.max(100, Math.min(220, config.topoTileSize ?? 150));
  const gap = Math.max(0, Math.min(2.0, config.topoGap ?? 0.4));

  const boundaryMode: TopoBoundaryMode = config.topoBoundaryMode ?? 'clipped';
  const peakLayout: TopoPeakLayout = config.topoPeakLayout ?? 'multiple';
  const symmetry: TopoSymmetry = config.topoSymmetry ?? 'none';
  const basin = Boolean(config.topoBasin ?? false);

  const peakCount = Math.max(1, Math.min(8, Math.round(config.topoPeakCount ?? 5)));
  const peakRadius = Math.max(20, Math.min(150, config.topoPeakRadius ?? 85));
  const peakStrength = Math.max(0.4, Math.min(1.5, config.topoPeakStrength ?? 1.0));
  const smoothness = Math.max(0, Math.min(1.0, config.topoSmoothness ?? 0.7));
  const randomness = Math.max(0, Math.min(1.0, config.topoRandomness ?? 0.42));
  const seed = Math.round(config.topoSeed ?? 4237);

  const terraceCount = Math.max(2, Math.min(12, Math.round(config.topoTerraceCount ?? 8)));
  const totalRelief = Math.max(2.0, Math.min(12.0, config.topoTotalRelief ?? 6.0));
  const falloff: TopoFalloff = config.topoFalloff ?? 'smooth';
  const edgeProfile: TopoEdgeProfile = config.topoEdgeProfile ?? 'vertical';
  const chamferAmount = Math.max(0.2, Math.min(1.0, config.topoChamferAmount ?? 0.45));

  const rawBase = Math.max(3.5, Math.min(15.0, config.topoBaseThickness ?? 7.5));
  const splitMode: TopoSplitMode = config.topoSplitMode ?? 'unified';
  const splitTerrace = Math.max(
    1,
    Math.min(terraceCount - 1, Math.round(config.topoSplitTerrace ?? Math.floor(terraceCount / 2)))
  );
  const baseColor = config.topoBaseColor ?? TOPO_DEFAULT_BASE_COLOR;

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
  const totalHeight = baseThickness + totalRelief;

  return {
    cols,
    rows,
    tileSize,
    gap,
    boundaryMode,
    peakLayout,
    symmetry,
    basin,
    peakCount,
    peakRadius,
    peakStrength,
    smoothness,
    randomness,
    seed,
    terraceCount,
    totalRelief,
    falloff,
    edgeProfile,
    chamferAmount,
    baseThickness,
    totalHeight,
    splitMode,
    splitTerrace,
    baseColor,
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
// Deterministic Seeded PRNG + 2D Coherent FBM Noise
// ---------------------------------------------------------------------------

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

function hash2D(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);

  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);

  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm2D(x: number, z: number, seed: number, octaves: number = 3): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1.0;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * (valueNoise2D(x * freq, z * freq, seed + o * 101) * 2 - 1);
    norm += amp;
    amp *= 0.48;
    freq *= 2.04;
  }
  return sum / Math.max(1e-6, norm);
}

interface CompiledField {
  peaks: PeakDef[];
  hMin: number;
  hMax: number;
  wallW: number;
  wallD: number;
  noiseScale: number;
  warpAmp: number;
  noiseAmp: number;
}

const fieldCache = new Map<string, CompiledField>();

function buildPeakDefs(opts: TopoEvalOptions, wallW: number, wallD: number): PeakDef[] {
  const rng = mulberry32(opts.seed);
  const P = opts.peakCount;
  const sigmaBase = opts.peakRadius;
  const peaks: PeakDef[] = [];

  if (opts.peakLayout === 'single') {
    const jitter = opts.randomness * 0.14;
    peaks.push({
      cx: (rng() - 0.5) * wallW * jitter,
      cz: (rng() - 0.5) * wallD * jitter,
      weight: 1.0,
      sx: sigmaBase * 1.25,
      sz: sigmaBase * (1.05 + (rng() - 0.5) * 0.35 * opts.randomness),
      cosT: Math.cos(rng() * Math.PI),
      sinT: Math.sin(rng() * Math.PI),
    });
    return peaks;
  }

  if (opts.peakLayout === 'ridge') {
    const baseAngle = (rng() - 0.5) * 0.7;
    for (let i = 0; i < P; i++) {
      const t = P === 1 ? 0 : (i / (P - 1)) * 2 - 1;
      const along = t * wallW * 0.38;
      const perp = Math.sin(t * Math.PI * 1.15 + rng() * 0.6) * wallD * 0.16;
      const cx = along * Math.cos(baseAngle) - perp * Math.sin(baseAngle);
      const cz = along * Math.sin(baseAngle) + perp * Math.cos(baseAngle);
      const theta = baseAngle + (rng() - 0.5) * 0.4;
      const wVar = 1 + (rng() - 0.5) * 0.45 * (opts.peakStrength - 0.3);
      peaks.push({
        cx,
        cz,
        weight: Math.max(0.4, wVar),
        sx: sigmaBase * 1.45,
        sz: sigmaBase * 0.68,
        cosT: Math.cos(theta),
        sinT: Math.sin(theta),
      });
    }
    return peaks;
  }

  if (opts.peakLayout === 'radial') {
    peaks.push({
      cx: 0,
      cz: 0,
      weight: 1.05,
      sx: sigmaBase * 1.15,
      sz: sigmaBase * 1.15,
      cosT: 1,
      sinT: 0,
    });
    const satCount = P - 1;
    const ringR = Math.min(wallW, wallD) * 0.31;
    for (let i = 0; i < satCount; i++) {
      const ang = (i / Math.max(1, satCount)) * Math.PI * 2 + rng() * 0.35 * opts.randomness;
      const r = ringR * (0.78 + rng() * 0.35 * opts.randomness);
      const aniso = 1 + (rng() - 0.5) * 0.4 * opts.randomness;
      const theta = ang + Math.PI * 0.5;
      peaks.push({
        cx: Math.cos(ang) * r,
        cz: Math.sin(ang) * r,
        weight: 0.65 + rng() * 0.4 * opts.peakStrength,
        sx: sigmaBase * 0.85 * aniso,
        sz: sigmaBase * (0.85 / aniso),
        cosT: Math.cos(theta),
        sinT: Math.sin(theta),
      });
    }
    return peaks;
  }

  // 'multiple': well-spaced organic multi-peak field using stratified golden-ratio lattice + jitter
  const golden = 0.61803398875;
  for (let i = 0; i < P; i++) {
    const u = ((i + 0.5) / P + (rng() - 0.5) * (0.14 + 0.18 * opts.randomness));
    const v = ((i * golden + rng() * 0.25) % 1);
    const cx = (Math.max(0.08, Math.min(0.92, u)) - 0.5) * wallW * 0.86;
    const cz = (Math.max(0.08, Math.min(0.92, v)) - 0.5) * wallD * 0.86;
    const weight = 0.62 + rng() * 0.58 * opts.peakStrength;
    const rScale = 0.72 + rng() * 0.56;
    const aniso = 1 + (rng() - 0.5) * 0.55 * (0.35 + opts.randomness * 0.65);
    const theta = rng() * Math.PI;
    peaks.push({
      cx,
      cz,
      weight,
      sx: sigmaBase * rScale * aniso,
      sz: sigmaBase * rScale / aniso,
      cosT: Math.cos(theta),
      sinT: Math.sin(theta),
    });
  }
  return peaks;
}

function sampleRawHeight(wx: number, wz: number, field: CompiledField, opts: TopoEvalOptions): number {
  let sx = wx;
  let sz = wz;

  if (opts.symmetry === 'mirrored') {
    // Smooth reflection around 0 keeps gradients clean without sharp axis creases
    sx = Math.sqrt(wx * wx + 9.0) - 3.0;
    sz = Math.sqrt(wz * wz + 9.0) - 3.0;
  } else if (opts.symmetry === 'radial') {
    const r = Math.hypot(wx, wz);
    const sector = Math.PI / 2;
    let a = Math.atan2(wz, wx);
    a = (((a % sector) + sector) % sector);
    if (a > sector * 0.5) a = sector - a;
    sx = r * Math.cos(a);
    sz = r * Math.sin(a);
  }

  // Domain warp using low-frequency FBM noise
  const nx = sx * field.noiseScale;
  const nz = sz * field.noiseScale;
  const warpX = field.warpAmp > 0 ? fbm2D(nx + 4.3, nz - 2.1, opts.seed + 17, 2) * field.warpAmp : 0;
  const warpZ = field.warpAmp > 0 ? fbm2D(nx - 5.7, nz + 3.9, opts.seed + 53, 2) * field.warpAmp : 0;
  const px = sx + warpX;
  const pz = sz + warpZ;

  // Multi-peak anisotropic Gaussian sum: Σ a_i * exp(-d^2 / (2σ^2))
  let h = 0;
  for (let i = 0; i < field.peaks.length; i++) {
    const pk = field.peaks[i];
    const dx = px - pk.cx;
    const dz = pz - pk.cz;
    const rx = dx * pk.cosT + dz * pk.sinT;
    const rz = -dx * pk.sinT + dz * pk.cosT;
    const d2 = (rx * rx) / (2 * pk.sx * pk.sx) + (rz * rz) / (2 * pk.sz * pk.sz);
    if (d2 < 14) {
      h += pk.weight * Math.exp(-d2);
    }
  }

  // Additive terrain noise term + n(x, z) * R
  if (field.noiseAmp > 0) {
    const nVal = 0.5 + 0.5 * fbm2D(nx * 1.45 - 1.2, nz * 1.45 + 2.7, opts.seed + 89, 3);
    h += nVal * field.noiseAmp;
  }

  return h;
}

function getCompiledField(opts: TopoEvalOptions): CompiledField {
  const key = [
    opts.cols,
    opts.rows,
    opts.tileSize,
    opts.peakLayout,
    opts.symmetry,
    opts.peakCount,
    opts.peakRadius,
    opts.peakStrength.toFixed(2),
    opts.smoothness.toFixed(2),
    opts.randomness.toFixed(2),
    opts.seed,
  ].join('|');

  const cached = fieldCache.get(key);
  if (cached) return cached;

  const wallW = opts.cols * opts.tileSize;
  const wallD = opts.rows * opts.tileSize;
  const peaks = buildPeakDefs(opts, wallW, wallD);

  // Smoothness controls spatial noise frequency (smoothness=1 -> broad gentle undulations)
  const noiseScale = (1.15 - 0.72 * opts.smoothness) / Math.max(45, opts.peakRadius * 0.95);
  const warpAmp = opts.randomness * Math.max(25, opts.peakRadius * 0.65) * (1.15 - 0.35 * opts.smoothness);
  const noiseAmp = opts.randomness * 0.42;

  const field: CompiledField = {
    peaks,
    hMin: 0,
    hMax: 1,
    wallW,
    wallD,
    noiseScale,
    warpAmp,
    noiseAmp,
  };

  // Sample global wall grid once to compute exact dynamic normalization range [hMin, hMax]
  let minV = Infinity;
  let maxV = -Infinity;
  const S = 32;
  for (let i = 0; i <= S; i++) {
    const wx = -wallW * 0.5 + (i / S) * wallW;
    for (let j = 0; j <= S; j++) {
      const wz = -wallD * 0.5 + (j / S) * wallD;
      const v = sampleRawHeight(wx, wz, field, opts);
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
  }
  field.hMin = minV;
  field.hMax = Math.max(minV + 0.05, maxV);

  if (fieldCache.size > 40) {
    fieldCache.clear();
  }
  fieldCache.set(key, field);
  return field;
}

/**
 * Evaluates normalized height [0..1] in continuous global wall-world coordinates.
 * Shared across all tiles in the matrix so border crossings align 1:1.
 */
export function evaluateTopoField(worldX: number, worldZ: number, opts: TopoEvalOptions): number {
  const field = getCompiledField(opts);
  const raw = sampleRawHeight(worldX, worldZ, field, opts);
  let u = Math.max(0, Math.min(1, (raw - field.hMin) / (field.hMax - field.hMin)));

  if (opts.basin) {
    u = 1 - u;
  }

  if (opts.boundaryMode === 'fade') {
    const dxEdge = field.wallW * 0.5 - Math.abs(worldX);
    const dzEdge = field.wallD * 0.5 - Math.abs(worldZ);
    const dEdge = Math.min(dxEdge, dzEdge);
    const fadeWidth = Math.max(12, Math.min(field.wallW, field.wallD) * 0.14);
    const t = Math.max(0, Math.min(1, dEdge / fadeWidth));
    const mask = t * t * (3 - 2 * t);
    u *= mask;
  }

  if (opts.falloff === 'smooth') {
    const s = u * u * (3 - 2 * u);
    u = 0.45 * u + 0.55 * s;
  } else if (opts.falloff === 'sharper') {
    u = Math.pow(u, 1.45);
  }

  return Math.max(0, Math.min(1, u));
}

// ---------------------------------------------------------------------------
// Conforming Multi-Threshold Iso-Contour Triangulation Engine
// ---------------------------------------------------------------------------

interface BandSpec {
  tMin: number;
  tMax: number;
  yStart: number;
  yEnd: number;
  isFlat: boolean;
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
 * Canonical edge-crossing interpolation so adjacent triangles and adjacent tiles
 * produce bit-for-bit identical (x, z) coordinates on every threshold boundary.
 */
function canonicalInterp(a: Pt2H, b: Pt2H, t: number): Pt2H {
  const lo = a.h <= b.h ? a : b;
  const hi = a.h <= b.h ? b : a;
  const denom = hi.h - lo.h;
  const u = denom > 1e-12 ? (t - lo.h) / denom : 0.5;
  const clampedU = Math.max(0, Math.min(1, u));
  return {
    x: lo.x + clampedU * (hi.x - lo.x),
    z: lo.z + clampedU * (hi.z - lo.z),
    h: t,
  };
}

function clipConvexPolyByThreshold(poly: Pt2H[], t: number, keepAbove: boolean): Pt2H[] {
  if (poly.length < 3) return [];
  const out: Pt2H[] = [];
  const inside = (p: Pt2H) => (keepAbove ? p.h >= t : p.h <= t);

  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i];
    const next = poly[(i + 1) % poly.length];
    const cIn = inside(curr);
    const nIn = inside(next);

    if (cIn && nIn) {
      out.push(next);
    } else if (cIn && !nIn) {
      out.push(canonicalInterp(curr, next, t));
    } else if (!cIn && nIn) {
      out.push(canonicalInterp(curr, next, t));
      out.push(next);
    }
  }
  return out;
}

function evalBandY(band: BandSpec, h: number): number {
  if (band.isFlat || band.tMax - band.tMin < 1e-9) {
    return band.yStart;
  }
  const u = Math.max(0, Math.min(1, (h - band.tMin) / (band.tMax - band.tMin)));
  return band.yStart + u * (band.yEnd - band.yStart);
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
        targets.every((tgt) => Math.abs(v - tgt) >= 0.4)
    );
    filtered.push(-neckHalf, neckHalf);
    filtered.sort((a, b) => a - b);
    const idxNegNeck = filtered.findIndex((v) => Math.abs(v + neckHalf) < 1e-6);
    const idxPosNeck = filtered.findIndex((v) => Math.abs(v - neckHalf) < 1e-6);
    return { coords: filtered, idxNegNeck, idxPosNeck };
  }

  return { coords: pts, idxNegNeck: -1, idxPosNeck: -1 };
}

function buildBandSpecs(
  yFloor: number,
  terraceCount: number,
  totalRelief: number,
  edgeProfile: TopoEdgeProfile,
  chamferAmount: number,
  mode: 'unified' | 'base-split' | 'crest-split',
  splitTerrace: number
): { bands: BandSpec[]; thresholds: number[]; tCrestCutoff: number } {
  const N = Math.max(2, terraceCount);
  const splitK = Math.max(1, Math.min(N - 1, splitTerrace));
  const yOfLevel = (L: number) => yFloor + (L / Math.max(1, N - 1)) * totalRelief;

  // Thresholds for N plateaus are k/N for k = 1 .. N-1
  const rawSteps: number[] = [];
  for (let k = 1; k < N; k++) {
    rawSteps.push(k / N);
  }

  const maxLevel = mode === 'base-split' ? splitK - 1 : N - 1;
  const minLevel = mode === 'crest-split' ? splitK : 0;
  const tCrestCutoff = splitK / N;

  if (edgeProfile === 'vertical') {
    const bands: BandSpec[] = [];
    const thresholds: number[] = [];

    if (mode === 'unified') {
      for (let L = 0; L < N; L++) {
        const tMin = L === 0 ? -1.0 : rawSteps[L - 1];
        const tMax = L === N - 1 ? 2.0 : rawSteps[L];
        if (L > 0) thresholds.push(tMin);
        bands.push({ tMin, tMax, yStart: yOfLevel(L), yEnd: yOfLevel(L), isFlat: true });
      }
    } else if (mode === 'base-split') {
      for (let L = 0; L <= maxLevel; L++) {
        const tMin = L === 0 ? -1.0 : rawSteps[L - 1];
        const tMax = L === maxLevel ? 2.0 : rawSteps[L];
        if (L > 0) thresholds.push(tMin);
        bands.push({ tMin, tMax, yStart: yOfLevel(L), yEnd: yOfLevel(L), isFlat: true });
      }
    } else {
      // crest-split: active only for h >= tCrestCutoff
      for (let L = minLevel; L < N; L++) {
        const tMin = L === minLevel ? tCrestCutoff : rawSteps[L - 1];
        const tMax = L === N - 1 ? 2.0 : rawSteps[L];
        thresholds.push(tMin);
        bands.push({ tMin, tMax, yStart: yOfLevel(L), yEnd: yOfLevel(L), isFlat: true });
      }
    }

    return { bands, thresholds, tCrestCutoff };
  }

  // Chamfer mode: replace each non-split transition t_k with [t_k - delta, t_k + delta]
  const delta = Math.min(0.42 / N, (0.45 * chamferAmount) / N);
  const bands: BandSpec[] = [];
  const thresholds: number[] = [];

  if (mode === 'unified') {
    let prevT = -1.0;
    for (let k = 1; k < N; k++) {
      const tk = k / N;
      const tLow = tk - delta;
      const tHigh = tk + delta;
      thresholds.push(tLow, tHigh);
      bands.push({ tMin: prevT, tMax: tLow, yStart: yOfLevel(k - 1), yEnd: yOfLevel(k - 1), isFlat: true });
      bands.push({ tMin: tLow, tMax: tHigh, yStart: yOfLevel(k - 1), yEnd: yOfLevel(k), isFlat: false });
      prevT = tHigh;
    }
    bands.push({ tMin: prevT, tMax: 2.0, yStart: yOfLevel(N - 1), yEnd: yOfLevel(N - 1), isFlat: true });
  } else if (mode === 'base-split') {
    let prevT = -1.0;
    for (let k = 1; k <= maxLevel; k++) {
      const tk = k / N;
      const tLow = tk - delta;
      const tHigh = tk + delta;
      thresholds.push(tLow, tHigh);
      bands.push({ tMin: prevT, tMax: tLow, yStart: yOfLevel(k - 1), yEnd: yOfLevel(k - 1), isFlat: true });
      bands.push({ tMin: tLow, tMax: tHigh, yStart: yOfLevel(k - 1), yEnd: yOfLevel(k), isFlat: false });
      prevT = tHigh;
    }
    bands.push({ tMin: prevT, tMax: 2.0, yStart: yOfLevel(maxLevel), yEnd: yOfLevel(maxLevel), isFlat: true });
  } else {
    // crest-split: starts with solid vertical wall at tCrestCutoff (zero knife-edge!)
    let prevT = tCrestCutoff;
    thresholds.push(tCrestCutoff);
    for (let k = minLevel + 1; k < N; k++) {
      const tk = k / N;
      const tLow = Math.max(tCrestCutoff + 1e-4, tk - delta);
      const tHigh = tk + delta;
      thresholds.push(tLow, tHigh);
      bands.push({ tMin: prevT, tMax: tLow, yStart: yOfLevel(k - 1), yEnd: yOfLevel(k - 1), isFlat: true });
      bands.push({ tMin: tLow, tMax: tHigh, yStart: yOfLevel(k - 1), yEnd: yOfLevel(k), isFlat: false });
      prevT = tHigh;
    }
    bands.push({ tMin: prevT, tMax: 2.0, yStart: yOfLevel(N - 1), yEnd: yOfLevel(N - 1), isFlat: true });
  }

  return { bands, thresholds, tCrestCutoff };
}

function nudgeAwayFromThresholds(h: number, thresholds: number[]): number {
  let out = h;
  for (let i = 0; i < thresholds.length; i++) {
    const t = thresholds[i];
    if (Math.abs(out - t) < 1e-5) {
      out = out >= t ? t + 1.2e-5 : t - 1.2e-5;
    }
  }
  return out;
}

/**
 * Generates a 100% watertight 2-manifold Topographic Contour Tile BufferGeometry.
 * Supports:
 * - 'unified': Full slab (y = 0 to terraces) with optional 4-sided bowtie pockets
 * - 'base-split': Backing slab + lower terraces clamped flat at ySplit (cut at splitTerrace)
 * - 'crest-split': Only upper terraces >= tCrestCutoff seated cleanly on yFloor = ySplit
 */
export function createTopoTileGeometry(
  opts: TopoMeshOptions,
  partKind: 'unified' | 'base-split' | 'crest-split'
): THREE.BufferGeometry {
  const { evalOpts, terraceCount, totalRelief, edgeProfile, chamferAmount, splitTerrace } = opts;
  const S = Math.max(80, Math.min(250, evalOpts.tileSize));
  const hs = S / 2;

  const rawBase = Math.max(3.5, Math.min(15.0, opts.baseThickness));
  const hasConn = partKind !== 'crest-split' && opts.hasConnector;
  const hSlot = hasConn ? Math.min(Math.max(3.0, opts.cHeight), Math.max(3.0, rawBase - 1.5)) : 0;
  const effBase = opts.hasConnector ? Math.max(rawBase, hSlot + 1.5) : rawBase;

  const dPocket = Math.min(S * 0.16, Math.max(4.0, opts.cDepth));
  const wNeck = Math.min(S * 0.14, Math.max(3.0, opts.cNeck));
  const wBase = Math.min(S * 0.30, (hs - dPocket - 3.0) * 1.6, Math.max(wNeck + 2.0, opts.cWidth));

  const { bands, thresholds, tCrestCutoff } = buildBandSpecs(
    effBase,
    terraceCount,
    totalRelief,
    edgeProfile,
    chamferAmount,
    partKind,
    splitTerrace
  );

  const splitK = Math.max(1, Math.min(terraceCount - 1, splitTerrace));
  const ySplit = effBase + ((splitK - 1) / Math.max(1, terraceCount - 1)) * totalRelief;
  const yWallBottom = partKind === 'crest-split' ? ySplit : hasConn ? hSlot : 0;

  const totalTiles = evalOpts.cols * evalOpts.rows;
  const SUBDIV = totalTiles <= 9 ? 52 : totalTiles <= 16 ? 44 : 36;
  const { coords, idxNegNeck, idxPosNeck } = buildMatchedGridCoords(
    hs,
    SUBDIV,
    hasConn ? wNeck * 0.5 : null
  );
  const K = coords.length - 1;

  // World continuous center offset for this tile (gap ignored in field sampling so seams line up cleanly)
  const worldOffsetX = (opts.col - (evalOpts.cols - 1) * 0.5) * evalOpts.tileSize;
  const worldOffsetZ = (opts.row - (evalOpts.rows - 1) * 0.5) * evalOpts.tileSize;

  const hGrid: number[][] = [];
  for (let i = 0; i <= K; i++) {
    const colArr: number[] = [];
    const wx = worldOffsetX + coords[i];
    for (let j = 0; j <= K; j++) {
      const wz = worldOffsetZ + coords[j];
      const raw = evaluateTopoField(wx, wz, evalOpts);
      colArr.push(nudgeAwayFromThresholds(raw, thresholds));
    }
    hGrid.push(colArr);
  }

  const positions: number[] = [];
  let crestTriCount = 0;

  // Precompute active interior vertical jump transitions (for vertical mode & crest outer skirt)
  const jumps: Array<{ t: number; yLow: number; yHigh: number }> = [];
  if (partKind === 'crest-split') {
    jumps.push({ t: tCrestCutoff, yLow: ySplit, yHigh: bands[0].yStart });
  }
  for (let b = 0; b < bands.length - 1; b++) {
    const bA = bands[b];
    const bB = bands[b + 1];
    if (Math.abs(bB.yStart - bA.yEnd) > 1e-5) {
      jumps.push({ t: bB.tMin, yLow: bA.yEnd, yHigh: bB.yStart });
    }
  }

  const processTriangle = (p0: Pt2H, p1: Pt2H, p2: Pt2H) => {
    const triMin = Math.min(p0.h, p1.h, p2.h);
    const triMax = Math.max(p0.h, p1.h, p2.h);
    const baseTri = [p0, p1, p2];

    // 1. Top Plateau / Chamfer Bands (+Y normal) & Crest Bottom Cap (-Y normal)
    for (let b = 0; b < bands.length; b++) {
      const band = bands[b];
      if (triMax < band.tMin || triMin > band.tMax) continue;

      let poly = baseTri;
      if (band.tMin > 0) {
        poly = clipConvexPolyByThreshold(poly, band.tMin, true);
      }
      if (poly.length >= 3 && band.tMax < 1.5) {
        poly = clipConvexPolyByThreshold(poly, band.tMax, false);
      }
      if (poly.length < 3) continue;

      // Check positive 2D area before emitting
      let area2 = 0;
      for (let m = 1; m < poly.length - 1; m++) {
        area2 +=
          (poly[m].x - poly[0].x) * (poly[m + 1].z - poly[0].z) -
          (poly[m + 1].x - poly[0].x) * (poly[m].z - poly[0].z);
      }
      if (Math.abs(area2) < 1e-9) continue;

      for (let m = 1; m < poly.length - 1; m++) {
        const va = poly[0];
        const vb = poly[m];
        const vc = poly[m + 1];
        const ya = evalBandY(band, va.h);
        const yb = evalBandY(band, vb.h);
        const yc = evalBandY(band, vc.h);
        addTriWithNormal(positions, [va.x, ya, va.z], [vb.x, yb, vb.z], [vc.x, yc, vc.z], [0, 1, 0]);
        crestTriCount++;

        if (partKind === 'crest-split') {
          // Exact matching bottom cap at y = ySplit (guarantees 0 non-manifold edges on multi-island peaks!)
          addTriWithNormal(
            positions,
            [va.x, ySplit, va.z],
            [vc.x, ySplit, vc.z],
            [vb.x, ySplit, vb.z],
            [0, -1, 0]
          );
        }
      }
    }

    // 2. Interior Vertical Contour Risers along active jumps
    for (let ji = 0; ji < jumps.length; ji++) {
      const jmp = jumps[ji];
      if (!(triMin < jmp.t && triMax > jmp.t)) continue;

      const pts = baseTri;
      const crossings: Pt2H[] = [];
      for (let e = 0; e < 3; e++) {
        const a = pts[e];
        const b = pts[(e + 1) % 3];
        if ((a.h < jmp.t && b.h > jmp.t) || (a.h > jmp.t && b.h < jmp.t)) {
          crossings.push(canonicalInterp(a, b, jmp.t));
        }
      }
      if (crossings.length !== 2) continue;

      const c0 = crossings[0];
      const c1 = crossings[1];
      const dx = c1.x - c0.x;
      const dz = c1.z - c0.z;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 1e-7) continue;

      // Determine horizontal normal pointing toward the LOWER side (h < jmp.t)
      let lowPt: Pt2H = p0;
      for (let e = 0; e < 3; e++) {
        if (pts[e].h < jmp.t) {
          lowPt = pts[e];
          break;
        }
      }
      // Candidate normal (-dz, dz-swap => (-dz, dx)) vs lowPt offset
      let nx = -dz / segLen;
      let nz = dx / segLen;
      if (nx * (lowPt.x - c0.x) + nz * (lowPt.z - c0.z) < 0) {
        nx = -nx;
        nz = -nz;
      }

      const norm: [number, number, number] = [nx, 0, nz];
      const b0: [number, number, number] = [c0.x, jmp.yLow, c0.z];
      const b1: [number, number, number] = [c1.x, jmp.yLow, c1.z];
      const t1: [number, number, number] = [c1.x, jmp.yHigh, c1.z];
      const t0: [number, number, number] = [c0.x, jmp.yHigh, c0.z];
      addTriWithNormal(positions, b0, b1, t1, norm);
      addTriWithNormal(positions, b0, t1, t0, norm);
    }
  };

  // Emit all cell triangle pairs
  for (let i = 0; i < K; i++) {
    const x0 = coords[i];
    const x1 = coords[i + 1];
    for (let j = 0; j < K; j++) {
      const z0 = coords[j];
      const z1 = coords[j + 1];
      const v00: Pt2H = { x: x0, z: z0, h: hGrid[i][j] };
      const v10: Pt2H = { x: x1, z: z0, h: hGrid[i + 1][j] };
      const v01: Pt2H = { x: x0, z: z1, h: hGrid[i][j + 1] };
      const v11: Pt2H = { x: x1, z: z1, h: hGrid[i + 1][j + 1] };

      if ((i + j) % 2 === 0) {
        processTriangle(v00, v01, v11);
        processTriangle(v00, v11, v10);
      } else {
        processTriangle(v00, v01, v10);
        processTriangle(v10, v01, v11);
      }
    }
  }

  // If this crest tile is completely below threshold tCrestCutoff, return empty marker geometry
  if (partKind === 'crest-split' && crestTriCount === 0) {
    const empty = new THREE.BufferGeometry();
    empty.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    return empty;
  }

  // Helper to resolve band and top height at scalar h
  const findBand = (h: number): BandSpec => {
    for (let b = 0; b < bands.length; b++) {
      if (h >= bands[b].tMin && h <= bands[b].tMax) return bands[b];
    }
    return bands[bands.length - 1];
  };

  interface SubSideSeg {
    a: Pt2H;
    b: Pt2H;
    band: BandSpec | null; // null => outside active crest region
    yMidA: number | null;
    yMidB: number | null;
    origGridIdx: number;
  }

  interface SideDef {
    pts: Pt2H[];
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

  const westPts: Pt2H[] = coords.map((z, j) => ({ x: -hs, z, h: hGrid[0][j] }));
  const southPts: Pt2H[] = coords.map((x, i) => ({ x, z: hs, h: hGrid[i][K] }));
  const eastPts: Pt2H[] = [...coords].reverse().map((z, j) => ({ x: hs, z, h: hGrid[K][K - j] }));
  const northPts: Pt2H[] = [...coords].reverse().map((x, i) => ({ x, z: -hs, h: hGrid[K - i][0] }));

  const sides: SideDef[] = [
    {
      pts: westPts,
      outNormal: [-1, 0, 0],
      inDir: { x: 1, z: 0 },
      tangent: { x: 0, z: 1 },
      inCornerA: inNW,
      inCornerB: inSW,
    },
    {
      pts: southPts,
      outNormal: [0, 0, 1],
      inDir: { x: 0, z: -1 },
      tangent: { x: 1, z: 0 },
      inCornerA: inSW,
      inCornerB: inSE,
    },
    {
      pts: eastPts,
      outNormal: [1, 0, 0],
      inDir: { x: -1, z: 0 },
      tangent: { x: 0, z: -1 },
      inCornerA: inSE,
      inCornerB: inNE,
    },
    {
      pts: northPts,
      outNormal: [0, 0, -1],
      inDir: { x: 0, z: 1 },
      tangent: { x: -1, z: 0 },
      inCornerA: inNE,
      inCornerB: inNW,
    },
  ];

  // Subdivide each side along the exact thresholds so perimeter walls share bit-identical vertices
  // with interior plateau/chamfer triangles AND have zero vertical or horizontal T-junctions.
  const allSideSegs: SubSideSeg[][] = sides.map((s) => {
    const segs: SubSideSeg[] = [];
    for (let m = 0; m < K; m++) {
      const pA = s.pts[m];
      const pB = s.pts[m + 1];
      const loH = Math.min(pA.h, pB.h);
      const hiH = Math.max(pA.h, pB.h);
      const cuts = thresholds.filter((t) => t > loH && t < hiH);
      if (pA.h > pB.h) {
        cuts.sort((a, b) => b - a);
      } else {
        cuts.sort((a, b) => a - b);
      }
      const chain: Pt2H[] = [pA, ...cuts.map((t) => canonicalInterp(pA, pB, t)), pB];
      for (let q = 0; q < chain.length - 1; q++) {
        const qa = chain[q];
        const qb = chain[q + 1];
        const hMid = 0.5 * (qa.h + qb.h);
        const isActive = partKind !== 'crest-split' || hMid >= tCrestCutoff;
        segs.push({
          a: qa,
          b: qb,
          band: isActive ? findBand(hMid) : null,
          yMidA: null,
          yMidB: null,
          origGridIdx: m,
        });
      }
    }

    // Annotate exact vertical step split heights strictly matching active interior jumps[]
    for (let idx = 0; idx < segs.length; idx++) {
      const cur = segs[idx];
      if (!cur.band) continue;
      const yTopA = evalBandY(cur.band, cur.a.h);
      const yTopB = evalBandY(cur.band, cur.b.h);

      for (let ji = 0; ji < jumps.length; ji++) {
        const jmp = jumps[ji];
        if (
          Math.abs(cur.a.h - jmp.t) < 1e-9 &&
          Math.abs(yTopA - jmp.yHigh) < 1e-4 &&
          jmp.yLow > yWallBottom + 1e-4 &&
          jmp.yLow < yTopA - 1e-4
        ) {
          cur.yMidA = jmp.yLow;
        }
        if (
          Math.abs(cur.b.h - jmp.t) < 1e-9 &&
          Math.abs(yTopB - jmp.yHigh) < 1e-4 &&
          jmp.yLow > yWallBottom + 1e-4 &&
          jmp.yLow < yTopB - 1e-4
        ) {
          cur.yMidB = jmp.yLow;
        }
      }
    }
    return segs;
  });

  // 3. Emit Upper Side Walls matching exact subdivided contour boundary segments
  for (let si = 0; si < 4; si++) {
    const s = sides[si];
    const segs = allSideSegs[si];

    for (let k = 0; k < segs.length; k++) {
      const seg = segs[k];
      if (!seg.band) continue;
      const yTopA = evalBandY(seg.band, seg.a.h);
      const yTopB = evalBandY(seg.band, seg.b.h);

      const bA: [number, number, number] = [seg.a.x, yWallBottom, seg.a.z];
      const bB: [number, number, number] = [seg.b.x, yWallBottom, seg.b.z];
      const tB: [number, number, number] = [seg.b.x, yTopB, seg.b.z];
      const tA: [number, number, number] = [seg.a.x, yTopA, seg.a.z];

      if (seg.yMidA === null && seg.yMidB === null) {
        addTriWithNormal(positions, bA, bB, tB, s.outNormal);
        addTriWithNormal(positions, bA, tB, tA, s.outNormal);
      } else {
        // Fan from strict interior centroid so collinear split edges have zero degenerate triangles!
        const loop: [number, number, number][] = [bA, bB];
        if (seg.yMidB !== null) loop.push([seg.b.x, seg.yMidB, seg.b.z]);
        loop.push(tB, tA);
        if (seg.yMidA !== null) loop.push([seg.a.x, seg.yMidA, seg.a.z]);

        const midPt: [number, number, number] = [
          (seg.a.x + seg.b.x) * 0.5,
          (yWallBottom + Math.min(yTopA, yTopB)) * 0.5,
          (seg.a.z + seg.b.z) * 0.5,
        ];
        for (let l = 0; l < loop.length; l++) {
          addTriWithNormal(positions, midPt, loop[l], loop[(l + 1) % loop.length], s.outNormal);
        }
      }
    }
  }

  // 4. Lower Waist & Flat Bottom Cap (Unified & Base-Split only; Crest-Split already closed above)
  if (partKind !== 'crest-split') {
    if (!hasConn) {
      const centerBot: [number, number, number] = [0, 0, 0];
      for (let si = 0; si < 4; si++) {
        const segs = allSideSegs[si];
        for (let k = 0; k < segs.length; k++) {
          const seg = segs[k];
          addTriWithNormal(
            positions,
            centerBot,
            [seg.b.x, 0, seg.b.z],
            [seg.a.x, 0, seg.a.z],
            [0, -1, 0]
          );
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

      for (let si = 0; si < 4; si++) {
        const s = sides[si];
        const segs = allSideSegs[si];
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

        // Subdivided lower waist & matching pocket roof/bottom fans guarantee 0 T-junctions at y = hSlot!
        for (let k = 0; k < segs.length; k++) {
          const seg = segs[k];
          if (seg.origGridIdx < firstNeckIdx) {
            extrudeVerticalSeg(seg.a, seg.b, s.outNormal);
            addTriWithNormal(
              positions,
              pInA,
              [seg.b.x, yZero, seg.b.z],
              [seg.a.x, yZero, seg.a.z],
              [0, -1, 0]
            );
          } else if (seg.origGridIdx >= lastNeckIdx) {
            extrudeVerticalSeg(seg.a, seg.b, s.outNormal);
            addTriWithNormal(
              positions,
              pInB,
              [seg.b.x, yZero, seg.b.z],
              [seg.a.x, yZero, seg.a.z],
              [0, -1, 0]
            );
          } else {
            // Inside pocket neck span: connect roof at hSlot using exact upper sub-segments!
            addTriWithNormal(
              positions,
              k3Top,
              [seg.a.x, hSlot, seg.a.z],
              [seg.b.x, hSlot, seg.b.z],
              [0, -1, 0]
            );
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
      map.set(`topo-${c}-${r}`, {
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

/**
 * Estimates the peak normalized height [0..1] inside a single tile for hover HUD & By-Height coloring.
 */
function sampleTilePeakInfo(
  col: number,
  row: number,
  evalOpts: TopoEvalOptions,
  terraceCount: number
): { peakNormalized: number; peakTier: number } {
  const S = evalOpts.tileSize;
  const hs = S * 0.5;
  const wxBase = (col - (evalOpts.cols - 1) * 0.5) * S;
  const wzBase = (row - (evalOpts.rows - 1) * 0.5) * S;
  let maxU = 0;
  for (let i = 0; i <= 6; i++) {
    const lx = -hs + (i / 6) * S;
    for (let j = 0; j <= 6; j++) {
      const lz = -hs + (j / 6) * S;
      const u = evaluateTopoField(wxBase + lx, wzBase + lz, evalOpts);
      if (u > maxU) maxU = u;
    }
  }
  const peakTier = Math.min(terraceCount - 1, Math.floor(maxU * terraceCount));
  return { peakNormalized: maxU, peakTier };
}

function resolveTopoTileColor(
  config: GridConfig,
  cell: CellData,
  peakNormalized: number
): string {
  if (config.colorAssignmentMode === 'by-height') {
    const count = Math.max(2, Math.min(ALL_FILAMENTS.length, config.colorCount || 4));
    const bucket = Math.min(count - 1, Math.max(0, Math.floor(peakNormalized * count)));
    return ALL_FILAMENTS[bucket] ?? TOPO_DEFAULT_COLOR;
  }
  return cell.color || config.activeColor || TOPO_DEFAULT_COLOR;
}

export const topoGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getTopoParams(config);
    const explodeGap = p.isModular ? (config.explodedLift ?? 0) * 0.25 : 0;
    const effectiveGap = p.gap + explodeGap;
    const { positions, boundsWidth, boundsDepth } = getGridWorldPositions(
      p.cols,
      p.rows,
      p.tileSize,
      effectiveGap
    );

    const evalOpts: TopoEvalOptions = {
      cols: p.cols,
      rows: p.rows,
      tileSize: p.tileSize,
      peakLayout: p.peakLayout,
      symmetry: p.symmetry,
      basin: p.basin,
      boundaryMode: p.boundaryMode,
      peakCount: p.peakCount,
      peakRadius: p.peakRadius,
      peakStrength: p.peakStrength,
      smoothness: p.smoothness,
      randomness: p.randomness,
      seed: p.seed,
      falloff: p.falloff,
    };

    const meshes: PreviewMeshSpec[] = [];
    const dirMap = new Map<string, number>();

    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      dirMap.set(cell.id, 0);

      const { peakNormalized, peakTier } = sampleTilePeakInfo(
        cell.col,
        cell.row,
        evalOpts,
        p.terraceCount
      );
      const tileColor = resolveTopoTileColor(config, cell, peakNormalized);
      const tilePeakHeight = p.baseThickness + (peakTier / Math.max(1, p.terraceCount - 1)) * p.totalRelief;
      const meshOpts: TopoMeshOptions = {
        col: cell.col,
        row: cell.row,
        evalOpts,
        terraceCount: p.terraceCount,
        totalRelief: p.totalRelief,
        edgeProfile: p.edgeProfile,
        chamferAmount: p.chamferAmount,
        baseThickness: p.baseThickness,
        splitMode: p.splitMode,
        splitTerrace: p.splitTerrace,
        hasConnector: p.hasConnector,
        cDepth: p.cDepth,
        cNeck: p.cNeck,
        cWidth: p.cWidth,
        cHeight: p.cHeight,
      };

      if (p.splitMode === 'elevation') {
        const baseGeom = createTopoTileGeometry(meshOpts, 'base-split');
        meshes.push({
          id: cell.id,
          geometry: baseGeom,
          material: {
            kind: 'color',
            color: p.baseColor,
            metalness: 0.03,
            roughness: 0.78,
          },
          position: [pos.x, 0, pos.z],
          rotation: [0, 0, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'fixed',
          userData: {
            cellId: cell.id,
            col: cell.col,
            row: cell.row,
            height: Number(tilePeakHeight.toFixed(1)),
            tierIndex: peakTier,
            angleDirection: 0,
            patternType: `${p.peakLayout} · L${peakTier + 1}/${p.terraceCount} (${Math.round(peakNormalized * 100)}%)`,
          },
        });

        const crestGeom = createTopoTileGeometry(meshOpts, 'crest-split');
        const crestPos = crestGeom.getAttribute('position');
        if (crestPos && crestPos.count > 0) {
          meshes.push({
            id: `${cell.id}-crest`,
            geometry: crestGeom,
            material: {
              kind: 'color',
              color: tileColor,
              metalness: 0.04,
              roughness: 0.68,
            },
            position: [pos.x, 0, pos.z],
            rotation: [0, 0, 0],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'vertical',
            baseY: 0,
          });
        } else {
          crestGeom.dispose();
        }
      } else {
        const tileGeom = createTopoTileGeometry(meshOpts, 'unified');
        meshes.push({
          id: cell.id,
          geometry: tileGeom,
          material: {
            kind: 'color',
            color: tileColor,
            metalness: 0.03,
            roughness: 0.72,
          },
          position: [pos.x, 0, pos.z],
          rotation: [0, 0, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'fixed',
          userData: {
            cellId: cell.id,
            col: cell.col,
            row: cell.row,
            height: Number(tilePeakHeight.toFixed(1)),
            tierIndex: peakTier,
            angleDirection: 0,
            patternType: `${p.peakLayout} · L${peakTier + 1}/${p.terraceCount}`,
          },
        });
      }
    });

    if (p.hasConnector && p.isModular) {
      const keyGeom = createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap);
      const isDebug = Boolean(config.showConnectorDebug);
      const standaloneOffset = Math.max(18, (config.explodedLift ?? 0) * 0.4 + 18);
      meshes.push({
        id: 'topo-key-single',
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
          'topo',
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
          (c, r) => `topo-${c}-${r}`,
          dirMap
        );
      } else if ((config.explodedLift ?? 0) >= 4 && p.cols >= 2) {
        const pitch = p.tileSize + effectiveGap;
        const seamX = -((p.cols - 1) * pitch) / 2 + pitch * 0.5;
        const seamZ = -((p.rows - 1) * pitch) / 2;
        meshes.push({
          id: 'topo-key-seam-preview',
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
    const p = getTopoParams(config);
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
        filename: `norholm_topo_bowtie_key_tol_${p.cTol.toFixed(2)}mm.stl`,
      };
    }

    const evalOpts: TopoEvalOptions = {
      cols: p.cols,
      rows: p.rows,
      tileSize: p.tileSize,
      peakLayout: p.peakLayout,
      symmetry: p.symmetry,
      basin: p.basin,
      boundaryMode: p.boundaryMode,
      peakCount: p.peakCount,
      peakRadius: p.peakRadius,
      peakStrength: p.peakStrength,
      smoothness: p.smoothness,
      randomness: p.randomness,
      seed: p.seed,
      falloff: p.falloff,
    };

    const includeBases = target === '3mf' || target === 'base-stl' || target === 'all-stl';
    const includeCrests = target === '3mf' || target === 'blocks-stl' || target === 'all-stl';

    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      const { peakNormalized } = sampleTilePeakInfo(cell.col, cell.row, evalOpts, p.terraceCount);
      const tileColor = resolveTopoTileColor(config, cell, peakNormalized);

      const meshOpts: TopoMeshOptions = {
        col: cell.col,
        row: cell.row,
        evalOpts,
        terraceCount: p.terraceCount,
        totalRelief: p.totalRelief,
        edgeProfile: p.edgeProfile,
        chamferAmount: p.chamferAmount,
        baseThickness: p.baseThickness,
        splitMode: p.splitMode,
        splitTerrace: p.splitTerrace,
        hasConnector: p.hasConnector,
        cDepth: p.cDepth,
        cNeck: p.cNeck,
        cWidth: p.cWidth,
        cHeight: p.cHeight,
      };

      if (p.splitMode === 'elevation') {
        if (includeBases) {
          const bg = createTopoTileGeometry(meshOpts, 'base-split');
          bg.translate(pos.x, 0, pos.z);
          parts.push({
            name: `Topo_Base_${cell.id}`,
            geometry: bg,
            hexColor: p.baseColor,
          });
        }
        if (includeCrests) {
          const cg = createTopoTileGeometry(meshOpts, 'crest-split');
          const cAttr = cg.getAttribute('position');
          if (cAttr && cAttr.count > 0) {
            cg.translate(pos.x, 0, pos.z);
            parts.push({
              name: `Topo_Crest_${cell.id}`,
              geometry: cg,
              hexColor: tileColor,
            });
          } else {
            cg.dispose();
          }
        }
      } else {
        const g = createTopoTileGeometry(meshOpts, 'unified');
        g.translate(pos.x, 0, pos.z);
        parts.push({
          name: `Topo_${cell.id}`,
          geometry: g,
          hexColor: tileColor,
        });
      }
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
          ? `norholm_topo_${p.cols}x${p.rows}_${p.terraceCount}steps.3mf`
          : target === 'base-stl'
          ? `norholm_topo_bases_${p.cols}x${p.rows}.stl`
          : target === 'blocks-stl'
          ? `norholm_topo_crests_${p.cols}x${p.rows}.stl`
          : `norholm_topo_assembly_${p.cols}x${p.rows}.stl`,
    };
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getTopoParams(config);
    const totalKeys = Math.max(0, (p.cols - 1) * p.rows + p.cols * (p.rows - 1));
    const stepRise = p.totalRelief / Math.max(1, p.terraceCount - 1);

    const items: TelemetryChip[] = [
      { label: 'Matrix', value: `${p.cols}×${p.rows} (${p.cols * p.rows} Tiles)` },
      { label: 'Tile', value: `${p.tileSize}×${p.tileSize} mm`, accent: 'cyan' },
      {
        label: 'Terrain',
        value: `${p.peakLayout} · ${p.peakCount} Peaks · σ=${p.peakRadius}mm`,
      },
      {
        label: 'Terraces',
        value: `${p.terraceCount} Steps · ${p.totalRelief.toFixed(1)}mm (${stepRise.toFixed(2)}mm/step) · ${p.edgeProfile}`,
      },
      {
        label: 'Joinery',
        value: p.hasConnector ? `4× Slots (|><|) · ${totalKeys} Keys` : 'Smooth (Standard)',
        accent: p.hasConnector ? 'emerald' : 'default',
      },
    ];

    if (p.splitMode === 'elevation') {
      items.push({ label: 'AMS', value: `Base+Crest @ T${p.splitTerrace}`, accent: 'amber' });
    }

    return {
      items,
      dimensionsSummary: `${p.cols}×${p.rows} · ${p.tileSize}mm`,
      heightsSummary: `${p.terraceCount} Steps · ${p.totalRelief.toFixed(1)}mm`,
      presetsSummary: '6 Contour Styles',
      heightsSectionTitle: 'Terrain & Terrace Engine',
      presetsSectionTitle: 'Contour Presets',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: true,
      supportsColorPalette: true,
      customExportLabels:
        p.splitMode === 'elevation'
          ? {
              baseTitle: 'Base Terraces & Slabs (STL)',
              baseSubtitle: `${p.cols * p.rows} lower terrace base solids`,
              blocksTitle: 'Crest Peak Caps Only (STL)',
              blocksSubtitle: `Upper terraces L${p.splitTerrace + 1}..${p.terraceCount} two-tone caps`,
              allTitle: 'Complete Assembly (STL)',
              allSubtitle: p.hasConnector
                ? 'Base slabs + crest caps + bowtie key combined'
                : 'Combined watertight topographic relief STL',
            }
          : {
              baseTitle: 'All Contour Tiles (STL)',
              baseSubtitle: `${p.cols * p.rows} continuous terrain tiles (${p.tileSize}mm)`,
              blocksTitle: 'Upper Contour Relief (STL)',
              blocksSubtitle: 'Unified continuous stepped terrace grid',
              allTitle: 'Complete Assembly (STL)',
              allSubtitle: p.hasConnector
                ? 'All contour tiles + bowtie key combined'
                : 'Combined watertight topographic STL',
            },
    };
  },
};
