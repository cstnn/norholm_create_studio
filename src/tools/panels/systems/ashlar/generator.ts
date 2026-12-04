/**
 * systems/ashlar/generator.ts
 * Pure CAD Generator Backend for Split-Face Masonry / Tilted Ashlar Tiles.
 * Generates world-continuous staggered running-bond stone courses with micro-tilted
 * beveled faces clipped seamlessly to square connectable tile boundaries.
 */

import * as THREE from 'three';
import { CellData, GridConfig, LegacyAmsSplitMode } from '../../types/grid';
import { createBauhausBaseSlabGeometry } from '../bauhaus/generator';
import {
  buildWatertightPolygonColumnGeometry,
  clipPolygonToRectXZ,
} from '../../utils/amsSplit';
import { safeMergeGeometries } from '../../utils/cadPrimitives';
import {
  appendBowtieKeysAndDebugToScene,
  buildSquareGridExportBundle,
  computeSquareGridPositions,
  resolveBowtieParams,
} from '../../utils/squareGridSystem';
import {
  ExportTargetKind,
  PreviewMeshSpec,
  SystemExportBundle,
  SystemPreviewScene,
  SystemTelemetry,
  TileSystemGeneratorBackend,
} from '../types';
import { ASHLAR_DEFAULT_BASE_COLOR, ASHLAR_DEFAULT_COLOR } from './defaults';

export function getAshlarParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(5, Math.round(config.ashlarCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.ashlarRows ?? 3)));
  const tileSize = Math.max(100, Math.min(220, config.ashlarTileSize ?? 150));
  const gap = Math.max(0, Math.min(2.0, config.ashlarGap ?? 0.4));
  const rawBase = Math.max(4.0, Math.min(16.0, config.ashlarBaseThickness ?? 6.5));
  const courseCount = Math.max(3, Math.min(8, Math.round(config.ashlarCourseCount ?? 5)));
  const bondOffset = Math.max(0.20, Math.min(0.50, config.ashlarBondOffset ?? 0.45));
  const depthVariance = Math.max(0.0, Math.min(1.0, config.ashlarDepthVariance ?? 0.75));
  const maxProtrusion = Math.max(3.0, Math.min(16.0, config.ashlarMaxProtrusion ?? 11.0));
  const tiltAngle = Math.max(0, Math.min(18, config.ashlarTiltAngle ?? 8));
  const groutGap = Math.max(0.8, Math.min(3.5, config.ashlarGroutGap ?? 2.0));
  const seed = Math.round(config.ashlarSeed ?? 512);
  const splitMode: LegacyAmsSplitMode =
    config.ashlarSplitMode === 'unified' ? 'unified' : 'elevation';
  const baseColor = config.ashlarBaseColor ?? ASHLAR_DEFAULT_BASE_COLOR;

  const bowtie = resolveBowtieParams(config, tileSize, rawBase);
  const baseThickness = bowtie.baseThickness;
  const totalHeight = baseThickness + maxProtrusion;

  return {
    cols,
    rows,
    tileSize,
    gap,
    totalHeight,
    courseCount,
    bondOffset,
    depthVariance,
    maxProtrusion,
    tiltAngle,
    groutGap,
    seed,
    splitMode,
    baseColor,
    ...bowtie,
  };
}

function hash2D(a: number, b: number, seed: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + seed * 53.7) * 43758.5453123;
  return s - Math.floor(s);
}

