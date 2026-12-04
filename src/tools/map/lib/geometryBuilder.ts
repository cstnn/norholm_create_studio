import * as THREE from 'three';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  FRAME_FINISHES,
  type DimensionsConfig,
  type FrameConfig,
  type LayerStyleConfig,
  type MapShape,
  type ModelStats,
  type NormalizedMapData,
  type Point2D,
} from '../types/map';
import { getNameplateFont } from './fonts';
import { bufferPolylineToPolygon, formatCoordinatesLabel, signedArea } from './geo';
import {
  buildRestFootAssembly,
  type SwivelWedgeMetrics,
} from './restFootBuilder';
import {
  clipPolygonToConvex,
  clipPolylineToConvex,
  createConvexClipContext,
  getBoundaryPolygon2D,
  offsetConvexPolygon,
  type ConvexClipContext,
} from './shapes';
import {
  buildTerrainAndContourMeshes,
  createTerrainSampler,
  type TerrainSampler,
} from './terrainGeometry';
import { computeTileGridRects } from './tileSlicer';

function snapLayer(mm: number, enabled: boolean, minMm = 0.2, stepMm = 0.2): number {
  if (!enabled) return mm;
  const step = Math.max(0.08, stepMm);
  return Math.max(minMm, Math.round(mm / step) * step);
}

export interface MapSceneAssembly {
  root: THREE.Group;
  groups: {
    base: THREE.Group;
    contours: THREE.Group;
    water: THREE.Group;
    parks: THREE.Group;
    roads: THREE.Group;
    buildings: THREE.Group;
    frame: THREE.Group;
    backplate: THREE.Group;
    restFoot: THREE.Group;
    nameplate: THREE.Group;
    nameplateBase: THREE.Group;
    nameplateText: THREE.Group;
    emblems: THREE.Group;
    tileGuides: THREE.Group;
  };
  printGroups: {
    frameFaceDown: THREE.Group;
    backplateBossUp: THREE.Group;
    restFootFlat: THREE.Group;
    restFootHubsFlat: THREE.Group;
  };
  materials: {
    base: THREE.MeshStandardMaterial;
    contours: THREE.MeshStandardMaterial;
    buildings: THREE.MeshStandardMaterial;
    water: THREE.MeshStandardMaterial;
    parks: THREE.MeshStandardMaterial;
    roads: THREE.MeshStandardMaterial;
    frame: THREE.MeshStandardMaterial;
    backplate: THREE.MeshStandardMaterial;
    restFoot: THREE.MeshStandardMaterial;
    nameplateText: THREE.MeshStandardMaterial;
  };
  terrainBands: Array<{ name: string; colorHex: string; mesh: THREE.Mesh }>;
  frameCenterZ: number;
  stats: ModelStats;
  dispose: () => void;
}

function ensureCCW(pts: Point2D[]): Point2D[] {
  return signedArea(pts) < 0 ? [...pts].reverse() : pts;
}

function ensureCW(pts: Point2D[]): Point2D[] {
  return signedArea(pts) > 0 ? [...pts].reverse() : pts;
}

function cleanLoopPoints(pts: Point2D[], eps = 1e-4): Point2D[] {
  const out: Point2D[] = [];
  for (const p of pts) {
    if (out.length === 0) {
      out.push(p);
      continue;
    }
    const prev = out[out.length - 1];
    if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) > eps) {
      out.push(p);
    }
  }
  if (out.length > 2) {
    const f = out[0];
    const l = out[out.length - 1];
    if (Math.hypot(f[0] - l[0], f[1] - l[1]) <= eps) {
      out.pop();
    }
  }
  return out;
}

function compressHeightMm(rawMm: number, capMm: number): number {
  const safeCap = Math.max(8, capMm);
  const knee = Math.max(2.4, safeCap * 0.42);
  if (rawMm <= knee) return rawMm;
  const excess = rawMm - knee;
  const headroom = Math.max(1.2, safeCap - knee);
  return knee + headroom * (1 - Math.exp(-excess / (headroom * 1.15)));
}

function perpendicularDistSq(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) {
    const ex = p[0] - a[0];
    const ey = p[1] - a[1];
    return ex * ex + ey * ey;
  }
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq));
  const px = a[0] + t * dx;
  const py = a[1] + t * dy;
  const rx = p[0] - px;
  const ry = p[1] - py;
  return rx * rx + ry * ry;
}

function douglasPeuckerOpen(pts: Point2D[], tolSq: number): Point2D[] {
  if (pts.length <= 2) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, pts.length - 1]];

  while (stack.length > 0) {
    const [start, end] = stack.pop()!;
    if (end - start <= 1) continue;
    let maxDistSq = 0;
    let maxIdx = -1;
    const a = pts[start];
    const b = pts[end];
    for (let i = start + 1; i < end; i++) {
      const dSq = perpendicularDistSq(pts[i], a, b);
      if (dSq > maxDistSq) {
        maxDistSq = dSq;
        maxIdx = i;
      }
    }
    if (maxIdx !== -1 && maxDistSq > tolSq) {
      keep[maxIdx] = 1;
      stack.push([start, maxIdx], [maxIdx, end]);
    }
  }

  const out: Point2D[] = [];
  for (let i = 0; i < pts.length; i++) {
    if (keep[i]) out.push(pts[i]);
  }
  return out;
}

function simplifyClosedPolygon(pts: Point2D[], tolerance: number): Point2D[] {
  if (pts.length <= 4 || tolerance <= 0) return pts;
  let splitIdx = 1;
  let maxD = -1;
  const p0 = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const d = (pts[i][0] - p0[0]) ** 2 + (pts[i][1] - p0[1]) ** 2;
    if (d > maxD) {
      maxD = d;
      splitIdx = i;
    }
  }
  const tolSq = tolerance * tolerance;
  const firstHalf = douglasPeuckerOpen(pts.slice(0, splitIdx + 1), tolSq);
  const secondHalf = douglasPeuckerOpen([...pts.slice(splitIdx), pts[0]], tolSq);
  const combined = [...firstHalf.slice(0, -1), ...secondHalf.slice(0, -1)];
  return combined.length >= 3 ? combined : pts;
}

function subdivideRingMeters(pts: Point2D[], maxSegLenM: number): Point2D[] {
  if (pts.length < 3 || maxSegLenM <= 0) return pts;
  const out: Point2D[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    out.push(a);
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (dist > maxSegLenM) {
      const steps = Math.min(24, Math.ceil(dist / maxSegLenM));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
    }
  }
  return out;
}

function subdividePolylineMeters(pts: Point2D[], maxSegLenM: number): Point2D[] {
  if (pts.length < 2 || maxSegLenM <= 0) return pts;
  const out: Point2D[] = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (dist > maxSegLenM) {
      const steps = Math.min(32, Math.ceil(dist / maxSegLenM));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
    }
    out.push(b);
  }
  return out;
}

interface PolygonShapeOptions {
  simplifyTolMm?: number;
  minOuterAreaMm2?: number;
  minHoleAreaMm2?: number;
}

function createPolygonShape(
  outer: Point2D[],
  scaleMmPerM: number,
  holes?: Point2D[][],
  opts?: PolygonShapeOptions,
): THREE.Shape | null {
  if (outer.length < 3) return null;
  const simplifyTolMm = opts?.simplifyTolMm ?? 0;
  const minOuterAreaMm2 = opts?.minOuterAreaMm2 ?? 0.04;
  const minHoleAreaMm2 = opts?.minHoleAreaMm2 ?? 0.04;
  const dedupeDistMm = simplifyTolMm > 0 ? 0.12 : 0.03;

  let scaled: Point2D[] = [];
  for (const [mx, my] of ensureCCW(outer)) {
    const sx = mx * scaleMmPerM;
    const sy = my * scaleMmPerM;
    if (!Number.isFinite(sx) || !Number.isFinite(sy)) continue;
    const prev = scaled[scaled.length - 1];
    if (!prev || Math.hypot(sx - prev[0], sy - prev[1]) > dedupeDistMm) {
      scaled.push([sx, sy]);
    }
  }
  if (scaled.length > 2) {
    const first = scaled[0];
    const last = scaled[scaled.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < dedupeDistMm) {
      scaled.pop();
    }
  }
  if (simplifyTolMm > 0 && scaled.length > 4) {
    scaled = ensureCCW(simplifyClosedPolygon(scaled, simplifyTolMm));
  }
  if (scaled.length < 3 || Math.abs(signedArea(scaled)) < minOuterAreaMm2) return null;

  const shape = new THREE.Shape();
  shape.moveTo(scaled[0][0], scaled[0][1]);
  for (let i = 1; i < scaled.length; i++) {
    shape.lineTo(scaled[i][0], scaled[i][1]);
  }
  shape.closePath();

  if (holes && holes.length > 0) {
    for (const hole of holes) {
      if (hole.length < 3) continue;
      let holeScaled: Point2D[] = [];
      for (const [mx, my] of ensureCW(hole)) {
        const sx = mx * scaleMmPerM;
        const sy = my * scaleMmPerM;
        if (!Number.isFinite(sx) || !Number.isFinite(sy)) continue;
        const prev = holeScaled[holeScaled.length - 1];
        if (!prev || Math.hypot(sx - prev[0], sy - prev[1]) > dedupeDistMm) {
          holeScaled.push([sx, sy]);
        }
      }
      if (simplifyTolMm > 0 && holeScaled.length > 4) {
        holeScaled = ensureCW(simplifyClosedPolygon(holeScaled, simplifyTolMm));
      }
      if (holeScaled.length < 3 || Math.abs(signedArea(holeScaled)) < minHoleAreaMm2) continue;
      const path = new THREE.Path();
      path.moveTo(holeScaled[0][0], holeScaled[0][1]);
      for (let i = 1; i < holeScaled.length; i++) {
        path.lineTo(holeScaled[i][0], holeScaled[i][1]);
      }
      path.closePath();
      shape.holes.push(path);
    }
  }
  return shape;
}

function safeExtrude(
  shape: THREE.Shape,
  options: THREE.ExtrudeGeometryOptions,
  translateY: number,
): THREE.BufferGeometry | null {
  try {
    const geo = new THREE.ExtrudeGeometry(shape, options);
    const pos = geo.attributes.position;
    if (!pos || pos.count < 3) {
      geo.dispose();
      return null;
    }
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, translateY, 0);
    return geo;
  } catch {
    return null;
  }
}

function mergeSafe(geos: THREE.BufferGeometry[], keepUv = false): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  const normalized: THREE.BufferGeometry[] = [];
  for (const g of geos) {
    const pos = g.attributes.position;
    if (!pos || pos.count < 3) continue;
    const nonIndexed = g.index ? g.toNonIndexed() : g.clone();
    if (!nonIndexed.attributes.normal) {
      nonIndexed.computeVertexNormals();
    }
    if (keepUv && !nonIndexed.attributes.uv) {
      const uvArr = new Float32Array(nonIndexed.attributes.position.count * 2);
      nonIndexed.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    }
    for (const key of Object.keys(nonIndexed.attributes)) {
      if (key !== 'position' && key !== 'normal' && !(keepUv && key === 'uv')) {
        nonIndexed.deleteAttribute(key);
      }
    }
    normalized.push(nonIndexed);
  }
  if (normalized.length === 0) return null;
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  return merged;
}

