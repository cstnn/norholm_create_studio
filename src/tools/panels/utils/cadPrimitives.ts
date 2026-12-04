/**
 * cadPrimitives.ts
 * Shared procedural CAD math, tolerance helpers, and reusable Three.js geometry primitives
 * consumed across modular tile system generator backends.
 */

import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GridConfig, GridDerivedMetrics } from '../types/grid';
import { PreviewMeshSpec } from '../systems/types';

export const DEFAULT_LIGHT_GRAY = '#b5bab2';

export const ALL_FILAMENT_COLORS = [
  { name: 'Safety Orange', hex: '#f97316' },
  { name: 'Cobalt Blue', hex: '#2563eb' },
  { name: 'Cyber Lime', hex: '#84cc16' },
  { name: 'Signal Yellow', hex: '#eab308' },
  { name: 'Warm Light Gray', hex: '#b5bab2' },
  { name: 'Stealth Gray', hex: '#475569' },
  { name: 'Crimson Red', hex: '#ef4444' },
  { name: 'Teal Cyan', hex: '#06b6d4' },
] as const;

export const ALL_FILAMENTS = ALL_FILAMENT_COLORS.map((c) => c.hex);

/**
 * Computes derived dimensional metrics for square-grid panel systems.
 */
export function computeDerivedMetrics(config: GridConfig): GridDerivedMetrics {
  const { dimensions, tolerance } = config;
  const { width, depth, pitch, outerRim, dividerWidth } = dimensions;

  const cols = Math.max(1, Math.round(width / pitch));
  const rows = Math.max(1, Math.round(depth / pitch));

  const actualWidth = width;
  const actualDepth = depth;

  const socketWidth = (actualWidth - 2 * outerRim - (cols - 1) * dividerWidth) / cols;
  const socketDepth = (actualDepth - 2 * outerRim - (rows - 1) * dividerWidth) / rows;

  const blockWidth = Math.max(5, socketWidth - 2 * tolerance);
  const blockDepth = Math.max(5, socketDepth - 2 * tolerance);

  return {
    cols,
    rows,
    socketWidth,
    socketDepth,
    blockWidth,
    blockDepth,
    totalBlocks: cols * rows,
    actualWidth,
    actualDepth,
  };
}

/**
 * Generates the socket center coordinates in 3D world space (centered at X=0, Z=0).
 */
export function getSocketCenter(
  col: number,
  row: number,
  metrics: GridDerivedMetrics,
  dimensions: GridConfig['dimensions']
): { x: number; z: number } {
  const { outerRim, dividerWidth } = dimensions;
  const { actualWidth, actualDepth, socketWidth, socketDepth } = metrics;

  const startX = -actualWidth / 2 + outerRim;
  const startZ = -actualDepth / 2 + outerRim;

  const x = startX + col * (socketWidth + dividerWidth) + socketWidth / 2;
  const z = startZ + row * (socketDepth + dividerWidth) + socketDepth / 2;

  return { x, z };
}

/**
 * Returns active tier indices based on enableTier2, enableTier3, and enableTier4 flags.
 */
export function getActiveTierIndices(config: GridConfig): number[] {
  if (config.enableTier2 === false) {
    return [0]; // 1 Height mode: only Tier 1 is active (default)
  }
  const active = [0, 1];
  if (config.enableTier3) active.push(2);
  if (config.enableTier4) active.push(3);
  return active;
}

/**
 * Safely merges multiple BufferGeometries, ensuring compatible attributes and non-indexed buffers.
 */
export function safeMergeGeometries(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geometries.length === 0) return new THREE.BufferGeometry();
  if (geometries.length === 1) return geometries[0].clone();

  const prepared: THREE.BufferGeometry[] = [];
  try {
    for (const g of geometries) {
      const nonIndexed = g.index ? g.toNonIndexed() : g.clone();
      const cleanGeom = new THREE.BufferGeometry();
      const pos = nonIndexed.getAttribute('position');
      if (pos) {
        cleanGeom.setAttribute('position', pos.clone());
      }
      prepared.push(cleanGeom);
      nonIndexed.dispose();
    }

    const merged = BufferGeometryUtils.mergeGeometries(prepared, false);
    if (!merged) {
      console.warn('mergeGeometries returned null, falling back to first geometry');
      return geometries[0].clone();
    }
    merged.computeVertexNormals();
    return merged;
  } finally {
    for (const p of prepared) {
      p.dispose();
    }
  }
}

/**
 * Creates a 2D plus (+) cross path for the pocket cutout.
 */
export function createPlusCrossHolePath(span: number, thickness: number): THREE.Path {
  const path = new THREE.Path();
  const hs = span / 2;
  const ht = thickness / 2;

  path.moveTo(-ht, -hs);
  path.lineTo(ht, -hs);
  path.lineTo(ht, -ht);
  path.lineTo(hs, -ht);
  path.lineTo(hs, ht);
  path.lineTo(ht, ht);
  path.lineTo(ht, hs);
  path.lineTo(-ht, hs);
  path.lineTo(-ht, ht);
  path.lineTo(-hs, ht);
  path.lineTo(-hs, -ht);
  path.lineTo(-ht, -ht);
  path.closePath();

  return path;
}

/**
 * Creates a 2D plus (+) cross shape for the base plate connector.
 */
