/**
 * systems/discfield/generator.ts
 * Pure CAD Generator Backend for the Parametric Disc Field Modular Wall System.
 *
 * Architecture:
 * 1. Five-Group Parametric Engine (Panel, Grid, Disc Geometry, Controlled Jitter, Visual Composition):
 *    - Supports Orthogonal, Staggered, Brick, and Loose grid foundations.
 *    - Applies bounded ±X/Y jitter modulated by Jitter Falloff, Alignment Bias, Directional Drift,
 *      Cluster Strength, Scale Focal Points, and Density (intentional open negative-space pockets).
 *    - Runs deterministic non-overlap collision clamping & boundary containment so discs never
 *      self-intersect or hang off sibling tile seams.
 * 2. Rotatable Siblings (+90°) & Global Continuous Wall Field:
 *    - Rotatable mode generates 4 edge-compatible repeatable sibling motifs ('composed', 'accent',
 *      'clustered', 'cadence') with centered 4-sided bowtie joinery pockets.
 *    - Global mode flows one continuous disc array seamlessly across connected tiles, applying
 *      optional border margins strictly around the outer wall perimeter.
 * 3. Revolved 2-Manifold Disc Profiles & AMS Multi-Color Split:
 *    - Flat, Chamfered, and Domed disc profiles with continuous Edge Fillet control.
 *    - Unified Solid (monolithic watertight mesh per tile) OR Base + Discs Split (slotted backing
 *      tray + raised disc relief bodies with optional 3-tone architectural stone shade grouping).
 */

import * as THREE from 'three';
import {
  CellData,
  DiscFieldContinuityMode,
  DiscFieldGridType,
  DiscFieldSiblingPattern,
  DiscFieldSplitMode,
  DiscFieldTopProfile,
  GridConfig,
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
  DISCFIELD_DEFAULT_BASE_COLOR,
  DISCFIELD_DEFAULT_COLOR,
} from './defaults';

interface Pt2 {
  x: number;
  z: number;
}

interface DiscDescriptor {
  cx: number;
  cz: number;
  radius: number;
  height: number;
  shadeBucket: 0 | 1 | 2;
}

export function getDiscFieldParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(5, Math.round(config.discCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.discRows ?? 3)));
  const tileSize = Math.max(100, Math.min(220, config.discTileSize ?? 150));
  const gap = Math.max(0, Math.min(2.0, config.discGap ?? 0.4));

  const rawBaseThickness = Math.max(4.0, Math.min(15.0, config.discBaseThickness ?? 7.5));
  const borderMargin = Math.max(0.0, Math.min(25.0, config.discBorderMargin ?? 0.0));
  const cornerRadius = Math.max(0.0, Math.min(12.0, config.discCornerRadius ?? 0.0));

  const continuityMode: DiscFieldContinuityMode = config.discContinuityMode ?? 'rotatable';
  const activePattern: DiscFieldSiblingPattern = config.discActivePattern ?? 'composed';
  const gridType: DiscFieldGridType = config.discGridType ?? 'orthogonal';
  const cellCols = Math.max(3, Math.min(10, Math.round(config.discCellCols ?? 5)));
  const cellRows = Math.max(3, Math.min(10, Math.round(config.discCellRows ?? 5)));
  const spacingX = Math.max(0.75, Math.min(1.35, config.discSpacingX ?? 1.0));
  const spacingY = Math.max(0.75, Math.min(1.35, config.discSpacingY ?? 1.0));

  const discDiameter = Math.max(10.0, Math.min(48.0, config.discDiameter ?? 24.0));
  const diameterVariation = Math.max(0.0, Math.min(1.0, config.discDiameterVariation ?? 0.22));
  const sizeClasses = Math.max(1, Math.min(3, Math.round(config.discSizeClasses ?? 2)));
  const discHeight = Math.max(1.5, Math.min(14.0, config.discHeight ?? 4.5));
  const heightVariation = Math.max(0.0, Math.min(1.0, config.discHeightVariation ?? 0.35));
  const topProfile: DiscFieldTopProfile = config.discTopProfile ?? 'flat';
  const edgeFillet = Math.max(0.0, Math.min(2.5, config.discEdgeFillet ?? 0.65));

  const jitterX = Math.max(0.0, Math.min(0.40, config.discJitterX ?? 0.15));
  const jitterY = Math.max(0.0, Math.min(0.40, config.discJitterY ?? 0.15));
  const seed = Math.round(config.discSeed ?? 3142);
  const jitterFalloff = Math.max(0.0, Math.min(1.0, config.discJitterFalloff ?? 0.30));
  const alignmentBias = Math.max(0.0, Math.min(1.0, config.discAlignmentBias ?? 0.55));

  const density = Math.max(0.45, Math.min(1.0, config.discDensity ?? 0.94));
  const clusterStrength = Math.max(0.0, Math.min(1.0, config.discClusterStrength ?? 0.25));
  const focalPoints = Math.max(0.0, Math.min(1.0, config.discFocalPoints ?? 0.35));
  const directionalDrift = Math.max(-1.0, Math.min(1.0, config.discDirectionalDrift ?? 0.18));
  const driftAngle = ((config.discDriftAngle ?? 45) % 360 + 360) % 360;

  const splitMode: DiscFieldSplitMode = config.discSplitMode ?? 'unified';
  const baseColor = config.discBaseColor ?? DISCFIELD_DEFAULT_BASE_COLOR;
  const multiShade = Boolean(config.discMultiShade ?? true);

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

  const hSlot = hasConnector ? Math.min(rawCHeight, Math.max(3.0, rawBaseThickness - 1.5)) : 0;
  const baseThickness = hasConnector ? Math.max(rawBaseThickness, hSlot + 1.5) : rawBaseThickness;
  const maxDiscHeight = discHeight * (1 + 0.38 * heightVariation);
  const totalHeight = baseThickness + maxDiscHeight;

  return {
    cols,
    rows,
    tileSize,
    gap,
    baseThickness,
    borderMargin,
    cornerRadius,
    continuityMode,
    activePattern,
    gridType,
    cellCols,
    cellRows,
    spacingX,
    spacingY,
    discDiameter,
    diameterVariation,
    sizeClasses,
    discHeight,
    heightVariation,
    topProfile,
    edgeFillet,
    jitterX,
    jitterY,
    seed,
    jitterFalloff,
    alignmentBias,
    density,
    clusterStrength,
    focalPoints,
    directionalDrift,
    driftAngle,
    splitMode,
    baseColor,
    multiShade,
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

function hash2D(ix: number, iz: number, seed: number): number {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0;
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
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

function getGridWorldPositions(cols: number, rows: number, tileSize: number, gap: number) {
  const pitch = tileSize + gap;
  const startX = -((cols - 1) * pitch) / 2;
  const startZ = -((rows - 1) * pitch) / 2;
  const positions = new Map<string, { x: number; z: number }>();

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      positions.set(`discfield-${c}-${r}`, {
        x: startX + c * pitch,
        z: startZ + r * pitch,
      });
    }
  }

  return {
    positions,
    boundsWidth: cols * tileSize + (cols - 1) * gap,
    boundsDepth: rows * tileSize + (rows - 1) * gap,
  };
}

