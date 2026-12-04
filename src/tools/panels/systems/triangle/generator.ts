/**
 * systems/triangle/generator.ts
 * Pure CAD Generator Backend for Equilateral Triangle & Full/Truncated Tri-Tiles.
 */

import * as THREE from 'three';
import { CellData, GridConfig } from '../../types/grid';
import {
  createClosedSocketDebugGeometry,
  getActiveTierIndices,
  safeMergeGeometries,
} from '../../utils/cadPrimitives';
import {
  ExportPartSpec,
  ExportTargetKind,
  PreviewMeshSpec,
  SystemExportBundle,
  SystemPreviewScene,
  SystemTelemetry,
  TileSystemGeneratorBackend,
} from '../types';

/**
 * Computes centroid and orientation for triangle cell (r, k) in an N-subdivision tessellation.
 */
export function computeTriangleCentroid(
  r: number,
  k: number,
  sideLength: number,
  N: number
): { x: number; z: number; isUp: boolean; s: number } {
  const H = (sideLength * Math.sqrt(3)) / 2;
  const s = sideLength / Math.max(1, N);
  const h = (s * Math.sqrt(3)) / 2;
  const isUp = k % 2 === 0;

  let x = 0;
  let z = 0;

  if (isUp) {
    const i = k / 2;
    x = -r * (s / 2) + i * s;
    z = (2 * H) / 3 - r * h - (2 * h) / 3;
  } else {
    const i = (k - 1) / 2;
    x = -r * (s / 2) + i * s + s / 2;
    z = (2 * H) / 3 - r * h - h / 3;
  }

  return { x, z, isUp, s };
}

/**
 * Returns exact M3 countersunk screw hole mounting coordinates at the 3 triangle corners.
 */
export function getTriangleScrewCenters(sideLength: number): [number, number][] {
  const H = (sideLength * Math.sqrt(3)) / 2;
  const dScrew = 12.0;
  return [
    [0, (2 * H) / 3 - dScrew],
    [-sideLength / 2 + dScrew * (Math.sqrt(3) / 2), -H / 3 + dScrew * 0.5],
    [sideLength / 2 - dScrew * (Math.sqrt(3) / 2), -H / 3 + dScrew * 0.5],
  ];
}

export function computeSafeTriangleArmLimit(
  tileBaseSide: number,
  height: number,
  tipRatio: number,
  armW: number,
  socketDepth: number
): number {
  const clampedRatio = Math.max(0.05, Math.min(1.0, tipRatio));
  const depthClamped = Math.min(height, Math.max(0, socketDepth));
  const sideAtDepth =
    tileBaseSide * (1 - (1 - clampedRatio) * (depthClamped / Math.max(0.1, height)));
  const circumAtDepth = (sideAtDepth * Math.sqrt(3)) / 3;
  const maxArm = circumAtDepth - (armW * 0.8660254 + 3.2);
  return Math.max(3.8 / Math.sqrt(3) + 0.6, maxArm);
}

function getTriangleMinActiveHeight(config: GridConfig): number {
  const active = getActiveTierIndices(config);
  const heights = active.map((idx) => config.heightTiers[idx] ?? 18);
  return heights.length > 0 ? Math.min(...heights) : 18;
}

/**
 * Calculates collision-free arm lengths for a 3-way connector.
 * If an arm extends towards a corner screw hole countersink pocket,
 * that specific arm is cut shorter to guarantee zero collision and solid plastic clearance.
 */
export function calculateSafe3WayArmLengths(
  centroid: { x: number; z: number },
  isUp: boolean,
  nominalLen: number,
  armWidth: number = 3.8,
  screwHoles: [number, number][] = [],
  hasScrewHoles: boolean = true,
  minClearanceRadius: number = 4.2
): [number, number, number] {
  const hw = armWidth / 2;
  const innerR = armWidth / Math.sqrt(3);

  const angles = isUp
    ? [(Math.PI * 1) / 2, (Math.PI * 7) / 6, (Math.PI * 11) / 6]
    : [(Math.PI * 1) / 6, (Math.PI * 5) / 6, (Math.PI * 3) / 2];

  const safeLengths: [number, number, number] = [nominalLen, nominalLen, nominalLen];

  if (!hasScrewHoles || !screwHoles || screwHoles.length === 0) {
    return safeLengths;
  }

  for (let j = 0; j < 3; j++) {
    const theta = angles[j];
    const ux = Math.cos(theta);
    const uz = Math.sin(theta);
    let maxAllowed = nominalLen;

    for (const [scx, scz] of screwHoles) {
      const dx = scx - centroid.x;
      const dz = scz - centroid.z;

      const tProj = dx * ux + dz * uz;
      const dPerp = Math.abs(dx * uz - dz * ux);
      const rCollision = minClearanceRadius + hw;

      if (dPerp < rCollision && tProj > 0) {
        const deltaT = Math.sqrt(Math.max(0, rCollision * rCollision - dPerp * dPerp));
        const safeDist = tProj - deltaT;

        if (safeDist < maxAllowed) {
          maxAllowed = Math.max(innerR + 0.3, safeDist);
        }
      }
    }

    safeLengths[j] = maxAllowed;
  }

  return safeLengths;
}

/**
 * Computes exact 2D vertices for a 3-legged connector boss
 * extending from centroid towards the 3 triangle corners.
 */