function buildAshlarTileStonesGeometry(
  p: ReturnType<typeof getAshlarParams>,
  col: number,
  row: number,
  yBottom: number
): THREE.BufferGeometry {
  const hs = p.tileSize * 0.5;
  const courseH = p.tileSize / p.courseCount;
  const halfGrout = p.groutGap * 0.5;
  const nominalStoneW = p.tileSize / 2.2;
  const tanTilt = Math.tan((p.tiltAngle * Math.PI) / 180);

  // World-space bounds for this tile relative to wall center
  const worldLeft = col * p.tileSize - hs;
  const worldRight = col * p.tileSize + hs;

  const geoms: THREE.BufferGeometry[] = [];

  for (let cr = 0; cr < p.courseCount; cr++) {
    const globalCourse = row * p.courseCount + cr;
    const zMin = -hs + cr * courseH + halfGrout;
    const zMax = -hs + (cr + 1) * courseH - halfGrout;
    if (zMax - zMin < 4) continue;

    // Running bond horizontal stagger per course
    const stagger = (globalCourse * p.bondOffset) % 1;
    const startIdx = Math.floor((worldLeft - stagger * nominalStoneW) / nominalStoneW) - 1;
    const endIdx = Math.ceil((worldRight - stagger * nominalStoneW) / nominalStoneW) + 1;

    // Deterministic stone widths along global course
    let cursorX = startIdx * nominalStoneW + stagger * nominalStoneW;
    for (let k = startIdx; k <= endIdx; k++) {
      const wFactor = 0.72 + hash2D(k, globalCourse, p.seed) * 0.56;
      const wStone = nominalStoneW * wFactor;
      const x0World = cursorX + halfGrout;
      const x1World = cursorX + wStone - halfGrout;
      cursorX += wStone;

      // Convert back to tile-local XZ and clip cleanly to tile square [-hs, +hs]
      const lx0 = x0World - col * p.tileSize;
      const lx1 = x1World - col * p.tileSize;
      if (lx1 <= -hs + 0.5 || lx0 >= hs - 0.5) continue;

      const rawPoly: Array<[number, number]> = [
        [lx0, zMin],
        [lx1, zMin],
        [lx1, zMax],
        [lx0, zMax],
      ];
      const clipped = clipPolygonToRectXZ(rawPoly, -hs, hs, -hs, hs);
      if (clipped.length < 3) continue;

      const cx = (lx0 + lx1) * 0.5;
      const cz = (zMin + zMax) * 0.5;
      const hRand = hash2D(k + 19, globalCourse + 7, p.seed + 31);
      const stoneDepth = Math.max(
        2.0,
        p.maxProtrusion * (1 - p.depthVariance * 0.68 + p.depthVariance * 0.68 * hRand)
      );
      const tiltDirAng = hash2D(k - 5, globalCourse + 23, p.seed + 99) * Math.PI * 2;
      const tx = Math.cos(tiltDirAng);
      const tz = Math.sin(tiltDirAng);
      const stoneTopBase = p.baseThickness + stoneDepth;

      geoms.push(
        buildWatertightPolygonColumnGeometry(
          clipped,
          yBottom,
          (x, z) => {
            const slope = ((x - cx) * tx + (z - cz) * tz) * tanTilt;
            return Math.max(p.baseThickness + 1.2, stoneTopBase + slope);
          },
          0.45
        )
      );
    }
  }

  const merged = safeMergeGeometries(geoms);
  geoms.forEach((g) => g.dispose());
  return merged;
}

function buildAshlarTileParts(
  p: ReturnType<typeof getAshlarParams>,
  col: number,
  row: number
) {
  const baseGeom = createBauhausBaseSlabGeometry(
    p.tileSize,
    p.baseThickness,
    p.hasConnector,
    p.cDepth,
    p.cNeck,
    p.cWidth,
    p.cHeight
  );

  if (p.splitMode === 'elevation') {
    const reliefGeom = buildAshlarTileStonesGeometry(p, col, row, p.baseThickness);
    return { baseGeom, reliefGeom };
  }

  const stonesGeom = buildAshlarTileStonesGeometry(p, col, row, p.baseThickness - 0.05);
  const unifiedGeom = safeMergeGeometries([baseGeom, stonesGeom]);
  baseGeom.dispose();
  stonesGeom.dispose();
  return { unifiedGeom };
}