export function createPlusCrossShape(
  span: number,
  thickness: number,
  holeRadius: number = 0
): THREE.Shape {
  const shape = new THREE.Shape();
  const hs = span / 2;
  const ht = thickness / 2;

  shape.moveTo(-ht, -hs);
  shape.lineTo(ht, -hs);
  shape.lineTo(ht, -ht);
  shape.lineTo(hs, -ht);
  shape.lineTo(hs, ht);
  shape.lineTo(ht, ht);
  shape.lineTo(ht, hs);
  shape.lineTo(-ht, hs);
  shape.lineTo(-ht, ht);
  shape.lineTo(-hs, ht);
  shape.lineTo(-hs, -ht);
  shape.lineTo(-ht, -ht);
  shape.closePath();

  if (holeRadius > 0) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, holeRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  return shape;
}

/**
 * Calculates the shared nominal span of the plus (+) cross connector.
 * Uses socketWidth/socketDepth as the canonical baseplate nominal dimension and safely
 * bounds the arm tips inside blockWidth/blockDepth with solid perimeter wall margin (>= 1.2mm/side).
 */
export function getPlusConnectorSpan(
  metrics: GridDerivedMetrics,
  connectorTolerance: number = 0.10
): number {
  const maxBySocket = Math.min(metrics.socketWidth, metrics.socketDepth) * 0.85;
  const maxByWall = Math.min(metrics.blockWidth, metrics.blockDepth) - 2.6 - 2 * connectorTolerance;
  return Math.max(6.0, Math.min(20, maxBySocket, maxByWall));
}

/**
 * Calculates the maximum allowed height of the plus (+) cross connector:
 * Up to 70% of the height of the smallest active cube, further bounded for Angled Tiles
 * so the sloped low corner retains >= 1.5mm solid roof above the +1.0mm axial clearance ceiling.
 */
export function getPlusConnectorMaxHeight(config: GridConfig): number {
  let maxH: number;
  if (config.panelSystem === 'angled') {
    const metrics = computeDerivedMetrics(config);
    const hw = Math.max(2.0, (metrics.blockWidth - 0.2) / 2);
    const baseH = config.cubeBaseHeight ?? 18.0;
    const cutAngle = Math.max(0, Math.min(55, config.cutAngle ?? 25.0));
    const wallH = config.dimensions.wallHeight;
    const deltaH = 2 * hw * Math.tan((cutAngle * Math.PI) / 180);
    const yLow = Math.max(wallH + 3.0, wallH + baseH - deltaH / 2);
    const maxBy70 = Math.round(baseH * 0.70 * 10) / 10;
    const maxBySlope = Math.floor((yLow - 2.5) * 10) / 10;
    maxH = Math.min(maxBy70, maxBySlope);
  } else {
    const activeIndices = getActiveTierIndices(config);
    const activeHeights = activeIndices.map((i) => config.heightTiers[i]);
    const minCubeHeight = Math.min(...activeHeights);
    maxH = Math.round(minCubeHeight * 0.70 * 10) / 10;
  }
  return Math.max(1.0, maxH);
}

/**
 * Calculates the active height of the plus (+) cross connector:
 * User-configurable via slider between 1.0mm and max safe connector height.
 */
export function getPlusConnectorHeight(config: GridConfig): number {
  const maxH = getPlusConnectorMaxHeight(config);
  if (config.connectorHeight !== undefined && !isNaN(config.connectorHeight)) {
    return Math.max(1.0, Math.min(maxH, config.connectorHeight));
  }
  return maxH;
}

/**
 * Generates 12 counter-clockwise 2D points for a plus (+) cross centered at origin (0, 0).
 */
export function getPlusCrossPoints(span: number, thick: number): THREE.Vector2[] {
  const hs = span / 2;
  const ht = thick / 2;
  return [
    new THREE.Vector2(ht, -hs),
    new THREE.Vector2(ht, -ht),
    new THREE.Vector2(hs, -ht),
    new THREE.Vector2(hs, ht),
    new THREE.Vector2(ht, ht),
    new THREE.Vector2(ht, hs),
    new THREE.Vector2(-ht, hs),
    new THREE.Vector2(-ht, ht),
    new THREE.Vector2(-hs, ht),
    new THREE.Vector2(-hs, -ht),
    new THREE.Vector2(-ht, -ht),
    new THREE.Vector2(-ht, -hs),
  ];
}

/**
 * Creates an exact, watertight male plus (+) connector boss with lead-in chamfer.
 */