export function get3WayPoints(
  armLengths: number | [number, number, number] = 10.0,
  armWidth: number = 3.8,
  isUp: boolean = true
): THREE.Vector2[] {
  const hw = armWidth / 2;
  const innerR = armWidth / Math.sqrt(3);

  const lengths: [number, number, number] = Array.isArray(armLengths)
    ? armLengths
    : [armLengths, armLengths, armLengths];

  const angles = isUp
    ? [(Math.PI * 1) / 2, (Math.PI * 7) / 6, (Math.PI * 11) / 6]
    : [(Math.PI * 1) / 6, (Math.PI * 5) / 6, (Math.PI * 3) / 2];

  const pts: THREE.Vector2[] = [];

  for (let j = 0; j < 3; j++) {
    const theta = angles[j];
    const armLen = Math.max(innerR + 0.3, lengths[j]);
    const u = new THREE.Vector2(Math.cos(theta), Math.sin(theta));
    const v = new THREE.Vector2(-Math.sin(theta), Math.cos(theta));

    const ptA = u.clone().multiplyScalar(armLen).sub(v.clone().multiplyScalar(hw));
    const ptB = u.clone().multiplyScalar(armLen).add(v.clone().multiplyScalar(hw));
    pts.push(ptA, ptB);

    const notchTheta = theta + Math.PI / 3;
    const ptC = new THREE.Vector2(
      Math.cos(notchTheta) * innerR,
      Math.sin(notchTheta) * innerR
    );
    pts.push(ptC);
  }

  return pts;
}

/**
 * Creates 2D polygon shape for 3-legged connector boss.
 */
export function create3WayConnectorShape(
  armLength: number | [number, number, number] = 10.0,
  armWidth: number = 3.8,
  isUp: boolean = true
): THREE.Shape {
  const pts = get3WayPoints(armLength, armWidth, isUp);
  const shape = new THREE.Shape();
  shape.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i].x, pts[i].y);
  }
  shape.closePath();
  return shape;
}

/**
 * Creates 3D 3-legged male connector boss with crisp lead-in chamfer.
 */
export function create3WayConnectorGeometry(
  armLength: number | [number, number, number] = 10.0,
  armWidth: number = 3.8,
  height: number = 3.0,
  isUp: boolean = true,
  chamfer: number = 0.8
): THREE.BufferGeometry {
  const basePts = get3WayPoints(armLength, armWidth, isUp);

  const chamferHeight = Math.min(chamfer, height * 0.35);
  const baseHeight = Math.max(0.2, height - chamferHeight);
  const chamferInset = Math.min(0.6, (armWidth / 2) * 0.45);

  const topLengths: [number, number, number] = Array.isArray(armLength)
    ? [
        Math.max(armWidth, armLength[0] - chamferInset),
        Math.max(armWidth, armLength[1] - chamferInset),
        Math.max(armWidth, armLength[2] - chamferInset),
      ]
    : [
        Math.max(armWidth, armLength - chamferInset),
        Math.max(armWidth, armLength - chamferInset),
        Math.max(armWidth, armLength - chamferInset),
      ];

  const topPts = get3WayPoints(
    topLengths,
    Math.max(1.8, armWidth - 2 * chamferInset),
    isUp
  );

  const positions: number[] = [];

  const addTri = (
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number]
  ) => {
    positions.push(...p1, ...p2, ...p3);
  };

  // 1. Bottom Cap at Y = 0 (-Y)
  const baseShape = new THREE.Shape(basePts);
  const botGeo = new THREE.ShapeGeometry(baseShape);
  const botPos = botGeo.attributes.position;
  const botIdx = botGeo.index;
  if (botIdx) {
    for (let i = 0; i < botIdx.count; i += 3) {
      const a = botIdx.getX(i);
      const b = botIdx.getX(i + 1);
      const c = botIdx.getX(i + 2);
      addTri(
        [botPos.getX(a), 0, botPos.getY(a)],
        [botPos.getX(b), 0, botPos.getY(b)],
        [botPos.getX(c), 0, botPos.getY(c)]
      );
    }
  }
  botGeo.dispose();

  // 2. Top Cap at Y = height (+Y)
  const topShape = new THREE.Shape(topPts);
  const topGeo = new THREE.ShapeGeometry(topShape);
  const topPos = topGeo.attributes.position;
  const topIdx = topGeo.index;
  if (topIdx) {
    for (let i = 0; i < topIdx.count; i += 3) {
      const a = topIdx.getX(i);
      const b = topIdx.getX(i + 1);
      const c = topIdx.getX(i + 2);
      addTri(
        [topPos.getX(a), height, topPos.getY(a)],
        [topPos.getX(c), height, topPos.getY(c)],
        [topPos.getX(b), height, topPos.getY(b)]
      );
    }
  }
  topGeo.dispose();

  // 3. Lower Vertical Walls
  const n = basePts.length;
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    const p0 = basePts[i];
    const p1 = basePts[next];

    const v0: [number, number, number] = [p0.x, 0, p0.y];
    const v1: [number, number, number] = [p1.x, 0, p1.y];
    const v2: [number, number, number] = [p1.x, baseHeight, p1.y];
    const v3: [number, number, number] = [p0.x, baseHeight, p0.y];

    addTri(v0, v3, v2);
    addTri(v0, v2, v1);
  }

  // 4. Upper Inward Chamfer Walls
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    const b0 = basePts[i];
    const b1 = basePts[next];
    const t0 = topPts[i];
    const t1 = topPts[next];

    const c0: [number, number, number] = [b0.x, baseHeight, b0.y];
    const c1: [number, number, number] = [b1.x, baseHeight, b1.y];
    const c2: [number, number, number] = [t1.x, height, t1.y];
    const c3: [number, number, number] = [t0.x, height, t0.y];

    addTri(c0, c3, c2);
    addTri(c0, c2, c1);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates an Equilateral Triangular Pyramid (Full or Truncated Frustum) with optional 3-way socket.
 */
