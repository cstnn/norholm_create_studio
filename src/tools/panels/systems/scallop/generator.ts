/**
 * systems/scallop/generator.ts
 * Pure CAD Generator Backend for Concave Scallop & Bead Fluting Wall Tiles.
 */

import * as THREE from 'three';
import {
  CellData,
  GridConfig,
  LegacyAmsSplitMode,
  ScallopDirection,
} from '../../types/grid';
import { buildWatertightHeightfieldTile } from '../../utils/amsSplit';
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
import { SCALLOP_DEFAULT_BASE_COLOR, SCALLOP_DEFAULT_COLOR } from './defaults';

export function getScallopParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(5, Math.round(config.scallopCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.scallopRows ?? 3)));
  const tileSize = Math.max(100, Math.min(220, config.scallopTileSize ?? 150));
  const seamlessPanels = Boolean(config.seamlessPanels);
  const gap = seamlessPanels ? 0 : Math.max(0, Math.min(2.0, config.scallopGap ?? 0.4));
  const rawBase = Math.max(4.0, Math.min(16.0, config.scallopBaseThickness ?? 6.5));
  const count = Math.max(4, Math.min(14, Math.round(config.scallopCount ?? 8)));
  const depth = Math.max(2.0, Math.min(12.0, config.scallopDepth ?? 5.5));
  const beadRatio = Math.max(0.0, Math.min(0.45, config.scallopBeadRatio ?? 0.18));
  const direction: ScallopDirection =
    config.scallopDirection === 'horizontal' ||
    config.scallopDirection === 'diagonal' ||
    config.scallopDirection === 'chevron'
      ? config.scallopDirection
      : 'vertical';
  const endTaper = Boolean(config.scallopEndTaper ?? false);
  const splitMode: LegacyAmsSplitMode =
    config.scallopSplitMode === 'elevation' ? 'elevation' : 'unified';
  const baseColor = config.scallopBaseColor ?? SCALLOP_DEFAULT_BASE_COLOR;

  const bowtie = resolveBowtieParams(config, tileSize, rawBase);
  const baseThickness = bowtie.baseThickness;
  const totalHeight = baseThickness + depth;

  return {
    cols,
    rows,
    tileSize,
    gap,
    seamlessPanels,
    totalHeight,
    count,
    depth,
    beadRatio,
    direction,
    endTaper,
    splitMode,
    baseColor,
    ...bowtie,
  };
}

function buildScallopTileMeshes(
  p: ReturnType<typeof getScallopParams>,
  offsetX: number = 0,
  offsetZ: number = 0,
  totalW: number = p.tileSize,
  totalD: number = p.tileSize
) {
  const hs = p.tileSize * 0.5;
  const pitch = p.tileSize / p.count;

  const sampleHeight = (x: number, z: number): number => {
    const wx = p.seamlessPanels ? offsetX + x : x;
    const wz = p.seamlessPanels ? offsetZ + z : z;

    let u = wx;
    let v = wz;
    if (p.direction === 'horizontal') {
      u = wz;
      v = wx;
    } else if (p.direction === 'diagonal') {
      const diagPitch = p.tileSize * Math.SQRT1_2;
      u = ((wx + wz) * Math.SQRT1_2 * p.tileSize) / diagPitch;
      v = (wz - wx) * Math.SQRT1_2;
    } else if (p.direction === 'chevron') {
      u = wx + Math.abs(wz) * 0.65;
      v = wz;
    }

    const rawPhase = ((u + hs) / pitch) % 1;
    const f = rawPhase < 0 ? rawPhase + 1 : rawPhase;
    const halfBead = p.beadRatio * 0.5;

    let carve = 0;
    if (f > halfBead && f < 1 - halfBead) {
      const w = (f - halfBead) / Math.max(0.05, 1 - p.beadRatio); // [0..1]
      const s = 2 * w - 1; // [-1..1]
      carve = Math.sqrt(Math.max(0, 1 - s * s));
    }

    let taperMask = 1.0;
    if (p.endTaper) {
      const taperHalf = p.seamlessPanels
        ? (p.direction === 'horizontal' ? totalW : totalD) * 0.5
        : hs;
      const absV = Math.abs(v) / Math.max(1, taperHalf); // [0..1]
      if (absV > 0.72) {
        const t = Math.min(1, (absV - 0.72) / 0.20);
        taperMask = 0.5 * (1 + Math.cos(Math.PI * t));
      }
    }

    return p.baseThickness + p.depth * (1 - carve * taperMask);
  };

  return buildWatertightHeightfieldTile({
    tileSize: p.tileSize,
    baseThickness: p.baseThickness,
    gridDivisions: 88,
    sampleHeight,
    hasConnector: p.hasConnector,
    cDepth: p.cDepth,
    cNeck: p.cNeck,
    cWidth: p.cWidth,
    cHeight: p.cHeight,
    splitMode: p.splitMode,
    splitBaseHeight: p.baseThickness,
  });
}