function resolveDiscTileColor(config: GridConfig, cell: CellData): string {
  if (config.colorAssignmentMode === 'manual') {
    return cell.color || DISCFIELD_DEFAULT_COLOR;
  }
  if (config.colorAssignmentMode === 'by-angle') {
    const dir = (cell.angleDirection ?? 0) % 4;
    const palette = ALL_FILAMENTS.slice(0, Math.max(2, config.colorCount));
    return palette[dir % palette.length];
  }
  return cell.color || DISCFIELD_DEFAULT_COLOR;
}

function adjustHexShade(hex: string, factor: number): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  const nextL = Math.max(0.08, Math.min(0.95, hsl.l + factor));
  c.setHSL(hsl.h, Math.max(0, hsl.s * (factor < 0 ? 1.05 : 0.92)), nextL);
  return `#${c.getHexString()}`;
}

/**
 * Generates a 100% 2-manifold Square or Rounded-Corner Backing Slab from y = 0 to y = baseThickness,
 * supporting centered 4-sided Dual Ducktail bowtie pockets on y ∈ [0, hSlot] in Modular Mode.
 */
export function createDiscBaseSlabGeometry(
  tileSize: number,
  baseThickness: number,
  cornerRadius: number,
  hasConnector: boolean,
  cDepth: number,
  cNeck: number,
  cWidth: number,
  cHeight: number
): THREE.BufferGeometry {
  if (cornerRadius <= 0.05) {
    return createBauhausBaseSlabGeometry(
      tileSize,
      baseThickness,
      hasConnector,
      cDepth,
      cNeck,
      cWidth,
      cHeight
    );
  }

  const S = Math.max(80, Math.min(250, tileSize));
  const hs = S * 0.5;
  const hSlot = hasConnector
    ? Math.min(Math.max(3.0, cHeight), Math.max(3.0, baseThickness - 1.5))
    : 0;
  const effBase = hasConnector ? Math.max(baseThickness, hSlot + 1.5) : baseThickness;

  const dPocket = Math.min(S * 0.16, Math.max(4.0, cDepth));
  const wNeck = Math.min(S * 0.14, Math.max(3.0, cNeck));
  const wBase = Math.min(S * 0.30, (hs - dPocket - 3.0) * 1.6, Math.max(wNeck + 2.0, cWidth));
  const hn = wNeck * 0.5;
  const hb = wBase * 0.5;

  const maxCornerR = hasConnector ? Math.max(1.0, hs - hn - 4.0) : hs - 4.0;
  const cr = Math.min(12.0, cornerRadius, maxCornerR);
  const segs = 6;

  // Build CCW contour in (x, z) space:
  // Corner centers: NE (+, -), NW (-, -), SW (-, +), SE (+, +)
  // Angles in standard (x = cos a, z = sin a):
  //   SE corner (+hs-cr, +hs-cr): 0 -> π/2
  //   SW corner (-hs+cr, +hs-cr): π/2 -> π
  //   NW corner (-hs+cr, -hs+cr): π -> 3π/2
  //   NE corner (+hs-cr, -hs+cr): 3π/2 -> 2π
  const cornerDefs = [
    { cx: hs - cr, cz: hs - cr, a0: 0, a1: Math.PI * 0.5, midPocket: 'S' as const },
    { cx: -hs + cr, cz: hs - cr, a0: Math.PI * 0.5, a1: Math.PI, midPocket: 'W' as const },
    { cx: -hs + cr, cz: -hs + cr, a0: Math.PI, a1: Math.PI * 1.5, midPocket: 'N' as const },
    { cx: hs - cr, cz: -hs + cr, a0: Math.PI * 1.5, a1: Math.PI * 2.0, midPocket: 'E' as const },
  ];

  const getPocketPts = (side: 'S' | 'W' | 'N' | 'E'): { k0: Pt2; k1: Pt2; k2: Pt2; k3: Pt2 } => {
    switch (side) {
      case 'S': // +Z edge going +X -> -X
        return {
          k0: { x: hn, z: hs },
          k3: { x: hb, z: hs - dPocket },
          k2: { x: -hb, z: hs - dPocket },
          k1: { x: -hn, z: hs },
        };
      case 'W': // -X edge going +Z -> -Z
        return {
          k0: { x: -hs, z: hn },
          k3: { x: -hs + dPocket, z: hb },
          k2: { x: -hs + dPocket, z: -hb },
          k1: { x: -hs, z: -hn },
        };
      case 'N': // -Z edge going -X -> +X
        return {
          k0: { x: -hn, z: -hs },
          k3: { x: -hb, z: -hs + dPocket },
          k2: { x: hb, z: -hs + dPocket },
          k1: { x: hn, z: -hs },
        };
      case 'E': // +X edge going -Z -> +Z
        return {
          k0: { x: hs, z: -hn },
          k3: { x: hs - dPocket, z: -hb },
          k2: { x: hs - dPocket, z: hb },
          k1: { x: hs, z: hn },
        };
    }
  };

  const upperPts: Pt2[] = [];
  const lowerPts: Pt2[] = [];
  const pocketRoofs: Array<{ k0: Pt2; k1: Pt2; k2: Pt2; k3: Pt2 }> = [];

  for (const cd of cornerDefs) {
    for (let s = 0; s <= segs; s++) {
      const a = cd.a0 + ((cd.a1 - cd.a0) * s) / segs;
      const pt = {
        x: Math.round((cd.cx + cr * Math.cos(a)) * 10000) / 10000,
        z: Math.round((cd.cz + cr * Math.sin(a)) * 10000) / 10000,
      };
      upperPts.push(pt);
      lowerPts.push(pt);
    }
    if (hasConnector) {
      const pk = getPocketPts(cd.midPocket);
      upperPts.push(pk.k0, pk.k1);
      lowerPts.push(pk.k0, pk.k3, pk.k2, pk.k1);
      pocketRoofs.push(pk);
    }
  }

  const positions: number[] = [];

  // Triangulate bottom cap (y = 0)
  const lowerVecs = lowerPts.map((p) => new THREE.Vector2(p.x, p.z));
  const lowerTris = THREE.ShapeUtils.triangulateShape(lowerVecs, []);
  for (const [ia, ib, ic] of lowerTris) {
    const a = lowerPts[ia];
    const b = lowerPts[ib];
    const c = lowerPts[ic];
    addTriWithNormal(positions, [a.x, 0, a.z], [b.x, 0, b.z], [c.x, 0, c.z], [0, -1, 0]);
  }

  // Triangulate top cap (y = effBase)
  const upperVecs = upperPts.map((p) => new THREE.Vector2(p.x, p.z));
  const upperTris = THREE.ShapeUtils.triangulateShape(upperVecs, []);
  for (const [ia, ib, ic] of upperTris) {
    const a = upperPts[ia];
    const b = upperPts[ib];
    const c = upperPts[ic];
    addTriWithNormal(
      positions,
      [a.x, effBase, a.z],
      [b.x, effBase, b.z],
      [c.x, effBase, c.z],
      [0, 1, 0]
    );
  }

  const extrudeLoop = (pts: Pt2[], y0: number, y1: number) => {
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const dx = p2.x - p1.x;
      const dz = p2.z - p1.z;
      // Outward normal for CCW contour in (x, z)
      const outN: [number, number, number] = [dz, 0, -dx];
      addTriWithNormal(positions, [p1.x, y0, p1.z], [p2.x, y0, p2.z], [p2.x, y1, p2.z], outN);
      addTriWithNormal(positions, [p1.x, y0, p1.z], [p2.x, y1, p2.z], [p1.x, y1, p1.z], outN);
    }
  };

  if (hasConnector) {
    extrudeLoop(lowerPts, 0, hSlot);
    extrudeLoop(upperPts, hSlot, effBase);
    for (const pk of pocketRoofs) {
      addTriWithNormal(
        positions,
        [pk.k0.x, hSlot, pk.k0.z],
        [pk.k1.x, hSlot, pk.k1.z],
        [pk.k2.x, hSlot, pk.k2.z],
        [0, -1, 0]
      );
      addTriWithNormal(
        positions,
        [pk.k0.x, hSlot, pk.k0.z],
        [pk.k2.x, hSlot, pk.k2.z],
        [pk.k3.x, hSlot, pk.k3.z],
        [0, -1, 0]
      );
    }
  } else {
    extrudeLoop(upperPts, 0, effBase);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Appends a 100% 2-manifold closed revolved disc solid at (cx, cz) from yStart to yStart + height.
 */
function appendRevolvedDisc(
  positions: number[],
  cx: number,
  cz: number,
  radius: number,
  yStart: number,
  height: number,
  topProfile: DiscFieldTopProfile,
  edgeFillet: number,
  radialSegments: number = 32
) {
  const r = Math.max(1.5, radius);
  const h = Math.max(0.8, height);
  const yBot = yStart;
  const yTop = yStart + h;
  const effFillet = Math.min(Math.max(0, edgeFillet), h * 0.45, r * 0.36);

  // Build radial (r, y) rings from bottom outer rim up to top shoulder
  const rings: Array<{ r: number; y: number }> = [{ r, y: yBot }];
  let apexEndsAtZero = false;

  if (topProfile === 'flat') {
    if (effFillet < 0.04) {
      rings.push({ r, y: yTop });
    } else {
      const yShoulder = yTop - effFillet;
      rings.push({ r, y: yShoulder });
      const arcSteps = 5;
      for (let s = 1; s <= arcSteps; s++) {
        const a = (s / arcSteps) * (Math.PI * 0.5);
        rings.push({
          r: Math.max(0.2, r - effFillet + effFillet * Math.cos(a)),
          y: yShoulder + effFillet * Math.sin(a),
        });
      }
    }
  } else if (topProfile === 'chamfered') {
    const chamferR = Math.min(r * 0.36, Math.max(0.5, h * 0.32) + effFillet * 0.65);
    const chamferH = Math.min(h * 0.48, chamferR);
    rings.push({ r, y: yTop - chamferH });
    if (effFillet >= 0.12) {
      const midR = Math.max(0.4, r - chamferR * 0.85);
      const midY = yTop - Math.min(chamferH * 0.25, effFillet * 0.22);
      rings.push({ r: midR, y: midY });
    }
    rings.push({ r: Math.max(0.3, r - chamferR), y: yTop });
  } else {
    // 'domed'
    const domeH = Math.min(h * 0.72, Math.max(h * 0.36, r * 0.16 + effFillet * 0.85));
    const yShoulder = yTop - domeH;
    rings.push({ r, y: yShoulder });
    const domeSteps = 7;
    for (let s = 1; s < domeSteps; s++) {
      const a = (s / domeSteps) * (Math.PI * 0.5);
      rings.push({
        r: Math.max(0.15, r * Math.cos(a)),
        y: yShoulder + domeH * Math.sin(a),
      });
    }
    apexEndsAtZero = true;
  }

  // Precompute sin/cos around circle
  const cosA: number[] = [];
  const sinA: number[] = [];
  for (let i = 0; i < radialSegments; i++) {
    const th = (i / radialSegments) * Math.PI * 2;
    cosA.push(Math.cos(th));
    sinA.push(Math.sin(th));
  }

  // Bottom cap fan at yBot (normal [0, -1, 0])
  const r0 = rings[0].r;
  const botCenter: [number, number, number] = [cx, yBot, cz];
  for (let i = 0; i < radialSegments; i++) {
    const ni = (i + 1) % radialSegments;
    const p1: [number, number, number] = [cx + r0 * cosA[i], yBot, cz + r0 * sinA[i]];
    const p2: [number, number, number] = [cx + r0 * cosA[ni], yBot, cz + r0 * sinA[ni]];
    addTriWithNormal(positions, botCenter, p1, p2, [0, -1, 0]);
  }

  // Revolved surface bands between consecutive rings
  for (let k = 0; k < rings.length - 1; k++) {
    const a = rings[k];
    const b = rings[k + 1];
    const dy = b.y - a.y;
    const dr = b.r - a.r;
    if (Math.hypot(dy, dr) < 1e-5) continue;

    for (let i = 0; i < radialSegments; i++) {
      const ni = (i + 1) % radialSegments;
      const midTh = ((i + 0.5) / radialSegments) * Math.PI * 2;
      const outDir: [number, number, number] = [
        dy * Math.cos(midTh),
        -dr,
        dy * Math.sin(midTh),
      ];
      const p00: [number, number, number] = [cx + a.r * cosA[i], a.y, cz + a.r * sinA[i]];
      const p10: [number, number, number] = [cx + a.r * cosA[ni], a.y, cz + a.r * sinA[ni]];
      const p01: [number, number, number] = [cx + b.r * cosA[i], b.y, cz + b.r * sinA[i]];
      const p11: [number, number, number] = [cx + b.r * cosA[ni], b.y, cz + b.r * sinA[ni]];

      addTriWithNormal(positions, p00, p10, p11, outDir);
      addTriWithNormal(positions, p00, p11, p01, outDir);
    }
  }

  // Top cap / dome apex fan at yTop (normal [0, +1, 0])
  const lastRing = rings[rings.length - 1];
  const topCenter: [number, number, number] = [cx, yTop, cz];
  for (let i = 0; i < radialSegments; i++) {
    const ni = (i + 1) % radialSegments;
    const p1: [number, number, number] = [
      cx + lastRing.r * cosA[i],
      lastRing.y,
      cz + lastRing.r * sinA[i],
    ];
    const p2: [number, number, number] = [
      cx + lastRing.r * cosA[ni],
      lastRing.y,
      cz + lastRing.r * sinA[ni],
    ];
    addTriWithNormal(
      positions,
      topCenter,
      p1,
      p2,
      apexEndsAtZero
        ? [Math.cos(((i + 0.5) / radialSegments) * Math.PI * 2) * 0.25, 1, Math.sin(((i + 0.5) / radialSegments) * Math.PI * 2) * 0.25]
        : [0, 1, 0]
    );
  }
}

/**
 * Generates deterministic disc descriptors inside either a single rotatable sibling tile
 * OR a global wall-spanning field assigned to each enclosing tile.
 */
function generateDiscsForTile(
  p: ReturnType<typeof getDiscFieldParams>,
  motif: DiscFieldSiblingPattern,
  tileCol: number,
  tileRow: number,
  tileCenterX: number,
  tileCenterZ: number,
  boundsWidth: number,
  boundsDepth: number
): DiscDescriptor[] {
  const hs = p.tileSize * 0.5;
  const motifSalt =
    motif === 'composed' ? 11 : motif === 'accent' ? 37 : motif === 'clustered' ? 73 : 109;

  // Determine active domain half-extents and grid cell counts
  const isGlobal = p.continuityMode === 'global';
  const totalCols = isGlobal ? p.cols * p.cellCols : p.cellCols;
  const totalRows = isGlobal ? p.rows * p.cellRows : p.cellRows;

  // Margin: in Global mode, borderMargin frames the outer perimeter of the assembled wall;
  // in Rotatable mode, borderMargin frames each individual tile.
  const wallHalfW = boundsWidth * 0.5;
  const wallHalfH = boundsDepth * 0.5;

  const domainHalfW = isGlobal ? Math.max(20, wallHalfW - p.borderMargin) : Math.max(20, hs - p.borderMargin);
  const domainHalfH = isGlobal ? Math.max(20, wallHalfH - p.borderMargin) : Math.max(20, hs - p.borderMargin);

  const nomStepX = (domainHalfW * 2) / totalCols;
  const nomStepZ = (domainHalfH * 2) / totalRows;
  const stepX = nomStepX * p.spacingX;
  const stepZ = nomStepZ * p.spacingY;

  const driftRad = (p.driftAngle * Math.PI) / 180;
  const driftVecX = Math.cos(driftRad);
  const driftVecZ = Math.sin(driftRad);

  const alignScale = 1 - p.alignmentBias * 0.92;
  const looseFactor = p.gridType === 'loose' ? 1.7 : 1.0;

  // Motif-specific art-direction multipliers
  const motifJitterBoost =
    motif === 'cadence' ? 0.65 : motif === 'clustered' ? 1.25 : 1.0;
  const motifClusterBoost =
    motif === 'clustered' ? Math.min(1, p.clusterStrength + 0.35) : p.clusterStrength;
  const motifFocalBoost =
    motif === 'accent' ? Math.min(1, p.focalPoints + 0.35) : p.focalPoints;

  // Safe interior margin from physical tile edge (corner radius + safety clearance)
  const edgeSafety = Math.max(1.2, p.cornerRadius * 0.35);

  const candidates: Array<DiscDescriptor & { globalX: number; globalZ: number }> = [];
  const seedBase = isGlobal ? p.seed : p.seed + motifSalt * 97;

  // Evaluate only cells near this tile when in Global mode (with small bleed margin so neighbor relaxation matches!)
  const pitch = p.tileSize + p.gap;

  for (let r = 0; r < totalRows; r++) {
    const rowShiftFrac =
      p.gridType === 'brick'
        ? r % 2 === 1
          ? 0.5
          : 0
        : p.gridType === 'staggered'
        ? r % 2 === 1
          ? 0.25
          : -0.12
        : 0;

    for (let c = 0; c < totalCols; c++) {
      // Base grid anchor in domain coordinates
      let ax = (c + 0.5 - totalCols * 0.5 + rowShiftFrac) * stepX;
      let az = (r + 0.5 - totalRows * 0.5) * stepZ;

      if (p.gridType === 'brick' && rowShiftFrac > 0 && c === totalCols - 1 && ax > domainHalfW - 4) {
        ax -= totalCols * stepX;
      }

      // Skip anchors outside domain rectangle
      if (Math.abs(ax) > domainHalfW + 1.0 || Math.abs(az) > domainHalfH + 1.0) {
        continue;
      }

      // In Global mode, quickly skip cells far outside current tile
      if (isGlobal) {
        if (
          Math.abs(ax - tileCenterX) > hs + stepX * 1.4 ||
          Math.abs(az - tileCenterZ) > hs + stepZ * 1.4
        ) {
          continue;
        }
      }

      // Normalized [-1..1] coordinates for spatial composition waves
      const u = ax / Math.max(1, domainHalfW);
      const v = az / Math.max(1, domainHalfH);

      const h1 = hash2D(c, r, seedBase);
      const h2 = hash2D(c + 31, r + 17, seedBase + 13);
      const h3 = hash2D(c + 71, r + 53, seedBase + 29);
      const h4 = hash2D(c + 113, r + 89, seedBase + 47);
      const h5 = hash2D(c + 157, r + 131, seedBase + 61);

      // Coherent spatial field for pockets & clusters (smooth 2D trig wave + deterministic hash)
      const phase = ((p.seed % 360) * Math.PI) / 180;
      const pocketWave =
        0.5 +
        0.3 * Math.sin(u * 2.7 + phase) * Math.cos(v * 2.4 - phase * 0.7) +
        0.2 * Math.sin((u + v) * 3.1 + motifSalt);

      // Motif pocket carving & focal zones
      let motifPocketBias = 0;
      let motifFocalDist = 1.0;
      if (motif === 'clustered') {
        // Intentional calm corner pocket at (+0.65, -0.65)
        const dPocket = Math.hypot(u - 0.58, v + 0.58);
        motifPocketBias = dPocket < 0.55 ? -0.45 * (1 - dPocket / 0.55) : 0.12;
        motifFocalDist = Math.hypot(u + 0.35, v - 0.35);
      } else if (motif === 'accent') {
        // Diagonal focal sweep from corner (-0.65,-0.65) to (+0.65,+0.65)
        motifFocalDist = Math.abs(u - v) * 0.7;
      } else if (motif === 'cadence') {
        motifFocalDist = Math.abs(v) * 0.85;
      } else {
        motifFocalDist = Math.hypot(u - 0.2, v + 0.15) * 0.85;
      }

      // 1. Density / Open Pockets filter
      const keepScore = h4 * 0.52 + pocketWave * 0.48 + motifPocketBias;
      if (p.density < 0.995 && keepScore > p.density * 1.04) {
        continue;
      }

      // 2. Jitter Falloff + Alignment Bias + Controlled X/Y Jitter
      const calmMask = 0.5 + 0.5 * Math.sin(u * 2.1 - v * 1.9 + phase);
      const falloffScale = 1 - p.jitterFalloff * 0.75 * calmMask;
      const effJX = p.jitterX * stepX * alignScale * looseFactor * motifJitterBoost * falloffScale;
      const effJY = p.jitterY * stepZ * alignScale * looseFactor * motifJitterBoost * falloffScale;

      let jx = (h1 * 2 - 1) * effJX;
      let jz = (h2 * 2 - 1) * effJY;

      // 3. Cluster Strength pull toward local cluster attractor hubs
      if (motifClusterBoost > 0.01) {
        const hubX = Math.sin(v * 2.3 + phase) * 0.38;
        const hubZ = Math.cos(u * 2.3 - phase) * 0.38;
        jx += (hubX * domainHalfW - ax) * motifClusterBoost * 0.14;
        jz += (hubZ * domainHalfH - az) * motifClusterBoost * 0.14;
      }

      // 4. Directional Drift lean
      if (Math.abs(p.directionalDrift) > 0.01) {
        const driftMag = p.directionalDrift * Math.min(stepX, stepZ) * 0.28;
        const waveLean = 0.65 + 0.35 * Math.sin((u * driftVecX + v * driftVecZ) * 2.5);
        jx += driftVecX * driftMag * waveLean;
        jz += driftVecZ * driftMag * waveLean;
      }

      const gx = ax + jx;
      const gz = az + jz;

      // 5. Disc Diameter & Size Classes (1 dominant + up to 2 accent classes)
      const maxFitRadius = Math.max(
        3.2,
        Math.min(stepX, stepZ) * 0.46,
        (hs - edgeSafety - (isGlobal ? 0 : p.borderMargin)) * 0.45
      );
      const baseR = Math.min(p.discDiameter * 0.5, maxFitRadius);
      const focalBoostScore = Math.max(0, 1 - motifFocalDist) * motifFocalBoost;

      let radius = baseR;
      if (p.sizeClasses >= 2) {
        const isLargeAccent = h3 + focalBoostScore * 0.45 > 0.80;
        const isSmallAccent = p.sizeClasses === 3 && !isLargeAccent && h3 < 0.22;
        if (isLargeAccent) {
          radius = Math.min(maxFitRadius, baseR * (1 + 0.34 * p.diameterVariation));
        } else if (isSmallAccent) {
          radius = Math.max(3.0, baseR * Math.max(0.55, 1 - 0.30 * p.diameterVariation));
        }
      }

      // 6. Subtle Height Variation + Shade Bucket
      const heightVarSigned = h5 * 2 - 1 + focalBoostScore * 0.35;
      const height = Math.max(
        1.2,
        p.discHeight * (1 + heightVarSigned * 0.36 * p.heightVariation)
      );

      const shadeBucket: 0 | 1 | 2 = h5 < 0.34 ? 0 : h5 < 0.68 ? 1 : 2;

      candidates.push({
        cx: gx,
        cz: gz,
        globalX: gx,
        globalZ: gz,
        radius,
        height,
        shadeBucket,
      });
    }
  }

  // 2-pass deterministic non-overlap separation + boundary containment
  const minDiscGap = 0.8;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < candidates.length; i++) {
      const a = candidates[i];
      for (let j = i + 1; j < candidates.length; j++) {
        const b = candidates[j];
        const dx = b.globalX - a.globalX;
        const dz = b.globalZ - a.globalZ;
        const dist = Math.hypot(dx, dz);
        const minDist = a.radius + b.radius + minDiscGap;
        if (dist < minDist) {
          if (dist < 1e-4) {
            b.globalX += minDist * 0.5;
            a.globalX -= minDist * 0.5;
          } else {
            const push = (minDist - dist) * 0.52;
            const nx = dx / dist;
            const nz = dz / dist;
            a.globalX -= nx * push;
            a.globalZ -= nz * push;
            b.globalX += nx * push;
            b.globalZ += nz * push;
          }
        }
      }
    }
  }

  // Filter & convert to tile-local coordinates clamped cleanly inside the tile footprint
  const out: DiscDescriptor[] = [];
  for (const d of candidates) {
    let lx = isGlobal ? d.globalX - tileCenterX : d.globalX;
    let lz = isGlobal ? d.globalZ - tileCenterZ : d.globalZ;

    if (isGlobal) {
      // Assign each disc cleanly to the tile enclosing its center
      const halfPitch = pitch * 0.5;
      if (
        lx < -halfPitch ||
        lx > halfPitch ||
        lz < -halfPitch ||
        lz > halfPitch
      ) {
        continue;
      }
      // Trim or shrink slightly if a disc center is close to an internal seam in Global mode
      // so rotated/individual tiles stay cleanly within [-hs, +hs]
      const maxEdgeX = hs - Math.max(0.6, d.radius * 0.15);
      const maxEdgeZ = hs - Math.max(0.6, d.radius * 0.15);
      if (Math.abs(lx) + d.radius > hs - 0.5 || Math.abs(lz) + d.radius > hs - 0.5) {
        const availR = Math.min(hs - 0.5 - Math.abs(lx), hs - 0.5 - Math.abs(lz));
        if (availR < 3.0 || Math.abs(lx) > maxEdgeX || Math.abs(lz) > maxEdgeZ) {
          continue;
        }
        d.radius = Math.min(d.radius, availR);
      }
    } else {
      const clampLim = Math.max(4.0, hs - p.borderMargin - edgeSafety - d.radius);
      lx = Math.max(-clampLim, Math.min(clampLim, lx));
      lz = Math.max(-clampLim, Math.min(clampLim, lz));
    }

    // Check rounded corner inset if cornerRadius > 0
    if (p.cornerRadius > 0.5) {
      const cr = Math.min(12.0, p.cornerRadius);
      const cxCorner = hs - cr;
      const czCorner = hs - cr;
      if (Math.abs(lx) > cxCorner && Math.abs(lz) > czCorner) {
        const cornerDist = Math.hypot(Math.abs(lx) - cxCorner, Math.abs(lz) - czCorner);
        if (cornerDist + d.radius > cr - 0.8) {
          const pull = cornerDist + d.radius - (cr - 0.8);
          const dirX = Math.sign(lx);
          const dirZ = Math.sign(lz);
          lx -= dirX * pull * 0.72;
          lz -= dirZ * pull * 0.72;
        }
      }
    }

    out.push({
      cx: lx,
      cz: lz,
      radius: d.radius,
      height: d.height,
      shadeBucket: d.shadeBucket,
    });
  }

  // Final quick safety separation after clamping inside tile bounds
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const a = out[i];
      const b = out[j];
      const dist = Math.hypot(b.cx - a.cx, b.cz - a.cz);
      const minDist = a.radius + b.radius + 0.6;
      if (dist < minDist) {
        // Gently trim slightly so touching never becomes self-intersection
        const trim = (minDist - dist) * 0.52;
        a.radius = Math.max(2.5, a.radius - trim);
        b.radius = Math.max(2.5, b.radius - trim);
      }
    }
  }

  return out;
}