export function createTruncatedTriangularPyramidGeometry(
  baseSide: number,
  height: number,
  tipRatio: number = 1.0,
  isUp: boolean = true,
  connectorTolerance: number = 0.10,
  hasSocket: boolean = false,
  connectorHeight: number = 3.0,
  connectorArmLength: number | [number, number, number] = 10.0
): THREE.BufferGeometry {
  const clampedRatio = Math.max(0.05, Math.min(1.0, tipRatio));
  const topSide = baseSide * clampedRatio;
  const hb = (baseSide * Math.sqrt(3)) / 2;
  const ht = (topSide * Math.sqrt(3)) / 2;

  let B0: [number, number, number], B1: [number, number, number], B2: [number, number, number];
  let T0: [number, number, number], T1: [number, number, number], T2: [number, number, number];

  if (isUp) {
    B0 = [0, 0, (2 * hb) / 3];
    B1 = [-baseSide / 2, 0, -hb / 3];
    B2 = [baseSide / 2, 0, -hb / 3];

    T0 = [0, height, (2 * ht) / 3];
    T1 = [-topSide / 2, height, -ht / 3];
    T2 = [topSide / 2, height, -ht / 3];
  } else {
    B0 = [0, 0, -(2 * hb) / 3];
    B1 = [baseSide / 2, 0, hb / 3];
    B2 = [-baseSide / 2, 0, hb / 3];

    T0 = [0, height, -(2 * ht) / 3];
    T1 = [topSide / 2, height, ht / 3];
    T2 = [-topSide / 2, height, ht / 3];
  }

  const v_b: [number, number, number][] = isUp ? [B0, B2, B1] : [B1, B2, B0];
  const v_t: [number, number, number][] = isUp ? [T0, T2, T1] : [T1, T2, T0];

  const positions: number[] = [];

  const addTriWithNormalCheck = (
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    expectedOutwardDir: [number, number, number]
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

    const dot = nx * expectedOutwardDir[0] + ny * expectedOutwardDir[1] + nz * expectedOutwardDir[2];
    if (dot < 0) {
      positions.push(...p1, ...p3, ...p2);
    } else {
      positions.push(...p1, ...p2, ...p3);
    }
  };

  // 1. Top flat plateau (+Y)
  addTriWithNormalCheck(v_t[0], v_t[2], v_t[1], [0, 1, 0]);

  // 2. Three side trapezoid faces
  for (let i = 0; i < 3; i++) {
    const next = (i + 1) % 3;
    const mx = (v_b[i][0] + v_b[next][0] + v_t[i][0] + v_t[next][0]) / 4;
    const mz = (v_b[i][2] + v_b[next][2] + v_t[i][2] + v_t[next][2]) / 4;

    addTriWithNormalCheck(v_b[next], v_b[i], v_t[i], [mx, 0, mz]);
    addTriWithNormalCheck(v_b[next], v_t[i], v_t[next], [mx, 0, mz]);
  }

  if (!hasSocket) {
    addTriWithNormalCheck(v_b[0], v_b[1], v_b[2], [0, -1, 0]);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.computeVertexNormals();
    return geom;
  }

  // 3. Female 3-Way Star Connector Socket Cavity
  const socketDepth = Math.min(height - 1.5, connectorHeight + 0.5);
  const armW = 3.8 + connectorTolerance * 2;
  const maxAllowableArm = computeSafeTriangleArmLimit(
    baseSide,
    height,
    clampedRatio,
    armW,
    socketDepth
  );
  const actualArmLen: number | [number, number, number] = Array.isArray(connectorArmLength)
    ? [
        Math.min(connectorArmLength[0] + connectorTolerance, maxAllowableArm),
        Math.min(connectorArmLength[1] + connectorTolerance, maxAllowableArm),
        Math.min(connectorArmLength[2] + connectorTolerance, maxAllowableArm),
      ]
    : Math.min(connectorArmLength + connectorTolerance, maxAllowableArm);

  const starPts = get3WayPoints(actualArmLen, armW, isUp);

  for (let i = 0; i < starPts.length; i++) {
    const next = (i + 1) % starPts.length;
    const p1 = starPts[i];
    const p2 = starPts[next];
    const mx = (p1.x + p2.x) / 2;
    const mz = (p1.y + p2.y) / 2;

    addTriWithNormalCheck([p1.x, 0, p1.y], [p2.x, 0, p2.y], [p2.x, socketDepth, p2.y], [-mx, 0, -mz]);
    addTriWithNormalCheck([p1.x, 0, p1.y], [p2.x, socketDepth, p2.y], [p1.x, socketDepth, p1.y], [-mx, 0, -mz]);
  }

  const ceilShape = new THREE.Shape(starPts);
  const ceilGeo = new THREE.ShapeGeometry(ceilShape);
  const ceilPos = ceilGeo.attributes.position;
  const ceilIdx = ceilGeo.index;
  if (ceilIdx) {
    for (let i = 0; i < ceilIdx.count; i += 3) {
      const a = ceilIdx.getX(i);
      const b = ceilIdx.getX(i + 1);
      const c = ceilIdx.getX(i + 2);
      addTriWithNormalCheck(
        [ceilPos.getX(a), socketDepth, ceilPos.getY(a)],
        [ceilPos.getX(c), socketDepth, ceilPos.getY(c)],
        [ceilPos.getX(b), socketDepth, ceilPos.getY(b)],
        [0, -1, 0]
      );
    }
  }
  ceilGeo.dispose();

  const floorShape = new THREE.Shape();
  floorShape.moveTo(v_b[0][0], v_b[0][2]);
  floorShape.lineTo(v_b[1][0], v_b[1][2]);
  floorShape.lineTo(v_b[2][0], v_b[2][2]);
  floorShape.closePath();

  const revStarPts = starPts.slice().reverse();
  const holePath = new THREE.Path();
  holePath.moveTo(revStarPts[0].x, revStarPts[0].y);
  for (let i = 1; i < revStarPts.length; i++) {
    holePath.lineTo(revStarPts[i].x, revStarPts[i].y);
  }
  holePath.closePath();
  floorShape.holes.push(holePath);

  const floorGeo = new THREE.ShapeGeometry(floorShape);
  const floorPos = floorGeo.attributes.position;
  const floorIdx = floorGeo.index;
  if (floorIdx) {
    for (let i = 0; i < floorIdx.count; i += 3) {
      const a = floorIdx.getX(i);
      const b = floorIdx.getX(i + 1);
      const c = floorIdx.getX(i + 2);
      addTriWithNormalCheck(
        [floorPos.getX(a), 0, floorPos.getY(a)],
        [floorPos.getX(c), 0, floorPos.getY(c)],
        [floorPos.getX(b), 0, floorPos.getY(b)],
        [0, -1, 0]
      );
    }
  }
  floorGeo.dispose();

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates an Equilateral Triangle Base Plate with countersunk corner M3 screw holes
 * and dynamically shortened 3-legged male connectors.
 */
export function createEquilateralTriangleBasePlateGeometry(
  config: GridConfig
): THREE.BufferGeometry {
  const sideLength = config.triangleSideLength ?? config.dimensions.width ?? 200;
  const N = config.triangleSubdivisions ?? 3;
  const { floorHeight, wallHeight } = config.dimensions;
  const totalHeight = floorHeight + wallHeight;
  const shelfHeight = 1.0;
  const H = (sideLength * Math.sqrt(3)) / 2;

  const P0: [number, number] = [0, (2 * H) / 3];
  const P2: [number, number] = [-sideLength / 2, -H / 3];
  const P1: [number, number] = [sideLength / 2, -H / 3];
  const outerVerts: [number, number][] = [P0, P2, P1];

  const rimWidth = Math.max(0.2, config.dimensions.dividerWidth / (2 * Math.sqrt(3)) - config.tolerance);
  const inL = sideLength - 2 * rimWidth * Math.sqrt(3);
  const inH = (inL * Math.sqrt(3)) / 2;
  const Q0: [number, number] = [0, (2 * inH) / 3];
  const Q2: [number, number] = [-inL / 2, -inH / 3];
  const Q1: [number, number] = [inL / 2, -inH / 3];
  const innerVerts: [number, number][] = [Q0, Q2, Q1];

  const screwCenters = config.showScrewHoles ? getTriangleScrewCenters(sideLength) : [];
  const rShaft = 1.7;
  const rPocket = 3.2;
  const S = 32;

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

  const makeCircle = (cx: number, cz: number, r: number) => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i < S; i++) {
      const angle = (-2 * Math.PI * i) / S;
      pts.push(new THREE.Vector2(cx + r * Math.cos(angle), cz + r * Math.sin(angle)));
    }
    return pts;
  };

  const botShape = new THREE.Shape();
  botShape.moveTo(outerVerts[0][0], outerVerts[0][1]);
  botShape.lineTo(outerVerts[1][0], outerVerts[1][1]);
  botShape.lineTo(outerVerts[2][0], outerVerts[2][1]);
  botShape.closePath();

  if (screwCenters.length > 0) {
    screwCenters.forEach(([scx, scz]) => {
      botShape.holes.push(new THREE.Path(makeCircle(scx, scz, rShaft)));
    });
  }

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

  for (let i = 0; i < 3; i++) {
    const next = (i + 1) % 3;
    const vA = outerVerts[i];
    const vB = outerVerts[next];
    const mx = (vA[0] + vB[0]) / 2;
    const mz = (vA[1] + vB[1]) / 2;

    const bA: [number, number, number] = [vA[0], 0, vA[1]];
    const bB: [number, number, number] = [vB[0], 0, vB[1]];
    const tB: [number, number, number] = [vB[0], totalHeight, vB[1]];
    const tA: [number, number, number] = [vA[0], totalHeight, vA[1]];

    addTriWithNormal(bA, bB, tB, [mx, 0, mz]);
    addTriWithNormal(bA, tB, tA, [mx, 0, mz]);
  }

  for (let i = 0; i < 3; i++) {
    const next = (i + 1) % 3;
    const vA = outerVerts[i];
    const vB = outerVerts[next];
    const wA = innerVerts[i];
    const wB = innerVerts[next];

    const ovA: [number, number, number] = [vA[0], totalHeight, vA[1]];
    const ovB: [number, number, number] = [vB[0], totalHeight, vB[1]];
    const iwA: [number, number, number] = [wA[0], totalHeight, wA[1]];
    const iwB: [number, number, number] = [wB[0], totalHeight, wB[1]];

    addTriWithNormal(ovA, iwB, iwA, [0, 1, 0]);
    addTriWithNormal(ovA, ovB, iwB, [0, 1, 0]);
  }

  for (let i = 0; i < 3; i++) {
    const next = (i + 1) % 3;
    const wA = innerVerts[i];
    const wB = innerVerts[next];
    const mx = (wA[0] + wB[0]) / 2;
    const mz = (wA[1] + wB[1]) / 2;

    const tA: [number, number, number] = [wA[0], totalHeight, wA[1]];
    const tB: [number, number, number] = [wB[0], totalHeight, wB[1]];
    const fB: [number, number, number] = [wB[0], floorHeight, wB[1]];
    const fA: [number, number, number] = [wA[0], floorHeight, wA[1]];

    addTriWithNormal(fB, fA, tA, [-mx, 0, -mz]);
    addTriWithNormal(fB, tA, tB, [-mx, 0, -mz]);
  }

  const floorShape = new THREE.Shape();
  floorShape.moveTo(innerVerts[0][0], innerVerts[0][1]);
  floorShape.lineTo(innerVerts[1][0], innerVerts[1][1]);
  floorShape.lineTo(innerVerts[2][0], innerVerts[2][1]);
  floorShape.closePath();

  if (screwCenters.length > 0) {
    screwCenters.forEach(([scx, scz]) => {
      floorShape.holes.push(new THREE.Path(makeCircle(scx, scz, rPocket)));
    });
  }

  const floorGeo = new THREE.ShapeGeometry(floorShape);
  const floorPos = floorGeo.attributes.position;
  const floorIdx = floorGeo.index;
  if (floorIdx) {
    for (let i = 0; i < floorIdx.count; i += 3) {
      const a = floorIdx.getX(i);
      const b = floorIdx.getX(i + 1);
      const c = floorIdx.getX(i + 2);
      addTriWithNormal(
        [floorPos.getX(a), floorHeight, floorPos.getY(a)],
        [floorPos.getX(b), floorHeight, floorPos.getY(b)],
        [floorPos.getX(c), floorHeight, floorPos.getY(c)],
        [0, 1, 0]
      );
    }
  }
  floorGeo.dispose();

  if (screwCenters.length > 0) {
    screwCenters.forEach(([scx, scz]) => {
      const pocketPts = makeCircle(scx, scz, rPocket);
      const shaftPts = makeCircle(scx, scz, rShaft);

      for (let j = 0; j < S; j++) {
        const next = (j + 1) % S;
        const pTop0: [number, number, number] = [pocketPts[j].x, floorHeight, pocketPts[j].y];
        const pTop1: [number, number, number] = [pocketPts[next].x, floorHeight, pocketPts[next].y];
        const pBot0: [number, number, number] = [pocketPts[j].x, shelfHeight, pocketPts[j].y];
        const pBot1: [number, number, number] = [pocketPts[next].x, shelfHeight, pocketPts[next].y];

        const sBot0: [number, number, number] = [shaftPts[j].x, shelfHeight, shaftPts[j].y];
        const sBot1: [number, number, number] = [shaftPts[next].x, shelfHeight, shaftPts[next].y];

        const f0: [number, number, number] = [shaftPts[j].x, 0, shaftPts[j].y];
        const f1: [number, number, number] = [shaftPts[next].x, 0, shaftPts[next].y];

        const dPocket: [number, number, number] = [scx - pocketPts[j].x, 0, scz - pocketPts[j].y];

        addTriWithNormal(pTop0, pBot0, pBot1, dPocket);
        addTriWithNormal(pTop0, pBot1, pTop1, dPocket);

        addTriWithNormal(pBot0, sBot0, sBot1, [0, 1, 0]);
        addTriWithNormal(pBot0, sBot1, pBot1, [0, 1, 0]);

        addTriWithNormal(sBot0, f0, f1, dPocket);
        addTriWithNormal(sBot0, f1, sBot1, dPocket);
      }
    });
  }

  const trayGeom = new THREE.BufferGeometry();
  trayGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  trayGeom.computeVertexNormals();

  if (!config.showConnectorCross) {
    return trayGeom;
  }

  const geometries: THREE.BufferGeometry[] = [trayGeom];
  const connLen = config.triangleConnectorLength ?? 10.0;
  const tipRatio = config.triangleTipRatio ?? 0.40;
  const minTileH = getTriangleMinActiveHeight(config);
  const connHeight = Math.min(3.0, Math.max(1.5, minTileH - 2.0));
  const socketDepth = Math.min(minTileH - 1.5, connHeight + 0.5);
  const femArmW = 3.8 + config.connectorTolerance * 2;

  for (let r = 0; r < N; r++) {
    const totalInRow = 2 * r + 1;
    for (let k = 0; k < totalInRow; k++) {
      const { x, z, isUp, s } = computeTriangleCentroid(r, k, sideLength, N);
      const tileBaseSide = s - config.dimensions.dividerWidth - 2 * config.tolerance;
      const femLimit = computeSafeTriangleArmLimit(
        tileBaseSide,
        minTileH,
        tipRatio,
        femArmW,
        socketDepth
      );
      const actualArmLen = Math.min(
        connLen,
        Math.max(3.8 / Math.sqrt(3) + 0.3, femLimit - config.connectorTolerance)
      );
      const safeArmLengths = calculateSafe3WayArmLengths(
        { x, z },
        isUp,
        actualArmLen,
        3.8,
        config.showScrewHoles ? screwCenters : [],
        config.showScrewHoles
      );

      const maleBoss = create3WayConnectorGeometry(
        safeArmLengths,
        3.8,
        connHeight,
        isUp,
        0.8
      );
      maleBoss.translate(x, floorHeight, z);
      geometries.push(maleBoss);
    }
  }

  return safeMergeGeometries(geometries);
}