export function createTaperedPlusConnectorGeometry(
  span: number,
  thick: number,
  totalHeight: number,
  holeRadius: number = 0
): THREE.BufferGeometry {
  const chamferHeight = Math.min(1.4, Math.max(0.5, totalHeight * 0.40));
  const baseHeight = Math.max(0.1, totalHeight - chamferHeight);
  const chamferInset = Math.min(0.85, (thick / 2) * 0.58, chamferHeight * 0.75);

  const basePoints = getPlusCrossPoints(span, thick);
  const topPoints = getPlusCrossPoints(
    Math.max(thick * 1.2, span - 2 * chamferInset),
    Math.max(0.8, thick - 2 * chamferInset)
  );

  const baseShape = createPlusCrossShape(span, thick, holeRadius);
  const topShape = createPlusCrossShape(
    Math.max(thick * 1.2, span - 2 * chamferInset),
    Math.max(0.8, thick - 2 * chamferInset),
    holeRadius
  );

  const geometries: THREE.BufferGeometry[] = [];

  const botGeom = new THREE.ShapeGeometry(baseShape);
  botGeom.rotateX(Math.PI / 2);
  geometries.push(botGeom);

  const topGeom = new THREE.ShapeGeometry(topShape);
  topGeom.rotateX(-Math.PI / 2);
  topGeom.translate(0, totalHeight, 0);
  geometries.push(topGeom);

  const sidePositions: number[] = [];

  const addQuad = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3
  ) => {
    sidePositions.push(p0.x, p0.y, p0.z);
    sidePositions.push(p3.x, p3.y, p3.z);
    sidePositions.push(p1.x, p1.y, p1.z);

    sidePositions.push(p1.x, p1.y, p1.z);
    sidePositions.push(p3.x, p3.y, p3.z);
    sidePositions.push(p2.x, p2.y, p2.z);
  };

  const N = basePoints.length;
  for (let i = 0; i < N; i++) {
    const next = (i + 1) % N;
    const bp0 = basePoints[i];
    const bp1 = basePoints[next];
    const tp0 = topPoints[i];
    const tp1 = topPoints[next];

    const v0 = new THREE.Vector3(bp0.x, 0, bp0.y);
    const v1 = new THREE.Vector3(bp1.x, 0, bp1.y);
    const v2 = new THREE.Vector3(bp1.x, baseHeight, bp1.y);
    const v3 = new THREE.Vector3(bp0.x, baseHeight, bp0.y);
    addQuad(v0, v1, v2, v3);

    const c0 = v3;
    const c1 = v2;
    const c2 = new THREE.Vector3(tp1.x, totalHeight, tp1.y);
    const c3 = new THREE.Vector3(tp0.x, totalHeight, tp0.y);
    addQuad(c0, c1, c2, c3);
  }

  if (holeRadius > 0) {
    const segs = 24;
    for (let j = 0; j < segs; j++) {
      const a0 = (j / segs) * Math.PI * 2;
      const a1 = ((j + 1) / segs) * Math.PI * 2;

      const x0 = holeRadius * Math.cos(a0);
      const z0 = holeRadius * Math.sin(a0);
      const x1 = holeRadius * Math.cos(a1);
      const z1 = holeRadius * Math.sin(a1);

      const h0 = new THREE.Vector3(x0, 0, z0);
      const h1 = new THREE.Vector3(x1, 0, z1);
      const h2 = new THREE.Vector3(x1, totalHeight, z1);
      const h3 = new THREE.Vector3(x0, totalHeight, z0);

      sidePositions.push(h0.x, h0.y, h0.z);
      sidePositions.push(h1.x, h1.y, h1.z);
      sidePositions.push(h3.x, h3.y, h3.z);

      sidePositions.push(h1.x, h1.y, h1.z);
      sidePositions.push(h2.x, h2.y, h2.z);
      sidePositions.push(h3.x, h3.y, h3.z);
    }
  }

  const wallsGeom = new THREE.BufferGeometry();
  wallsGeom.setAttribute('position', new THREE.Float32BufferAttribute(sidePositions, 3));
  wallsGeom.computeVertexNormals();
  geometries.push(wallsGeom);

  return safeMergeGeometries(geometries);
}

/**
 * Calculates screw hole mounting positions in the outer corners of the 4 corner sockets.
 */
export function getCornerScrewHolePositions(
  metrics: GridDerivedMetrics,
  dimensions: GridConfig['dimensions']
): { x: number; z: number }[] {
  const { cols, rows, socketWidth, socketDepth } = metrics;
  const offsetDistanceX = Math.max(6.0, socketWidth / 2 - 7.0);
  const offsetDistanceZ = Math.max(6.0, socketDepth / 2 - 7.0);

  const c00 = getSocketCenter(0, 0, metrics, dimensions);
  const c10 = getSocketCenter(cols - 1, 0, metrics, dimensions);
  const c01 = getSocketCenter(0, rows - 1, metrics, dimensions);
  const c11 = getSocketCenter(cols - 1, rows - 1, metrics, dimensions);

  return [
    { x: c00.x - offsetDistanceX, z: c00.z - offsetDistanceZ },
    { x: c10.x + offsetDistanceX, z: c10.z - offsetDistanceZ },
    { x: c01.x - offsetDistanceX, z: c01.z + offsetDistanceZ },
    { x: c11.x + offsetDistanceX, z: c11.z + offsetDistanceZ },
  ];
}

/**
 * Generates the shared Square Base Plate geometry (used by Elevation & Angled Square Plate systems).
 */