function buildDiscArrayGeometry(
  discs: DiscDescriptor[],
  yStart: number,
  topProfile: DiscFieldTopProfile,
  edgeFillet: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  for (const d of discs) {
    appendRevolvedDisc(
      positions,
      d.cx,
      d.cz,
      d.radius,
      yStart,
      d.height,
      topProfile,
      edgeFillet,
      32
    );
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

export const discFieldGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getDiscFieldParams(config);
    const effectiveGap = p.isModular ? p.gap : 0.25;
    const { positions, boundsWidth, boundsDepth } = getGridWorldPositions(
      p.cols,
      p.rows,
      p.tileSize,
      effectiveGap
    );

    const meshes: PreviewMeshSpec[] = [];
    const dirMap = new Map<string, number>();

    const sharedSlabGeom = createDiscBaseSlabGeometry(
      p.tileSize,
      p.baseThickness,
      p.cornerRadius,
      p.hasConnector,
      p.cDepth,
      p.cNeck,
      p.cWidth,
      p.cHeight
    );

    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      const motif: DiscFieldSiblingPattern = cell.discPattern ?? 'composed';
      const dir = p.continuityMode === 'rotatable' ? (cell.angleDirection ?? 0) % 4 : 0;
      const rotY = (-dir * Math.PI) / 2;
      dirMap.set(cell.id, dir);

      const tileColor = resolveDiscTileColor(config, cell);
      const discs = generateDiscsForTile(
        p,
        motif,
        cell.col,
        cell.row,
        pos.x,
        pos.z,
        boundsWidth,
        boundsDepth
      );

      if (p.splitMode === 'elevation') {
        // Slotted Base Tray (fixed at y = 0)
        meshes.push({
          id: `${cell.id}-base`,
          geometry: sharedSlabGeom.clone(),
          material: { kind: 'color', color: p.baseColor, roughness: 0.52, metalness: 0.04 },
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
            patternType: p.continuityMode === 'rotatable' ? motif : p.gridType,
          },
        });

        // Disc buckets: 3 subtle shades if multiShade enabled, else 1 single mesh
        const buckets: Array<0 | 1 | 2> = p.multiShade ? [0, 1, 2] : [0];
        const shadeOffsets = [-0.08, 0.0, 0.06];

        buckets.forEach((bIdx) => {
          const groupDiscs = p.multiShade
            ? discs.filter((d) => d.shadeBucket === bIdx)
            : discs;
          if (groupDiscs.length === 0) return;

          const discGeom = buildDiscArrayGeometry(
            groupDiscs,
            p.baseThickness,
            p.topProfile,
            p.edgeFillet
          );
          const shadeColor = p.multiShade
            ? adjustHexShade(tileColor, shadeOffsets[bIdx])
            : tileColor;

          meshes.push({
            id: `${cell.id}-discs-${bIdx}`,
            geometry: discGeom,
            material: { kind: 'color', color: shadeColor, roughness: 0.42, metalness: 0.05 },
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
              patternType: p.continuityMode === 'rotatable' ? motif : p.gridType,
            },
          });
        });
      } else {
        // Unified Solid Tile (slab + revolved discs seated cleanly with 0.02mm anchor overlap)
        const slabPosAttr = sharedSlabGeom.getAttribute('position');
        const discsGeom = buildDiscArrayGeometry(
          discs,
          p.baseThickness - 0.02,
          p.topProfile,
          p.edgeFillet
        );
        const discsPosAttr = discsGeom.getAttribute('position');

        const merged = new Float32Array(
          slabPosAttr.array.length + discsPosAttr.array.length
        );
        merged.set(slabPosAttr.array as Float32Array, 0);
        merged.set(discsPosAttr.array as Float32Array, slabPosAttr.array.length);
        discsGeom.dispose();

        const unifiedGeom = new THREE.BufferGeometry();
        unifiedGeom.setAttribute('position', new THREE.Float32BufferAttribute(merged, 3));
        unifiedGeom.computeVertexNormals();

        meshes.push({
          id: cell.id,
          geometry: unifiedGeom,
          material: { kind: 'color', color: tileColor, roughness: 0.44, metalness: 0.05 },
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
            patternType: p.continuityMode === 'rotatable' ? motif : p.gridType,
          },
        });
      }
    });

    sharedSlabGeom.dispose();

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
        id: 'discfield-key-single',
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
          'discfield',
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
          (c, r) => `discfield-${c}-${r}`,
          dirMap
        );
      } else if ((config.explodedLift ?? 0) >= 4 && p.cols >= 2) {
        const pitch = p.tileSize + effectiveGap;
        const seamX = -((p.cols - 1) * pitch) / 2 + pitch * 0.5;
        const seamZ = -((p.rows - 1) * pitch) / 2;
        meshes.push({
          id: 'discfield-key-seam-preview',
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
    const p = getDiscFieldParams(config);
    const { positions, boundsWidth, boundsDepth } = getGridWorldPositions(
      p.cols,
      p.rows,
      p.tileSize,
      p.gap
    );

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
        parts: [{ name: 'DiscField_Bowtie_Key', geometry: keyGeom, hexColor: '#38bdf8' }],
        filename: `norholm_discfield_bowtie_key_tol_${p.cTol.toFixed(2)}mm.stl`,
      };
    }

    const parts: ExportPartSpec[] = [];
    const includeBases = target === '3mf' || target === 'base-stl' || target === 'all-stl';
    const includeDiscs = target === '3mf' || target === 'blocks-stl' || target === 'all-stl';

    const sharedSlabGeom = createDiscBaseSlabGeometry(
      p.tileSize,
      p.baseThickness,
      p.cornerRadius,
      p.hasConnector,
      p.cDepth,
      p.cNeck,
      p.cWidth,
      p.cHeight
    );

    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      const motif: DiscFieldSiblingPattern = cell.discPattern ?? 'composed';
      const dir = p.continuityMode === 'rotatable' ? (cell.angleDirection ?? 0) % 4 : 0;
      const rotY = (-dir * Math.PI) / 2;
      const tileColor = resolveDiscTileColor(config, cell);

      const discs = generateDiscsForTile(
        p,
        motif,
        cell.col,
        cell.row,
        pos.x,
        pos.z,
        boundsWidth,
        boundsDepth
      );

      if (p.splitMode === 'elevation') {
        if (includeBases) {
          const bg = sharedSlabGeom.clone();
          if (rotY !== 0) bg.rotateY(rotY);
          bg.translate(pos.x, 0, pos.z);
          parts.push({
            name: `DiscField_Base_${cell.col + 1}x${cell.row + 1}`,
            geometry: bg,
            hexColor: p.baseColor,
          });
        }
        if (includeDiscs) {
          const buckets: Array<0 | 1 | 2> = p.multiShade ? [0, 1, 2] : [0];
          const shadeOffsets = [-0.08, 0.0, 0.06];

          buckets.forEach((bIdx) => {
            const groupDiscs = p.multiShade
              ? discs.filter((d) => d.shadeBucket === bIdx)
              : discs;
            if (groupDiscs.length === 0) return;

            const dg = buildDiscArrayGeometry(
              groupDiscs,
              p.baseThickness,
              p.topProfile,
              p.edgeFillet
            );
            if (rotY !== 0) dg.rotateY(rotY);
            dg.translate(pos.x, 0, pos.z);

            parts.push({
              name: p.multiShade
                ? `DiscField_Discs_${cell.col + 1}x${cell.row + 1}_Tone${bIdx + 1}`
                : `DiscField_Discs_${cell.col + 1}x${cell.row + 1}`,
              geometry: dg,
              hexColor: p.multiShade ? adjustHexShade(tileColor, shadeOffsets[bIdx]) : tileColor,
            });
          });
        }
      } else {
        const slabPosAttr = sharedSlabGeom.getAttribute('position');
        const discsGeom = buildDiscArrayGeometry(
          discs,
          p.baseThickness - 0.02,
          p.topProfile,
          p.edgeFillet
        );
        const discsPosAttr = discsGeom.getAttribute('position');
        const merged = new Float32Array(
          slabPosAttr.array.length + discsPosAttr.array.length
        );
        merged.set(slabPosAttr.array as Float32Array, 0);
        merged.set(discsPosAttr.array as Float32Array, slabPosAttr.array.length);
        discsGeom.dispose();

        const solidGeom = new THREE.BufferGeometry();
        solidGeom.setAttribute('position', new THREE.Float32BufferAttribute(merged, 3));
        solidGeom.computeVertexNormals();
        if (rotY !== 0) solidGeom.rotateY(rotY);
        solidGeom.translate(pos.x, 0, pos.z);

        parts.push({
          name: `DiscField_Tile_${cell.col + 1}x${cell.row + 1}`,
          geometry: solidGeom,
          hexColor: tileColor,
        });
      }
    });

    sharedSlabGeom.dispose();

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

    const baseName = `norholm_discfield_${p.cols}x${p.rows}_${p.gridType}_${p.topProfile}_${p.tileSize}mm`;
    const suffix = target === '3mf' ? '.3mf' : `_${target}.stl`;
    return { parts, filename: `${baseName}${suffix}` };
  },

  computeTelemetry(config: GridConfig, cells: CellData[]): SystemTelemetry {
    const p = getDiscFieldParams(config);
    const { positions, boundsWidth, boundsDepth } = getGridWorldPositions(
      p.cols,
      p.rows,
      p.tileSize,
      p.gap
    );
    let totalDiscs = 0;
    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      totalDiscs += generateDiscsForTile(
        p,
        cell.discPattern ?? 'composed',
        cell.col,
        cell.row,
        pos.x,
        pos.z,
        boundsWidth,
        boundsDepth
      ).length;
    });

    const totalW = Math.round(boundsWidth);
    const totalD = Math.round(boundsDepth);
    const totalKeys = p.hasConnector ? (p.cols - 1) * p.rows + p.cols * (p.rows - 1) : 0;

    const items: TelemetryChip[] = [
      { label: 'Matrix', value: `${p.cols}×${p.rows} (${p.cols * p.rows} tiles)` },
      { label: 'Discs', value: `${totalDiscs} (${p.discDiameter.toFixed(0)}mm)`, accent: 'cyan' },
      {
        label: 'Profile',
        value: `${p.topProfile} · ${p.edgeFillet.toFixed(1)}mm fillet`,
        accent: 'amber',
      },
      {
        label: 'Jitter',
        value: `±${Math.round(p.jitterX * 100)}% / ±${Math.round(p.jitterY * 100)}%`,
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
      heightsSummary: `${p.gridType} · ${p.topProfile}`,
      presetsSummary: p.continuityMode === 'rotatable' ? 'Siblings +90°' : 'Global Field',
      heightsSectionTitle: 'Grid, Disc Profile & Composition',
      presetsSectionTitle: 'Sibling Motifs & Style Presets',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: p.splitMode === 'elevation' || p.hasConnector,
      supportsColorPalette: true,
      customExportLabels: {
        baseTitle: p.splitMode === 'elevation' ? 'Base Trays Only (STL)' : 'Tiles Only (STL)',
        baseSubtitle:
          p.splitMode === 'elevation'
            ? `${p.cols * p.rows} slotted backing trays`
            : `${p.cols * p.rows} monolithic disc relief tiles`,
        blocksTitle:
          p.splitMode === 'elevation' ? 'Raised Discs Only (STL)' : 'Tiles Only (STL)',
        blocksSubtitle:
          p.splitMode === 'elevation'
            ? `${totalDiscs} sculpted AMS discs`
            : `${p.cols * p.rows} disc field tiles`,
        allTitle: 'Complete Assembly (STL)',
        allSubtitle: 'All tiles & bowtie seam keys combined',
      },
    };
  },
};