/**
 * Creates 1-piece Monolithic Equilateral Triangle Panel.
 */
export function createEquilateralTriangleMonolithicGeometry(
  config: GridConfig,
  cells: CellData[]
): THREE.BufferGeometry {
  const geometries: THREE.BufferGeometry[] = [];
  const basePlate = createEquilateralTriangleBasePlateGeometry({
    ...config,
    showConnectorCross: false,
  });
  geometries.push(basePlate);

  const sideLength = config.triangleSideLength ?? config.dimensions.width ?? 200;
  const N = config.triangleSubdivisions ?? 3;
  const tipRatio = config.triangleTipRatio ?? 0.40;
  const { floorHeight, wallHeight, dividerWidth } = config.dimensions;

  cells.forEach((cell) => {
    if (!cell.active) return;
    const { x, z, isUp, s } = computeTriangleCentroid(cell.row, cell.col, sideLength, N);
    const tileBaseSide = s - dividerWidth - 2 * config.tolerance;
    const height = config.heightTiers[cell.heightTier] ?? 18;

    const block = createTruncatedTriangularPyramidGeometry(
      tileBaseSide,
      height,
      tipRatio,
      isUp,
      config.connectorTolerance,
      false
    );
    block.translate(x, floorHeight + wallHeight, z);
    geometries.push(block);
  });

  return safeMergeGeometries(geometries);
}