export function createBasePlateGeometry(
  config: GridConfig,
  metrics: GridDerivedMetrics
): THREE.BufferGeometry {
  const { dimensions, showScrewHoles, showConnectorCross, showCenterGusset } = config;
  const { outerRim, dividerWidth, wallHeight, floorHeight } = dimensions;
  const { actualWidth, actualDepth, cols, rows, socketWidth, socketDepth } = metrics;

  const geometries: THREE.BufferGeometry[] = [];
  const screwHolePositions = getCornerScrewHolePositions(metrics, dimensions);

  const fhw = actualWidth / 2;
  const fhd = actualDepth / 2;

  // 1. Continuous Outer Rim + Divider Lattice Frame (0 .. floorHeight + wallHeight)
  // Built from exact Cartesian grid cells in XZ for guaranteed 0 boundary & 0 non-manifold edges.
  const totalPlateH = floorHeight + wallHeight;
  const xIntervals: Array<{ a: number; b: number; isHole: boolean }> = [];
  const zIntervals: Array<{ a: number; b: number; isHole: boolean }> = [];

  if (dividerWidth > 0.05) {
    let curX = -fhw;
    for (let c = 0; c < cols; c++) {
      const cx = getSocketCenter(c, 0, metrics, dimensions).x;
      const xL = cx - socketWidth / 2;
      const xR = cx + socketWidth / 2;
      if (xL - curX > 1e-4) xIntervals.push({ a: curX, b: xL, isHole: false });
      if (xR - xL > 1e-4) xIntervals.push({ a: xL, b: xR, isHole: true });
      curX = xR;
    }
    if (fhw - curX > 1e-4) xIntervals.push({ a: curX, b: fhw, isHole: false });

    let curZ = -fhd;
    for (let r = 0; r < rows; r++) {
      const cz = getSocketCenter(0, r, metrics, dimensions).z;
      const zL = cz - socketDepth / 2;
      const zR = cz + socketDepth / 2;
      if (zL - curZ > 1e-4) zIntervals.push({ a: curZ, b: zL, isHole: false });
      if (zR - zL > 1e-4) zIntervals.push({ a: zL, b: zR, isHole: true });
      curZ = zR;
    }
    if (fhd - curZ > 1e-4) zIntervals.push({ a: curZ, b: fhd, isHole: false });
  } else {
    const inW = Math.max(2, fhw - outerRim);
    const inD = Math.max(2, fhd - outerRim);
    if (-inW - -fhw > 1e-4) xIntervals.push({ a: -fhw, b: -inW, isHole: false });
    xIntervals.push({ a: -inW, b: inW, isHole: true });
    if (fhw - inW > 1e-4) xIntervals.push({ a: inW, b: fhw, isHole: false });

    if (-inD - -fhd > 1e-4) zIntervals.push({ a: -fhd, b: -inD, isHole: false });
    zIntervals.push({ a: -inD, b: inD, isHole: true });
    if (fhd - inD > 1e-4) zIntervals.push({ a: inD, b: fhd, isHole: false });
  }

  const nxC = xIntervals.length;
  const nzC = zIntervals.length;
  const isFrameSolid = (ix: number, iz: number) =>
    ix >= 0 && ix < nxC && iz >= 0 && iz < nzC && !(xIntervals[ix].isHole && zIntervals[iz].isHole);

  const framePos: number[] = [];
  for (let ix = 0; ix < nxC; ix++) {
    const { a: x0, b: x1 } = xIntervals[ix];
    for (let iz = 0; iz < nzC; iz++) {
      if (!isFrameSolid(ix, iz)) continue;
      const { a: z0, b: z1 } = zIntervals[iz];

      // Top (+Y) at y = totalPlateH
      pushTriChecked(framePos, [x0, totalPlateH, z0], [x0, totalPlateH, z1], [x1, totalPlateH, z1], [0, 1, 0]);
      pushTriChecked(framePos, [x0, totalPlateH, z0], [x1, totalPlateH, z1], [x1, totalPlateH, z0], [0, 1, 0]);
      // Bottom (-Y) at y = 0
      pushTriChecked(framePos, [x0, 0, z0], [x1, 0, z1], [x0, 0, z1], [0, -1, 0]);
      pushTriChecked(framePos, [x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [0, -1, 0]);

      // Boundary walls against air/holes
      if (!isFrameSolid(ix - 1, iz)) {
        pushTriChecked(framePos, [x0, 0, z0], [x0, 0, z1], [x0, totalPlateH, z1], [-1, 0, 0]);
        pushTriChecked(framePos, [x0, 0, z0], [x0, totalPlateH, z1], [x0, totalPlateH, z0], [-1, 0, 0]);
      }
      if (!isFrameSolid(ix + 1, iz)) {
        pushTriChecked(framePos, [x1, 0, z0], [x1, totalPlateH, z1], [x1, 0, z1], [1, 0, 0]);
        pushTriChecked(framePos, [x1, 0, z0], [x1, totalPlateH, z0], [x1, totalPlateH, z1], [1, 0, 0]);
      }
      if (!isFrameSolid(ix, iz - 1)) {
        pushTriChecked(framePos, [x0, 0, z0], [x1, totalPlateH, z0], [x1, 0, z0], [0, 0, -1]);
        pushTriChecked(framePos, [x0, 0, z0], [x0, totalPlateH, z0], [x1, totalPlateH, z0], [0, 0, -1]);
      }
      if (!isFrameSolid(ix, iz + 1)) {
        pushTriChecked(framePos, [x0, 0, z1], [x1, 0, z1], [x1, totalPlateH, z1], [0, 0, 1]);
        pushTriChecked(framePos, [x0, 0, z1], [x1, totalPlateH, z1], [x0, totalPlateH, z1], [0, 0, 1]);
      }
    }
  }
  const frameGeom = new THREE.BufferGeometry();
  frameGeom.setAttribute('position', new THREE.Float32BufferAttribute(framePos, 3));
  frameGeom.computeVertexNormals();
  geometries.push(frameGeom);

  // 2. Interior Floor Slab (inset slightly inside outerRim when outerRim > 0.2 so vertices never weld to rim boundary edges)
  const floorOverlap = outerRim > 0.2 ? Math.min(0.1, outerRim * 0.25) : -0.02;
  const flW = Math.max(2, fhw - outerRim + floorOverlap);
  const flD = Math.max(2, fhd - outerRim + floorOverlap);

  if (showScrewHoles) {
    const shaftRadius = 1.7;
    const headRadius = 3.2;
    const lowerH = Math.min(1.0, floorHeight * 0.4);

    // Build continuous countersunk floor slab (0 .. floorHeight) without horizontal seam splits
    const rebuiltPositions: number[] = [];
    const pushTriR = (
      p1: [number, number, number],
      p2: [number, number, number],
      p3: [number, number, number],
      dir: [number, number, number]
    ) => {
      const ax = p2[0] - p1[0], ay = p2[1] - p1[1], az = p2[2] - p1[2];
      const bx = p3[0] - p1[0], by = p3[1] - p1[1], bz = p3[2] - p1[2];
      const nx = ay * bz - az * by;
      const ny = az * bx - ax * bz;
      const nz = ax * by - ay * bx;
      if (nx * dir[0] + ny * dir[1] + nz * dir[2] < 0) {
        rebuiltPositions.push(...p1, ...p3, ...p2);
      } else {
        rebuiltPositions.push(...p1, ...p2, ...p3);
      }
    };
    const polySegs = 24;
    const makePolyHole = (cx: number, cz: number, r: number) => {
      const hole = new THREE.Path();
      for (let k = 0; k < polySegs; k++) {
        const ang = -(k / polySegs) * Math.PI * 2;
        const hx = cx + r * Math.cos(ang);
        const hy = -cz + r * Math.sin(ang);
        if (k === 0) hole.moveTo(hx, hy);
        else hole.lineTo(hx, hy);
      }
      hole.closePath();
      return hole;
    };
    const emitPolyCapY = (s: THREE.Shape, y: number, ny: number) => {
      const g = new THREE.ShapeGeometry(s);
      const pos = g.attributes.position;
      const idx = g.index;
      if (idx) {
        for (let i = 0; i < idx.count; i += 3) {
          const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
          pushTriR(
            [pos.getX(a), y, -pos.getY(a)],
            [pos.getX(b), y, -pos.getY(b)],
            [pos.getX(c), y, -pos.getY(c)],
            [0, ny, 0]
          );
        }
      }
      g.dispose();
    };

    const pBotS = new THREE.Shape();
    pBotS.moveTo(-flW, -flD);
    pBotS.lineTo(flW, -flD);
    pBotS.lineTo(flW, flD);
    pBotS.lineTo(-flW, flD);
    pBotS.closePath();
    screwHolePositions.forEach((c) => pBotS.holes.push(makePolyHole(c.x, c.z, shaftRadius)));
    emitPolyCapY(pBotS, 0, -1);

    const pTopS = new THREE.Shape();
    pTopS.moveTo(-flW, -flD);
    pTopS.lineTo(flW, -flD);
    pTopS.lineTo(flW, flD);
    pTopS.lineTo(-flW, flD);
    pTopS.closePath();
    screwHolePositions.forEach((c) => pTopS.holes.push(makePolyHole(c.x, c.z, headRadius)));
    emitPolyCapY(pTopS, floorHeight, 1);

    const flRect: [number, number][] = [
      [-flW, -flD],
      [flW, -flD],
      [flW, flD],
      [-flW, flD],
    ];
    const flNormals: [number, number, number][] = [
      [0, 0, -1],
      [1, 0, 0],
      [0, 0, 1],
      [-1, 0, 0],
    ];
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      const [x0, z0] = flRect[i];
      const [x1, z1] = flRect[next];
      pushTriR([x0, 0, z0], [x1, 0, z1], [x1, floorHeight, z1], flNormals[i]);
      pushTriR([x0, 0, z0], [x1, floorHeight, z1], [x0, floorHeight, z0], flNormals[i]);
    }

    screwHolePositions.forEach((coord) => {
      for (let k = 0; k < polySegs; k++) {
        const kn = (k + 1) % polySegs;
        const a0 = -(k / polySegs) * Math.PI * 2;
        const a1 = -(kn / polySegs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = -Math.sin(a0);
        const c1 = Math.cos(a1), s1 = -Math.sin(a1);
        const inDir: [number, number, number] = [-(c0 + c1), 0, -(s0 + s1)];

        const sx0 = coord.x + shaftRadius * c0, sz0 = coord.z + shaftRadius * s0;
        const sx1 = coord.x + shaftRadius * c1, sz1 = coord.z + shaftRadius * s1;
        const hx0 = coord.x + headRadius * c0, hz0 = coord.z + headRadius * s0;
        const hx1 = coord.x + headRadius * c1, hz1 = coord.z + headRadius * s1;

        // Shaft bore (0 .. lowerH)
        pushTriR([sx0, 0, sz0], [sx1, 0, sz1], [sx1, lowerH, sz1], inDir);
        pushTriR([sx0, 0, sz0], [sx1, lowerH, sz1], [sx0, lowerH, sz0], inDir);

        // Flat countersink shelf at y = lowerH (+Y normal)
        pushTriR([sx0, lowerH, sz0], [sx1, lowerH, sz1], [hx1, lowerH, hz1], [0, 1, 0]);
        pushTriR([sx0, lowerH, sz0], [hx1, lowerH, hz1], [hx0, lowerH, hz0], [0, 1, 0]);

        // Head bore (lowerH .. floorHeight)
        pushTriR([hx0, lowerH, hz0], [hx1, lowerH, hz1], [hx1, floorHeight, hz1], inDir);
        pushTriR([hx0, lowerH, hz0], [hx1, floorHeight, hz1], [hx0, floorHeight, hz0], inDir);
      }
    });

    const floorGeom = new THREE.BufferGeometry();
    floorGeom.setAttribute('position', new THREE.Float32BufferAttribute(rebuiltPositions, 3));
    floorGeom.computeVertexNormals();
    geometries.push(floorGeom);
  } else {
    const floorGeom = new THREE.BoxGeometry(2 * flW, floorHeight, 2 * flD);
    floorGeom.translate(0, floorHeight / 2, 0);
    geometries.push(floorGeom);
  }

  if (showConnectorCross && config.mode === 'modular') {
    const crossSpan = getPlusConnectorSpan(metrics, config.connectorTolerance);
    const crossThick = 3.0;
    const crossHeight = getPlusConnectorHeight(config);

    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const center = getSocketCenter(c, r, metrics, dimensions);
        const connectorGeom = createTaperedPlusConnectorGeometry(
          crossSpan,
          crossThick,
          crossHeight,
          0
        );
        connectorGeom.translate(center.x, floorHeight, center.z);
        geometries.push(connectorGeom);
      }
    }
  }

  if (showCenterGusset && cols > 1 && rows > 1 && dividerWidth > 0.05) {
    const gussetSize = dividerWidth * 2.0;
    const rimY = floorHeight + wallHeight / 2;
    for (let c = 1; c < cols; c++) {
      const x = -actualWidth / 2 + outerRim + c * socketWidth + (c - 0.5) * dividerWidth;
      for (let r = 1; r < rows; r++) {
        const z = -actualDepth / 2 + outerRim + r * socketDepth + (r - 0.5) * dividerWidth;
        const diamondGeom = new THREE.CylinderGeometry(
          gussetSize / 2,
          gussetSize / 2,
          wallHeight,
          4
        );
        diamondGeom.rotateY(Math.PI / 4);
        diamondGeom.translate(x, rimY, z);
        geometries.push(diamondGeom);
      }
    }
  }

  return safeMergeGeometries(geometries);
}