function createWoodGrainTexture(baseHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const baseColor = new THREE.Color(baseHex);
  const darker = baseColor.clone().multiplyScalar(0.76).getStyle();
  const lighter = baseColor.clone().lerp(new THREE.Color('#ffffff'), 0.14).getStyle();

  for (let y = 0; y < 256; y += 2) {
    const wave = Math.sin(y * 0.14) * 0.5 + 0.5;
    ctx.fillStyle = wave > 0.5 ? darker : lighter;
    ctx.globalAlpha = 0.08 + (y % 7) * 0.015;
    ctx.fillRect(0, y, 256, 1 + (y % 3 === 0 ? 1 : 0));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Builds a watertight closed manifold road ribbon draped directly along the terrain sampler.
 */
function buildDrapedRoadSegmentGeometry(
  ptsMeters: Point2D[],
  halfWidthM: number,
  scaleMmPerM: number,
  sampler: TerrainSampler,
  mapBaseY: number,
  baseThicknessMm: number,
  roadRiseMm: number,
): THREE.BufferGeometry | null {
  if (ptsMeters.length < 2) return null;
  const halfWMm = halfWidthM * scaleMmPerM;
  const embedMm = 0.85;

  const leftTop: Array<[number, number, number]> = [];
  const rightTop: Array<[number, number, number]> = [];
  const leftBot: Array<[number, number, number]> = [];
  const rightBot: Array<[number, number, number]> = [];

  for (let i = 0; i < ptsMeters.length; i++) {
    const p = ptsMeters[i];
    const prev = ptsMeters[Math.max(0, i - 1)];
    const next = ptsMeters[Math.min(ptsMeters.length - 1, i + 1)];
    let dx = next[0] - prev[0];
    let dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    dx /= len;
    dy /= len;

    const pxMm = p[0] * scaleMmPerM;
    const pzMm = -p[1] * scaleMmPerM;
    // Right-hand perpendicular in XZ: (+y_local -> -z)
    const nxMm = -dy * halfWMm;
    const nzMm = -dx * halfWMm;

    const lx = pxMm + nxMm;
    const lz = pzMm + nzMm;
    const rx = pxMm - nxMm;
    const rz = pzMm - nzMm;

    const lSurf = sampler.sampleSurfaceMmAtPhysical(lx, lz);
    const rSurf = sampler.sampleSurfaceMmAtPhysical(rx, rz);

    leftTop.push([lx, mapBaseY + baseThicknessMm + lSurf + roadRiseMm, lz]);
    rightTop.push([rx, mapBaseY + baseThicknessMm + rSurf + roadRiseMm, rz]);
    leftBot.push([lx, mapBaseY + Math.max(0.2, baseThicknessMm + lSurf - embedMm), lz]);
    rightBot.push([rx, mapBaseY + Math.max(0.2, baseThicknessMm + rSurf - embedMm), rz]);
  }

  if (leftTop.length < 2) return null;

  const positions: number[] = [];
  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
  ) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
  ) => {
    pushTri(a, b, c);
    pushTri(a, c, d);
  };

  for (let i = 0; i < leftTop.length - 1; i++) {
    // Top face
    pushQuad(leftTop[i], rightTop[i], rightTop[i + 1], leftTop[i + 1]);
    // Bottom face
    pushQuad(leftBot[i], leftBot[i + 1], rightBot[i + 1], rightBot[i]);
    // Left wall
    pushQuad(leftTop[i], leftTop[i + 1], leftBot[i + 1], leftBot[i]);
    // Right wall
    pushQuad(rightTop[i], rightBot[i], rightBot[i + 1], rightTop[i + 1]);
  }

  // Start & end caps
  pushQuad(leftTop[0], leftBot[0], rightBot[0], rightTop[0]);
  const last = leftTop.length - 1;
  pushQuad(leftTop[last], rightTop[last], rightBot[last], leftBot[last]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function sampleRingTerrainRangeMm(
  outerMeters: Point2D[],
  scaleMmPerM: number,
  sampler: TerrainSampler,
): { minMm: number; maxMm: number; avgMm: number } {
  if (!sampler.hasTerrain || outerMeters.length === 0) {
    return { minMm: 0, maxMm: 0, avgMm: 0 };
  }
  let minMm = Infinity;
  let maxMm = -Infinity;
  let sumMm = 0;
  let cx = 0;
  let cy = 0;
  for (const [mx, my] of outerMeters) {
    cx += mx;
    cy += my;
    const h = sampler.sampleSurfaceMmAtPhysical(mx * scaleMmPerM, -my * scaleMmPerM);
    if (h < minMm) minMm = h;
    if (h > maxMm) maxMm = h;
    sumMm += h;
  }
  const ch = sampler.sampleSurfaceMmAtPhysical(
    (cx / outerMeters.length) * scaleMmPerM,
    -(cy / outerMeters.length) * scaleMmPerM,
  );
  minMm = Math.min(minMm, ch);
  maxMm = Math.max(maxMm, ch);
  const avgMm = (sumMm + ch) / (outerMeters.length + 1);
  return { minMm, maxMm, avgMm };
}

interface PocketSpec {
  width: number;
  zMin: number;
  zMax: number;
  depth: number;
}

interface RearCutoutSpec {
  width: number;
  zMin: number;
  zMax: number;
  topY: number;
}

/**
 * Builds a single continuous, 100% watertight, outward-wound closed loop rim for a rectangular
 * picture frame with exact 45° corner chamfers, inner step lip, optional bottom nameplate pocket,
 * and optional top-rear keyhole clearance cutout (zero T-junctions, zero coincident miter faces).
 */
function createRectangularLoopFrameRimGeometry(
  innerW: number,
  innerH: number,
  sideBorder: number,
  topBorder: number,
  bottomBorder: number,
  bottomY: number,
  topY: number,
  profile: FrameConfig['profile'],
  pocket?: PocketSpec,
  rearCutout?: RearCutoutSpec,
): THREE.BufferGeometry {
  const iw = innerW * 0.5;
  const ih = innerH * 0.5;
  const chamfer = profile === 'thin' ? 0.8 : profile === 'gallery' ? 2.0 : 1.5;
  const stepLip = profile === 'thin' ? 0 : Math.min(sideBorder * 0.3, 3.0);
  const lipY = Math.max(bottomY + 1.5, topY - 1.8);

  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    au = 0, av = 0, bu = 1, bv = 0, cu = 1, cv = 1,
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uvs.push(au, av, bu, bv, cu, cv);
  };

  // Helper: push outward-facing quad for a CCW edge (s0 -> s1) and CCW profile segment (p_k -> p_{k+1})
  // Since the loop is CCW in (x, -z), in world (x, y, z) the outward normal of (s0 -> s1) x (p_k -> p_{k+1})
  // points OUTWARD when wound as (s0_k, s1_{k+1}, s0_{k+1}) and (s0_k, s1_k, s1_{k+1}).
  const pushRingQuad = (
    a0: [number, number, number],
    a1: [number, number, number],
    b0: [number, number, number],
    b1: [number, number, number],
    u0 = 0,
    u1 = 1,
  ) => {
    pushTri(
      a0[0], a0[1], a0[2],
      b1[0], b1[1], b1[2],
      a1[0], a1[1], a1[2],
      u0, a0[1] * 0.05, u1, b1[1] * 0.05, u0, a1[1] * 0.05,
    );
    pushTri(
      a0[0], a0[1], a0[2],
      b0[0], b0[1], b0[2],
      b1[0], b1[1], b1[2],
      u0, a0[1] * 0.05, u1, b0[1] * 0.05, u1, b1[1] * 0.05,
    );
  };

  // Profile generator for a given edge border width B:
  // Returns array of [distFromInner, y] in CCW order in (dist, y) space:
  // 0: inner bottom, 1: outer bottom, 2: outer chamfer bot, 3: outer chamfer top,
  // 4..: optional top pocket / step lip / inner lip
  type ProfPt = [number, number];
  const makeBaseProfile = (B: number): ProfPt[] => {
    const pts: ProfPt[] = [
      [0, bottomY],
      [B, bottomY],
      [B, topY - chamfer],
      [B - chamfer, topY],
    ];
    if (stepLip > 0) {
      pts.push([stepLip, topY], [0, lipY]);
    } else {
      pts.push([0, topY]);
    }
    return pts;
  };

  // Build 3D station vertices [x, y, z] at any point along one of the 4 corners
  const cornerPts = (sx: -1 | 1, sz: -1 | 1): Array<[number, number, number]> => {
    const bx = sideBorder;
    const bz = sz > 0 ? bottomBorder : topBorder;
    const raw: Array<[number, number, number]> = [
      [sx * iw, bottomY, sz * ih],
      [sx * (iw + bx), bottomY, sz * (ih + bz)],
      [sx * (iw + bx), topY - chamfer, sz * (ih + bz)],
      [sx * (iw + bx - chamfer), topY, sz * (ih + bz - chamfer)],
    ];
    if (stepLip > 0) {
      raw.push([sx * (iw + stepLip), topY, sz * (ih + stepLip)]);
      raw.push([sx * iw, lipY, sz * ih]);
    } else {
      raw.push([sx * iw, topY, sz * ih]);
    }
    return raw;
  };

  // Corners in CCW order when viewed in (x, -z) = (x, y_shape):
  // BL (-1, +1) -> BR (+1, +1) -> TR (+1, -1) -> TL (-1, -1)
  const BL = cornerPts(-1, 1);
  const BR = cornerPts(1, 1);
  const TR = cornerPts(1, -1);
  const TL = cornerPts(-1, -1);

  const sweepEqualStations = (s0: Array<[number, number, number]>, s1: Array<[number, number, number]>, u0 = 0, u1 = 1) => {
    const n = s0.length;
    for (let k = 0; k < n; k++) {
      const kNext = (k + 1) % n;
      pushRingQuad(s0[k], s0[kNext], s1[k], s1[kNext], u0, u1);
    }
  };

  // 1. RIGHT edge: BR -> TR (no pocket/cutout)
  sweepEqualStations(BR, TR, 0, 1);

  // 2. LEFT edge: TL -> BL (no pocket/cutout)
  sweepEqualStations(TL, BL, 0, 1);

  // 3. BOTTOM edge: BL -> BR (optional nameplate pocket along x in [-halfP, +halfP])
  if (pocket && pocket.width > 0.5 && pocket.width < innerW - 0.5) {
    const halfP = pocket.width * 0.5;
    const bPts = makeBaseProfile(bottomBorder);
    const pyBot = topY - pocket.depth;
    // Clamp pocket Z strictly inside (stepLip, bottomBorder - chamfer)
    const pzMin = Math.max(stepLip + 0.2, pocket.zMin);
    const pzMax = Math.min(bottomBorder - chamfer - 0.2, pocket.zMax);

    const makeBottomAt = (x: number, dipped: boolean): Array<[number, number, number]> => {
      const out: Array<[number, number, number]> = [
        [x, bPts[0][1], ih + bPts[0][0]],
        [x, bPts[1][1], ih + bPts[1][0]],
        [x, bPts[2][1], ih + bPts[2][0]],
        [x, bPts[3][1], ih + bPts[3][0]],
      ];
      if (dipped) {
        out.push(
          [x, topY, ih + pzMax],
          [x, pyBot, ih + pzMax],
          [x, pyBot, ih + pzMin],
          [x, topY, ih + pzMin],
        );
      } else {
        out.push([x, topY, ih + pzMax], [x, topY, ih + pzMin]);
      }
      for (let k = 4; k < bPts.length; k++) {
        out.push([x, bPts[k][1], ih + bPts[k][0]]);
      }
      return out;
    };

    const stLeftFlat = makeBottomAt(-halfP, false);
    const stLeftDip = makeBottomAt(-halfP, true);
    const stRightDip = makeBottomAt(halfP, true);
    const stRightFlat = makeBottomAt(halfP, false);

    // BL -> stLeftFlat: 1-to-1 for segments 0->1->2->3 and 4..end->0, fan on top face (idx 3 -> 4 of BL vs 3->pzMax->pzMin->4 of stLeftFlat)
    for (let k = 0; k < 3; k++) {
      pushRingQuad(BL[k], BL[k + 1], stLeftFlat[k], stLeftFlat[k + 1]);
    }
    // Fan top face from BL[3], BL[4] to stLeftFlat[3], stLeftFlat[4](pzMax), stLeftFlat[5](pzMin), stLeftFlat[6](stepLip/0) (+Y normal)
    pushTri(
      BL[3][0], BL[3][1], BL[3][2],
      stLeftFlat[3][0], stLeftFlat[3][1], stLeftFlat[3][2],
      stLeftFlat[4][0], stLeftFlat[4][1], stLeftFlat[4][2],
    );
    pushTri(
      BL[3][0], BL[3][1], BL[3][2],
      stLeftFlat[4][0], stLeftFlat[4][1], stLeftFlat[4][2],
      stLeftFlat[5][0], stLeftFlat[5][1], stLeftFlat[5][2],
    );
    pushTri(
      BL[3][0], BL[3][1], BL[3][2],
      stLeftFlat[5][0], stLeftFlat[5][1], stLeftFlat[5][2],
      stLeftFlat[6][0], stLeftFlat[6][1], stLeftFlat[6][2],
    );
    pushTri(
      BL[3][0], BL[3][1], BL[3][2],
      stLeftFlat[6][0], stLeftFlat[6][1], stLeftFlat[6][2],
      BL[4][0], BL[4][1], BL[4][2],
    );
    for (let k = 4; k < BL.length; k++) {
      const blNext = (k + 1) % BL.length;
      const stIdx = k + 2;
      const stNext = k + 1 < BL.length ? stIdx + 1 : 0;
      pushRingQuad(BL[k], BL[blNext], stLeftFlat[stIdx], stLeftFlat[stNext]);
    }

    // Center dipped pocket segment: stLeftDip -> stRightDip
    sweepEqualStations(stLeftDip, stRightDip);

    // Left pocket wall cap at x = -halfP (facing +X into the pocket)
    pushTri(
      -halfP, topY, ih + pzMax,
      -halfP, pyBot, ih + pzMax,
      -halfP, pyBot, ih + pzMin,
    );
    pushTri(
      -halfP, topY, ih + pzMax,
      -halfP, pyBot, ih + pzMin,
      -halfP, topY, ih + pzMin,
    );

    // Right pocket wall cap at x = +halfP (facing -X into the pocket)
    pushTri(
      halfP, topY, ih + pzMax,
      halfP, pyBot, ih + pzMin,
      halfP, pyBot, ih + pzMax,
    );
    pushTri(
      halfP, topY, ih + pzMax,
      halfP, topY, ih + pzMin,
      halfP, pyBot, ih + pzMin,
    );

    // stRightFlat -> BR (mirror fan)
    for (let k = 0; k < 3; k++) {
      pushRingQuad(stRightFlat[k], stRightFlat[k + 1], BR[k], BR[k + 1]);
    }
    pushTri(
      stRightFlat[3][0], stRightFlat[3][1], stRightFlat[3][2],
      BR[3][0], BR[3][1], BR[3][2],
      stRightFlat[4][0], stRightFlat[4][1], stRightFlat[4][2],
    );
    pushTri(
      stRightFlat[4][0], stRightFlat[4][1], stRightFlat[4][2],
      BR[3][0], BR[3][1], BR[3][2],
      stRightFlat[5][0], stRightFlat[5][1], stRightFlat[5][2],
    );
    pushTri(
      stRightFlat[5][0], stRightFlat[5][1], stRightFlat[5][2],
      BR[3][0], BR[3][1], BR[3][2],
      stRightFlat[6][0], stRightFlat[6][1], stRightFlat[6][2],
    );
    pushTri(
      stRightFlat[6][0], stRightFlat[6][1], stRightFlat[6][2],
      BR[3][0], BR[3][1], BR[3][2],
      BR[4][0], BR[4][1], BR[4][2],
    );
    for (let k = 4; k < BR.length; k++) {
      const brNext = (k + 1) % BR.length;
      const stIdx = k + 2;
      const stNext = k + 1 < BR.length ? stIdx + 1 : 0;
      pushRingQuad(stRightFlat[stIdx], stRightFlat[stNext], BR[k], BR[brNext]);
    }
  } else {
    sweepEqualStations(BL, BR);
  }

  // 4. TOP edge: TR -> TL (optional rear cutout along x in [-halfC, +halfC])
  if (rearCutout && rearCutout.topY > bottomY + 0.05 && rearCutout.width > 0.5 && rearCutout.width < innerW - 0.5) {
    const halfC = rearCutout.width * 0.5;
    const tPts = makeBaseProfile(topBorder);
    const czMin = Math.max(0.2, rearCutout.zMin);
    const czMax = Math.min(topBorder - 0.2, rearCutout.zMax);
    const cTopY = Math.min(topY - 0.8, rearCutout.topY);

    const makeTopAt = (x: number, cut: boolean): Array<[number, number, number]> => {
      const out: Array<[number, number, number]> = [[x, bottomY, -(ih + 0)]];
      if (cut) {
        out.push(
          [x, bottomY, -(ih + czMin)],
          [x, cTopY, -(ih + czMin)],
          [x, cTopY, -(ih + czMax)],
          [x, bottomY, -(ih + czMax)],
        );
      } else {
        out.push([x, bottomY, -(ih + czMin)], [x, bottomY, -(ih + czMax)]);
      }
      for (let k = 1; k < tPts.length; k++) {
        out.push([x, tPts[k][1], -(ih + tPts[k][0])]);
      }
      return out;
    };

    const stRightFlat = makeTopAt(halfC, false);
    const stRightCut = makeTopAt(halfC, true);
    const stLeftCut = makeTopAt(-halfC, true);
    const stLeftFlat = makeTopAt(-halfC, false);

    // TR -> stRightFlat (fan bottom face 0->1 of TR to 0->czMin->czMax->3 of stRightFlat, -Y normal)
    pushTri(
      TR[0][0], TR[0][1], TR[0][2],
      stRightFlat[0][0], stRightFlat[0][1], stRightFlat[0][2],
      stRightFlat[1][0], stRightFlat[1][1], stRightFlat[1][2],
    );
    pushTri(
      TR[0][0], TR[0][1], TR[0][2],
      stRightFlat[1][0], stRightFlat[1][1], stRightFlat[1][2],
      stRightFlat[2][0], stRightFlat[2][1], stRightFlat[2][2],
    );
    pushTri(
      TR[0][0], TR[0][1], TR[0][2],
      stRightFlat[2][0], stRightFlat[2][1], stRightFlat[2][2],
      stRightFlat[3][0], stRightFlat[3][1], stRightFlat[3][2],
    );
    pushTri(
      TR[0][0], TR[0][1], TR[0][2],
      stRightFlat[3][0], stRightFlat[3][1], stRightFlat[3][2],
      TR[1][0], TR[1][1], TR[1][2],
    );
    for (let k = 1; k < TR.length; k++) {
      const trNext = (k + 1) % TR.length;
      const stIdx = k + 2;
      const stNext = k + 1 < TR.length ? stIdx + 1 : 0;
      pushRingQuad(TR[k], TR[trNext], stRightFlat[stIdx], stRightFlat[stNext]);
    }

    // Center cutout segment: stRightCut -> stLeftCut
    sweepEqualStations(stRightCut, stLeftCut);

    // Cutout right side cap at x = +halfC (facing -X into the cavity)
    pushTri(
      halfC, bottomY, -(ih + czMin),
      halfC, cTopY, -(ih + czMin),
      halfC, cTopY, -(ih + czMax),
    );
    pushTri(
      halfC, bottomY, -(ih + czMin),
      halfC, cTopY, -(ih + czMax),
      halfC, bottomY, -(ih + czMax),
    );

    // Cutout left side cap at x = -halfC (facing +X into the cavity)
    pushTri(
      -halfC, bottomY, -(ih + czMin),
      -halfC, cTopY, -(ih + czMax),
      -halfC, cTopY, -(ih + czMin),
    );
    pushTri(
      -halfC, bottomY, -(ih + czMin),
      -halfC, bottomY, -(ih + czMax),
      -halfC, cTopY, -(ih + czMax),
    );

    // stLeftFlat -> TL (mirror fan on bottom face, -Y normal)
    pushTri(
      stLeftFlat[0][0], stLeftFlat[0][1], stLeftFlat[0][2],
      TL[1][0], TL[1][1], TL[1][2],
      stLeftFlat[1][0], stLeftFlat[1][1], stLeftFlat[1][2],
    );
    pushTri(
      stLeftFlat[1][0], stLeftFlat[1][1], stLeftFlat[1][2],
      TL[1][0], TL[1][1], TL[1][2],
      stLeftFlat[2][0], stLeftFlat[2][1], stLeftFlat[2][2],
    );
    pushTri(
      stLeftFlat[2][0], stLeftFlat[2][1], stLeftFlat[2][2],
      TL[1][0], TL[1][1], TL[1][2],
      stLeftFlat[3][0], stLeftFlat[3][1], stLeftFlat[3][2],
    );
    pushTri(
      stLeftFlat[0][0], stLeftFlat[0][1], stLeftFlat[0][2],
      TL[0][0], TL[0][1], TL[0][2],
      TL[1][0], TL[1][1], TL[1][2],
    );
    for (let k = 1; k < TL.length; k++) {
      const tlNext = (k + 1) % TL.length;
      const stIdx = k + 2;
      const stNext = k + 1 < TL.length ? stIdx + 1 : 0;
      pushRingQuad(stLeftFlat[stIdx], stLeftFlat[stNext], TL[k], TL[tlNext]);
    }
  } else {
    sweepEqualStations(TR, TL);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a closed, continuous, 100% outward-wound 1-piece swept perimeter rim around ANY convex shape loop
 * (Circle, Rounded Square, Hexagon) with chamfered top and inner step lip matching physical dimensions.
 */
function createClosedLoopFrameRimGeometry(
  innerLoopCCW: Point2D[],
  outerLoopCCW: Point2D[],
  borderWidthMm: number,
  bottomY: number,
  topY: number,
  profile: FrameConfig['profile'],
): THREE.BufferGeometry {
  const n = innerLoopCCW.length;
  const chamferY = profile === 'thin' ? 0.8 : profile === 'gallery' ? 2.0 : 1.5;
  const chamferFrac = Math.min(0.28, chamferY / Math.max(borderWidthMm, 1));
  const stepLipMm = profile === 'thin' ? 0 : Math.min(borderWidthMm * 0.3, 3.0);
  const lipFrac = Math.min(0.45, stepLipMm / Math.max(borderWidthMm, 1));
  const lipY = Math.max(bottomY + 1.5, topY - 1.8);

  // Cross section defined by (frac from inner->outer in [0..1], y) in CCW order
  const prof: Array<[number, number]> = [
    [0, bottomY],
    [1, bottomY],
    [1, topY - chamferY],
    [1 - chamferFrac, topY],
    ...(lipFrac > 0 ? ([[lipFrac, topY], [0, lipY]] as Array<[number, number]>) : ([[0, topY]] as Array<[number, number]>)),
  ];

  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    ax: number, ay: number, az: number, au: number, av: number,
    bx: number, by: number, bz: number, bu: number, bv: number,
    cx: number, cy: number, cz: number, cu: number, cv: number,
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uvs.push(au, av, bu, bv, cu, cv);
  };

  for (let i = 0; i < n; i++) {
    const iNext = (i + 1) % n;
    const in0 = innerLoopCCW[i];
    const out0 = outerLoopCCW[i];
    const in1 = innerLoopCCW[iNext];
    const out1 = outerLoopCCW[iNext];

    const ptAt = (a: Point2D, b: Point2D, t: number): [number, number] => [
      a[0] + (b[0] - a[0]) * t,
      -(a[1] + (b[1] - a[1]) * t), // shape +Y -> -Z world
    ];

    for (let k = 0; k < prof.length; k++) {
      const kNext = (k + 1) % prof.length;
      const [t0, y0] = prof[k];
      const [t1, y1] = prof[kNext];

      const [x00, z00] = ptAt(in0, out0, t0);
      const [x01, z01] = ptAt(in0, out0, t1);
      const [x11, z11] = ptAt(in1, out1, t1);
      const [x10, z10] = ptAt(in1, out1, t0);

      // Outward-facing winding: (p00, p11, p01) and (p00, p10, p11)
      const u0 = i / n;
      const u1 = (i + 1) / n;
      pushTri(x00, y0, z00, u0, y0 * 0.05, x11, y1, z11, u1, y1 * 0.05, x01, y1, z01, u0, y1 * 0.05);
      pushTri(x00, y0, z00, u0, y0 * 0.05, x10, y0, z10, u1, y0 * 0.05, x11, y1, z11, u1, y1 * 0.05);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function makeShapedBackplateWithHole(
  outerBoundaryCCW: Point2D[],
  frameCenterZ: number,
  holePtsShape: Point2D[],
): THREE.Shape {
  const shape = new THREE.Shape();
  // Translate boundary center to (0, -frameCenterZ) in shape space (since zWorld = -yShape)
  const yOffset = -frameCenterZ;
  const ccw = ensureCCW(outerBoundaryCCW);
  shape.moveTo(ccw[0][0], ccw[0][1] + yOffset);
  for (let i = 1; i < ccw.length; i++) {
    shape.lineTo(ccw[i][0], ccw[i][1] + yOffset);
  }
  shape.closePath();

  const cwHole = ensureCW(holePtsShape);
  const path = new THREE.Path();
  path.moveTo(cwHole[0][0], cwHole[0][1]);
  for (let i = 1; i < cwHole.length; i++) {
    path.lineTo(cwHole[i][0], cwHole[i][1]);
  }
  path.closePath();
  shape.holes.push(path);
  return shape;
}

function buildKeyholeBackplateGeometries(
  outerBoundaryCCW: Point2D[],
  frameCenterZ: number,
  backplateMm: number,
  slotTopZWorld: number,
  entryZWorld: number,
  rEntry: number,
  rSlot: number,
  rClear: number,
  clearanceTopY: number,
): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];
  const slotTopY = -slotTopZWorld;
  const entryY = -entryZWorld;

  const keyholePts: Point2D[] = [];
  const topSegs = 12;
  for (let i = 0; i <= topSegs; i++) {
    const a = Math.PI - (i / topSegs) * Math.PI;
    keyholePts.push([Math.cos(a) * rSlot, slotTopY + Math.sin(a) * rSlot]);
  }
  const dy = Math.sqrt(Math.max(0.01, rEntry * rEntry - rSlot * rSlot));
  const thetaRight = Math.atan2(dy, rSlot);
  const thetaLeft = Math.PI - thetaRight;
  const endAngle = thetaLeft - Math.PI * 2;
  const entrySegs = 20;
  for (let i = 0; i <= entrySegs; i++) {
    const a = thetaRight + (i / entrySegs) * (endAngle - thetaRight);
    keyholePts.push([Math.cos(a) * rEntry, entryY + Math.sin(a) * rEntry]);
  }

  const stage1Top = Math.min(1.4, backplateMm * 0.55);
  const stage1Shape = makeShapedBackplateWithHole(outerBoundaryCCW, frameCenterZ, keyholePts);
  const stage1Geo = safeExtrude(
    stage1Shape,
    { depth: stage1Top, bevelEnabled: false, curveSegments: 8 },
    0,
  );
  if (stage1Geo) geos.push(stage1Geo);

  const stage2Bottom = Math.max(0, stage1Top - 0.04);
  const stage2Top = Math.min(backplateMm, clearanceTopY);
  if (stage2Top > stage2Bottom + 0.05) {
    const capsulePts: Point2D[] = [];
    for (let i = 0; i <= topSegs; i++) {
      const a = Math.PI - (i / topSegs) * Math.PI;
      capsulePts.push([Math.cos(a) * rClear, slotTopY + Math.sin(a) * rClear]);
    }
    for (let i = 0; i <= topSegs; i++) {
      const a = -(i / topSegs) * Math.PI;
      capsulePts.push([Math.cos(a) * rClear, entryY + Math.sin(a) * rClear]);
    }
    const stage2Shape = makeShapedBackplateWithHole(outerBoundaryCCW, frameCenterZ, capsulePts);
    const stage2Geo = safeExtrude(
      stage2Shape,
      { depth: stage2Top - stage2Bottom, bevelEnabled: false, curveSegments: 8 },
      stage2Bottom,
    );
    if (stage2Geo) geos.push(stage2Geo);
  }

  if (backplateMm > clearanceTopY + 0.05) {
    const capStart = clearanceTopY - 0.04;
    const capH = backplateMm - capStart;
    const capShape = new THREE.Shape();
    const ccw = ensureCCW(outerBoundaryCCW);
    capShape.moveTo(ccw[0][0], ccw[0][1] - frameCenterZ);
    for (let i = 1; i < ccw.length; i++) {
      capShape.lineTo(ccw[i][0], ccw[i][1] - frameCenterZ);
    }
    capShape.closePath();
    const capGeo = safeExtrude(
      capShape,
      { depth: capH, bevelEnabled: false, curveSegments: 1 },
      capStart,
    );
    if (capGeo) geos.push(capGeo);
  }

  return geos;
}

interface NameplateLayout {
  plateW: number;
  plateH: number;
  pocketW: number;
  pocketH: number;
  pocketDepth: number;
  pocketZMin: number;
  pocketZMax: number;
  pocketCenterZFromInner: number;
  textGeo: THREE.BufferGeometry;
}

function buildNameplateLayout(
  mapShape: MapShape,
  innerW: number,
  cornerRadiusMm: number,
  effectiveBorder: number,
  frameConfig: FrameConfig,
  centerLat: number,
  centerLng: number,
  layerSnapEnabled: boolean,
): { layout: NameplateLayout | null; bottomBorder: number } {
  const np = frameConfig.nameplate;
  const chamfer = frameConfig.profile === 'thin' ? 0.8 : frameConfig.profile === 'gallery' ? 2.0 : 1.5;
  const stepLip = frameConfig.profile === 'thin' ? 0 : Math.min(effectiveBorder * 0.3, 3.0);

  if (!np.enabled) {
    return { layout: null, bottomBorder: effectiveBorder };
  }

  const textStr = (np.text || 'CITY MAP').trim() || 'CITY MAP';
  const font = getNameplateFont(np.font);
  const textHeight = snapLayer(
    Math.max(1.0, Math.min(3.0, np.textHeightMm)),
    layerSnapEnabled,
    1.0,
  );
  const fontSize = Math.max(3.5, Math.min(10.0, np.fontSizeMm));

  const titleGeo = new TextGeometry(textStr, {
    font,
    size: fontSize,
    depth: textHeight,
    curveSegments: 5,
    bevelEnabled: false,
  });
  titleGeo.computeBoundingBox();
  const titleBb = titleGeo.boundingBox!;
  const titleW = Math.max(1, titleBb.max.x - titleBb.min.x);
  const titleH = Math.max(1, titleBb.max.y - titleBb.min.y);
  titleGeo.translate(
    -(titleBb.min.x + titleBb.max.x) * 0.5,
    -(titleBb.min.y + titleBb.max.y) * 0.5,
    -titleBb.min.z,
  );

  let combinedTextGeo: THREE.BufferGeometry = titleGeo;
  let rawW = titleW;
  let rawH = titleH;

  if (np.showCoordinatesSubtitle) {
    const subStr = (np.subtitleText || '').trim() || formatCoordinatesLabel(centerLat, centerLng);
    const subSize = Math.max(2.3, Math.min(5.2, fontSize * 0.52));
    const subGeo = new TextGeometry(subStr, {
      font,
      size: subSize,
      depth: textHeight,
      curveSegments: 4,
      bevelEnabled: false,
    });
    subGeo.computeBoundingBox();
    const subBb = subGeo.boundingBox!;
    const subW = Math.max(1, subBb.max.x - subBb.min.x);
    const subH = Math.max(0.8, subBb.max.y - subBb.min.y);
    const lineGap = Math.max(1.3, fontSize * 0.28);

    const totalH = titleH + lineGap + subH;
    const titleShiftY = totalH * 0.5 - titleH * 0.5;
    const subShiftY = -totalH * 0.5 + subH * 0.5;

    titleGeo.translate(0, titleShiftY, 0);
    subGeo.translate(
      -(subBb.min.x + subBb.max.x) * 0.5,
      -(subBb.min.y + subBb.max.y) * 0.5 + subShiftY,
      -subBb.min.z,
    );

    const merged = mergeSafe([titleGeo, subGeo]);
    titleGeo.dispose();
    subGeo.dispose();
    if (merged) {
      combinedTextGeo = merged;
      rawW = Math.max(titleW, subW);
      rawH = totalH;
    }
  }

  const padX = Math.max(3.5, fontSize * 0.65);
  const padY = np.showCoordinatesSubtitle
    ? Math.max(2.2, fontSize * 0.42)
    : Math.max(2.0, fontSize * 0.38);

  const clampedCornerR = Math.min(cornerRadiusMm + 0.25, innerW * 0.48);
  const maxPlateW = !frameConfig.enabled
    ? Math.max(40, Math.min(220, innerW - 4.0))
    : mapShape === 'hexagon'
      ? Math.max(20, innerW * 0.44)
      : mapShape === 'circle'
        ? Math.max(20, innerW * 0.32)
        : mapShape === 'rounded-square'
          ? Math.max(20, innerW - clampedCornerR * 2 - 2.0)
          : Math.max(24, innerW - 3.0);

  let plateW = rawW + padX * 2;
  let plateH = Math.max(np.showCoordinatesSubtitle ? 9.5 : 6.5, rawH + padY * 2);

  if (plateW > maxPlateW) {
    const fitScale = (maxPlateW - padX * 2) / rawW;
    combinedTextGeo.scale(fitScale, fitScale, 1);
    plateW = maxPlateW;
    plateH = Math.max(np.showCoordinatesSubtitle ? 8.5 : 6.0, rawH * fitScale + padY * 2);
  }

  combinedTextGeo.rotateX(-Math.PI / 2);

  const pocketW = plateW + 1.0;
  const pocketH = plateH + 1.0;
  const pocketDepth = snapLayer(
    Math.max(1.0, Math.min(2.0, np.pocketDepthMm)),
    layerSnapEnabled,
    1.0,
  );

  // For Circle, the outer rim curves inward at x = ±plateW/2 by sagitta, so ensure enough radial border
  const halfPW = plateW * 0.5;
  const rInnerEst = innerW * 0.5;
  const circleSagitta =
    mapShape === 'circle'
      ? Math.max(0, rInnerEst + effectiveBorder - Math.sqrt(Math.max(1, (rInnerEst + effectiveBorder) ** 2 - halfPW * halfPW)))
      : 0;

  const minBottomBorder = pocketH + stepLip + chamfer + circleSagitta + 3.0;
  const bottomBorder = Math.max(effectiveBorder, minBottomBorder);

  const flatCenterZ = stepLip + (bottomBorder - stepLip - chamfer - circleSagitta) * 0.5;
  const pocketZMin = flatCenterZ - pocketH * 0.5;
  const pocketZMax = flatCenterZ + pocketH * 0.5;

  return {
    bottomBorder,
    layout: {
      plateW,
      plateH,
      pocketW,
      pocketH,
      pocketDepth,
      pocketZMin,
      pocketZMax,
      pocketCenterZFromInner: flatCenterZ,
      textGeo: combinedTextGeo,
    },
  };
}

/**
 * Generates an architectural raised 4-point Compass Rose + "N" label strictly centered at (0, 0) in XZ
 * so placement on any border rim is exact.
 */
function buildCompassRoseGeometry(
  sizeMm: number,
  raisedMm: number,
): { geo: THREE.BufferGeometry; widthMm: number; heightMm: number } | null {
  const rMain = sizeMm * 0.42;
  const rInner = rMain * 0.25;
  const rSide = rMain * 0.68;

  // North-pointing 4-arm star in XY (shape +Y maps to -Z North after rotateX(-PI/2))
  const star = new THREE.Shape();
  star.moveTo(0, rMain);
  star.lineTo(rInner, rInner);
  star.lineTo(rSide, 0);
  star.lineTo(rInner, -rInner);
  star.lineTo(0, -rSide);
  star.lineTo(-rInner, -rInner);
  star.lineTo(-rSide, 0);
  star.lineTo(-rInner, rInner);
  star.closePath();

  const starGeo = safeExtrude(
    star,
    { depth: raisedMm, bevelEnabled: false, curveSegments: 1 },
    0,
  );

  const font = getNameplateFont('sans');
  const nSize = Math.max(1.6, sizeMm * 0.24);
  const nGeo = new TextGeometry('N', {
    font,
    size: nSize,
    depth: raisedMm,
    curveSegments: 3,
    bevelEnabled: false,
  });
  nGeo.computeBoundingBox();
  const nBb = nGeo.boundingBox!;
  nGeo.translate(
    -(nBb.min.x + nBb.max.x) * 0.5,
    -(nBb.min.y + nBb.max.y) * 0.5,
    -nBb.min.z,
  );
  nGeo.rotateX(-Math.PI / 2);
  const nHalfH = (nBb.max.y - nBb.min.y) * 0.5;
  nGeo.translate(0, 0, -(rMain + nHalfH + sizeMm * 0.1));

  const merged = mergeSafe([starGeo, nGeo].filter(Boolean) as THREE.BufferGeometry[]);
  starGeo?.dispose();
  nGeo.dispose();
  if (!merged) return null;

  merged.computeBoundingBox();
  const bb = merged.boundingBox!;
  const widthMm = bb.max.x - bb.min.x;
  const heightMm = bb.max.z - bb.min.z;
  // Center XZ bounding box strictly at (0, 0), sitting flush on y = 0
  merged.translate(
    -(bb.min.x + bb.max.x) * 0.5,
    -bb.min.y,
    -(bb.min.z + bb.max.z) * 0.5,
  );

  return { geo: merged, widthMm, heightMm };
}

function buildPictureFrameAndNameplate(
  mapShape: MapShape,
  cornerRadiusMm: number,
  mapW: number,
  mapH: number,
  baseThicknessMm: number,
  maxReliefTopMm: number,
  frameConfig: FrameConfig,
  frameMat: THREE.MeshStandardMaterial,
  nameplateTextMat: THREE.MeshStandardMaterial,
  centerLat: number,
  centerLng: number,
  layerSnapEnabled: boolean,
): {
  frameGroup: THREE.Group;
  nameplateGroup: THREE.Group;
  nameplateBaseGroup: THREE.Group;
  nameplateTextGroup: THREE.Group;
  emblemsGroup: THREE.Group;
  outerW: number;
  outerH: number;
  frameCenterZ: number;
  depthMm: number;
  backplateMm: number;
  plateW?: number;
  plateH?: number;
} {
  const frameGroup = new THREE.Group();
  frameGroup.name = 'picture-frame';

  const nameplateGroup = new THREE.Group();
  nameplateGroup.name = 'nameplate';
  const nameplateBaseGroup = new THREE.Group();
  nameplateBaseGroup.name = 'nameplate-base';
  const nameplateTextGroup = new THREE.Group();
  nameplateTextGroup.name = 'nameplate-text';
  nameplateGroup.add(nameplateBaseGroup, nameplateTextGroup);

  const emblemsGroup = new THREE.Group();
  emblemsGroup.name = 'frame-emblems';

  if (!frameConfig.enabled) {
    if (frameConfig.nameplate.enabled) {
      const { layout: standaloneLayout } = buildNameplateLayout(
        mapShape,
        mapW,
        cornerRadiusMm,
        Math.max(14, frameConfig.borderWidthMm),
        frameConfig,
        centerLat,
        centerLng,
        layerSnapEnabled,
      );
      if (standaloneLayout) {
        const plateH = Math.max(6, standaloneLayout.plateH);
        const plateBaseThick = snapLayer(
          Math.max(2.0, standaloneLayout.pocketDepth + 0.6),
          layerSnapEnabled,
          2.0,
        );
        const standaloneCenterZ = mapH * 0.5 + plateH * 0.5 + 10;

        const plateBaseGeo = new THREE.BoxGeometry(
          standaloneLayout.plateW,
          plateBaseThick,
          plateH,
        );
        plateBaseGeo.translate(0, plateBaseThick * 0.5, standaloneCenterZ);
        const plateBaseMesh = new THREE.Mesh(plateBaseGeo, frameMat);
        plateBaseMesh.castShadow = true;
        plateBaseMesh.receiveShadow = true;
        nameplateBaseGroup.add(plateBaseMesh);

        const textOverlap = 0.2;
        standaloneLayout.textGeo.translate(0, plateBaseThick - textOverlap, standaloneCenterZ);
        const textMesh = new THREE.Mesh(standaloneLayout.textGeo, nameplateTextMat);
        textMesh.castShadow = true;
        textMesh.receiveShadow = true;
        nameplateTextGroup.add(textMesh);

        return {
          frameGroup,
          nameplateGroup,
          nameplateBaseGroup,
          nameplateTextGroup,
          emblemsGroup,
          outerW: mapW,
          outerH: mapH,
          frameCenterZ: 0,
          depthMm: baseThicknessMm + maxReliefTopMm,
          backplateMm: 0,
          plateW: Math.round(standaloneLayout.plateW * 10) / 10,
          plateH: Math.round(plateH * 10) / 10,
        };
      }
    }

    return {
      frameGroup,
      nameplateGroup,
      nameplateBaseGroup,
      nameplateTextGroup,
      emblemsGroup,
      outerW: mapW,
      outerH: mapH,
      frameCenterZ: 0,
      depthMm: baseThicknessMm + maxReliefTopMm,
      backplateMm: 0,
    };
  }

  const slotClearance = 0.25;
  const innerW = mapW + slotClearance * 2;
  const innerH = mapH + slotClearance * 2;

  const effectiveBorder =
    frameConfig.profile === 'thin'
      ? Math.max(6, frameConfig.borderWidthMm * 0.55)
      : frameConfig.profile === 'gallery'
        ? frameConfig.borderWidthMm * 1.25
        : frameConfig.borderWidthMm;

  const backplateMm = snapLayer(
    Math.max(2.0, Math.min(5.0, frameConfig.backplateThicknessMm)),
    layerSnapEnabled,
    2.0,
  );

  const { layout: npLayout, bottomBorder: rectBottomBorder } = buildNameplateLayout(
    mapShape,
    innerW,
    cornerRadiusMm,
    effectiveBorder,
    frameConfig,
    centerLat,
    centerLng,
    layerSnapEnabled,
  );

  const minNeededDepth =
    backplateMm + baseThicknessMm + Math.min(maxReliefTopMm * 0.48, 16);
  const rawDepthMm =
    frameConfig.profile === 'gallery'
      ? Math.max(minNeededDepth, backplateMm + 18)
      : frameConfig.profile === 'thin'
        ? Math.max(backplateMm + baseThicknessMm + 4.5, 11)
        : Math.max(frameConfig.frameDepthMm, minNeededDepth);
  const depthMm = snapLayer(rawDepthMm, layerSnapEnabled, backplateMm + 4.0);

  const topNeeded = frameConfig.keyholeEnabled
    ? 15.0
    : frameConfig.compassRose.enabled || frameConfig.coordinateBadge.enabled
      ? 11.5
      : 0;

  const isRect = mapShape === 'rectangle';
  const uniformShapedBorder = Math.max(effectiveBorder, topNeeded, rectBottomBorder);
  const topBorder = isRect ? Math.max(effectiveBorder, topNeeded) : uniformShapedBorder;
  const bottomBorder = isRect ? rectBottomBorder : uniformShapedBorder;
  const sideBorder = isRect ? effectiveBorder : uniformShapedBorder;

  const innerCornerR = Math.min(cornerRadiusMm + slotClearance, innerW * 0.48, innerH * 0.48);

  // For non-rectangular shapes, compute exact inner & offset outer loops FIRST so backplate & rim match vertex-for-vertex!
  const innerLoopCCW = isRect
    ? []
    : getBoundaryPolygon2D(mapShape, innerW * 0.5, innerH * 0.5, innerCornerR, 64);
  const outerLoopCCW = isRect
    ? []
    : offsetConvexPolygon(innerLoopCCW, sideBorder, 2.0);

  let outerW = innerW + sideBorder * 2;
  let outerH = innerH + topBorder + bottomBorder;
  if (!isRect && outerLoopCCW.length >= 3) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of outerLoopCCW) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    outerW = maxX - minX;
    outerH = maxY - minY;
  }

  const frameCenterZ = (bottomBorder - topBorder) * 0.5;
  const railBottomY = backplateMm - 0.04;

  const outerBoundaryCCW = isRect
    ? getBoundaryPolygon2D('rectangle', outerW * 0.5, outerH * 0.5, 0, 4)
    : outerLoopCCW;

  const backplateGeos: THREE.BufferGeometry[] = [];
  let topRearCutout: RearCutoutSpec | undefined;

  if (frameConfig.keyholeEnabled) {
    const rEntry = 3.5;
    const rSlot = 1.9;
    const rClear = 3.7;
    const clearanceTopY = 3.8;
    const khCenterZWorld = -innerH * 0.5 - topBorder * 0.5;
    const slotTopZWorld = khCenterZWorld - 2.3;
    const entryZWorld = khCenterZWorld + 2.3;

    backplateGeos.push(
      ...buildKeyholeBackplateGeometries(
        outerBoundaryCCW,
        frameCenterZ,
        backplateMm,
        slotTopZWorld,
        entryZWorld,
        rEntry,
        rSlot,
        rClear,
        clearanceTopY,
      ),
    );

    if (clearanceTopY > railBottomY + 0.05 && isRect) {
      topRearCutout = {
        width: rClear * 2,
        zMin: -(entryZWorld + rClear) - innerH * 0.5,
        zMax: -(slotTopZWorld - rClear) - innerH * 0.5,
        topY: clearanceTopY,
      };
    }
  } else {
    const bpShape = new THREE.Shape();
    const ccw = ensureCCW(outerBoundaryCCW);
    bpShape.moveTo(ccw[0][0], ccw[0][1] - frameCenterZ);
    for (let i = 1; i < ccw.length; i++) {
      bpShape.lineTo(ccw[i][0], ccw[i][1] - frameCenterZ);
    }
    bpShape.closePath();
    const bpGeo = safeExtrude(
      bpShape,
      { depth: backplateMm, bevelEnabled: false, curveSegments: 1 },
      0,
    );
    if (bpGeo) backplateGeos.push(bpGeo);
  }

  const frameParts: THREE.BufferGeometry[] = [...backplateGeos];

  if (isRect) {
    const rectRimGeo = createRectangularLoopFrameRimGeometry(
      innerW,
      innerH,
      sideBorder,
      topBorder,
      bottomBorder,
      railBottomY,
      depthMm,
      frameConfig.profile,
      npLayout
        ? {
            width: npLayout.pocketW,
            zMin: npLayout.pocketZMin,
            zMax: npLayout.pocketZMax,
            depth: npLayout.pocketDepth,
          }
        : undefined,
      topRearCutout,
    );
    frameParts.push(rectRimGeo);
  } else {
    const rimGeo = createClosedLoopFrameRimGeometry(
      innerLoopCCW,
      outerLoopCCW,
      sideBorder,
      railBottomY,
      depthMm,
      frameConfig.profile,
    );
    frameParts.push(rimGeo);
  }

  const mergedFrameGeo = mergeSafe(frameParts, true);
  frameParts.forEach((g) => g.dispose());

  if (mergedFrameGeo) {
    const frameSolidMesh = new THREE.Mesh(mergedFrameGeo, frameMat);
    frameSolidMesh.castShadow = true;
    frameSolidMesh.receiveShadow = true;
    frameGroup.add(frameSolidMesh);
  }

  // Nameplate (sits inside indented pocket on Rectangle, or flush plaque strictly inside flat border on Circle/Hex/Rounded)
  if (npLayout) {
    const chamfer = frameConfig.profile === 'thin' ? 0.8 : frameConfig.profile === 'gallery' ? 2.0 : 1.5;
    const stepLip = frameConfig.profile === 'thin' ? 0 : Math.min(sideBorder * 0.3, 3.0);

    let rimCenterZ: number;
    let maxAllowedH: number;
    if (mapShape === 'circle') {
      const rIn = innerW * 0.5;
      const rFlatIn = rIn + stepLip;
      const rFlatOut = rIn + bottomBorder - chamfer;
      const halfPW = npLayout.plateW * 0.5;
      const zOutAtEdge = Math.sqrt(Math.max(rFlatIn * rFlatIn + 4, rFlatOut * rFlatOut - halfPW * halfPW));
      const zMinSafe = rFlatIn + 0.6;
      const zMaxSafe = zOutAtEdge - 0.6;
      rimCenterZ = (zMinSafe + zMaxSafe) * 0.5;
      maxAllowedH = Math.max(4, zMaxSafe - zMinSafe);
    } else if (!isRect) {
      rimCenterZ = innerH * 0.5 + stepLip + (bottomBorder - stepLip - chamfer) * 0.5;
      maxAllowedH = Math.max(4, bottomBorder - stepLip - chamfer - 1.2);
    } else {
      rimCenterZ = innerH * 0.5 + npLayout.pocketCenterZFromInner;
      maxAllowedH = Math.max(4, bottomBorder - stepLip - chamfer - 1.2);
    }

    const plateH = Math.min(npLayout.plateH, maxAllowedH);
    const plateBaseThick = isRect ? npLayout.pocketDepth : snapLayer(1.0, layerSnapEnabled, 0.8);
    const plateBottomY = isRect ? depthMm - npLayout.pocketDepth : depthMm - 0.15;
    const plateTopY = plateBottomY + plateBaseThick;

    // If plateH was tightened to stay strictly inside Circle border, scale text proportionally in Z if needed
    npLayout.textGeo.computeBoundingBox();
    const tBb = npLayout.textGeo.boundingBox!;
    const textZSpan = tBb.max.z - tBb.min.z;
    if (textZSpan > plateH - 1.2 && textZSpan > 0.5) {
      const s = (plateH - 1.2) / textZSpan;
      npLayout.textGeo.scale(s, 1, s);
    }

    const plateBaseGeo = new THREE.BoxGeometry(npLayout.plateW, plateBaseThick, Math.max(4, plateH));
    plateBaseGeo.translate(0, plateBottomY + plateBaseThick * 0.5, rimCenterZ);
    const plateBaseMesh = new THREE.Mesh(plateBaseGeo, frameMat);
    plateBaseMesh.castShadow = true;
    plateBaseMesh.receiveShadow = true;
    nameplateBaseGroup.add(plateBaseMesh);

    const textOverlap = 0.2;
    npLayout.textGeo.translate(0, plateTopY - textOverlap, rimCenterZ);
    const textMesh = new THREE.Mesh(npLayout.textGeo, nameplateTextMat);
    textMesh.castShadow = true;
    textMesh.receiveShadow = true;
    nameplateTextGroup.add(textMesh);
  }

  // Optional Frame-Edge Compass Rose & Coordinate Badge Emboss (strictly aligned inside flat top border)
  if (frameConfig.enabled) {
    const chamfer = frameConfig.profile === 'thin' ? 0.8 : frameConfig.profile === 'gallery' ? 2.0 : 1.5;
    const stepLip = frameConfig.profile === 'thin' ? 0 : Math.min(sideBorder * 0.3, 3.0);
    const topFlatBand = Math.max(3.5, topBorder - stepLip - chamfer);
    const sideFlatBand = Math.max(3.5, sideBorder - stepLip - chamfer);
    const topRimZ = -(innerH * 0.5 + stepLip + topFlatBand * 0.5);
    const emblemDepth = snapLayer(1.0, layerSnapEnabled, 0.8);
    const emblemOverlap = 0.18;

    let compassCenterX = 0;
    let compassWidth = 0;
    const straightRailHalf =
      mapShape === 'hexagon'
        ? Math.max(8, innerW * 0.25 - 0.5)
        : mapShape === 'rounded-square'
          ? Math.max(8, innerW * 0.5 - innerCornerR - 0.5)
          : Math.max(10, innerW * 0.5 - 1.0);

    if (frameConfig.compassRose.enabled) {
      const bandForCompass =
        mapShape === 'rectangle' && frameConfig.compassRose.position === 'top-right'
          ? Math.min(topFlatBand, sideFlatBand)
          : topFlatBand;
      // On circle, diagonal of bounding box is ~1.414x so keep <= 0.56 * band; otherwise <= 0.72 * band
      const sizeFactor = mapShape === 'circle' ? 0.56 : 0.72;
      const compassSize = Math.max(4.0, Math.min(10.0, bandForCompass * sizeFactor));
      const builtCompass = buildCompassRoseGeometry(compassSize, emblemDepth + emblemOverlap);
      if (builtCompass) {
        const { geo: compassGeo, widthMm: cW, heightMm: cH } = builtCompass;
        compassWidth = cW;
        let cx = 0;
        let cz = topRimZ;

        if (frameConfig.compassRose.position === 'top-right') {
          if (mapShape === 'circle') {
            const ang = Math.PI * 0.25;
            const rMid = innerW * 0.5 + stepLip + topFlatBand * 0.5;
            cx = Math.cos(ang) * rMid;
            cz = -Math.sin(ang) * rMid;
          } else if (mapShape === 'hexagon' || mapShape === 'rounded-square') {
            cx = Math.max(0, straightRailHalf - cW * 0.5 - 1.0);
            cz = topRimZ;
          } else {
            // Rectangle top-right corner: centered on intersection of topFlatBand and sideFlatBand
            cx = innerW * 0.5 + stepLip + sideFlatBand * 0.5;
            cz = topRimZ;
            const maxSafeCx = innerW * 0.5 + sideBorder - chamfer - cW * 0.5 - 0.5;
            const minSafeCx = innerW * 0.5 + stepLip + cW * 0.5 + 0.5;
            cx = Math.max(minSafeCx, Math.min(maxSafeCx, cx));
          }
        } else {
          // top-center
          if (mapShape === 'circle') {
            const rMid = innerW * 0.5 + stepLip + topFlatBand * 0.5;
            if (frameConfig.coordinateBadge.enabled) {
              // Keep Coordinate Badge centered at 12 o'clock; place Compass Rose cleanly along upper-left rim arc
              const ang = Math.PI * 0.72;
              cx = Math.cos(ang) * rMid;
              cz = -Math.sin(ang) * rMid;
            } else {
              cx = 0;
              cz = -rMid;
            }
          } else if (frameConfig.coordinateBadge.enabled && straightRailHalf - cW * 0.5 - 3.5 < 28) {
            // On compact top rails (e.g. 100mm or large corner radius), offset compass right so badge + compass both fit inside straight rail
            cx = Math.max(0, straightRailHalf - cW * 0.5 - 1.0);
            cz = topRimZ;
          } else {
            cx = 0;
            cz = topRimZ;
          }
        }

        // Clamp Z strictly inside straight top border flat band
        if (mapShape !== 'circle') {
          const zMinSafe = -(innerH * 0.5 + topBorder - chamfer - cH * 0.5 - 0.4);
          const zMaxSafe = -(innerH * 0.5 + stepLip + cH * 0.5 + 0.4);
          if (zMinSafe <= zMaxSafe) {
            cz = Math.max(zMinSafe, Math.min(zMaxSafe, cz));
          }
        }

        compassCenterX = cx;
        compassGeo.translate(cx, depthMm - emblemOverlap, cz);
        const compassMesh = new THREE.Mesh(compassGeo, nameplateTextMat);
        compassMesh.name = 'compass-rose';
        compassMesh.castShadow = true;
        compassMesh.receiveShadow = true;
        emblemsGroup.add(compassMesh);
      }
    }

    if (frameConfig.coordinateBadge.enabled) {
      const coordStr = formatCoordinatesLabel(centerLat, centerLng);
      const font = getNameplateFont('mono');
      const badgeFontSize = Math.max(1.9, Math.min(3.6, topFlatBand * 0.34));
      const badgeTextGeo = new TextGeometry(coordStr, {
        font,
        size: badgeFontSize,
        depth: emblemDepth + emblemOverlap,
        curveSegments: 3,
        bevelEnabled: false,
      });
      badgeTextGeo.computeBoundingBox();
      const bb = badgeTextGeo.boundingBox!;
      const rawW = Math.max(1, bb.max.x - bb.min.x);
      const rawH = Math.max(0.8, bb.max.y - bb.min.y);
      badgeTextGeo.translate(
        -(bb.min.x + bb.max.x) * 0.5,
        -(bb.min.y + bb.max.y) * 0.5,
        -bb.min.z,
      );
      badgeTextGeo.rotateX(-Math.PI / 2);

      // Compute available horizontal slot [slotLeft, slotRight] so badge never crosses into slanted/curved corners or overlaps compass rose
      let slotLeft = -straightRailHalf;
      let slotRight = straightRailHalf;
      let maxBadgeW =
        mapShape === 'hexagon'
          ? Math.min(innerW * 0.4, straightRailHalf * 2)
          : mapShape === 'circle'
            ? innerW * 0.28
            : mapShape === 'rounded-square'
              ? Math.max(12, straightRailHalf * 2)
              : innerW * 0.55;

      let badgeCz = topRimZ;
      if (mapShape === 'circle') {
        const rIn = innerW * 0.5 + stepLip;
        const rOut = innerW * 0.5 + topBorder - chamfer;
        const maxXFromRadius = Math.sqrt(
          Math.max(9, (rOut - 0.6) ** 2 - (rIn + topFlatBand * 0.5 + rawH * 0.5) ** 2),
        );
        maxBadgeW = Math.min(maxBadgeW, maxXFromRadius * 1.9);
        badgeCz = -(rIn + topFlatBand * 0.5);
      } else if (frameConfig.compassRose.enabled && compassWidth > 0) {
        const compassOnTopRail =
          mapShape === 'hexagon' ||
          mapShape === 'rounded-square' ||
          frameConfig.compassRose.position === 'top-center';
        if (compassOnTopRail) {
          slotRight = Math.min(slotRight, compassCenterX - compassWidth * 0.5 - 2.2);
          maxBadgeW = Math.min(maxBadgeW, Math.max(10, slotRight - slotLeft));
        }
      }

      if (rawW > maxBadgeW && maxBadgeW > 4) {
        const s = maxBadgeW / rawW;
        badgeTextGeo.scale(s, 1, s);
      }
      badgeTextGeo.computeBoundingBox();
      const finalBb = badgeTextGeo.boundingBox!;
      const badgeW = finalBb.max.x - finalBb.min.x;

      let shiftX = 0;
      if (mapShape !== 'circle') {
        const minCenterX = slotLeft + badgeW * 0.5;
        const maxCenterX = slotRight - badgeW * 0.5;
        if (minCenterX <= maxCenterX) {
          shiftX = Math.max(minCenterX, Math.min(maxCenterX, 0));
        } else {
          shiftX = (slotLeft + slotRight) * 0.5;
        }
      }

      badgeTextGeo.translate(shiftX, depthMm - emblemOverlap, badgeCz);

      const badgeMesh = new THREE.Mesh(badgeTextGeo, nameplateTextMat);
      badgeMesh.name = 'coordinate-badge';
      badgeMesh.castShadow = true;
      badgeMesh.receiveShadow = true;
      emblemsGroup.add(badgeMesh);
    }
  }

  return {
    frameGroup,
    nameplateGroup,
    nameplateBaseGroup,
    nameplateTextGroup,
    emblemsGroup,
    outerW,
    outerH,
    frameCenterZ,
    depthMm,
    backplateMm,
    plateW: npLayout ? Math.round(npLayout.plateW * 10) / 10 : undefined,
    plateH: npLayout ? Math.round(npLayout.plateH * 10) / 10 : undefined,
  };
}

export interface SeparateRearFrameDims {
  lipOverlap: number;
  clearance: number;
  bevelSlope: number;
  lipH: number;
  recessLead: number;
  wallOuterWidth: number;
  bottomOuterWidth: number;
  outerChamfer: number;
  floorThicknessMm: number;
  pocketDepthMm: number;
  minTotalHeightMm: number;
  totalHeightMm: number;
  pocketWidthMm: number;
  pocketHeightMm: number;
  innerWindowWidthMm: number;
  innerWindowHeightMm: number;
  outerWidthMm: number;
  outerHeightMm: number;
  frameCenterZ: number;
  frameBottomExtraMm: number;
}

export interface RearFrameNameplatePocket {
  width: number;
  zMin: number;
  zMax: number;
  depth: number;
}

export function computeSeparateRearFrameDims(
  style: 'rear-beveled' | 'rear-shadowbox' | 'rear-gallery' | 'front-tray',
  mapShape: MapShape,
  mapW: number,
  mapH: number,
  frameWidthMm: number,
  clearanceMm: number,
  panelEdgeHeightMm: number,
  backExtraMm: number,
  minBottomOuterWidthMm = 0,
  targetThicknessMm = 0,
): SeparateRearFrameDims {
  const isTray = style === 'front-tray';
  const clearance = Math.max(0.15, Math.min(0.8, clearanceMm));
  const lipOverlap = isTray ? 0 : 2.6;
  const bevelSlope = isTray ? 0 : lipOverlap + clearance;
  const lipH = isTray ? 0 : style === 'rear-shadowbox' ? 1.8 : style === 'rear-gallery' ? 1.6 : 1.4;
  const baseRecessLead = isTray ? 0 : style === 'rear-shadowbox' ? 3.2 : 0;
  const baseOuterWidth =
    style === 'rear-gallery'
      ? Math.max(14, frameWidthMm * 1.6)
      : style === 'rear-shadowbox'
        ? Math.max(8, frameWidthMm)
        : Math.max(6, frameWidthMm);
  const bottomOuterWidth = Math.max(baseOuterWidth, minBottomOuterWidthMm);
  // Rectangle expands bottom bezel asymmetrically; symmetric shapes keep uniform outer border
  const wallOuterWidth = mapShape === 'rectangle' ? baseOuterWidth : bottomOuterWidth;
  const outerChamfer = style === 'rear-shadowbox' ? 1.8 : 1.5;
  const floorThicknessMm = isTray ? Math.max(2.0, Math.min(3.0, backExtraMm || 2.0)) : 0;
  const basePocketDepthMm = isTray
    ? Math.max(panelEdgeHeightMm + 2.6, 4.4)
    : style === 'rear-shadowbox'
      ? Math.max(panelEdgeHeightMm + backExtraMm + 0.8, 5.2)
      : style === 'rear-gallery'
        ? Math.max(panelEdgeHeightMm + backExtraMm + 0.5, 4.8)
        : Math.max(panelEdgeHeightMm + backExtraMm + 0.4, 4.6);
  const minTotalHeightMm = isTray
    ? floorThicknessMm + basePocketDepthMm
    : basePocketDepthMm + bevelSlope + lipH + baseRecessLead;
  const totalHeightMm =
    targetThicknessMm > 0
      ? Math.max(minTotalHeightMm, Math.min(55, targetThicknessMm))
      : minTotalHeightMm;
  const extraHeightMm = totalHeightMm - minTotalHeightMm;
  // Rear-entry keeps the rear pocket snug and extends the vertical front recess wall (0 overhangs).
  // Front-tray keeps the fused floor thickness intact and deepens the front-drop tray walls.
  const pocketDepthMm = isTray ? basePocketDepthMm + extraHeightMm : basePocketDepthMm;
  const recessLead = isTray ? 0 : baseRecessLead + extraHeightMm;
  const frameCenterZ = mapShape === 'rectangle' ? (bottomOuterWidth - wallOuterWidth) * 0.5 : 0;

  return {
    lipOverlap,
    clearance,
    bevelSlope,
    lipH,
    recessLead,
    wallOuterWidth,
    bottomOuterWidth,
    outerChamfer,
    floorThicknessMm,
    pocketDepthMm,
    minTotalHeightMm,
    totalHeightMm,
    pocketWidthMm: mapW + clearance * 2,
    pocketHeightMm: mapH + clearance * 2,
    innerWindowWidthMm: isTray ? mapW + clearance * 2 : mapW - lipOverlap * 2,
    innerWindowHeightMm: isTray ? mapH + clearance * 2 : mapH - lipOverlap * 2,
    outerWidthMm: mapW + 2 * (clearance + wallOuterWidth),
    outerHeightMm: mapH + 2 * clearance + wallOuterWidth + bottomOuterWidth,
    frameCenterZ,
    frameBottomExtraMm: clearance + bottomOuterWidth,
  };
}

/**
 * Watertight Rear-Entry Picture Frame for any convex map shape (Rectangle, Rounded, Circle, Hexagon).
 * Features exact W+2c pocket, 2.6mm front retention lip (W-5.2 window), 45-degree zero-support bevel,
 * 1.5-1.8mm 45-degree outer chamfer, and optional recessed front bezel nameplate inlay pocket.
 * Constructed in assembly Y-up orientation (Y = 0 rear pocket entry, Y = totalHeightMm viewing side).
 */
export function buildSeparateRearFrameGeometry(
  mapShape: MapShape,
  cornerRadiusMm: number,
  mapW: number,
  mapH: number,
  dims: SeparateRearFrameDims,
  nameplatePocket?: RearFrameNameplatePocket,
): THREE.BufferGeometry {
  const segs = mapShape === 'circle' ? 72 : mapShape === 'rounded-square' ? 56 : 4;
  const baseR = Math.min(cornerRadiusMm, mapW * 0.48, mapH * 0.48);
  const baseLoop = ensureCCW(getBoundaryPolygon2D(mapShape, mapW * 0.5, mapH * 0.5, baseR, segs));

  const winLoop = offsetConvexPolygon(baseLoop, -dims.lipOverlap, 2.2);
  const pocketLoop = offsetConvexPolygon(baseLoop, dims.clearance, 2.2);

  let outerLoop: Point2D[];
  let chamferLoop: Point2D[];
  if (mapShape === 'rectangle' && Math.abs(dims.bottomOuterWidth - dims.wallOuterWidth) > 1e-4) {
    const hw = mapW * 0.5;
    const hh = mapH * 0.5;
    const outSide = dims.clearance + dims.wallOuterWidth;
    const outBot = dims.clearance + dims.bottomOuterWidth;
    const chamSide = outSide - dims.outerChamfer;
    const chamBot = outBot - dims.outerChamfer;
    outerLoop = [
      [-hw - outSide, -hh - outBot],
      [hw + outSide, -hh - outBot],
      [hw + outSide, hh + outSide],
      [-hw - outSide, hh + outSide],
    ];
    chamferLoop = [
      [-hw - chamSide, -hh - chamBot],
      [hw + chamSide, -hh - chamBot],
      [hw + chamSide, hh + chamSide],
      [-hw - chamSide, hh + chamSide],
    ];
  } else {
    outerLoop = offsetConvexPolygon(baseLoop, dims.clearance + dims.wallOuterWidth, 2.2);
    chamferLoop = offsetConvexPolygon(
      baseLoop,
      dims.clearance + dims.wallOuterWidth - dims.outerChamfer,
      2.2,
    );
  }

  const n = baseLoop.length;
  const topY = dims.totalHeightMm;
  const lipBotY = dims.pocketDepthMm + dims.bevelSlope;
  const pocketTopY = dims.pocketDepthMm;
  const chamferBotY = topY - dims.outerChamfer;

  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    ax: number, ay: number, az: number, au: number, av: number,
    bx: number, by: number, bz: number, bu: number, bv: number,
    cx: number, cy: number, cz: number, cu: number, cv: number,
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uvs.push(au, av, bu, bv, cu, cv);
  };

  type Vec3 = [number, number, number];
  const sweepEqualStations = (s0: Vec3[], s1: Vec3[], u0: number, u1: number) => {
    const len = s0.length;
    for (let k = 0; k < len; k++) {
      const kNext = (k + 1) % len;
      const p00 = s0[k];
      const p01 = s0[kNext];
      const p10 = s1[k];
      const p11 = s1[kNext];

      pushTri(
        p00[0], p00[1], p00[2], u0, p00[1] * 0.05,
        p11[0], p11[1], p11[2], u1, p11[1] * 0.05,
        p01[0], p01[1], p01[2], u0, p01[1] * 0.05,
      );
      pushTri(
        p00[0], p00[1], p00[2], u0, p00[1] * 0.05,
        p10[0], p10[1], p10[2], u1, p10[1] * 0.05,
        p11[0], p11[1], p11[2], u1, p11[1] * 0.05,
      );
    }
  };

  const pushQuad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, uA: number, uB: number) => {
    pushTri(
      a[0], a[1], a[2], uA, a[1] * 0.05,
      c[0], c[1], c[2], uB, c[1] * 0.05,
      b[0], b[1], b[2], uA, b[1] * 0.05,
    );
    pushTri(
      a[0], a[1], a[2], uA, a[1] * 0.05,
      d[0], d[1], d[2], uB, d[1] * 0.05,
      c[0], c[1], c[2], uB, c[1] * 0.05,
    );
  };

  // Emit 7-pt -> 9-pt transition on left (-X) side of pocket and 9-pt -> 7-pt on right (+X) side,
  // plus 11-pt dipped sweep and vertical pocket end caps.
  const emitPocketCapAndFans = (
    sLeft7: Vec3[],
    sRight7: Vec3[],
    makeStationAtX: (x: number, mode: 'flat9' | 'dip11') => Vec3[],
    halfP: number,
    pzMin: number,
    pzMax: number,
    pyBot: number,
    uStart: number,
    uEnd: number,
    pocketMidSteps = 1,
  ) => {
    const uL = uStart + (uEnd - uStart) * 0.25;
    const uR = uStart + (uEnd - uStart) * 0.75;
    const stLeftFlat = makeStationAtX(-halfP, 'flat9');
    const stLeftDip = makeStationAtX(-halfP, 'dip11');
    const stRightDip = makeStationAtX(halfP, 'dip11');
    const stRightFlat = makeStationAtX(halfP, 'flat9');

    // Left flat fan: sLeft7 (7 pts) -> stLeftFlat (9 pts)
    for (let k = 0; k < 3; k++) {
      pushQuad(sLeft7[k], sLeft7[k + 1], stLeftFlat[k + 1], stLeftFlat[k], uStart, uL);
    }
    pushTri(
      sLeft7[3][0], sLeft7[3][1], sLeft7[3][2], uStart, topY * 0.05,
      stLeftFlat[3][0], stLeftFlat[3][1], stLeftFlat[3][2], uL, topY * 0.05,
      stLeftFlat[4][0], stLeftFlat[4][1], stLeftFlat[4][2], uL, topY * 0.05,
    );
    pushTri(
      sLeft7[3][0], sLeft7[3][1], sLeft7[3][2], uStart, topY * 0.05,
      stLeftFlat[4][0], stLeftFlat[4][1], stLeftFlat[4][2], uL, topY * 0.05,
      stLeftFlat[5][0], stLeftFlat[5][1], stLeftFlat[5][2], uL, topY * 0.05,
    );
    pushTri(
      sLeft7[3][0], sLeft7[3][1], sLeft7[3][2], uStart, topY * 0.05,
      stLeftFlat[5][0], stLeftFlat[5][1], stLeftFlat[5][2], uL, topY * 0.05,
      stLeftFlat[6][0], stLeftFlat[6][1], stLeftFlat[6][2], uL, topY * 0.05,
    );
    pushTri(
      sLeft7[3][0], sLeft7[3][1], sLeft7[3][2], uStart, topY * 0.05,
      stLeftFlat[6][0], stLeftFlat[6][1], stLeftFlat[6][2], uL, topY * 0.05,
      sLeft7[4][0], sLeft7[4][1], sLeft7[4][2], uStart, topY * 0.05,
    );
    for (let k = 4; k < 7; k++) {
      const kNext = (k + 1) % 7;
      const stIdx = k + 2;
      const stNext = k + 1 < 7 ? stIdx + 1 : 0;
      pushQuad(sLeft7[k], sLeft7[kNext], stLeftFlat[stNext], stLeftFlat[stIdx], uStart, uL);
    }

    // Dipped pocket sweep across x in [-halfP .. +halfP]
    if (pocketMidSteps <= 1) {
      sweepEqualStations(stLeftDip, stRightDip, uL, uR);
    } else {
      let prev = stLeftDip;
      let prevU = uL;
      for (let j = 1; j <= pocketMidSteps; j++) {
        const frac = j / pocketMidSteps;
        const curr = j === pocketMidSteps ? stRightDip : makeStationAtX(-halfP + frac * halfP * 2, 'dip11');
        const currU = uL + frac * (uR - uL);
        sweepEqualStations(prev, curr, prevU, currU);
        prev = curr;
        prevU = currU;
      }
    }

    // Left pocket end wall at x = -halfP (facing +X into the pocket)
    pushTri(-halfP, topY, pzMax, uL, topY * 0.05, -halfP, pyBot, pzMax, uL, pyBot * 0.05, -halfP, pyBot, pzMin, uL, pyBot * 0.05);
    pushTri(-halfP, topY, pzMax, uL, topY * 0.05, -halfP, pyBot, pzMin, uL, pyBot * 0.05, -halfP, topY, pzMin, uL, topY * 0.05);

    // Right pocket end wall at x = +halfP (facing -X into the pocket)
    pushTri(halfP, topY, pzMax, uR, topY * 0.05, halfP, pyBot, pzMin, uR, pyBot * 0.05, halfP, pyBot, pzMax, uR, pyBot * 0.05);
    pushTri(halfP, topY, pzMax, uR, topY * 0.05, halfP, topY, pzMin, uR, topY * 0.05, halfP, pyBot, pzMin, uR, pyBot * 0.05);

    // Right flat fan: stRightFlat (9 pts) -> sRight7 (7 pts)
    for (let k = 0; k < 3; k++) {
      pushQuad(stRightFlat[k], stRightFlat[k + 1], sRight7[k + 1], sRight7[k], uR, uEnd);
    }
    pushTri(
      stRightFlat[3][0], stRightFlat[3][1], stRightFlat[3][2], uR, topY * 0.05,
      sRight7[3][0], sRight7[3][1], sRight7[3][2], uEnd, topY * 0.05,
      stRightFlat[4][0], stRightFlat[4][1], stRightFlat[4][2], uR, topY * 0.05,
    );
    pushTri(
      stRightFlat[4][0], stRightFlat[4][1], stRightFlat[4][2], uR, topY * 0.05,
      sRight7[3][0], sRight7[3][1], sRight7[3][2], uEnd, topY * 0.05,
      stRightFlat[5][0], stRightFlat[5][1], stRightFlat[5][2], uR, topY * 0.05,
    );
    pushTri(
      stRightFlat[5][0], stRightFlat[5][1], stRightFlat[5][2], uR, topY * 0.05,
      sRight7[3][0], sRight7[3][1], sRight7[3][2], uEnd, topY * 0.05,
      stRightFlat[6][0], stRightFlat[6][1], stRightFlat[6][2], uR, topY * 0.05,
    );
    pushTri(
      stRightFlat[6][0], stRightFlat[6][1], stRightFlat[6][2], uR, topY * 0.05,
      sRight7[3][0], sRight7[3][1], sRight7[3][2], uEnd, topY * 0.05,
      sRight7[4][0], sRight7[4][1], sRight7[4][2], uEnd, topY * 0.05,
    );
    for (let k = 4; k < 7; k++) {
      const kNext = (k + 1) % 7;
      const stIdx = k + 2;
      const stNext = k + 1 < 7 ? stIdx + 1 : 0;
      pushQuad(stRightFlat[stIdx], stRightFlat[stNext], sRight7[kNext], sRight7[k], uR, uEnd);
    }
  };

  if (mapShape === 'circle' && nameplatePocket && nameplatePocket.width > 0.5 && nameplatePocket.depth > 0.2) {
    const R = mapW * 0.5;
    const rWin = R - dims.lipOverlap;
    const rPocket = R + dims.clearance;
    const rOuter = R + dims.clearance + dims.wallOuterWidth;
    const rChamfer = rOuter - dims.outerChamfer;

    const halfP = Math.min(nameplatePocket.width * 0.5, rWin - 2.0);
    const pyBot = Math.max(pocketTopY + 0.5, topY - nameplatePocket.depth);
    const pzMin = Math.max(rWin + 0.5, nameplatePocket.zMin);
    const maxCornerZ = Math.sqrt(Math.max(1, rChamfer * rChamfer - halfP * halfP)) - 0.5;
    const pzMax = Math.min(maxCornerZ, nameplatePocket.zMax);

    if (halfP > 0.5 && pzMax > pzMin + 0.5 && pyBot < topY - 0.1) {
      const makeArcStation = (t: number): Vec3[] => {
        const ptOnRing = (r: number): [number, number] => {
          const halfTheta = Math.asin(Math.min(0.99, halfP / r));
          const aStart = -Math.PI * 0.5 + halfTheta;
          const aEnd = Math.PI * 1.5 - halfTheta;
          const a = aStart + t * (aEnd - aStart);
          return [Math.cos(a) * r, -Math.sin(a) * r];
        };
        const [xP, zP] = ptOnRing(rPocket);
        const [xO, zO] = ptOnRing(rOuter);
        const [xC, zC] = ptOnRing(rChamfer);
        const [xW, zW] = ptOnRing(rWin);
        return [
          [xP, 0, zP],
          [xO, 0, zO],
          [xO, chamferBotY, zO],
          [xC, topY, zC],
          [xW, topY, zW],
          [xW, lipBotY, zW],
          [xP, pocketTopY, zP],
        ];
      };

      const makeCircleBottomStationAtX = (x: number, mode: 'flat9' | 'dip11'): Vec3[] => {
        const zP = Math.sqrt(Math.max(0.01, rPocket * rPocket - x * x));
        const zO = Math.sqrt(Math.max(0.01, rOuter * rOuter - x * x));
        const zC = Math.sqrt(Math.max(0.01, rChamfer * rChamfer - x * x));
        const zW = Math.sqrt(Math.max(0.01, rWin * rWin - x * x));
        const head: Vec3[] = [
          [x, 0, zP],
          [x, 0, zO],
          [x, chamferBotY, zO],
          [x, topY, zC],
        ];
        const mid: Vec3[] =
          mode === 'dip11'
            ? [
                [x, topY, pzMax],
                [x, pyBot, pzMax],
                [x, pyBot, pzMin],
                [x, topY, pzMin],
              ]
            : [
                [x, topY, pzMax],
                [x, topY, pzMin],
              ];
        const tail: Vec3[] = [
          [x, topY, zW],
          [x, lipBotY, zW],
          [x, pocketTopY, zP],
        ];
        return [...head, ...mid, ...tail];
      };

      const arcSteps = 60;
      const sArcFirst = makeArcStation(1 / arcSteps);
      const sArcLast = makeArcStation((arcSteps - 1) / arcSteps);
      for (let i = 1; i < arcSteps - 1; i++) {
        sweepEqualStations(
          makeArcStation(i / arcSteps),
          makeArcStation((i + 1) / arcSteps),
          i / arcSteps,
          (i + 1) / arcSteps,
        );
      }

      emitPocketCapAndFans(
        sArcLast,
        sArcFirst,
        makeCircleBottomStationAtX,
        halfP,
        pzMin,
        pzMax,
        pyBot,
        (arcSteps - 1) / arcSteps,
        1 + 1 / arcSteps,
        12,
      );

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    }
  }

  // Polygon sweep for Rectangle / Rounded Square / Hexagon (and fallback Circle without pocket)
  const st = (idx: number): Vec3[] => [
    [pocketLoop[idx][0], 0, -pocketLoop[idx][1]],
    [outerLoop[idx][0], 0, -outerLoop[idx][1]],
    [outerLoop[idx][0], chamferBotY, -outerLoop[idx][1]],
    [chamferLoop[idx][0], topY, -chamferLoop[idx][1]],
    [winLoop[idx][0], topY, -winLoop[idx][1]],
    [winLoop[idx][0], lipBotY, -winLoop[idx][1]],
    [pocketLoop[idx][0], pocketTopY, -pocketLoop[idx][1]],
  ];

  let bottomEdgeIdx = -1;
  if (mapShape !== 'circle' && nameplatePocket && nameplatePocket.width > 0.5 && nameplatePocket.depth > 0.2) {
    let minY = Infinity;
    for (let i = 0; i < n; i++) {
      const iNext = (i + 1) % n;
      const p0 = baseLoop[i];
      const p1 = baseLoop[iNext];
      if (Math.abs(p0[1] - p1[1]) < 1e-2 && p0[0] < p1[0] && p0[1] < minY) {
        minY = p0[1];
        bottomEdgeIdx = i;
      }
    }
  }

  for (let i = 0; i < n; i++) {
    const iNext = (i + 1) % n;
    const s0 = st(i);
    const s1 = st(iNext);
    const u0 = i / n;
    const u1 = (i + 1) / n;

    if (i === bottomEdgeIdx && nameplatePocket) {
      const xEdgeMin = Math.max(winLoop[i][0], chamferLoop[i][0]);
      const xEdgeMax = Math.min(winLoop[iNext][0], chamferLoop[iNext][0]);
      const maxHalf = Math.min(-xEdgeMin, xEdgeMax) - 0.5;
      const halfP = Math.min(nameplatePocket.width * 0.5, maxHalf);
      const zWinEdge = -winLoop[i][1];
      const zChamEdge = -chamferLoop[i][1];
      const pyBot = Math.max(pocketTopY + 0.5, topY - nameplatePocket.depth);
      const pzMin = Math.max(zWinEdge + 0.5, nameplatePocket.zMin);
      const pzMax = Math.min(zChamEdge - 0.5, nameplatePocket.zMax);

      if (halfP > 0.5 && pzMax > pzMin + 0.5 && pyBot < topY - 0.1) {
        const zPocketEdge = -pocketLoop[i][1];
        const zOuterEdge = -outerLoop[i][1];
        const makeEdgeStationAtX = (x: number, mode: 'flat9' | 'dip11'): Vec3[] => {
          const head: Vec3[] = [
            [x, 0, zPocketEdge],
            [x, 0, zOuterEdge],
            [x, chamferBotY, zOuterEdge],
            [x, topY, zChamEdge],
          ];
          const mid: Vec3[] =
            mode === 'dip11'
              ? [
                  [x, topY, pzMax],
                  [x, pyBot, pzMax],
                  [x, pyBot, pzMin],
                  [x, topY, pzMin],
                ]
              : [
                  [x, topY, pzMax],
                  [x, topY, pzMin],
                ];
          const tail: Vec3[] = [
            [x, topY, zWinEdge],
            [x, lipBotY, zWinEdge],
            [x, pocketTopY, zPocketEdge],
          ];
          return [...head, ...mid, ...tail];
        };
        emitPocketCapAndFans(s0, s1, makeEdgeStationAtX, halfP, pzMin, pzMax, pyBot, u0, u1, 1);
        continue;
      }
    }

    sweepEqualStations(s0, s1, u0, u1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Watertight 1-Piece Front-Drop-In Tray Frame + Integrated Back Plate for any convex map shape.
 * Printed upright (backplate flat at Y = 0, front bezel up at Y = totalHeightMm) with zero supports.
 * Features solid floor [0 .. floorThicknessMm], open W+2c front cavity [floorThicknessMm .. totalHeightMm],
 * 1.5mm 45-degree outer chamfer, optional front bezel nameplate inlay pocket, and optional underside keyhole.
 */
export function buildFrontTrayFrameGeometry(
  mapShape: MapShape,
  cornerRadiusMm: number,
  mapW: number,
  mapH: number,
  dims: SeparateRearFrameDims,
  keyholeEnabled: boolean,
  nameplatePocket?: RearFrameNameplatePocket,
): THREE.BufferGeometry {
  const segs = mapShape === 'circle' ? 72 : mapShape === 'rounded-square' ? 56 : 4;
  const baseR = Math.min(cornerRadiusMm, mapW * 0.48, mapH * 0.48);
  const baseLoop = ensureCCW(getBoundaryPolygon2D(mapShape, mapW * 0.5, mapH * 0.5, baseR, segs));

  const pocketLoop = offsetConvexPolygon(baseLoop, dims.clearance, 2.2);

  let outerLoop: Point2D[];
  let chamferLoop: Point2D[];
  if (mapShape === 'rectangle' && Math.abs(dims.bottomOuterWidth - dims.wallOuterWidth) > 1e-4) {
    const hw = mapW * 0.5;
    const hh = mapH * 0.5;
    const outSide = dims.clearance + dims.wallOuterWidth;
    const outBot = dims.clearance + dims.bottomOuterWidth;
    const chamSide = outSide - dims.outerChamfer;
    const chamBot = outBot - dims.outerChamfer;
    outerLoop = [
      [-hw - outSide, -hh - outBot],
      [hw + outSide, -hh - outBot],
      [hw + outSide, hh + outSide],
      [-hw - outSide, hh + outSide],
    ];
    chamferLoop = [
      [-hw - chamSide, -hh - chamBot],
      [hw + chamSide, -hh - chamBot],
      [hw + chamSide, hh + chamSide],
      [-hw - chamSide, hh + chamSide],
    ];
  } else {
    outerLoop = offsetConvexPolygon(baseLoop, dims.clearance + dims.wallOuterWidth, 2.2);
    chamferLoop = offsetConvexPolygon(
      baseLoop,
      dims.clearance + dims.wallOuterWidth - dims.outerChamfer,
      2.2,
    );
  }

  const n = baseLoop.length;
  const floorThick = Math.max(2.0, dims.floorThicknessMm);
  const topY = dims.totalHeightMm;
  const chamferBotY = topY - dims.outerChamfer;

  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    ax: number, ay: number, az: number, au: number, av: number,
    bx: number, by: number, bz: number, bu: number, bv: number,
    cx: number, cy: number, cz: number, cu: number, cv: number,
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uvs.push(au, av, bu, bv, cu, cv);
  };

  type Vec3 = [number, number, number];
  const sweepOpenStations = (s0: Vec3[], s1: Vec3[], u0: number, u1: number) => {
    const len = s0.length;
    for (let k = 0; k < len - 1; k++) {
      const p00 = s0[k];
      const p01 = s0[k + 1];
      const p10 = s1[k];
      const p11 = s1[k + 1];

      pushTri(
        p00[0], p00[1], p00[2], u0, p00[1] * 0.05,
        p11[0], p11[1], p11[2], u1, p11[1] * 0.05,
        p01[0], p01[1], p01[2], u0, p01[1] * 0.05,
      );
      pushTri(
        p00[0], p00[1], p00[2], u0, p00[1] * 0.05,
        p10[0], p10[1], p10[2], u1, p10[1] * 0.05,
        p11[0], p11[1], p11[2], u1, p11[1] * 0.05,
      );
    }
  };

  const pushQuad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, uA: number, uB: number) => {
    pushTri(
      a[0], a[1], a[2], uA, a[1] * 0.05,
      c[0], c[1], c[2], uB, c[1] * 0.05,
      b[0], b[1], b[2], uA, b[1] * 0.05,
    );
    pushTri(
      a[0], a[1], a[2], uA, a[1] * 0.05,
      d[0], d[1], d[2], uB, d[1] * 0.05,
      c[0], c[1], c[2], uB, c[1] * 0.05,
    );
  };

  // Track exact boundary vertices for bottom cap (Y = 0) and pocket floor cap (Y = floorThick)
  // so cap edges match wall edges 1-to-1 with zero T-junctions.
  const outerCapPts: Array<[number, number]> = [];
  const pocketCapPts: Array<[number, number]> = [];
  const recordCapPt = (arr: Array<[number, number]>, x: number, z: number) => {
    const prev = arr[arr.length - 1];
    if (!prev || Math.hypot(prev[0] - x, prev[1] - z) > 1e-6) {
      arr.push([x, z]);
    }
  };

  const emitTrayPocketCapAndFans = (
    sLeft5: Vec3[],
    sRight5: Vec3[],
    makeStationAtX: (x: number, mode: 'flat7' | 'dip9') => Vec3[],
    halfP: number,
    pzMin: number,
    pzMax: number,
    pyBot: number,
    uStart: number,
    uEnd: number,
    pocketMidSteps = 1,
  ) => {
    const uL = uStart + (uEnd - uStart) * 0.25;
    const uR = uStart + (uEnd - uStart) * 0.75;
    const stLeftFlat = makeStationAtX(-halfP, 'flat7');
    const stLeftDip = makeStationAtX(-halfP, 'dip9');
    const stRightDip = makeStationAtX(halfP, 'dip9');
    const stRightFlat = makeStationAtX(halfP, 'flat7');

    // Left flat fan: sLeft5 (5 pts: 0..4) -> stLeftFlat (7 pts: 0..6)
    for (let k = 0; k < 2; k++) {
      pushQuad(sLeft5[k], sLeft5[k + 1], stLeftFlat[k + 1], stLeftFlat[k], uStart, uL);
    }
    pushTri(
      sLeft5[2][0], sLeft5[2][1], sLeft5[2][2], uStart, topY * 0.05,
      stLeftFlat[2][0], stLeftFlat[2][1], stLeftFlat[2][2], uL, topY * 0.05,
      stLeftFlat[3][0], stLeftFlat[3][1], stLeftFlat[3][2], uL, topY * 0.05,
    );
    pushTri(
      sLeft5[2][0], sLeft5[2][1], sLeft5[2][2], uStart, topY * 0.05,
      stLeftFlat[3][0], stLeftFlat[3][1], stLeftFlat[3][2], uL, topY * 0.05,
      stLeftFlat[4][0], stLeftFlat[4][1], stLeftFlat[4][2], uL, topY * 0.05,
    );
    pushTri(
      sLeft5[2][0], sLeft5[2][1], sLeft5[2][2], uStart, topY * 0.05,
      stLeftFlat[4][0], stLeftFlat[4][1], stLeftFlat[4][2], uL, topY * 0.05,
      stLeftFlat[5][0], stLeftFlat[5][1], stLeftFlat[5][2], uL, topY * 0.05,
    );
    pushTri(
      sLeft5[2][0], sLeft5[2][1], sLeft5[2][2], uStart, topY * 0.05,
      stLeftFlat[5][0], stLeftFlat[5][1], stLeftFlat[5][2], uL, topY * 0.05,
      sLeft5[3][0], sLeft5[3][1], sLeft5[3][2], uStart, topY * 0.05,
    );
    pushQuad(sLeft5[3], sLeft5[4], stLeftFlat[6], stLeftFlat[5], uStart, uL);

    recordCapPt(outerCapPts, sLeft5[0][0], sLeft5[0][2]);
    recordCapPt(pocketCapPts, sLeft5[4][0], sLeft5[4][2]);
    recordCapPt(outerCapPts, stLeftFlat[0][0], stLeftFlat[0][2]);
    recordCapPt(pocketCapPts, stLeftFlat[6][0], stLeftFlat[6][2]);

    // Dipped pocket sweep across x in [-halfP .. +halfP]
    if (pocketMidSteps <= 1) {
      sweepOpenStations(stLeftDip, stRightDip, uL, uR);
    } else {
      let prev = stLeftDip;
      let prevU = uL;
      for (let j = 1; j <= pocketMidSteps; j++) {
        const frac = j / pocketMidSteps;
        const curr = j === pocketMidSteps ? stRightDip : makeStationAtX(-halfP + frac * halfP * 2, 'dip9');
        const currU = uL + frac * (uR - uL);
        sweepOpenStations(prev, curr, prevU, currU);
        recordCapPt(outerCapPts, curr[0][0], curr[0][2]);
        recordCapPt(pocketCapPts, curr[8][0], curr[8][2]);
        prev = curr;
        prevU = currU;
      }
    }

    // Left pocket end wall at x = -halfP (facing +X into pocket)
    pushTri(-halfP, topY, pzMax, uL, topY * 0.05, -halfP, pyBot, pzMax, uL, pyBot * 0.05, -halfP, pyBot, pzMin, uL, pyBot * 0.05);
    pushTri(-halfP, topY, pzMax, uL, topY * 0.05, -halfP, pyBot, pzMin, uL, pyBot * 0.05, -halfP, topY, pzMin, uL, topY * 0.05);

    // Right pocket end wall at x = +halfP (facing -X into pocket)
    pushTri(halfP, topY, pzMax, uR, topY * 0.05, halfP, pyBot, pzMin, uR, pyBot * 0.05, halfP, pyBot, pzMax, uR, pyBot * 0.05);
    pushTri(halfP, topY, pzMax, uR, topY * 0.05, halfP, topY, pzMin, uR, topY * 0.05, halfP, pyBot, pzMin, uR, pyBot * 0.05);

    // Right flat fan: stRightFlat (7 pts) -> sRight5 (5 pts)
    for (let k = 0; k < 2; k++) {
      pushQuad(stRightFlat[k], stRightFlat[k + 1], sRight5[k + 1], sRight5[k], uR, uEnd);
    }
    pushTri(
      stRightFlat[2][0], stRightFlat[2][1], stRightFlat[2][2], uR, topY * 0.05,
      sRight5[2][0], sRight5[2][1], sRight5[2][2], uEnd, topY * 0.05,
      stRightFlat[3][0], stRightFlat[3][1], stRightFlat[3][2], uR, topY * 0.05,
    );
    pushTri(
      stRightFlat[3][0], stRightFlat[3][1], stRightFlat[3][2], uR, topY * 0.05,
      sRight5[2][0], sRight5[2][1], sRight5[2][2], uEnd, topY * 0.05,
      stRightFlat[4][0], stRightFlat[4][1], stRightFlat[4][2], uR, topY * 0.05,
    );
    pushTri(
      stRightFlat[4][0], stRightFlat[4][1], stRightFlat[4][2], uR, topY * 0.05,
      sRight5[2][0], sRight5[2][1], sRight5[2][2], uEnd, topY * 0.05,
      stRightFlat[5][0], stRightFlat[5][1], stRightFlat[5][2], uR, topY * 0.05,
    );
    pushTri(
      stRightFlat[5][0], stRightFlat[5][1], stRightFlat[5][2], uR, topY * 0.05,
      sRight5[2][0], sRight5[2][1], sRight5[2][2], uEnd, topY * 0.05,
      sRight5[3][0], sRight5[3][1], sRight5[3][2], uEnd, topY * 0.05,
    );
    pushQuad(stRightFlat[5], stRightFlat[6], sRight5[4], sRight5[3], uR, uEnd);

    recordCapPt(outerCapPts, stRightFlat[0][0], stRightFlat[0][2]);
    recordCapPt(pocketCapPts, stRightFlat[6][0], stRightFlat[6][2]);
    recordCapPt(outerCapPts, sRight5[0][0], sRight5[0][2]);
    recordCapPt(pocketCapPts, sRight5[4][0], sRight5[4][2]);
  };

  let handledCirclePocket = false;
  if (mapShape === 'circle' && nameplatePocket && nameplatePocket.width > 0.5 && nameplatePocket.depth > 0.2) {
    const R = mapW * 0.5;
    const rPocket = R + dims.clearance;
    const rOuter = R + dims.clearance + dims.wallOuterWidth;
    const rChamfer = rOuter - dims.outerChamfer;

    const halfP = Math.min(nameplatePocket.width * 0.5, rPocket - 2.0);
    const pyBot = Math.max(floorThick + 0.8, topY - nameplatePocket.depth);
    const pzMin = Math.max(rPocket + 0.5, nameplatePocket.zMin);
    const maxCornerZ = Math.sqrt(Math.max(1, rChamfer * rChamfer - halfP * halfP)) - 0.5;
    const pzMax = Math.min(maxCornerZ, nameplatePocket.zMax);

    if (halfP > 0.5 && pzMax > pzMin + 0.5 && pyBot < topY - 0.1) {
      handledCirclePocket = true;
      const makeArcStation = (t: number): Vec3[] => {
        const ptOnRing = (r: number): [number, number] => {
          const halfTheta = Math.asin(Math.min(0.99, halfP / r));
          const aStart = -Math.PI * 0.5 + halfTheta;
          const aEnd = Math.PI * 1.5 - halfTheta;
          const a = aStart + t * (aEnd - aStart);
          return [Math.cos(a) * r, -Math.sin(a) * r];
        };
        const [xO, zO] = ptOnRing(rOuter);
        const [xC, zC] = ptOnRing(rChamfer);
        const [xP, zP] = ptOnRing(rPocket);
        return [
          [xO, 0, zO],
          [xO, chamferBotY, zO],
          [xC, topY, zC],
          [xP, topY, zP],
          [xP, floorThick, zP],
        ];
      };

      const makeCircleBottomStationAtX = (x: number, mode: 'flat7' | 'dip9'): Vec3[] => {
        const zO = Math.sqrt(Math.max(0.01, rOuter * rOuter - x * x));
        const zC = Math.sqrt(Math.max(0.01, rChamfer * rChamfer - x * x));
        const zP = Math.sqrt(Math.max(0.01, rPocket * rPocket - x * x));
        const head: Vec3[] = [
          [x, 0, zO],
          [x, chamferBotY, zO],
          [x, topY, zC],
        ];
        const mid: Vec3[] =
          mode === 'dip9'
            ? [
                [x, topY, pzMax],
                [x, pyBot, pzMax],
                [x, pyBot, pzMin],
                [x, topY, pzMin],
              ]
            : [
                [x, topY, pzMax],
                [x, topY, pzMin],
              ];
        const tail: Vec3[] = [
          [x, topY, zP],
          [x, floorThick, zP],
        ];
        return [...head, ...mid, ...tail];
      };

      const arcSteps = 60;
      const sArcFirst = makeArcStation(1 / arcSteps);
      const sArcLast = makeArcStation((arcSteps - 1) / arcSteps);
      for (let i = 1; i < arcSteps - 1; i++) {
        const a0 = makeArcStation(i / arcSteps);
        const a1 = makeArcStation((i + 1) / arcSteps);
        sweepOpenStations(a0, a1, i / arcSteps, (i + 1) / arcSteps);
        recordCapPt(outerCapPts, a0[0][0], a0[0][2]);
        recordCapPt(pocketCapPts, a0[4][0], a0[4][2]);
      }

      emitTrayPocketCapAndFans(
        sArcLast,
        sArcFirst,
        makeCircleBottomStationAtX,
        halfP,
        pzMin,
        pzMax,
        pyBot,
        (arcSteps - 1) / arcSteps,
        1 + 1 / arcSteps,
        12,
      );
    }
  }

  if (!handledCirclePocket) {
    const st = (idx: number): Vec3[] => [
      [outerLoop[idx][0], 0, -outerLoop[idx][1]],
      [outerLoop[idx][0], chamferBotY, -outerLoop[idx][1]],
      [chamferLoop[idx][0], topY, -chamferLoop[idx][1]],
      [pocketLoop[idx][0], topY, -pocketLoop[idx][1]],
      [pocketLoop[idx][0], floorThick, -pocketLoop[idx][1]],
    ];

    let bottomEdgeIdx = -1;
    if (mapShape !== 'circle' && nameplatePocket && nameplatePocket.width > 0.5 && nameplatePocket.depth > 0.2) {
      let minY = Infinity;
      for (let i = 0; i < n; i++) {
        const iNext = (i + 1) % n;
        const p0 = baseLoop[i];
        const p1 = baseLoop[iNext];
        if (Math.abs(p0[1] - p1[1]) < 1e-2 && p0[0] < p1[0] && p0[1] < minY) {
          minY = p0[1];
          bottomEdgeIdx = i;
        }
      }
    }

    for (let i = 0; i < n; i++) {
      const iNext = (i + 1) % n;
      const s0 = st(i);
      const s1 = st(iNext);
      const u0 = i / n;
      const u1 = (i + 1) / n;

      if (i === bottomEdgeIdx && nameplatePocket) {
        const xEdgeMin = Math.max(pocketLoop[i][0], chamferLoop[i][0]);
        const xEdgeMax = Math.min(pocketLoop[iNext][0], chamferLoop[iNext][0]);
        const maxHalf = Math.min(-xEdgeMin, xEdgeMax) - 0.5;
        const halfP = Math.min(nameplatePocket.width * 0.5, maxHalf);
        const zPocketEdge = -pocketLoop[i][1];
        const zChamEdge = -chamferLoop[i][1];
        const pyBot = Math.max(floorThick + 0.8, topY - nameplatePocket.depth);
        const pzMin = Math.max(zPocketEdge + 0.5, nameplatePocket.zMin);
        const pzMax = Math.min(zChamEdge - 0.5, nameplatePocket.zMax);

        if (halfP > 0.5 && pzMax > pzMin + 0.5 && pyBot < topY - 0.1) {
          const zOuterEdge = -outerLoop[i][1];
          const makeEdgeStationAtX = (x: number, mode: 'flat7' | 'dip9'): Vec3[] => {
            const head: Vec3[] = [
              [x, 0, zOuterEdge],
              [x, chamferBotY, zOuterEdge],
              [x, topY, zChamEdge],
            ];
            const mid: Vec3[] =
              mode === 'dip9'
                ? [
                    [x, topY, pzMax],
                    [x, pyBot, pzMax],
                    [x, pyBot, pzMin],
                    [x, topY, pzMin],
                  ]
                : [
                    [x, topY, pzMax],
                    [x, topY, pzMin],
                  ];
            const tail: Vec3[] = [
              [x, topY, zPocketEdge],
              [x, floorThick, zPocketEdge],
            ];
            return [...head, ...mid, ...tail];
          };
          emitTrayPocketCapAndFans(s0, s1, makeEdgeStationAtX, halfP, pzMin, pzMax, pyBot, u0, u1, 1);
          continue;
        }
      }

      sweepOpenStations(s0, s1, u0, u1);
      recordCapPt(outerCapPts, s0[0][0], s0[0][2]);
      recordCapPt(pocketCapPts, s0[4][0], s0[4][2]);
    }
  }

  // Deduplicate wrap point if last matches first
  if (outerCapPts.length > 2) {
    const f = outerCapPts[0];
    const l = outerCapPts[outerCapPts.length - 1];
    if (Math.hypot(f[0] - l[0], f[1] - l[1]) <= 1e-6) outerCapPts.pop();
  }
  if (pocketCapPts.length > 2) {
    const f = pocketCapPts[0];
    const l = pocketCapPts[pocketCapPts.length - 1];
    if (Math.hypot(f[0] - l[0], f[1] - l[1]) <= 1e-6) pocketCapPts.pop();
  }

  // Pocket floor cap at Y = floorThick (+Y normal UP inside the tray cavity)
  for (let i = 0; i < pocketCapPts.length; i++) {
    const [x0, z0] = pocketCapPts[i];
    const [x1, z1] = pocketCapPts[(i + 1) % pocketCapPts.length];
    pushTri(0, floorThick, 0, 0.5, 0.5, x0, floorThick, z0, 0, 0, x1, floorThick, z1, 1, 0);
  }

  // Bottom bed cap at Y = 0 (-Y normal DOWN), with optional recessed underside hanging keyhole
  if (!keyholeEnabled) {
    for (let i = 0; i < outerCapPts.length; i++) {
      const [x0, z0] = outerCapPts[i];
      const [x1, z1] = outerCapPts[(i + 1) % outerCapPts.length];
      pushTri(0, 0, 0, 0.5, 0.5, x1, 0, z1, 1, 0, x0, 0, z0, 0, 0);
    }
  } else {
    const khCenterZWorld = -(mapH * 0.5 - 16);
    const slotTopZWorld = khCenterZWorld - 2.4;
    const entryZWorld = khCenterZWorld + 2.4;
    const slotTopY = -slotTopZWorld;
    const entryY = -entryZWorld;
    const rEntry = 3.5;
    const rSlot = 1.9;
    const rClear = 3.7;
    const topSegs = 12;
    const entrySegs = 20;

    const keyholeCCW: Point2D[] = [];
    for (let i = 0; i <= topSegs; i++) {
      const a = Math.PI - (i / topSegs) * Math.PI;
      keyholeCCW.push([Math.cos(a) * rSlot, slotTopY + Math.sin(a) * rSlot]);
    }
    const dy = Math.sqrt(Math.max(0.01, rEntry * rEntry - rSlot * rSlot));
    const thetaRight = Math.atan2(dy, rSlot);
    const thetaLeft = Math.PI - thetaRight;
    const endAngle = thetaLeft - Math.PI * 2;
    for (let i = 0; i <= entrySegs; i++) {
      const a = thetaRight + (i / entrySegs) * (endAngle - thetaRight);
      keyholeCCW.push([Math.cos(a) * rEntry, entryY + Math.sin(a) * rEntry]);
    }
    const khLoopCCW = ensureCCW(cleanLoopPoints(keyholeCCW, 1e-4));

    const capsuleCCW: Point2D[] = [];
    for (let i = 0; i <= topSegs; i++) {
      const a = Math.PI - (i / topSegs) * Math.PI;
      capsuleCCW.push([Math.cos(a) * rClear, slotTopY + Math.sin(a) * rClear]);
    }
    for (let i = 0; i <= topSegs; i++) {
      const a = -(i / topSegs) * Math.PI;
      capsuleCCW.push([Math.cos(a) * rClear, entryY + Math.sin(a) * rClear]);
    }
    const capLoopCCW = ensureCCW(cleanLoopPoints(capsuleCCW, 1e-4));

    const outer2D = ensureCCW(outerCapPts.map(([x, z]): Point2D => [x, -z]));
    const stage1Top = Math.min(1.1, floorThick * 0.5);
    const clearanceTopY = Math.min(floorThick - 0.6, 1.8);

    const emitFlatDownTriangulated = (
      contourCCW: Point2D[],
      holesCW: Point2D[][],
      yLevel: number,
    ) => {
      const cVec = contourCCW.map(([x, y]) => new THREE.Vector2(x, y));
      const hVecs = holesCW.map((h) => h.map(([x, y]) => new THREE.Vector2(x, y)));
      const allPts = [contourCCW, ...holesCW].flat();
      const faces = THREE.ShapeUtils.triangulateShape(cVec, hVecs);
      for (const [ia, ib, ic] of faces) {
        const a = allPts[ia];
        const b = allPts[ib];
        const c = allPts[ic];
        // Contour is CCW -> (a, c, b) faces -Y DOWN
        pushTri(a[0], yLevel, -a[1], 0, 0, c[0], yLevel, -c[1], 1, 0, b[0], yLevel, -b[1], 0, 1);
      }
    };

    const emitInnerHoleWall = (loopCCW: Point2D[], yLow: number, yHigh: number) => {
      const m = loopCCW.length;
      for (let i = 0; i < m; i++) {
        const p0 = loopCCW[i];
        const p1 = loopCCW[(i + 1) % m];
        const z0 = -p0[1];
        const z1 = -p1[1];
        pushTri(p0[0], yLow, z0, 0, 0, p0[0], yHigh, z0, 0, 1, p1[0], yHigh, z1, 1, 1);
        pushTri(p0[0], yLow, z0, 0, 0, p1[0], yHigh, z1, 1, 1, p1[0], yLow, z1, 1, 0);
      }
    };

    const khHoleCW = ensureCW(khLoopCCW);
    const capHoleCW = ensureCW(capLoopCCW);

    // Bed floor Y=0 with keyhole slot entry hole
    emitFlatDownTriangulated(outer2D, [khHoleCW], 0);
    // Stage 1 keyhole vertical wall [0 .. stage1Top]
    emitInnerHoleWall(khLoopCCW, 0, stage1Top);
    // Horizontal overhang shelf at stage1Top between narrow keyhole & wide screw-head capsule
    emitFlatDownTriangulated(capLoopCCW, [khHoleCW], stage1Top);
    // Stage 2 capsule vertical wall [stage1Top .. clearanceTopY]
    emitInnerHoleWall(capLoopCCW, stage1Top, clearanceTopY);
    // Keyhole cavity roof at clearanceTopY (below pocket floor!)
    emitFlatDownTriangulated(capLoopCCW, [], clearanceTopY);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the exact W x H Separate Back Plate (flush inside the W+2c rear frame pocket),
 * with optional top hanging keyhole slot. Y in [0, backExtraMm].
 */
function buildSeparateBackPlateGeometry(
  mapShape: MapShape,
  cornerRadiusMm: number,
  mapW: number,
  mapH: number,
  backExtraMm: number,
  keyholeEnabled: boolean,
): THREE.BufferGeometry | null {
  const segs = mapShape === 'circle' ? 72 : mapShape === 'rounded-square' ? 56 : 4;
  const clampedR = Math.min(cornerRadiusMm, mapW * 0.48, mapH * 0.48);
  const boundaryCCW = ensureCCW(
    getBoundaryPolygon2D(mapShape, mapW * 0.5, mapH * 0.5, clampedR, segs),
  );

  if (!keyholeEnabled) {
    const s = new THREE.Shape();
    s.moveTo(boundaryCCW[0][0], boundaryCCW[0][1]);
    for (let i = 1; i < boundaryCCW.length; i++) {
      s.lineTo(boundaryCCW[i][0], boundaryCCW[i][1]);
    }
    s.closePath();
    return safeExtrude(s, { depth: backExtraMm, bevelEnabled: false, curveSegments: 1 }, 0);
  }

  // Hanging keyhole centered near upper center (-Z is top in preview -> +Y in shape)
  const khCenterZWorld = -(mapH * 0.5 - 16);
  const slotTopZWorld = khCenterZWorld - 2.4;
  const entryZWorld = khCenterZWorld + 2.4;
  const geos = buildKeyholeBackplateGeometries(
    boundaryCCW,
    0,
    backExtraMm,
    slotTopZWorld,
    entryZWorld,
    3.5,
    1.9,
    3.7,
    Math.min(backExtraMm - 0.6, 1.8),
  );
  const merged = mergeSafe(geos);
  geos.forEach((g) => g.dispose());
  return merged;
}

export function buildMapAssembly(
  data: NormalizedMapData,
  dims: DimensionsConfig,
  layers: LayerStyleConfig,
  frame: FrameConfig,
  maxAnisotropy = 4,
): MapSceneAssembly {
  const root = new THREE.Group();
  root.name = 'cartoform-model';

  const physicalW = dims.widthMm;
  const physicalH =
    dims.mapShape === 'circle' || dims.mapShape === 'hexagon'
      ? dims.widthMm
      : dims.heightMm;
  const scaleMmPerM = physicalW / (data.halfWidthMeters * 2);

  const overSize350 = Math.max(physicalW, physicalH) > 350;
  const isSplit = dims.tileSplitCols > 1 || dims.tileSplitRows > 1;
  const activeStyle = overSize350 ? 'none' : frame.style;
  const isRearFrame =
    activeStyle === 'rear-beveled' ||
    activeStyle === 'rear-shadowbox' ||
    activeStyle === 'rear-gallery';
  const isFrontTray = activeStyle === 'front-tray';
  const isPhysicalFrame = isRearFrame || isFrontTray;
  const isBaseBorder = activeStyle === 'base-border';

  const effectiveFrame: FrameConfig = {
    ...frame,
    style: activeStyle,
    enabled: isPhysicalFrame || isBaseBorder,
    restFoot: overSize350
      ? { ...frame.restFoot, style: 'none' }
      : isFrontTray && frame.restFoot.mount !== 'adhesive-hub'
        ? { ...frame.restFoot, mount: 'adhesive-hub' }
        : frame.restFoot,
  };

  // Enforce clean inset crop margin for Rear-Entry 2.6mm retention lip or Band 0 Base Border
  const baseCropMm = Math.max(0, Math.min(5, dims.cropBufferMm));
  const cropMm = isBaseBorder
    ? Math.max(baseCropMm, Math.max(3, effectiveFrame.borderWidthMm))
    : isRearFrame
      ? Math.max(baseCropMm, 2.8)
      : baseCropMm;
  const clipHalfWM = Math.max(4, physicalW * 0.5 - cropMm) / scaleMmPerM;
  const clipHalfHM = Math.max(4, physicalH * 0.5 - cropMm) / scaleMmPerM;
  const cornerRadiusMeters = Math.max(0, dims.cornerRadiusMm - cropMm) / scaleMmPerM;

  const boundaryCtxMeters: ConvexClipContext = createConvexClipContext(
    dims.mapShape,
    clipHalfWM,
    clipHalfHM,
    cornerRadiusMeters,
    48,
  );
  const boundaryCtxShapeMm: ConvexClipContext = createConvexClipContext(
    dims.mapShape,
    physicalW * 0.5,
    physicalH * 0.5,
    dims.cornerRadiusMm,
    56,
  );

  const clipPolyWithHoles = (
    outer: Point2D[],
    holes?: Point2D[][],
  ): { outer: Point2D[]; holes?: Point2D[][] } | null => {
    const clippedOuter = clipPolygonToConvex(outer, boundaryCtxMeters, 1.2);
    if (clippedOuter.length < 3) return null;
    const clippedHoles = holes
      ?.map((h) => clipPolygonToConvex(h, boundaryCtxMeters, 1.2))
      .filter((h) => h.length >= 3);
    return {
      outer: clippedOuter,
      holes: clippedHoles && clippedHoles.length > 0 ? clippedHoles : undefined,
    };
  };

  // Calibrated PBR Materials
  const texturesToDispose: THREE.Texture[] = [];
  const extraMaterialsToDispose: THREE.Material[] = [];

  const baseMat = new THREE.MeshStandardMaterial({
    color: layers.baseColor,
    roughness: 0.78,
    metalness: 0.02,
  });

  const contoursMat = new THREE.MeshStandardMaterial({
    color: layers.contourColor,
    roughness: 0.68,
    metalness: 0.04,
  });

  const buildingsMat = new THREE.MeshStandardMaterial({
    color: layers.buildingColor,
    roughness: 0.72,
    metalness: 0.02,
  });

  const waterMat = new THREE.MeshStandardMaterial({
    color: layers.waterColored ? layers.waterColor : layers.baseColor,
    roughness: layers.waterColored ? 0.24 : 0.74,
    metalness: layers.waterColored ? 0.08 : 0.02,
  });

  const parksMat = new THREE.MeshStandardMaterial({
    color: layers.parksColored ? layers.parksColor : layers.baseColor,
    roughness: layers.parksColored ? 0.82 : 0.75,
    metalness: 0.01,
  });

  const roadsMat = new THREE.MeshStandardMaterial({
    color: layers.roadsColored ? layers.roadColor : layers.baseColor,
    roughness: 0.8,
    metalness: 0.02,
  });

  const finishSpec = FRAME_FINISHES[frame.finish];
  const frameColorHex = frame.frameColorHex || finishSpec.hex;
  const frameMat = new THREE.MeshStandardMaterial({
    color: frameColorHex,
    roughness: finishSpec.roughness,
    metalness: finishSpec.metalness,
  });

  const backplateMat = new THREE.MeshStandardMaterial({
    color: frame.backPlateColorHex || '#1c1d20',
    roughness: 0.68,
    metalness: 0.04,
  });

  const restFootMat = new THREE.MeshStandardMaterial({
    color: frame.restFoot.colorHex || '#1c1d20',
    roughness: 0.56,
    metalness: 0.06,
  });

  const nameplateTextMat = new THREE.MeshStandardMaterial({
    color: frame.nameplate.textColor,
    roughness: 0.48,
    metalness: 0.08,
  });

  const layerStep = dims.layerHeightMm || 0.2;
  const layerSnap = dims.layerSnapEnabled;
  const rawPanelThick =
    dims.baseLayers > 0
      ? dims.baseLayers * layerStep
      : dims.baseThicknessMm;
  const baseThicknessMm = Math.max(0.8, Number(rawPanelThick.toFixed(2)));
  const backExtraMm =
    (isRearFrame && effectiveFrame.backPlateEnabled) || isFrontTray
      ? Math.max(2.0, Math.min(3.0, Number(effectiveFrame.backplateThicknessMm.toFixed(2))))
      : 0;
  // Separate Back Plate (or 1-Piece Tray floor) sits in [0 .. backExtraMm]; Map Panel sits on top [backExtraMm .. backExtraMm + baseThicknessMm]
  const mapBaseY = backExtraMm;

  // 1. Terrain Sampler & Baseplate / Elevation Bands / Contour Rings
  const rawSampler = createTerrainSampler(data.elevationGrid, scaleMmPerM, dims);
  const edgeFlatMarginMm = isBaseBorder
    ? Math.max(3, effectiveFrame.borderWidthMm)
    : isRearFrame
      ? 2.8
      : 0;
  const sampler =
    rawSampler.hasTerrain && edgeFlatMarginMm > 0
      ? {
          ...rawSampler,
          sampleRawMmAtPhysical: (xMm: number, zMm: number) => {
            const dxEdge = physicalW * 0.5 - Math.abs(xMm);
            const dzEdge = physicalH * 0.5 - Math.abs(zMm);
            const edgeDist = Math.min(dxEdge, dzEdge);
            if (edgeDist <= edgeFlatMarginMm) return 0;
            const ramp = Math.min(1, (edgeDist - edgeFlatMarginMm) / 3.0);
            return rawSampler.sampleRawMmAtPhysical(xMm, zMm) * ramp;
          },
          sampleSurfaceMmAtPhysical: (xMm: number, zMm: number) => {
            const dxEdge = physicalW * 0.5 - Math.abs(xMm);
            const dzEdge = physicalH * 0.5 - Math.abs(zMm);
            const edgeDist = Math.min(dxEdge, dzEdge);
            if (edgeDist <= edgeFlatMarginMm) return 0;
            const ramp = Math.min(1, (edgeDist - edgeFlatMarginMm) / 3.0);
            return rawSampler.sampleSurfaceMmAtPhysical(xMm, zMm) * ramp;
          },
        }
      : rawSampler;

  const { bandMeshes, contourGeos, elevationBandCount } = buildTerrainAndContourMeshes(
    boundaryCtxShapeMm,
    physicalW,
    physicalH,
    mapBaseY,
    baseThicknessMm,
    sampler,
    dims,
    layers,
  );

  const baseGroup = new THREE.Group();
  baseGroup.name = 'baseplate';
  const terrainBands: Array<{ name: string; colorHex: string; mesh: THREE.Mesh }> = [];

  bandMeshes.forEach((bm, idx) => {
    const useSharedBaseMat = idx === 0 && (!sampler.hasTerrain || !layers.elevationBandsEnabled);
    let mat = baseMat;
    if (!useSharedBaseMat) {
      mat = new THREE.MeshStandardMaterial({
        color: bm.colorHex,
        roughness: 0.78,
        metalness: 0.02,
      });
      extraMaterialsToDispose.push(mat);
    }
    const mesh = new THREE.Mesh(bm.geometry, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    baseGroup.add(mesh);
    terrainBands.push({ name: bm.name, colorHex: bm.colorHex, mesh });
  });

  const contoursGroup = new THREE.Group();
  contoursGroup.name = 'contour-rings';
  const mergedContours = mergeSafe(contourGeos);
  contourGeos.forEach((g) => g.dispose());
  if (mergedContours) {
    const cMesh = new THREE.Mesh(mergedContours, contoursMat);
    cMesh.castShadow = true;
    cMesh.receiveShadow = true;
    contoursGroup.add(cMesh);
  }
  contoursGroup.visible = layers.contourRingsEnabled && sampler.hasTerrain;

  const simplify = dims.simplifyForPrint;
  const featureShapeOpts: PolygonShapeOptions | undefined = simplify
    ? { simplifyTolMm: 0.2, minOuterAreaMm2: 0.9, minHoleAreaMm2: 1.8 }
    : undefined;
  const buildingShapeOpts: PolygonShapeOptions | undefined = simplify
    ? { simplifyTolMm: 0.18, minOuterAreaMm2: 0.65, minHoleAreaMm2: 1.8 }
    : undefined;
  let culledMicroFeatures = 0;

  // 2. Water Layer
  const waterGroup = new THREE.Group();
  waterGroup.name = 'water-layer';
  const waterGeos: THREE.BufferGeometry[] = [];
  const waterEmbed = layerSnap ? layerStep : 0.3;
  const waterRise = layerSnap ? layerStep * 3 : 0.48;

  for (const w of data.water) {
    const clipped = clipPolyWithHoles(w.outer, w.holes);
    if (!clipped) continue;
    const shape = createPolygonShape(clipped.outer, scaleMmPerM, clipped.holes, featureShapeOpts);
    if (!shape) {
      culledMicroFeatures++;
      continue;
    }
    const range = sampleRingTerrainRangeMm(clipped.outer, scaleMmPerM, sampler);
    const bottomY = sampler.hasTerrain
      ? mapBaseY + Math.max(0.25, baseThicknessMm + range.minMm - 0.6)
      : mapBaseY + Math.max(0.4, baseThicknessMm - waterEmbed);
    const topY = mapBaseY + baseThicknessMm + range.minMm + waterRise;
    const geo = safeExtrude(
      shape,
      { depth: Math.max(0.4, topY - bottomY), bevelEnabled: false, curveSegments: simplify ? 2 : 4 },
      bottomY,
    );
    if (geo) waterGeos.push(geo);
  }
  const mergedWater = mergeSafe(waterGeos);
  waterGeos.forEach((g) => g.dispose());
  if (mergedWater) {
    const waterMesh = new THREE.Mesh(mergedWater, waterMat);
    waterMesh.castShadow = false;
    waterMesh.receiveShadow = true;
    waterGroup.add(waterMesh);
  }
  waterGroup.visible = layers.waterVisible;

  // 3. Parks Layer
  const parksGroup = new THREE.Group();
  parksGroup.name = 'parks-layer';
  const parkGeos: THREE.BufferGeometry[] = [];
  const parkEmbed = layerSnap ? layerStep : 0.25;
  const parkRise = layerSnap ? layerStep * 2 : 0.3;

  for (const p of data.parks) {
    const clipped = clipPolyWithHoles(p.outer, p.holes);
    if (!clipped) continue;
    const outerForExtrude = sampler.hasTerrain
      ? subdivideRingMeters(clipped.outer, 6 / Math.max(scaleMmPerM, 1e-6))
      : clipped.outer;
    const shape = createPolygonShape(outerForExtrude, scaleMmPerM, clipped.holes, featureShapeOpts);
    if (!shape) {
      culledMicroFeatures++;
      continue;
    }
    const range = sampleRingTerrainRangeMm(clipped.outer, scaleMmPerM, sampler);
    const bottomY = sampler.hasTerrain
      ? mapBaseY + Math.max(0.25, baseThicknessMm + range.minMm - 0.7)
      : mapBaseY + Math.max(0.4, baseThicknessMm - parkEmbed);
    const topY =
      mapBaseY +
      baseThicknessMm +
      (sampler.hasTerrain ? range.avgMm * 0.7 + range.maxMm * 0.3 : 0) +
      parkRise;
    const geo = safeExtrude(
      shape,
      { depth: Math.max(0.4, topY - bottomY), bevelEnabled: false, curveSegments: simplify ? 2 : 4 },
      bottomY,
    );
    if (geo) parkGeos.push(geo);
  }
  const mergedParks = mergeSafe(parkGeos);
  parkGeos.forEach((g) => g.dispose());
  if (mergedParks) {
    const parksMesh = new THREE.Mesh(mergedParks, parksMat);
    parksMesh.castShadow = true;
    parksMesh.receiveShadow = true;
    parksGroup.add(parksMesh);
  }
  parksGroup.visible = layers.parksVisible;

  // 4. Roads Layer
  const roadsGroup = new THREE.Group();
  roadsGroup.name = 'roads-layer';
  let clampedRoadCount = 0;
  if (layers.roadsStyle !== 'off') {
    const roadGeos: THREE.BufferGeometry[] = [];
    const roadEmbed = 0.2;
    const roadRise = layerSnap
      ? layers.roadsStyle === 'raised'
        ? Math.max(0.6, layerStep * 4)
        : Math.max(0.4, layerStep * 3)
      : layers.roadsStyle === 'raised'
        ? 0.72
        : 0.52;
    const minPrintableRoadMm = 0.45;
    const minHalfWidthM = minPrintableRoadMm / 2 / Math.max(scaleMmPerM, 1e-6);
    const roadTolMeters = simplify ? 0.18 / Math.max(scaleMmPerM, 1e-6) : 0;

    for (const r of data.roads) {
      const physicalWidthMm = r.widthMeters * scaleMmPerM;
      const isBelowNozzle = dims.enforceMinRoadWidth && physicalWidthMm < minPrintableRoadMm;
      if (isBelowNozzle) clampedRoadCount++;
      const halfWidthM = isBelowNozzle ? minHalfWidthM : r.widthMeters * 0.5;
      const clippedRuns = clipPolylineToConvex(r.points, boundaryCtxMeters);

      for (const run of clippedRuns) {
        const simplifiedPts =
          roadTolMeters > 0 && run.length > 2
            ? douglasPeuckerOpen(run, roadTolMeters * roadTolMeters)
            : run;

        if (sampler.hasTerrain) {
          const densePts = subdividePolylineMeters(
            simplifiedPts,
            4.5 / Math.max(scaleMmPerM, 1e-6),
          );
          const draped = buildDrapedRoadSegmentGeometry(
            densePts,
            halfWidthM,
            scaleMmPerM,
            sampler,
            mapBaseY,
            baseThicknessMm,
            roadRise,
          );
          if (draped) roadGeos.push(draped);
        } else {
          const poly = bufferPolylineToPolygon(simplifiedPts, halfWidthM);
          const clipped = clipPolygonToConvex(poly, boundaryCtxMeters, 0.2);
          if (clipped.length < 3) continue;
          const shape = createPolygonShape(
            clipped,
            scaleMmPerM,
            undefined,
            simplify ? { simplifyTolMm: 0.14, minOuterAreaMm2: 0.45 } : undefined,
          );
          if (!shape) {
            culledMicroFeatures++;
            continue;
          }
          const roadBottomY = mapBaseY + Math.max(0.4, baseThicknessMm - roadEmbed);
          const geo = safeExtrude(
            shape,
            { depth: roadEmbed + roadRise, bevelEnabled: false, curveSegments: 2 },
            roadBottomY,
          );
          if (geo) roadGeos.push(geo);
        }
      }
    }
    const mergedRoads = mergeSafe(roadGeos);
    roadGeos.forEach((g) => g.dispose());
    if (mergedRoads) {
      const roadsMesh = new THREE.Mesh(mergedRoads, roadsMat);
      roadsMesh.castShadow = layers.roadsStyle === 'raised';
      roadsMesh.receiveShadow = true;
      roadsGroup.add(roadsMesh);
    }
  }
  roadsGroup.visible = layers.roadsStyle !== 'off';

  // 5. Buildings Layer
  const buildingsGroup = new THREE.Group();
  buildingsGroup.name = 'buildings-layer';
  const buildingGeos: THREE.BufferGeometry[] = [];
  let maxBuildingTopMm = 4;

  for (const b of data.buildings) {
    const clipped = clipPolyWithHoles(b.outer, b.holes);
    if (!clipped) continue;
    const shape = createPolygonShape(clipped.outer, scaleMmPerM, clipped.holes, buildingShapeOpts);
    if (!shape) {
      culledMicroFeatures++;
      continue;
    }

    const terrainRange = sampleRingTerrainRangeMm(clipped.outer, scaleMmPerM, sampler);
    const rawMinMm = simplify ? 0 : b.minHeightMeters * scaleMmPerM * dims.heightScale;
    const minMm = rawMinMm > 0.1 ? snapLayer(rawMinMm, layerSnap, 0.2, layerStep) : 0;
    const scaledTopMm = Math.max(1.2, b.heightMeters * scaleMmPerM * dims.heightScale);
    const compressedTopMm = dims.capTallBuildings
      ? compressHeightMm(scaledTopMm, dims.maxBuildingHeightMm)
      : scaledTopMm;
    const topMm = Math.max(1.2, snapLayer(compressedTopMm, layerSnap, 1.2, layerStep));

    const groundBaseMm = sampler.hasTerrain ? terrainRange.minMm : 0;
    const groundRoofMm = sampler.hasTerrain ? terrainRange.maxMm : 0;
    const buildingTopRelativeMm = groundRoofMm + topMm;
    maxBuildingTopMm = Math.max(maxBuildingTopMm, buildingTopRelativeMm);

    const overlap = minMm === 0 ? (sampler.hasTerrain ? 0.65 : 0.2) : 0;
    const bottomY = mapBaseY + Math.max(0.25, baseThicknessMm + groundBaseMm + minMm - overlap);
    const topY = mapBaseY + baseThicknessMm + groundRoofMm + topMm;
    const extrudeDepth = Math.max(0.8, topY - bottomY);

    const geo = safeExtrude(
      shape,
      { depth: extrudeDepth, bevelEnabled: false, curveSegments: simplify ? 1 : 2 },
      bottomY,
    );
    if (geo) buildingGeos.push(geo);
  }
  const mergedBuildings = mergeSafe(buildingGeos);
  buildingGeos.forEach((g) => g.dispose());
  if (mergedBuildings) {
    const buildingsMesh = new THREE.Mesh(mergedBuildings, buildingsMat);
    buildingsMesh.castShadow = true;
    buildingsMesh.receiveShadow = true;
    buildingsGroup.add(buildingsMesh);
  }
  buildingsGroup.visible = layers.buildingsVisible;

  const maxReliefTopMm = Math.max(sampler.peakTerrainMm, maxBuildingTopMm);

  // 6. Rear-Entry Separate Frame + Back Plate + Kickstand + Independent Nameplate + Emblems
  const frameGroup = new THREE.Group();
  frameGroup.name = 'picture-frame';

  const backplateGroup = new THREE.Group();
  backplateGroup.name = 'backplate';

  const frameFaceDownGroup = new THREE.Group();
  frameFaceDownGroup.name = 'frame-face-down';

  const backplateBossUpGroup = new THREE.Group();
  backplateBossUpGroup.name = 'backplate-boss-up';

  const nameplateGroup = new THREE.Group();
  nameplateGroup.name = 'nameplate';
  const nameplateBaseGroup = new THREE.Group();
  nameplateBaseGroup.name = 'nameplate-base';
  const nameplateTextGroup = new THREE.Group();
  nameplateTextGroup.name = 'nameplate-text';
  nameplateGroup.add(nameplateBaseGroup, nameplateTextGroup);

  const emblemsGroup = new THREE.Group();
  emblemsGroup.name = 'frame-emblems';

  let rearDims: SeparateRearFrameDims | null = null;
  let outerW = physicalW;
  let outerH = physicalH;
  let frameCenterZ = 0;

  let inlaidLayout: NameplateLayout | null = null;
  let npPlateW: number | undefined;
  let npPlateH: number | undefined;

  if (isPhysicalFrame) {
    let minBottomOuterW = 0;
    if (frame.nameplate.enabled) {
      const { layout } = buildNameplateLayout(
        dims.mapShape,
        physicalW,
        dims.cornerRadiusMm,
        effectiveFrame.borderWidthMm,
        { ...effectiveFrame, enabled: true },
        data.centerLat,
        data.centerLng,
        layerSnap,
      );
      inlaidLayout = layout;
      if (inlaidLayout) {
        const clearanceClamped = Math.max(0.15, Math.min(0.8, effectiveFrame.frameClearanceMm));
        const outerChamferEst = activeStyle === 'rear-shadowbox' ? 1.8 : 1.5;
        const winDeltaEst = isFrontTray ? clearanceClamped : -2.6;
        const marginTotal = 2.6; // 1.3mm solid rim on inner & outer sides of pocket
        if (dims.mapShape === 'circle') {
          const rWin = physicalW * 0.5 + winDeltaEst;
          const neededRChamfer = Math.hypot(
            rWin + inlaidLayout.pocketH + marginTotal,
            inlaidLayout.pocketW * 0.5,
          );
          minBottomOuterW = Math.max(
            0,
            neededRChamfer + outerChamferEst - physicalW * 0.5 - clearanceClamped,
          );
        } else {
          minBottomOuterW = Math.max(
            0,
            inlaidLayout.pocketH + marginTotal + winDeltaEst - clearanceClamped + outerChamferEst,
          );
        }
      }
    }

    rearDims = computeSeparateRearFrameDims(
      activeStyle as 'rear-beveled' | 'rear-shadowbox' | 'rear-gallery' | 'front-tray',
      dims.mapShape,
      physicalW,
      physicalH,
      effectiveFrame.borderWidthMm,
      effectiveFrame.frameClearanceMm,
      baseThicknessMm,
      backExtraMm,
      minBottomOuterW,
      effectiveFrame.frameThicknessMm,
    );
    outerW = rearDims.outerWidthMm;
    outerH = rearDims.outerHeightMm;
    frameCenterZ = rearDims.frameCenterZ;

    let framePocketArg: RearFrameNameplatePocket | undefined;
    let pocketCenterZ = 0;
    let clampedPocketDepth = 0;

    if (inlaidLayout) {
      const zWinMax = isFrontTray
        ? physicalH * 0.5 + rearDims.clearance
        : physicalH * 0.5 - rearDims.lipOverlap;
      let zChamferMin: number;
      if (dims.mapShape === 'circle') {
        const rChamfer =
          physicalW * 0.5 + rearDims.clearance + rearDims.bottomOuterWidth - rearDims.outerChamfer;
        zChamferMin = Math.sqrt(
          Math.max(1, rChamfer * rChamfer - (inlaidLayout.pocketW * 0.5) ** 2),
        );
      } else {
        zChamferMin =
          physicalH * 0.5 +
          rearDims.clearance +
          rearDims.bottomOuterWidth -
          rearDims.outerChamfer;
      }
      pocketCenterZ = (zWinMax + zChamferMin) * 0.5;
      const pzMin = pocketCenterZ - inlaidLayout.pocketH * 0.5;
      const pzMax = pocketCenterZ + inlaidLayout.pocketH * 0.5;
      const maxSafeDepth = isFrontTray
        ? Math.max(0.8, rearDims.totalHeightMm - rearDims.floorThicknessMm - 1.2)
        : Math.max(0.8, rearDims.totalHeightMm - rearDims.pocketDepthMm - 1.0);
      clampedPocketDepth = Math.min(inlaidLayout.pocketDepth, maxSafeDepth);

      framePocketArg = {
        width: inlaidLayout.pocketW,
        zMin: pzMin,
        zMax: pzMax,
        depth: clampedPocketDepth,
      };
    }

    const physicalFrameGeo = isFrontTray
      ? buildFrontTrayFrameGeometry(
          dims.mapShape,
          dims.cornerRadiusMm,
          physicalW,
          physicalH,
          rearDims,
          effectiveFrame.keyholeEnabled,
          framePocketArg,
        )
      : buildSeparateRearFrameGeometry(
          dims.mapShape,
          dims.cornerRadiusMm,
          physicalW,
          physicalH,
          rearDims,
          framePocketArg,
        );
    const frameMesh = new THREE.Mesh(physicalFrameGeo, frameMat);
    frameMesh.castShadow = true;
    frameMesh.receiveShadow = true;
    frameGroup.add(frameMesh);

    // Print copy on build bed Z_print = 0:
    // - Rear-entry frame flips viewing-face-down for zero-support 45° bevel
    // - 1-Piece Tray frame prints backplate-down upright (no flip!) with zero supports
    const printFrameGeo = physicalFrameGeo.clone();
    if (!isFrontTray) {
      printFrameGeo.rotateX(Math.PI);
      printFrameGeo.translate(0, rearDims.totalHeightMm, 0);
    }
    frameFaceDownGroup.add(new THREE.Mesh(printFrameGeo, frameMat));

    // Seat Nameplate flush inside the frame bezel inlay pocket (still exported on its own build plate)
    if (inlaidLayout && framePocketArg && clampedPocketDepth > 0) {
      const plateBaseThick = snapLayer(clampedPocketDepth, layerSnap, 0.8, layerStep);
      const plateTopY = rearDims.totalHeightMm;
      const plateBotY = plateTopY - Math.min(plateBaseThick, clampedPocketDepth);
      const actualThick = plateTopY - plateBotY;

      const plateBaseGeo = new THREE.BoxGeometry(
        inlaidLayout.plateW,
        actualThick,
        inlaidLayout.plateH,
      );
      plateBaseGeo.translate(0, plateBotY + actualThick * 0.5, pocketCenterZ);
      const plateBaseMesh = new THREE.Mesh(plateBaseGeo, frameMat);
      plateBaseMesh.castShadow = true;
      plateBaseMesh.receiveShadow = true;
      nameplateBaseGroup.add(plateBaseMesh);

      const textOverlap = 0.2;
      inlaidLayout.textGeo.translate(0, plateTopY - textOverlap, pocketCenterZ);
      const textMesh = new THREE.Mesh(inlaidLayout.textGeo, nameplateTextMat);
      textMesh.castShadow = true;
      textMesh.receiveShadow = true;
      nameplateTextGroup.add(textMesh);

      npPlateW = Math.round(inlaidLayout.plateW * 10) / 10;
      npPlateH = Math.round(inlaidLayout.plateH * 10) / 10;
    }

    // Optional front emblems (Compass Rose & Coordinate Badge) strictly inside front bezel band
    if (effectiveFrame.compassRose.enabled || effectiveFrame.coordinateBadge.enabled) {
      const bezelInH = isFrontTray
        ? physicalH * 0.5 + rearDims.clearance
        : physicalH * 0.5 - rearDims.lipOverlap;
      const bezelOutH =
        physicalH * 0.5 + rearDims.clearance + rearDims.wallOuterWidth - rearDims.outerChamfer;
      const bezelInW = isFrontTray
        ? physicalW * 0.5 + rearDims.clearance
        : physicalW * 0.5 - rearDims.lipOverlap;
      const bezelOutW =
        physicalW * 0.5 + rearDims.clearance + rearDims.wallOuterWidth - rearDims.outerChamfer;
      const topFlatBand = Math.max(4.0, bezelOutH - bezelInH);
      const topRimZ = -((bezelInH + bezelOutH) * 0.5);
      const sideRimX = (bezelInW + bezelOutW) * 0.5;
      const emblemDepth = 0.6;
      const emblemTopY = rearDims.totalHeightMm + 0.04;
      const emblemBotY = emblemTopY - emblemDepth;
      const innerCornerR = Math.min(dims.cornerRadiusMm, physicalW * 0.48, physicalH * 0.48);
      const straightRailHalf =
        dims.mapShape === 'hexagon'
          ? Math.max(8, physicalW * 0.25 - 0.5)
          : dims.mapShape === 'rounded-square'
            ? Math.max(8, physicalW * 0.5 - innerCornerR - 0.5)
            : Math.max(10, physicalW * 0.5 - 1.0);

      let compassCenterX = 0;
      let compassWidth = 0;

      if (effectiveFrame.compassRose.enabled) {
        const compassSize = Math.max(3.8, Math.min(9.0, topFlatBand * 0.66));
        const built = buildCompassRoseGeometry(compassSize, emblemDepth);
        if (built) {
          compassWidth = built.widthMm;
          let cx = 0;
          let cz = topRimZ;
          if (effectiveFrame.compassRose.position === 'top-right') {
            if (dims.mapShape === 'circle') {
              const ang = Math.PI * 0.25;
              const rMid = (bezelInH + bezelOutH) * 0.5;
              cx = Math.cos(ang) * rMid;
              cz = -Math.sin(ang) * rMid;
            } else if (dims.mapShape === 'rectangle') {
              cx = sideRimX;
            } else {
              cx = Math.max(0, straightRailHalf - built.widthMm * 0.5 - 1.0);
            }
          } else if (dims.mapShape === 'circle') {
            const rMid = (bezelInH + bezelOutH) * 0.5;
            cx = effectiveFrame.coordinateBadge.enabled ? Math.cos(Math.PI * 0.72) * rMid : 0;
            cz = effectiveFrame.coordinateBadge.enabled ? -Math.sin(Math.PI * 0.72) * rMid : -rMid;
          }
          compassCenterX = cx;
          built.geo.translate(cx, emblemBotY, cz);
          const m = new THREE.Mesh(built.geo, nameplateTextMat);
          m.castShadow = true;
          m.receiveShadow = true;
          emblemsGroup.add(m);
        }
      }

      if (effectiveFrame.coordinateBadge.enabled) {
        const coordStr = formatCoordinatesLabel(data.centerLat, data.centerLng);
        const font = getNameplateFont('mono');
        const badgeSize = Math.max(1.8, Math.min(3.4, topFlatBand * 0.34));
        const bGeo = new TextGeometry(coordStr, {
          font,
          size: badgeSize,
          depth: emblemDepth,
          curveSegments: 3,
          bevelEnabled: false,
        });
        bGeo.computeBoundingBox();
        const bb = bGeo.boundingBox!;
        const rawW = Math.max(1, bb.max.x - bb.min.x);
        bGeo.translate(-(bb.min.x + bb.max.x) * 0.5, -(bb.min.y + bb.max.y) * 0.5, -bb.min.z);
        bGeo.rotateX(-Math.PI / 2);
        const maxBW = Math.min(
          physicalW * 0.5,
          effectiveFrame.compassRose.enabled && compassWidth > 0 && dims.mapShape !== 'circle'
            ? Math.max(10, compassCenterX - compassWidth * 0.5 - 2.0 + straightRailHalf)
            : straightRailHalf * 1.8,
        );
        if (rawW > maxBW && maxBW > 4) {
          const s = maxBW / rawW;
          bGeo.scale(s, 1, s);
        }
        bGeo.translate(0, emblemBotY, topRimZ);
        const m = new THREE.Mesh(bGeo, nameplateTextMat);
        m.castShadow = true;
        m.receiveShadow = true;
        emblemsGroup.add(m);
      }
    }
  }

  frameGroup.visible = isPhysicalFrame && effectiveFrame.showInPreview;
  emblemsGroup.visible =
    isPhysicalFrame &&
    effectiveFrame.showInPreview &&
    (effectiveFrame.compassRose.enabled || effectiveFrame.coordinateBadge.enabled);

  // Separate Back Plate (when Rear-Entry Frame + Back Plate enabled; integrated in front-tray)
  if (isRearFrame && effectiveFrame.backPlateEnabled && backExtraMm > 0) {
    const bpGeo = buildSeparateBackPlateGeometry(
      dims.mapShape,
      dims.cornerRadiusMm,
      physicalW,
      physicalH,
      backExtraMm,
      effectiveFrame.keyholeEnabled,
    );
    if (bpGeo) {
      const bpMesh = new THREE.Mesh(bpGeo, backplateMat);
      bpMesh.castShadow = true;
      bpMesh.receiveShadow = true;
      backplateGroup.add(bpMesh);

      const bpPrintGeo = bpGeo.clone();
      bpPrintGeo.rotateX(Math.PI);
      bpPrintGeo.translate(0, backExtraMm, 0);
      backplateBossUpGroup.add(new THREE.Mesh(bpPrintGeo, backplateMat));
    }
  }
  backplateGroup.visible = isRearFrame && effectiveFrame.backPlateEnabled && backExtraMm > 0;

  // Kickstand / Rest Foot Assembly
  const panelAndFrameThick = rearDims
    ? rearDims.totalHeightMm
    : baseThicknessMm + Math.min(6, maxReliefTopMm * 0.4);
  const restFootBundle = buildRestFootAssembly(
    effectiveFrame.restFoot,
    physicalW,
    physicalH,
    rearDims ? rearDims.frameBottomExtraMm : 0,
    effectiveFrame.backPlateEnabled,
    isRearFrame,
    isSplit,
    panelAndFrameThick,
    restFootMat,
    backplateMat,
  );

  // Merge integrated Snap Bosses onto Back Plate (preview rear face & flat print boss-up top!)
  if (restFootBundle.integratedBackplateBossGeos.length > 0 && backplateGroup.visible) {
    for (const bGeo of restFootBundle.integratedBackplateBossGeos) {
      const previewBoss = new THREE.Mesh(bGeo, backplateMat);
      previewBoss.castShadow = true;
      previewBoss.receiveShadow = true;
      backplateGroup.add(previewBoss);

      // On flat print Back Plate (backplate thickness = backExtraMm up from y=0): boss sticks straight UP from backExtraMm!
      const printBoss = bGeo.clone();
      printBoss.rotateX(Math.PI);
      printBoss.translate(0, backExtraMm, 0);
      backplateBossUpGroup.add(new THREE.Mesh(printBoss, backplateMat));
    }
  }

  const restFootGroup = restFootBundle.previewGroup;
  restFootGroup.visible = effectiveFrame.restFoot.style !== 'none';

  // Standalone Name Plate when Frame is off, base-border, or >350 mm
  if (!isPhysicalFrame && frame.nameplate.enabled) {
    const { layout: standaloneLayout } = buildNameplateLayout(
      dims.mapShape,
      physicalW,
      dims.cornerRadiusMm,
      Math.max(14, effectiveFrame.borderWidthMm),
      { ...frame, enabled: false },
      data.centerLat,
      data.centerLng,
      layerSnap,
    );
    if (standaloneLayout) {
      const plateH = Math.max(6, standaloneLayout.plateH);
      const plateBaseThick = snapLayer(
        Math.max(2.0, standaloneLayout.pocketDepth + 0.6),
        layerSnap,
        2.0,
        layerStep,
      );
      const frameSouthZ = physicalH * 0.5;
      const standaloneCenterZ = frameSouthZ + plateH * 0.5 + 10;

      const plateBaseGeo = new THREE.BoxGeometry(
        standaloneLayout.plateW,
        plateBaseThick,
        plateH,
      );
      plateBaseGeo.translate(0, plateBaseThick * 0.5, standaloneCenterZ);
      const plateBaseMesh = new THREE.Mesh(plateBaseGeo, frameMat);
      plateBaseMesh.castShadow = true;
      plateBaseMesh.receiveShadow = true;
      nameplateBaseGroup.add(plateBaseMesh);

      const textOverlap = 0.2;
      standaloneLayout.textGeo.translate(0, plateBaseThick - textOverlap, standaloneCenterZ);
      const textMesh = new THREE.Mesh(standaloneLayout.textGeo, nameplateTextMat);
      textMesh.castShadow = true;
      textMesh.receiveShadow = true;
      nameplateTextGroup.add(textMesh);

      npPlateW = Math.round(standaloneLayout.plateW * 10) / 10;
      npPlateH = Math.round(plateH * 10) / 10;
    }
  }
  nameplateGroup.visible = frame.nameplate.enabled;

  // 7. Viewport-Only Tile Split Seam Preview Lines (when cols > 1 or rows > 1)
  const tileGuidesGroup = new THREE.Group();
  tileGuidesGroup.name = 'tile-split-guides';
  const tileRects = computeTileGridRects(
    outerW,
    outerH,
    dims.tileSplitCols,
    dims.tileSplitRows,
    frameCenterZ,
    0,
  );

  if (dims.tileSplitCols > 1 || dims.tileSplitRows > 1) {
    const guideY =
      (rearDims
        ? rearDims.totalHeightMm
        : mapBaseY + baseThicknessMm + sampler.peakTerrainMm) + 0.6;
    const xStart = -outerW * 0.5;
    const xEnd = outerW * 0.5;
    const zStart = frameCenterZ - outerH * 0.5;
    const zEnd = frameCenterZ + outerH * 0.5;
    const linePts: number[] = [];

    for (let c = 1; c < dims.tileSplitCols; c++) {
      const xv = xStart + (c / dims.tileSplitCols) * outerW;
      linePts.push(xv, guideY, zStart, xv, guideY, zEnd);
    }
    for (let r = 1; r < dims.tileSplitRows; r++) {
      const zv = zStart + (r / dims.tileSplitRows) * outerH;
      linePts.push(xStart, guideY, zv, xEnd, guideY, zv);
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
    const lineMat = new THREE.LineBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.72 });
    extraMaterialsToDispose.push(lineMat);
    const lines = new THREE.LineSegments(lineGeo, lineMat);
    tileGuidesGroup.add(lines);
  }

  root.add(
    baseGroup,
    contoursGroup,
    waterGroup,
    parksGroup,
    roadsGroup,
    buildingsGroup,
    frameGroup,
    backplateGroup,
    restFootGroup,
    nameplateGroup,
    emblemsGroup,
    tileGuidesGroup,
  );

  let triangleCount = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj.visible) {
      const m = obj as THREE.Mesh;
      const pos = m.geometry.attributes.position;
      if (pos) {
        triangleCount += m.geometry.index ? m.geometry.index.count / 3 : pos.count / 3;
      }
    }
  });

  const stats: ModelStats = {
    buildingCount: data.buildings.length,
    waterCount: data.water.length,
    parkCount: data.parks.length,
    roadCount: data.roads.length,
    clampedRoadCount,
    dedupedTileFeatures: data.dedupedTileFeatures ?? 0,
    triangleCount: Math.round(triangleCount),
    outerWidthMm: Math.round(outerW * 10) / 10,
    outerHeightMm: Math.round(outerH * 10) / 10,
    outerDepthMm:
      Math.round(
        Math.max(
          mapBaseY + baseThicknessMm + maxReliefTopMm,
          rearDims ? rearDims.totalHeightMm : 0,
        ) * 10,
      ) / 10,
    maxBuildingTopMm: Math.round(maxReliefTopMm * 10) / 10,
    culledMicroFeatures,
    nameplateWidthMm: npPlateW,
    nameplateHeightMm: npPlateH,
    minElevationMeters: data.elevationGrid?.minElevationMeters,
    maxElevationMeters: data.elevationGrid?.maxElevationMeters,
    terrainPeakMm: Math.round(sampler.peakTerrainMm * 10) / 10,
    elevationBandCount,
    tileCount: tileRects.length,
    tileWidthMm: tileRects[0]?.widthMm,
    tileHeightMm: tileRects[0]?.heightMm,
    pocketWidthMm: rearDims ? Math.round(rearDims.pocketWidthMm * 100) / 100 : undefined,
    pocketHeightMm: rearDims ? Math.round(rearDims.pocketHeightMm * 100) / 100 : undefined,
    pocketDepthMm: rearDims ? Math.round(rearDims.pocketDepthMm * 100) / 100 : undefined,
    frontWindowWidthMm: rearDims ? Math.round(rearDims.innerWindowWidthMm * 10) / 10 : undefined,
    frontWindowHeightMm: rearDims ? Math.round(rearDims.innerWindowHeightMm * 10) / 10 : undefined,
    minFrameThicknessMm: rearDims ? Math.round(rearDims.minTotalHeightMm * 10) / 10 : undefined,
    frameTotalHeightMm: rearDims ? Math.round(rearDims.totalHeightMm * 10) / 10 : undefined,
    mapPeakHeightMm: Math.round((mapBaseY + baseThicknessMm + maxReliefTopMm) * 10) / 10,
    restFootLengthMm:
      effectiveFrame.restFoot.style !== 'none' ? restFootBundle.metrics.footLen : undefined,
    restFootStandoffMm:
      effectiveFrame.restFoot.style !== 'none' ? restFootBundle.metrics.standoffMm : undefined,
    restFootBossCount:
      effectiveFrame.restFoot.style !== 'none' ? restFootBundle.bossPositions.length : undefined,
  };

  const dispose = () => {
    const allRoots = [
      root,
      frameFaceDownGroup,
      backplateBossUpGroup,
      restFootBundle.printStandGroup,
      restFootBundle.printHubGroup,
    ];
    allRoots.forEach((grp) => {
      grp.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.LineSegments).isLineSegments) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
    });
    baseMat.dispose();
    contoursMat.dispose();
    buildingsMat.dispose();
    waterMat.dispose();
    parksMat.dispose();
    roadsMat.dispose();
    frameMat.dispose();
    backplateMat.dispose();
    restFootMat.dispose();
    nameplateTextMat.dispose();
    extraMaterialsToDispose.forEach((m) => m.dispose());
    texturesToDispose.forEach((t) => t.dispose());
  };

  return {
    root,
    groups: {
      base: baseGroup,
      contours: contoursGroup,
      water: waterGroup,
      parks: parksGroup,
      roads: roadsGroup,
      buildings: buildingsGroup,
      frame: frameGroup,
      backplate: backplateGroup,
      restFoot: restFootGroup,
      nameplate: nameplateGroup,
      nameplateBase: nameplateBaseGroup,
      nameplateText: nameplateTextGroup,
      emblems: emblemsGroup,
      tileGuides: tileGuidesGroup,
    },
    printGroups: {
      frameFaceDown: frameFaceDownGroup,
      backplateBossUp: backplateBossUpGroup,
      restFootFlat: restFootBundle.printStandGroup,
      restFootHubsFlat: restFootBundle.printHubGroup,
    },
    materials: {
      base: baseMat,
      contours: contoursMat,
      buildings: buildingsMat,
      water: waterMat,
      parks: parksMat,
      roads: roadsMat,
      frame: frameMat,
      backplate: backplateMat,
      restFoot: restFootMat,
      nameplateText: nameplateTextMat,
    },
    terrainBands,
    frameCenterZ,
    stats,
    dispose,
  };
}
