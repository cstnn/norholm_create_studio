/**
 * systems/angledcyl/generator.ts
 * Pure CAD Generator Backend for the Angled Cylinder Array Modular Wall System.
 *
 * Generates strictly aligned, equal-spaced orthogonal rows & columns of cylinders
 * sliced cleanly at a user-controlled cut angle (0°–55°), height, diameter,
 * top edge bevel, and continuous azimuth rotation + 4 repeatable sibling motifs.
 */

import * as THREE from 'three';
import {
  AngledCylContinuityMode,
  AngledCylSiblingPattern,
  AngledCylSplitMode,
  CellData,
  GridConfig,
} from '../../types/grid';
import {
  ALL_FILAMENTS,
  appendSquareGridBowtieDebugMeshes,
  createDualDucktailKeyGeometry,
} from '../../utils/cadPrimitives';
import { createDiscBaseSlabGeometry } from '../discfield/generator';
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
  ANGLEDCYL_DEFAULT_BASE_COLOR,
  ANGLEDCYL_DEFAULT_COLOR,
} from './defaults';

interface AngledCylinderDescriptor {
  cx: number;
  cz: number;
  radius: number;
  height: number;
  cutAngleDeg: number;
  azimuthRad: number;
}

export function getAngledCylParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(5, Math.round(config.acCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.acRows ?? 3)));
  const tileSize = Math.max(100, Math.min(220, config.acTileSize ?? 150));
  const gap = Math.max(0, Math.min(2.0, config.acGap ?? 0.4));

  const rawBaseThickness = Math.max(4.0, Math.min(15.0, config.acBaseThickness ?? 7.5));
  const borderMargin = Math.max(0.0, Math.min(25.0, config.acBorderMargin ?? 0.0));
  const cornerRadius = Math.max(0.0, Math.min(12.0, config.acCornerRadius ?? 0.0));

  const continuityMode: AngledCylContinuityMode = config.acContinuityMode ?? 'rotatable';
  const activePattern: AngledCylSiblingPattern = config.acActivePattern ?? 'uniform';
  const cellCols = Math.max(2, Math.min(10, Math.round(config.acCellCols ?? 5)));
  const cellRows = Math.max(2, Math.min(10, Math.round(config.acCellRows ?? 5)));
  const equalSpacing = Boolean(config.acEqualSpacing ?? true);

  const diameter = Math.max(10.0, Math.min(50.0, config.acDiameter ?? 22.0));
  const cylinderHeight = Math.max(3.0, Math.min(28.0, config.acCylinderHeight ?? 12.0));
  const cutAngle = Math.max(0.0, Math.min(55.0, config.acCutAngle ?? 30.0));
  const rotation = ((config.acRotation ?? 45.0) % 360 + 360) % 360;
  const bevel = Math.max(0.0, Math.min(2.0, config.acBevel ?? 0.6));

  const splitMode: AngledCylSplitMode = config.acSplitMode ?? 'unified';
  const baseColor = config.acBaseColor ?? ANGLEDCYL_DEFAULT_BASE_COLOR;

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

  const rEst = Math.min(diameter * 0.5, (tileSize / Math.max(cellCols, cellRows)) * 0.48);
  const slopeEst = Math.tan((cutAngle * Math.PI) / 180);
  const effMaxH = Math.max(cylinderHeight, slopeEst * rEst + bevel * Math.sqrt(1 + slopeEst * slopeEst) + 1.5) + slopeEst * rEst;
  const totalHeight = baseThickness + effMaxH;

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
    cellCols,
    cellRows,
    equalSpacing,
    diameter,
    cylinderHeight,
    cutAngle,
    rotation,
    bevel,
    splitMode,
    baseColor,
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
      positions.set(`angledcyl-${c}-${r}`, {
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

function resolveAngledCylTileColor(config: GridConfig, cell: CellData): string {
  if (config.colorAssignmentMode === 'manual') {
    return cell.color || ANGLEDCYL_DEFAULT_COLOR;
  }
  if (config.colorAssignmentMode === 'by-angle') {
    const dir = (cell.angleDirection ?? 0) % 4;
    const palette = ALL_FILAMENTS.slice(0, Math.max(2, config.colorCount));
    return palette[dir % palette.length];
  }
  return cell.color || ANGLEDCYL_DEFAULT_COLOR;
}

/**
 * Appends a 100% 2-manifold watertight cylinder sliced cleanly at `cutAngleDeg` along `azimuthRad`,
 * with optional bevel collar (`bevelR` horizontal inset, `bevelY = bevelR * sqrt(1 + slope^2)`
 * vertical drop so steep angles up to 55° never fold over or invert triangles).
 */
function appendAngledCylinder(
  positions: number[],
  cx: number,
  cz: number,
  radius: number,
  yStart: number,
  height: number,
  cutAngleDeg: number,
  azimuthRad: number,
  bevel: number,
  radialSegments: number = 36
) {
  const r = Math.max(1.8, radius);
  const alpha = (Math.max(0, Math.min(55, cutAngleDeg)) * Math.PI) / 180;
  const slope = Math.tan(alpha);
  const cosPhi = Math.cos(azimuthRad);
  const sinPhi = Math.sin(azimuthRad);

  const effBevel = bevel < 0.04 ? 0 : Math.min(bevel, r * 0.35, Math.max(0.2, height * 0.35));
  const bevelR = effBevel;
  const bevelY = effBevel * Math.sqrt(1 + slope * slope);

  const slopeDrop = slope * r;
  // Guarantee lowest shoulder point around 360° sits >= 1.5mm above yStart
  const effH = Math.max(height, slopeDrop + bevelY + 1.5);
  const yBot = yStart;

  const yPlane = (dx: number, dz: number) =>
    yBot + effH + slope * (dx * cosPhi + dz * sinPhi);

  const cosA: number[] = [];
  const sinA: number[] = [];
  const shoulderY: number[] = [];
  const innerY: number[] = [];
  const topR = effBevel >= 0.04 ? Math.max(0.3, r - bevelR) : r;

  for (let i = 0; i < radialSegments; i++) {
    const th = (i / radialSegments) * Math.PI * 2;
    const ca = Math.cos(th);
    const sa = Math.sin(th);
    cosA.push(ca);
    sinA.push(sa);

    if (effBevel >= 0.04) {
      shoulderY.push(yPlane(r * ca, r * sa) - bevelY);
      innerY.push(yPlane(topR * ca, topR * sa));
    } else {
      const yTopPt = yPlane(r * ca, r * sa);
      shoulderY.push(yTopPt);
      innerY.push(yTopPt);
    }
  }

  // 1. Bottom flat cap fan at yBot (normal [0, -1, 0])
  const botCenter: [number, number, number] = [cx, yBot, cz];
  for (let i = 0; i < radialSegments; i++) {
    const ni = (i + 1) % radialSegments;
    const p1: [number, number, number] = [cx + r * cosA[i], yBot, cz + r * sinA[i]];
    const p2: [number, number, number] = [cx + r * cosA[ni], yBot, cz + r * sinA[ni]];
    addTriWithNormal(positions, botCenter, p1, p2, [0, -1, 0]);
  }

  // 2. Cylindrical outer vertical wall from yBot to shoulderY
  for (let i = 0; i < radialSegments; i++) {
    const ni = (i + 1) % radialSegments;
    const midTh = ((i + 0.5) / radialSegments) * Math.PI * 2;
    const outN: [number, number, number] = [Math.cos(midTh), 0, Math.sin(midTh)];

    const p00: [number, number, number] = [cx + r * cosA[i], yBot, cz + r * sinA[i]];
    const p10: [number, number, number] = [cx + r * cosA[ni], yBot, cz + r * sinA[ni]];
    const p01: [number, number, number] = [cx + r * cosA[i], shoulderY[i], cz + r * sinA[i]];
    const p11: [number, number, number] = [cx + r * cosA[ni], shoulderY[ni], cz + r * sinA[ni]];

    addTriWithNormal(positions, p00, p10, p11, outN);
    addTriWithNormal(positions, p00, p11, p01, outN);
  }

  // 3. Bevel collar between outer shoulder ring and inner slanted rim (if active)
  if (effBevel >= 0.04) {
    for (let i = 0; i < radialSegments; i++) {
      const ni = (i + 1) % radialSegments;
      const midTh = ((i + 0.5) / radialSegments) * Math.PI * 2;
      const dyAvg = Math.max(0.05, 0.5 * (innerY[i] - shoulderY[i] + innerY[ni] - shoulderY[ni]));
      const outN: [number, number, number] = [
        dyAvg * Math.cos(midTh),
        bevelR,
        dyAvg * Math.sin(midTh),
      ];

      const p00: [number, number, number] = [cx + r * cosA[i], shoulderY[i], cz + r * sinA[i]];
      const p10: [number, number, number] = [cx + r * cosA[ni], shoulderY[ni], cz + r * sinA[ni]];
      const p01: [number, number, number] = [cx + topR * cosA[i], innerY[i], cz + topR * sinA[i]];
      const p11: [number, number, number] = [cx + topR * cosA[ni], innerY[ni], cz + topR * sinA[ni]];

      addTriWithNormal(positions, p00, p10, p11, outN);
      addTriWithNormal(positions, p00, p11, p01, outN);
    }
  }

  // 4. Planar angled top ellipse cap fan around center (exact upward-slanted normal)
  const topCenter: [number, number, number] = [cx, yBot + effH, cz];
  const topNormal: [number, number, number] = [
    -Math.sin(alpha) * cosPhi,
    Math.cos(alpha),
    -Math.sin(alpha) * sinPhi,
  ];
  for (let i = 0; i < radialSegments; i++) {
    const ni = (i + 1) % radialSegments;
    const p1: [number, number, number] = [cx + topR * cosA[i], innerY[i], cz + topR * sinA[i]];
    const p2: [number, number, number] = [cx + topR * cosA[ni], innerY[ni], cz + topR * sinA[ni]];
    addTriWithNormal(positions, topCenter, p1, p2, topNormal);
  }
}

/**
 * Computes cylinder azimuth angle (deg) from base azimuth + selected repeatable sibling motif.
 */
function computeMotifAzimuthDeg(
  baseRotationDeg: number,
  motif: AngledCylSiblingPattern,
  c: number,
  r: number,
  totalCols: number,
  totalRows: number,
  gx: number,
  gz: number
): number {
  switch (motif) {
    case 'chevron':
      return baseRotationDeg + (r % 2 === 0 ? 45 : -45);
    case 'spiral': {
      const right = c >= totalCols * 0.5;
      const bottom = r >= totalRows * 0.5;
      const qStep = !right && !bottom ? 0 : right && !bottom ? 90 : right && bottom ? 180 : 270;
      return baseRotationDeg + qStep;
    }
    case 'radial': {
      if (Math.hypot(gx, gz) < 1e-4) return baseRotationDeg;
      return baseRotationDeg + (Math.atan2(gz, gx) * 180) / Math.PI;
    }
    case 'uniform':
    default:
      return baseRotationDeg;
  }
}

/**
 * Generates strictly aligned, equal-spaced cylinders in rows and columns.
 */
function generateAlignedCylindersForTile(
  p: ReturnType<typeof getAngledCylParams>,
  motif: AngledCylSiblingPattern,
  tileCenterX: number,
  tileCenterZ: number,
  boundsWidth: number,
  boundsDepth: number
): AngledCylinderDescriptor[] {
  const hs = p.tileSize * 0.5;
  const isGlobal = p.continuityMode === 'global';
  const totalCols = isGlobal ? p.cols * p.cellCols : p.cellCols;
  const totalRows = isGlobal ? p.rows * p.cellRows : p.cellRows;

  const wallHalfW = boundsWidth * 0.5;
  const wallHalfH = boundsDepth * 0.5;

  const domainHalfW = isGlobal ? Math.max(20, wallHalfW - p.borderMargin) : Math.max(20, hs - p.borderMargin);
  const domainHalfH = isGlobal ? Math.max(20, wallHalfH - p.borderMargin) : Math.max(20, hs - p.borderMargin);

  const rawStepX = (domainHalfW * 2) / totalCols;
  const rawStepZ = (domainHalfH * 2) / totalRows;
  const uniformPitch = Math.min(rawStepX, rawStepZ);
  const stepX = p.equalSpacing ? uniformPitch : rawStepX;
  const stepZ = p.equalSpacing ? uniformPitch : rawStepZ;

  // Equal cylinder radius across entire lattice with >= 0.8mm clearance between siblings & edges
  const edgeSafety = Math.max(0.8, p.cornerRadius > 0.5 ? p.cornerRadius * 0.25 : 0.8);
  const maxStepRadius = Math.min(stepX, stepZ) * 0.5 - 0.4;
  let uniformRadius = Math.max(2.5, Math.min(p.diameter * 0.5, maxStepRadius));

  if (!isGlobal) {
    const maxAnchorX = ((totalCols - 1) * 0.5) * stepX;
    const maxAnchorZ = ((totalRows - 1) * 0.5) * stepZ;
    const edgeLimit = Math.min(hs - edgeSafety - maxAnchorX, hs - edgeSafety - maxAnchorZ);
    uniformRadius = Math.max(2.5, Math.min(uniformRadius, edgeLimit));

    if (p.cornerRadius > 0.5) {
      const cr = Math.min(12.0, p.cornerRadius);
      const cxCorner = hs - cr;
      const czCorner = hs - cr;
      if (maxAnchorX > cxCorner && maxAnchorZ > czCorner) {
        const cornerDist = Math.hypot(maxAnchorX - cxCorner, maxAnchorZ - czCorner);
        uniformRadius = Math.max(2.5, Math.min(uniformRadius, cr - 0.8 - cornerDist));
      }
    }
  }

  const pitch = p.tileSize + p.gap;
  const halfPitch = pitch * 0.5;
  const out: AngledCylinderDescriptor[] = [];

  for (let r = 0; r < totalRows; r++) {
    const gz = (r + 0.5 - totalRows * 0.5) * stepZ;
    for (let c = 0; c < totalCols; c++) {
      const gx = (c + 0.5 - totalCols * 0.5) * stepX;

      const lx = isGlobal ? gx - tileCenterX : gx;
      const lz = isGlobal ? gz - tileCenterZ : gz;

      let cylRadius = uniformRadius;
      if (isGlobal) {
        if (lx < -halfPitch || lx > halfPitch || lz < -halfPitch || lz > halfPitch) {
          continue;
        }
        // Keep cylinder strictly inside tile boundary if seam passes closely
        const maxTileR = Math.min(hs - 0.5 - Math.abs(lx), hs - 0.5 - Math.abs(lz));
        if (maxTileR < 2.5) continue;
        cylRadius = Math.min(cylRadius, maxTileR);

        if (p.cornerRadius > 0.5) {
          const cr = Math.min(12.0, p.cornerRadius);
          const cxCorner = hs - cr;
          const czCorner = hs - cr;
          if (Math.abs(lx) > cxCorner && Math.abs(lz) > czCorner) {
            const cornerDist = Math.hypot(Math.abs(lx) - cxCorner, Math.abs(lz) - czCorner);
            if (cornerDist + cylRadius > cr - 0.8) {
              const availCorner = cr - 0.8 - cornerDist;
              if (availCorner < 2.5) continue;
              cylRadius = availCorner;
            }
          }
        }
      }

      const activeMotif: AngledCylSiblingPattern = isGlobal ? 'uniform' : motif;
      const azDeg = computeMotifAzimuthDeg(
        p.rotation,
        activeMotif,
        c,
        r,
        totalCols,
        totalRows,
        gx,
        gz
      );

      out.push({
        cx: lx,
        cz: lz,
        radius: cylRadius,
        height: p.cylinderHeight,
        cutAngleDeg: p.cutAngle,
        azimuthRad: (azDeg * Math.PI) / 180,
      });
    }
  }

  return out;
}

function buildCylinderArrayGeometry(
  cylinders: AngledCylinderDescriptor[],
  yStart: number,
  bevel: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  for (const cyl of cylinders) {
    appendAngledCylinder(
      positions,
      cyl.cx,
      cyl.cz,
      cyl.radius,
      yStart,
      cyl.height,
      cyl.cutAngleDeg,
      cyl.azimuthRad,
      bevel,
      36
    );
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

export const angledCylGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getAngledCylParams(config);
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
      const motif: AngledCylSiblingPattern = cell.angledCylPattern ?? 'uniform';
      const dir = p.continuityMode === 'rotatable' ? (cell.angleDirection ?? 0) % 4 : 0;
      const rotY = (-dir * Math.PI) / 2;
      dirMap.set(cell.id, dir);

      const tileColor = resolveAngledCylTileColor(config, cell);
      const cylinders = generateAlignedCylindersForTile(
        p,
        motif,
        pos.x,
        pos.z,
        boundsWidth,
        boundsDepth
      );

      if (p.splitMode === 'elevation') {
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
            patternType: p.continuityMode === 'rotatable' ? motif : 'global',
          },
        });

        const cylGeom = buildCylinderArrayGeometry(cylinders, p.baseThickness, p.bevel);
        meshes.push({
          id: `${cell.id}-cyls`,
          geometry: cylGeom,
          material: { kind: 'color', color: tileColor, roughness: 0.42, metalness: 0.05 },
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
            patternType: p.continuityMode === 'rotatable' ? motif : 'global',
          },
        });
      } else {
        const slabPosAttr = sharedSlabGeom.getAttribute('position');
        const cylsGeom = buildCylinderArrayGeometry(cylinders, p.baseThickness - 0.02, p.bevel);
        const cylsPosAttr = cylsGeom.getAttribute('position');

        const merged = new Float32Array(
          slabPosAttr.array.length + cylsPosAttr.array.length
        );
        merged.set(slabPosAttr.array as Float32Array, 0);
        merged.set(cylsPosAttr.array as Float32Array, slabPosAttr.array.length);
        cylsGeom.dispose();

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
            patternType: p.continuityMode === 'rotatable' ? motif : 'global',
          },
        });
      }
    });

    sharedSlabGeom.dispose();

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
        id: 'angledcyl-key-single',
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
          'angledcyl',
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
          (c, r) => `angledcyl-${c}-${r}`,
          dirMap
        );
      } else if ((config.explodedLift ?? 0) >= 4 && p.cols >= 2) {
        const pitch = p.tileSize + effectiveGap;
        const seamX = -((p.cols - 1) * pitch) / 2 + pitch * 0.5;
        const seamZ = -((p.rows - 1) * pitch) / 2;
        meshes.push({
          id: 'angledcyl-key-seam-preview',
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
    const p = getAngledCylParams(config);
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
        parts: [{ name: 'AngledCylinder_Bowtie_Key', geometry: keyGeom, hexColor: '#38bdf8' }],
        filename: `norholm_angledcyl_bowtie_key_tol_${p.cTol.toFixed(2)}mm.stl`,
      };
    }

    const parts: ExportPartSpec[] = [];
    const includeBases = target === '3mf' || target === 'base-stl' || target === 'all-stl';
    const includeCyls = target === '3mf' || target === 'blocks-stl' || target === 'all-stl';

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
      const motif: AngledCylSiblingPattern = cell.angledCylPattern ?? 'uniform';
      const dir = p.continuityMode === 'rotatable' ? (cell.angleDirection ?? 0) % 4 : 0;
      const rotY = (-dir * Math.PI) / 2;
      const tileColor = resolveAngledCylTileColor(config, cell);

      const cylinders = generateAlignedCylindersForTile(
        p,
        motif,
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
            name: `AngledCyl_Base_${cell.col + 1}x${cell.row + 1}`,
            geometry: bg,
            hexColor: p.baseColor,
          });
        }
        if (includeCyls) {
          const cg = buildCylinderArrayGeometry(cylinders, p.baseThickness, p.bevel);
          if (rotY !== 0) cg.rotateY(rotY);
          cg.translate(pos.x, 0, pos.z);
          parts.push({
            name: `AngledCyl_Columns_${cell.col + 1}x${cell.row + 1}`,
            geometry: cg,
            hexColor: tileColor,
          });
        }
      } else {
        const slabPosAttr = sharedSlabGeom.getAttribute('position');
        const cylsGeom = buildCylinderArrayGeometry(cylinders, p.baseThickness - 0.02, p.bevel);
        const cylsPosAttr = cylsGeom.getAttribute('position');
        const merged = new Float32Array(
          slabPosAttr.array.length + cylsPosAttr.array.length
        );
        merged.set(slabPosAttr.array as Float32Array, 0);
        merged.set(cylsPosAttr.array as Float32Array, slabPosAttr.array.length);
        cylsGeom.dispose();

        const solidGeom = new THREE.BufferGeometry();
        solidGeom.setAttribute('position', new THREE.Float32BufferAttribute(merged, 3));
        solidGeom.computeVertexNormals();
        if (rotY !== 0) solidGeom.rotateY(rotY);
        solidGeom.translate(pos.x, 0, pos.z);

        parts.push({
          name: `AngledCyl_Tile_${cell.col + 1}x${cell.row + 1}`,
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

    const baseName = `norholm_angled_cylinder_${p.cols}x${p.rows}_${p.cutAngle.toFixed(0)}deg_${p.tileSize}mm`;
    const suffix = target === '3mf' ? '.3mf' : `_${target}.stl`;
    return { parts, filename: `${baseName}${suffix}` };
  },

  computeTelemetry(config: GridConfig, cells: CellData[]): SystemTelemetry {
    const p = getAngledCylParams(config);
    const { positions, boundsWidth, boundsDepth } = getGridWorldPositions(
      p.cols,
      p.rows,
      p.tileSize,
      p.gap
    );
    let totalCyls = 0;
    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      totalCyls += generateAlignedCylindersForTile(
        p,
        cell.angledCylPattern ?? 'uniform',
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
      { label: 'Cylinders', value: `${totalCyls} (Ø${p.diameter.toFixed(0)}mm)`, accent: 'cyan' },
      {
        label: 'Cut & Rot',
        value: `${p.cutAngle.toFixed(0)}° @ ${p.rotation.toFixed(0)}°`,
        accent: 'amber',
      },
      {
        label: 'Height & Bevel',
        value: `${p.cylinderHeight.toFixed(1)}mm · ${p.bevel.toFixed(1)}mm`,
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
      heightsSummary: `${p.cellCols}×${p.cellRows} · ${p.cutAngle.toFixed(0)}°`,
      presetsSummary: p.continuityMode === 'rotatable' ? 'Siblings +90°' : 'Global Field',
      heightsSectionTitle: 'Lattice, Cylinder Height, Cut & Rotation',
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
            : `${p.cols * p.rows} monolithic cylinder tiles`,
        blocksTitle:
          p.splitMode === 'elevation' ? 'Angled Cylinders Only (STL)' : 'Tiles Only (STL)',
        blocksSubtitle:
          p.splitMode === 'elevation'
            ? `${totalCyls} angled-cut cylinders`
            : `${p.cols * p.rows} angled cylinder tiles`,
        allTitle: 'Complete Assembly (STL)',
        allSubtitle: 'All tiles & bowtie seam keys combined',
      },
    };
  },
};