/**
 * Backward compatible alias exports.
 */
export function createTriangleBasePlateGeometry(
  sideLength: number = 200,
  floorHeight: number = 2.5,
  rimHeight: number = 3.0
): THREE.BufferGeometry {
  return createEquilateralTriangleBasePlateGeometry({
    dimensions: {
      width: sideLength,
      depth: (sideLength * Math.sqrt(3)) / 2,
      pitch: 50,
      outerRim: 1.0,
      dividerWidth: 2.0,
      wallHeight: rimHeight,
      floorHeight,
    },
    mode: 'modular',
    tolerance: 0.10,
    connectorTolerance: 0.10,
    showConnectorCross: true,
    showScrewHoles: true,
    triangleSideLength: sideLength,
    triangleSubdivisions: 3,
    heightTiers: [10, 20, 30, 40],
    enableTier2: false,
    enableTier3: false,
    enableTier4: false,
    triangleTipRatio: 1.0,
    activeColor: '#e2e8f0',
    toolMode: 'height',
    colorAssignmentMode: 'manual',
    colorCount: 4,
    showCenterGusset: false,
    explodedLift: 0,
    showDimensions: true,
    showWireframe: false,
  });
}

export function createTriangleBlockGeometry(
  sideLength: number = 60,
  height: number = 18.0,
  tipRatio: number = 0.40
): THREE.BufferGeometry {
  return createTruncatedTriangularPyramidGeometry(
    sideLength,
    height,
    tipRatio,
    true,
    0.10,
    true,
    3.0,
    10.0
  );
}