export const scallopGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getScallopParams(config);
    const { positions, totalW, totalD } = computeSquareGridPositions(
      'scallop',
      p.cols,
      p.rows,
      p.tileSize,
      p.gap
    );

    const cellsByKey = new Map<string, CellData>();
    cells.forEach((c) => cellsByKey.set(c.id, c));

    const template = p.seamlessPanels ? null : buildScallopTileMeshes(p);
    const meshes: PreviewMeshSpec[] = [];
    const dirByCellId = new Map<string, number>();

    for (let r = 0; r < p.rows; r++) {
      for (let c = 0; c < p.cols; c++) {
        const id = `scallop-${c}-${r}`;
        const cell = cellsByKey.get(id);
        const pos = positions.get(id);
        if (!pos) continue;

        const dir = p.seamlessPanels ? 0 : (cell?.angleDirection ?? 0);
        dirByCellId.set(id, dir);
        const rotY = (-dir * Math.PI) / 2;
        const color = cell?.color || config.activeColor || SCALLOP_DEFAULT_COLOR;
        const built = template ?? buildScallopTileMeshes(p, pos.x, pos.z, totalW, totalD);

        if (p.splitMode === 'elevation' && built.baseGeom && built.reliefGeom) {
          meshes.push({
            id: `${id}-base`,
            geometry: template ? built.baseGeom.clone() : built.baseGeom,
            material: { kind: 'color', color: p.baseColor, roughness: 0.55, metalness: 0.04 },
            position: [pos.x, 0, pos.z],
            rotation: [0, rotY, 0],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'fixed',
            userData: { cellId: id, col: c, row: r, height: Number(p.totalHeight.toFixed(1)), tierIndex: dir },
          });
          meshes.push({
            id,
            geometry: template ? built.reliefGeom.clone() : built.reliefGeom,
            material: { kind: 'color', color, roughness: 0.34, metalness: 0.12 },
            position: [pos.x, config.explodedLift, pos.z],
            rotation: [0, rotY, 0],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'vertical',
            baseY: 0,
            userData: { cellId: id, col: c, row: r, height: Number(p.totalHeight.toFixed(1)), tierIndex: dir },
          });
        } else if (built.unifiedGeom) {
          meshes.push({
            id,
            geometry: template ? built.unifiedGeom.clone() : built.unifiedGeom,
            material: { kind: 'color', color, roughness: 0.36, metalness: 0.10 },
            position: [pos.x, 0, pos.z],
            rotation: [0, rotY, 0],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'fixed',
            userData: { cellId: id, col: c, row: r, height: Number(p.totalHeight.toFixed(1)), tierIndex: dir },
          });
        }
      }
    }

    template?.baseGeom?.dispose();
    template?.reliefGeom?.dispose();
    template?.unifiedGeom?.dispose();

    appendBowtieKeysAndDebugToScene(
      meshes,
      'scallop',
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
    const p = getScallopParams(config);
    const { positions, totalW, totalD } = computeSquareGridPositions('scallop', p.cols, p.rows, p.tileSize, p.gap);
    const cellsByKey = new Map<string, CellData>();
    cells.forEach((c) => cellsByKey.set(c.id, c));

    const template = p.seamlessPanels ? null : buildScallopTileMeshes(p);
    const bundle = buildSquareGridExportBundle({
      prefix: 'scallop',
      fileSlug: `scallop_${p.direction}_${p.count}flutes`,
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
        if (!p.seamlessPanels && template) {
          return {
            unified: template.unifiedGeom?.clone(),
            base: template.baseGeom?.clone(),
            relief: template.reliefGeom?.clone(),
            color: cell?.color || config.activeColor || SCALLOP_DEFAULT_COLOR,
          };
        }
        const pos = positions.get(`scallop-${c}-${r}`) ?? { x: 0, z: 0 };
        const built = buildScallopTileMeshes(p, pos.x, pos.z, totalW, totalD);
        return {
          unified: built.unifiedGeom,
          base: built.baseGeom,
          relief: built.reliefGeom,
          color: cell?.color || config.activeColor || SCALLOP_DEFAULT_COLOR,
        };
      },
    });
    template?.baseGeom?.dispose();
    template?.reliefGeom?.dispose();
    template?.unifiedGeom?.dispose();
    return bundle;
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getScallopParams(config);
    const totalW = Math.round(p.cols * p.tileSize + (p.cols - 1) * p.gap);
    const totalD = Math.round(p.rows * p.tileSize + (p.rows - 1) * p.gap);
    const isSplit = p.splitMode === 'elevation';

    return {
      items: [
        { label: 'Flutes', value: `${p.count}/tile`, accent: 'cyan' },
        { label: 'Carve', value: `${p.depth.toFixed(1)}mm`, accent: 'emerald' },
        { label: 'AMS', value: isSplit ? '2-Tone' : 'Unified', accent: 'amber' },
      ],
      dimensionsSummary: `${p.cols}×${p.rows} · ${totalW}×${totalD}mm`,
      heightsSummary: `${p.count} Flutes · ${p.depth.toFixed(1)}mm`,
      presetsSummary: p.direction,
      heightsSectionTitle: 'Scallop & Bead Fluting',
      presetsSectionTitle: 'Flute Presets',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: isSplit || p.hasConnector,
      supportsColorPalette: true,
    };
  },
};