export const ashlarGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getAshlarParams(config);
    const { positions, totalW, totalD } = computeSquareGridPositions(
      'ashlar',
      p.cols,
      p.rows,
      p.tileSize,
      p.gap
    );

    const cellsByKey = new Map<string, CellData>();
    cells.forEach((c) => cellsByKey.set(c.id, c));

    const meshes: PreviewMeshSpec[] = [];
    const dirByCellId = new Map<string, number>();

    for (let r = 0; r < p.rows; r++) {
      for (let c = 0; c < p.cols; c++) {
        const id = `ashlar-${c}-${r}`;
        const cell = cellsByKey.get(id);
        const pos = positions.get(id);
        if (!pos) continue;

        dirByCellId.set(id, 0);
        const color = cell?.color || config.activeColor || ASHLAR_DEFAULT_COLOR;
        const built = buildAshlarTileParts(p, c, r);

        if (p.splitMode === 'elevation' && built.baseGeom && built.reliefGeom) {
          meshes.push({
            id: `${id}-base`,
            geometry: built.baseGeom,
            material: { kind: 'color', color: p.baseColor, roughness: 0.60, metalness: 0.02 },
            position: [pos.x, 0, pos.z],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'fixed',
            userData: { cellId: id, col: c, row: r, height: Number(p.totalHeight.toFixed(1)), tierIndex: 0 },
          });
          meshes.push({
            id,
            geometry: built.reliefGeom,
            material: { kind: 'color', color, roughness: 0.45, metalness: 0.06 },
            position: [pos.x, config.explodedLift, pos.z],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'vertical',
            baseY: 0,
            userData: { cellId: id, col: c, row: r, height: Number(p.totalHeight.toFixed(1)), tierIndex: 0 },
          });
        } else if (built.unifiedGeom) {
          meshes.push({
            id,
            geometry: built.unifiedGeom,
            material: { kind: 'color', color, roughness: 0.45, metalness: 0.06 },
            position: [pos.x, 0, pos.z],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'fixed',
            userData: { cellId: id, col: c, row: r, height: Number(p.totalHeight.toFixed(1)), tierIndex: 0 },
          });
        }
      }
    }

    appendBowtieKeysAndDebugToScene(
      meshes,
      'ashlar',
      p.cols,
      p.rows,
      p.tileSize,
      p.gap,
      p,
      positions,
      dirByCellId,
      Boolean(config.showConnectorDebug)
    );

    return { meshes, boundsWidth: totalW, boundsDepth: totalD };
  },

  buildExportParts(
    config: GridConfig,
    cells: CellData[],
    target: ExportTargetKind
  ): SystemExportBundle {
    const p = getAshlarParams(config);
    const { positions } = computeSquareGridPositions('ashlar', p.cols, p.rows, p.tileSize, p.gap);
    const cellsByKey = new Map<string, CellData>();
    cells.forEach((c) => cellsByKey.set(c.id, c));

    return buildSquareGridExportBundle({
      prefix: 'ashlar',
      fileSlug: `ashlar_${p.courseCount}courses`,
      target,
      cols: p.cols,
      rows: p.rows,
      tileSize: p.tileSize,
      gap: p.gap,
      bowtie: p,
      splitMode: p.splitMode,
      baseColor: p.baseColor,
      positions,
      cellsByKey,
      buildTileParts: (c, r, cell) => {
        const built = buildAshlarTileParts(p, c, r);
        return {
          unified: built.unifiedGeom,
          base: built.baseGeom,
          relief: built.reliefGeom,
          color: cell?.color || config.activeColor || ASHLAR_DEFAULT_COLOR,
        };
      },
    });
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getAshlarParams(config);
    const totalW = Math.round(p.cols * p.tileSize + (p.cols - 1) * p.gap);
    const totalD = Math.round(p.rows * p.tileSize + (p.rows - 1) * p.gap);
    const isSplit = p.splitMode === 'elevation';

    return {
      items: [
        { label: 'Courses', value: `${p.courseCount}`, accent: 'cyan' },
        { label: 'Tilt', value: `±${p.tiltAngle}°`, accent: 'emerald' },
        { label: 'AMS', value: isSplit ? 'Mortar+Stone' : 'Unified', accent: 'amber' },
      ],
      dimensionsSummary: `${p.cols}×${p.rows} · ${totalW}×${totalD}mm`,
      heightsSummary: `${p.maxProtrusion.toFixed(0)}mm · ±${p.tiltAngle}°`,
      presetsSummary: `${p.courseCount} Courses`,
      heightsSectionTitle: 'Ashlar Stone Relief',
      presetsSectionTitle: 'Masonry Presets',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: isSplit || p.hasConnector,
      supportsColorPalette: true,
    };
  },
};