function pushTriChecked(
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
 * Builds an exact 100% 2-manifold Dual Ducktail Interlocking Key (|><|) with:
 * - Zero outward ExtrudeGeometry bevel expansion (strict inward top chamfer only).
 * - Exact perpendicular dovetail flank inset: tolerance * sqrt(1 + slope^2).
 * - Parallel seam-reveal waist bridge across [-gap/2, +gap/2] so wings never flare into tile mouths.
 * - Strict bed-flush base (y = 0) and guaranteed vertical pocket clearance >= max(0.25, tolerance).
 */
export function createDualDucktailKeyGeometry(
  pocketDepth: number = 8.0,
  pocketNeck: number = 6.0,
  pocketWidth: number = 14.0,
  pocketHeight: number = 6.0,
  tolerance: number = 0.15,
  gap: number = 0.0
): THREE.BufferGeometry {
  const tol = Math.max(0.01, tolerance);
  const dFem = Math.max(2.0, pocketDepth);
  const wnFem = Math.max(1.2, pocketNeck * 0.5);
  const wbFem = Math.max(wnFem + 0.5, pocketWidth * 0.5);

  const slope = (wbFem - wnFem) / dFem;
  const secAlpha = Math.sqrt(1 + slope * slope);

  // Strict inward male dimensions guaranteeing >= tol perpendicular clearance on every wall
  const wnMale = Math.max(0.45, wnFem - tol * secAlpha);
  const dMale = Math.max(1.2, dFem - tol);
  const wbMale = Math.max(wnMale + 0.12, wbFem - slope * tol - tol * secAlpha);

  const hg = Math.max(0, gap) * 0.5;
  const hasBridge = hg > 1e-4;
  const hxTip = hg + dMale;

  const vClearance = Math.max(0.25, tol);
  const hMale = Math.max(1.5, pocketHeight - vClearance);
  const chamferH = Math.min(0.38, hMale * 0.18);
  const chamferIn = Math.min(0.30, chamferH, wnMale * 0.25);
  const yShoulder = Math.max(0.2, hMale - chamferH);

  // Top inset contour using exact inward perpendicular miter
  const wnTop = Math.max(0.25, wnMale - chamferIn);
  const uBridgeTop = hasBridge && slope > 1e-5
    ? chamferIn * (secAlpha - 1) / slope
    : 0;
  const hgTop = hg + uBridgeTop;
  const hxTipTop = Math.max(hgTop + 0.5, hxTip - chamferIn);
  const wbTop = Math.max(
    wnTop + 0.08,
    wnFem + slope * Math.max(0, dMale - chamferIn) - (tol + chamferIn) * secAlpha
  );

  // Build symmetric CCW boundary loops (viewed from +Y: Bottom-Left -> Bottom-Right -> Top-Right -> Top-Left)
  const buildLoop = (xTip: number, xWaist: number, zTip: number, zWaist: number): Array<[number, number]> =>
    hasBridge
      ? [
          [-xTip, zTip],
          [-xWaist, zWaist],
          [xWaist, zWaist],
          [xTip, zTip],
          [xTip, -zTip],
          [xWaist, -zWaist],
          [-xWaist, -zWaist],
          [-xTip, -zTip],
        ]
      : [
          [-xTip, zTip],
          [0, zWaist],
          [xTip, zTip],
          [xTip, -zTip],
          [0, -zWaist],
          [-xTip, -zTip],
        ];

  const baseLoop = buildLoop(hxTip, hg, wbMale, wnMale);
  const topLoop = buildLoop(hxTipTop, hgTop, wbTop, wnTop);

  const positions: number[] = [];

  const emitCap = (
    xTip: number,
    xWaist: number,
    zTip: number,
    zWaist: number,
    y: number,
    dir: [number, number, number]
  ) => {
    const emitQuad = (x0: number, z0: number, x1: number, z1: number) => {
      const p00: [number, number, number] = [x0, y, -z0];
      const p01: [number, number, number] = [x0, y, z0];
      const p11: [number, number, number] = [x1, y, z1];
      const p10: [number, number, number] = [x1, y, -z1];
      pushTriChecked(positions, p00, p01, p11, dir);
      pushTriChecked(positions, p00, p11, p10, dir);
    };

    // Left wing trapezoid [-xTip .. -xWaist]
    emitQuad(-xTip, zTip, -xWaist, zWaist);
    // Optional straight center waist bridge [-xWaist .. +xWaist]
    if (xWaist > 1e-5) {
      emitQuad(-xWaist, zWaist, xWaist, zWaist);
    }
    // Right wing trapezoid [+xWaist .. +xTip]
    emitQuad(xWaist, zWaist, xTip, zTip);
  };

  // Bottom cap (y = 0, -Y) and top cap (y = hMale, +Y)
  emitCap(hxTip, hg, wbMale, wnMale, 0, [0, -1, 0]);
  emitCap(hxTipTop, hgTop, wbTop, wnTop, hMale, [0, 1, 0]);

  // Vertical perimeter + inward top chamfer skirt
  const n = baseLoop.length;
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    const [ax, az] = baseLoop[i];
    const [bx, bz] = baseLoop[next];
    const [tax, taz] = topLoop[i];
    const [tbx, tbz] = topLoop[next];

    const outNorm: [number, number, number] = [-(bz - az), 0, bx - ax];

    const v0: [number, number, number] = [ax, 0, az];
    const v1: [number, number, number] = [bx, 0, bz];
    const v2: [number, number, number] = [bx, yShoulder, bz];
    const v3: [number, number, number] = [ax, yShoulder, az];
    pushTriChecked(positions, v0, v1, v2, outNorm);
    pushTriChecked(positions, v0, v2, v3, outNorm);

    const c2: [number, number, number] = [tbx, hMale, tbz];
    const c3: [number, number, number] = [tax, hMale, taz];
    const bevelNorm: [number, number, number] = [-(bz - az), 1, bx - ax];
    pushTriChecked(positions, v3, v2, c2, bevelNorm);
    pushTriChecked(positions, v3, c2, c3, bevelNorm);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds visual debug mating surface geometry (yellow) for one or more Dual Ducktail
 * female pockets from edge mouth definitions in tile-local coordinates.
 */
export function createDucktailPocketsDebugGeometry(
  pockets: Array<{
    mx: number;
    mz: number;
    inX: number;
    inZ: number;
    tx: number;
    tz: number;
  }>,
  dPocket: number,
  wNeck: number,
  wBase: number,
  hSlot: number
): THREE.BufferGeometry {
  const hn = wNeck * 0.5;
  const hb = wBase * 0.5;
  const positions: number[] = [];

  for (const p of pockets) {
    const k0: [number, number] = [p.mx - hn * p.tx, p.mz - hn * p.tz];
    const k1: [number, number] = [p.mx + hn * p.tx, p.mz + hn * p.tz];
    const k2: [number, number] = [
      p.mx + dPocket * p.inX + hb * p.tx,
      p.mz + dPocket * p.inZ + hb * p.tz,
    ];
    const k3: [number, number] = [
      p.mx + dPocket * p.inX - hb * p.tx,
      p.mz + dPocket * p.inZ - hb * p.tz,
    ];

    const addWall = (a: [number, number], b: [number, number], norm: [number, number, number]) => {
      pushTriChecked(positions, [a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], hSlot, b[1]], norm);
      pushTriChecked(positions, [a[0], 0, a[1]], [b[0], hSlot, b[1]], [a[0], hSlot, a[1]], norm);
    };

    // Three inner mating walls facing into the pocket void
    const wallNorm = (a: [number, number], b: [number, number]): [number, number, number] => [
      -(b[1] - a[1]),
      0,
      b[0] - a[0],
    ];
    addWall(k0, k3, wallNorm(k0, k3));
    addWall(k3, k2, wallNorm(k3, k2));
    addWall(k2, k1, wallNorm(k2, k1));

    // Pocket roof ceiling at y = hSlot facing -Y
    pushTriChecked(
      positions,
      [k0[0], hSlot, k0[1]],
      [k2[0], hSlot, k2[1]],
      [k1[0], hSlot, k1[1]],
      [0, -1, 0]
    );
    pushTriChecked(
      positions,
      [k0[0], hSlot, k0[1]],
      [k3[0], hSlot, k3[1]],
      [k2[0], hSlot, k2[1]],
      [0, -1, 0]
    );
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Convenience helper for standard 4-sided square tiles centered at (0,0) in local XZ.
 */
export function createSquareTileDucktailDebugGeometry(
  tileSize: number,
  dPocket: number,
  wNeck: number,
  wBase: number,
  hSlot: number
): THREE.BufferGeometry {
  const hs = tileSize * 0.5;
  return createDucktailPocketsDebugGeometry(
    [
      { mx: -hs, mz: 0, inX: 1, inZ: 0, tx: 0, tz: 1 },
      { mx: 0, mz: hs, inX: 0, inZ: -1, tx: 1, tz: 0 },
      { mx: hs, mz: 0, inX: -1, inZ: 0, tx: 0, tz: -1 },
      { mx: 0, mz: -hs, inX: 0, inZ: 1, tx: -1, tz: 0 },
    ],
    dPocket,
    wNeck,
    wBase,
    hSlot
  );
}

/**
 * Builds visual debug mating surface geometry (yellow) for a closed 2D socket cavity
 * extending from y = 0 to y = height (vertical inner walls + ceiling).
 */
export function createClosedSocketDebugGeometry(
  polyPts: THREE.Vector2[],
  height: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const n = polyPts.length;
  for (let i = 0; i < n; i++) {
    const a = polyPts[i];
    const b = polyPts[(i + 1) % n];
    const mx = (a.x + b.x) * 0.5;
    const mz = (a.y + b.y) * 0.5;
    const dir: [number, number, number] = [-mx, 0, -mz];
    pushTriChecked(positions, [a.x, 0, a.y], [b.x, 0, b.y], [b.x, height, b.y], dir);
    pushTriChecked(positions, [a.x, 0, a.y], [b.x, height, b.y], [a.x, height, a.y], dir);
  }

  const shape = new THREE.Shape(polyPts);
  const ceilGeo = new THREE.ShapeGeometry(shape);
  const ceilPos = ceilGeo.attributes.position;
  const ceilIdx = ceilGeo.index;
  if (ceilIdx) {
    for (let i = 0; i < ceilIdx.count; i += 3) {
      const a = ceilIdx.getX(i);
      const b = ceilIdx.getX(i + 1);
      const c = ceilIdx.getX(i + 2);
      pushTriChecked(
        positions,
        [ceilPos.getX(a), height, ceilPos.getY(a)],
        [ceilPos.getX(c), height, ceilPos.getY(c)],
        [ceilPos.getX(b), height, ceilPos.getY(b)],
        [0, -1, 0]
      );
    }
  }
  ceilGeo.dispose();

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Appends visual debug meshes (yellow female pockets on every tile + magenta male bowtie keys
 * seated at every adjacent tile seam) to a square-grid bowtie system preview mesh list.
 */
export function appendSquareGridBowtieDebugMeshes(
  meshes: PreviewMeshSpec[],
  prefix: string,
  tileSize: number,
  dPocket: number,
  wNeck: number,
  wBase: number,
  hSlot: number,
  cTol: number,
  printedGap: number,
  cols: number,
  rows: number,
  positions: Map<string, { x: number; z: number }>,
  idAt: (col: number, row: number) => string,
  dirByCellId: Map<string, number>
): void {
  const pocketDebugGeom = createSquareTileDucktailDebugGeometry(
    tileSize,
    dPocket,
    wNeck,
    wBase,
    hSlot
  );

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const id = idAt(c, r);
      const pos = positions.get(id);
      if (!pos) continue;
      const dir = dirByCellId.get(id) ?? 0;
      const rotY = (-dir * Math.PI) / 2;

      meshes.push({
        id: `${prefix}-debug-f-${id}`,
        geometry: pocketDebugGeom.clone(),
        material: { kind: 'debug-female' },
        position: [pos.x, 0, pos.z],
        rotation: [0, rotY, 0],
        castShadow: false,
        receiveShadow: false,
        explodedBehavior: 'fixed',
      });
    }
  }
  pocketDebugGeom.dispose();

  const seamKeyGeom = createDualDucktailKeyGeometry(
    dPocket,
    wNeck,
    wBase,
    hSlot,
    cTol,
    printedGap
  );

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const posA = positions.get(idAt(c, r));
      if (!posA) continue;
      if (c + 1 < cols) {
        const posB = positions.get(idAt(c + 1, r));
        if (posB) {
          meshes.push({
            id: `${prefix}-debug-m-h-${c}-${r}`,
            geometry: seamKeyGeom.clone(),
            material: { kind: 'debug-male' },
            position: [(posA.x + posB.x) * 0.5, 0, (posA.z + posB.z) * 0.5],
            rotation: [0, 0, 0],
            castShadow: false,
            receiveShadow: false,
            explodedBehavior: 'fixed',
          });
        }
      }
      if (r + 1 < rows) {
        const posB = positions.get(idAt(c, r + 1));
        if (posB) {
          meshes.push({
            id: `${prefix}-debug-m-v-${c}-${r}`,
            geometry: seamKeyGeom.clone(),
            material: { kind: 'debug-male' },
            position: [(posA.x + posB.x) * 0.5, 0, (posA.z + posB.z) * 0.5],
            rotation: [0, Math.PI / 2, 0],
            castShadow: false,
            receiveShadow: false,
            explodedBehavior: 'fixed',
          });
        }
      }
    }
  }
  seamKeyGeom.dispose();
}