export const triangleGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const sideLength = config.triangleSideLength ?? config.dimensions.width ?? 200;
    const N = config.triangleSubdivisions ?? 3;
    const tipRatio = config.triangleTipRatio ?? 0.40;
    const connLen = config.triangleConnectorLength ?? 10.0;
    const minTileH = getTriangleMinActiveHeight(config);
    const connHeight = Math.min(3.0, Math.max(1.5, minTileH - 2.0));
    const socketDepthMin = Math.min(minTileH - 1.5, connHeight + 0.5);
    const femArmW = 3.8 + config.connectorTolerance * 2;
    const { dividerWidth, floorHeight, wallHeight } = config.dimensions;
    const splitMode = config.amsSplitMode ?? 'unified';
    const isSplit = splitMode === 'elevation';
    const baseColor = config.amsBaseColor ?? '#cbd5e1';
    const meshes: PreviewMeshSpec[] = [];

    if (config.mode === 'standard' && !isSplit) {
      meshes.push({
        id: 'triangle-standard-monolithic',
        geometry: createEquilateralTriangleMonolithicGeometry(config, cells),
        material: { kind: 'color', color: config.activeColor || '#e2e8f0', metalness: 0.15, roughness: 0.35 },
        position: [0, 0, 0],
        castShadow: true,
        receiveShadow: true,
        explodedBehavior: 'fixed',
      });

      cells.forEach((cell) => {
        const { x, z, isUp, s } = computeTriangleCentroid(cell.row, cell.col, sideLength, N);
        const tileBaseSide = s - dividerWidth - 2 * config.tolerance;
        const tierHeight = config.heightTiers[cell.heightTier] ?? 18;
        meshes.push({
          id: cell.id,
          geometry: createTruncatedTriangularPyramidGeometry(
            tileBaseSide,
            tierHeight,
            tipRatio,
            isUp,
            0,
            false
          ),
          material: { kind: 'hitbox' },
          position: [x, floorHeight + wallHeight, z],
          explodedBehavior: 'fixed',
          userData: {
            cellId: cell.id,
            col: cell.col,
            row: cell.row,
            height: tierHeight,
            tierIndex: cell.heightTier,
          },
        });
      });
    } else if (config.mode === 'standard' && isSplit) {
      meshes.push({
        id: 'triangle-base-plate-standard',
        geometry: createEquilateralTriangleBasePlateGeometry({ ...config, showConnectorCross: false }),
        material: { kind: 'color', color: baseColor, metalness: 0.2, roughness: 0.45 },
        position: [0, 0, 0],
        castShadow: true,
        receiveShadow: true,
        explodedBehavior: 'fixed',
      });

      cells.forEach((cell) => {
        if (!cell.active) return;
        const { x, z, isUp, s } = computeTriangleCentroid(cell.row, cell.col, sideLength, N);
        const tileBaseSide = s - dividerWidth - 2 * config.tolerance;
        const tierHeight = config.heightTiers[cell.heightTier] ?? 18;
        meshes.push({
          id: cell.id,
          geometry: createTruncatedTriangularPyramidGeometry(
            tileBaseSide,
            tierHeight + wallHeight,
            tipRatio,
            isUp,
            0,
            false
          ),
          material: {
            kind: 'color',
            color: cell.color,
            metalness: 0.15,
            roughness: 0.35,
            doubleSide: true,
          },
          position: [x, floorHeight + config.explodedLift, z],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'vertical',
          baseY: floorHeight,
          userData: {
            cellId: cell.id,
            col: cell.col,
            row: cell.row,
            height: tierHeight,
            tierIndex: cell.heightTier,
            isUp,
            baseColor: cell.color,
          },
        });
      });
    } else {
      meshes.push({
        id: 'triangle-base-plate',
        geometry: createEquilateralTriangleBasePlateGeometry(config),
        material: isSplit
          ? { kind: 'color', color: baseColor, metalness: 0.2, roughness: 0.45 }
          : { kind: 'base' },
        position: [0, 0, 0],
        castShadow: true,
        receiveShadow: true,
        explodedBehavior: 'fixed',
      });

      const isDebug = Boolean(config.showConnectorDebug) && config.showConnectorCross;
      const screwCenters = getTriangleScrewCenters(sideLength);
      cells.forEach((cell) => {
        if (!cell.active) return;
        const { x, z, isUp, s } = computeTriangleCentroid(cell.row, cell.col, sideLength, N);
        const tileBaseSide = s - dividerWidth - 2 * config.tolerance;
        const tierHeight = config.heightTiers[cell.heightTier] ?? 18;
        const femLimitMin = computeSafeTriangleArmLimit(
          tileBaseSide,
          minTileH,
          tipRatio,
          femArmW,
          socketDepthMin
        );
        const actualArmLen = Math.min(
          connLen,
          Math.max(3.8 / Math.sqrt(3) + 0.3, femLimitMin - config.connectorTolerance)
        );
        const safeArmLengths = calculateSafe3WayArmLengths(
          { x, z },
          isUp,
          actualArmLen,
          3.8,
          config.showScrewHoles ? screwCenters : [],
          config.showScrewHoles
        );

        meshes.push({
          id: cell.id,
          geometry: createTruncatedTriangularPyramidGeometry(
            tileBaseSide,
            tierHeight,
            tipRatio,
            isUp,
            config.connectorTolerance,
            config.showConnectorCross,
            connHeight,
            safeArmLengths
          ),
          material: {
            kind: 'color',
            color: cell.color,
            metalness: 0.15,
            roughness: 0.35,
            doubleSide: true,
          },
          position: [x, floorHeight + config.explodedLift, z],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'vertical',
          baseY: floorHeight,
          userData: {
            cellId: cell.id,
            col: cell.col,
            row: cell.row,
            height: tierHeight,
            tierIndex: cell.heightTier,
            isUp,
            baseColor: cell.color,
          },
        });

        if (isDebug) {
          const cellSocketDepth = Math.min(tierHeight - 1.5, connHeight + 0.5);
          const cellMaxArm = computeSafeTriangleArmLimit(
            tileBaseSide,
            tierHeight,
            tipRatio,
            femArmW,
            cellSocketDepth
          );
          const femArms: [number, number, number] = [
            Math.min(safeArmLengths[0] + config.connectorTolerance, cellMaxArm),
            Math.min(safeArmLengths[1] + config.connectorTolerance, cellMaxArm),
            Math.min(safeArmLengths[2] + config.connectorTolerance, cellMaxArm),
          ];
          const starPts = get3WayPoints(femArms, femArmW, isUp);
          meshes.push({
            id: `tri-debug-f-${cell.id}`,
            geometry: createClosedSocketDebugGeometry(starPts, cellSocketDepth),
            material: { kind: 'debug-female' },
            position: [x, floorHeight + config.explodedLift, z],
            castShadow: false,
            receiveShadow: false,
            explodedBehavior: 'vertical',
            baseY: floorHeight,
          });
          meshes.push({
            id: `tri-debug-m-${cell.id}`,
            geometry: create3WayConnectorGeometry(
              safeArmLengths,
              3.8,
              connHeight,
              isUp,
              0.8
            ),
            material: { kind: 'debug-male' },
            position: [x, floorHeight, z],
            castShadow: false,
            receiveShadow: false,
            explodedBehavior: 'fixed',
          });
        }
      });
    }

    return {
      meshes,
      boundsWidth: sideLength,
      boundsDepth: Math.round((sideLength * Math.sqrt(3)) / 2),
    };
  },

  buildExportParts(
    config: GridConfig,
    cells: CellData[],
    target: ExportTargetKind
  ): SystemExportBundle {
    const sideLength = config.triangleSideLength ?? config.dimensions.width ?? 200;
    const N = config.triangleSubdivisions ?? 3;
    const tipRatio = config.triangleTipRatio ?? 0.40;
    const connLen = config.triangleConnectorLength ?? 10.0;
    const minTileH = getTriangleMinActiveHeight(config);
    const connHeight = Math.min(3.0, Math.max(1.5, minTileH - 2.0));
    const socketDepthMin = Math.min(minTileH - 1.5, connHeight + 0.5);
    const femArmW = 3.8 + config.connectorTolerance * 2;
    const { dividerWidth, floorHeight, wallHeight } = config.dimensions;
    const screwCenters = getTriangleScrewCenters(sideLength);
    const splitMode = config.amsSplitMode ?? 'unified';
    const isSplit = splitMode === 'elevation';
    const baseColor = config.amsBaseColor ?? '#cbd5e1';
    const resolvedBaseHex = isSplit ? baseColor : '#1E293B';
    const parts: ExportPartSpec[] = [];

    const appendModularTiles = () => {
      cells.forEach((cell) => {
        if (!cell.active) return;
        const { x, z, isUp, s } = computeTriangleCentroid(cell.row, cell.col, sideLength, N);
        const tileBaseSide = s - dividerWidth - 2 * config.tolerance;
        const tierHeight = config.heightTiers[cell.heightTier] ?? 18;
        const femLimitMin = computeSafeTriangleArmLimit(
          tileBaseSide,
          minTileH,
          tipRatio,
          femArmW,
          socketDepthMin
        );
        const actualArmLen = Math.min(
          connLen,
          Math.max(3.8 / Math.sqrt(3) + 0.3, femLimitMin - config.connectorTolerance)
        );
        const safeArmLengths = calculateSafe3WayArmLengths(
          { x, z },
          isUp,
          actualArmLen,
          3.8,
          config.showScrewHoles ? screwCenters : [],
          config.showScrewHoles
        );

        parts.push({
          name: `TriTile_R${cell.row + 1}_K${cell.col + 1}_${isUp ? 'UP' : 'DN'}_${tierHeight}mm`,
          geometry: createTruncatedTriangularPyramidGeometry(
            tileBaseSide,
            tierHeight,
            tipRatio,
            isUp,
            config.connectorTolerance,
            config.showConnectorCross,
            connHeight,
            safeArmLengths
          ),
          position: [x, floorHeight, z],
          hexColor: cell.color,
        });
      });
    };

    const appendStandardSplitTiles = () => {
      cells.forEach((cell) => {
        if (!cell.active) return;
        const { x, z, isUp, s } = computeTriangleCentroid(cell.row, cell.col, sideLength, N);
        const tileBaseSide = s - dividerWidth - 2 * config.tolerance;
        const tierHeight = config.heightTiers[cell.heightTier] ?? 18;
        parts.push({
          name: `TriTile_R${cell.row + 1}_K${cell.col + 1}_${isUp ? 'UP' : 'DN'}_${tierHeight}mm`,
          geometry: createTruncatedTriangularPyramidGeometry(
            tileBaseSide,
            tierHeight + wallHeight,
            tipRatio,
            isUp,
            0,
            false
          ),
          position: [x, floorHeight, z],
          hexColor: cell.color,
        });
      });
    };

    if (target === 'base-stl') {
      parts.push({
        name: `Triangle_BasePlate_${sideLength}mm`,
        geometry:
          config.mode === 'standard' && isSplit
            ? createEquilateralTriangleBasePlateGeometry({ ...config, showConnectorCross: false })
            : createEquilateralTriangleBasePlateGeometry(config),
        hexColor: resolvedBaseHex,
      });
      return {
        parts,
        filename: `norholm_triangle_base_plate_${sideLength}mm.stl`,
      };
    }

    if (target === 'blocks-stl') {
      if (config.mode === 'standard') {
        appendStandardSplitTiles();
      } else {
        appendModularTiles();
      }
      return {
        parts,
        filename: `norholm_triangle_pyramids_${sideLength}mm_N${N}_tol_${config.tolerance.toFixed(2)}mm.stl`,
      };
    }

    // '3mf' or 'all-stl'
    if (config.mode === 'standard' && !isSplit) {
      parts.push({
        name: `Triangle_Panel_${sideLength}mm_N${N}`,
        geometry: createEquilateralTriangleMonolithicGeometry(config, cells),
        hexColor: config.activeColor || '#e2e8f0',
      });
      return {
        parts,
        filename:
          target === '3mf'
            ? `norholm_triangle_panel_${sideLength}mm_colored.3mf`
            : `norholm_triangle_monolithic_${sideLength}mm_N${N}.stl`,
      };
    }

    if (config.mode === 'standard' && isSplit) {
      parts.push({
        name: `Triangle_BasePlate_${sideLength}mm`,
        geometry: createEquilateralTriangleBasePlateGeometry({ ...config, showConnectorCross: false }),
        hexColor: baseColor,
      });
      appendStandardSplitTiles();
      return {
        parts,
        filename:
          target === '3mf'
            ? `norholm_triangle_panel_${sideLength}mm_colored.3mf`
            : `norholm_triangle_assembly_${sideLength}mm_N${N}.stl`,
      };
    }

    parts.push({
      name: `Triangle_BasePlate_${sideLength}mm`,
      geometry: createEquilateralTriangleBasePlateGeometry(config),
      hexColor: resolvedBaseHex,
    });
    appendModularTiles();

    return {
      parts,
      filename:
        target === '3mf'
          ? `norholm_triangle_panel_${sideLength}mm_colored.3mf`
          : `norholm_triangle_assembly_${sideLength}mm_N${N}.stl`,
    };
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const sideLength = config.triangleSideLength ?? config.dimensions.width ?? 200;
    const N = config.triangleSubdivisions ?? 3;
    const tipRatio = config.triangleTipRatio ?? 1.0;
    const subSide = sideLength / Math.max(1, N);
    const tileBase = Math.max(5, subSide - config.dimensions.dividerWidth - 2 * config.tolerance);
    const activeCount = getActiveTierIndices(config).length;
    const splitMode = config.amsSplitMode ?? 'unified';

    const items: import('../types').TelemetryChip[] = [
      { label: 'Triangle Side', value: `${sideLength} mm` },
      { label: 'Tessellation', value: `N=${N} (${N * N} tiles)` },
      { label: 'Tile Base', value: `${tileBase.toFixed(1)} mm`, accent: 'cyan' },
      { label: 'Tip Ratio', value: tipRatio >= 0.98 ? '100% Full' : `${(tipRatio * 100).toFixed(0)}%` },
      { label: 'Tolerance', value: `±${config.tolerance.toFixed(2)} mm` },
      {
        label: 'AMS',
        value: splitMode === 'elevation' ? '2-Tone Split' : 'Unified',
        accent: splitMode === 'elevation' ? 'amber' : 'default',
      },
    ];
    if (config.mode === 'modular' && config.showConnectorCross) {
      items.push({
        label: '3-Way Connector',
        value: `±${config.connectorTolerance.toFixed(2)}mm`,
        accent: 'emerald' as const,
      });
    }

    return {
      items,
      dimensionsSummary: `${sideLength}mm (N=${N})`,
      heightsSummary: `${activeCount} Tiers Active`,
      presetsSummary: '6 Triangle Presets',
      heightsSectionTitle: 'Triangle Tile Heights',
      presetsSectionTitle: 'Pyramid Height Presets',
      supportsRandomizer: true,
      supportsInteractiveClick: true,
      supportsExplodedView: true,
      supportsColorPalette: true,
      customExportLabels: {
        baseTitle: 'Base Plate Only (STL)',
        baseSubtitle: 'Equilateral tray with 3-way connectors',
        blocksTitle: 'Triangular Tiles (STL)',
        blocksSubtitle: `${N * N} interlocking tiles with 3-way pockets`,
        allTitle: 'Complete Assembly (STL)',
        allSubtitle: 'Combined watertight single STL',
      },
    };
  },
};
