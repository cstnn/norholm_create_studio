/**
 * systems/herringbone/generator.ts
 * Pure CAD Generator Backend for Accordion Herringbone & Chevron Pleats.
 */

import * as THREE from 'three';
import {
  CellData,
  GridConfig,
  HerringbonePattern,
  LegacyAmsSplitMode,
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
import {
  HERRINGBONE_DEFAULT_BASE_COLOR,
  HERRINGBONE_DEFAULT_COLOR,
} from './defaults';

export function getHerringboneParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(5, Math.round(config.herringboneCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.herringboneRows ?? 3)));
  const tileSize = Math.max(100, Math.min(220, config.herringboneTileSize ?? 150));
  const seamlessPanels = Boolean(config.seamlessPanels);
  const gap = seamlessPanels ? 0 : Math.max(0, Math.min(2.0, config.herringboneGap ?? 0.4));
  const rawBase = Math.max(4.0, Math.min(16.0, config.herringboneBaseThickness ?? 6.5));

  const foldCount = Math.max(4, Math.min(12, Math.round(config.herringboneFoldCount ?? 7)));
  const pleatAngle = Math.max(20, Math.min(60, config.herringbonePleatAngle ?? 42));
  const crestHeight = Math.max(3.0, Math.min(16.0, config.herringboneCrestHeight ?? 9.0));
  const pattern: HerringbonePattern = config.herringbonePattern ?? 'chevron';
  const chamfer = Math.max(0.0, Math.min(2.0, config.herringboneChamfer ?? 0.6));
  const splitMode: LegacyAmsSplitMode =
    config.herringboneSplitMode === 'unified' ? 'unified' : 'elevation';
  const baseColor = config.herringboneBaseColor ?? HERRINGBONE_DEFAULT_BASE_COLOR;

  const bowtie = resolveBowtieParams(config, tileSize, rawBase);
  const baseThickness = bowtie.baseThickness;
  const totalHeight = baseThickness + crestHeight;

  return {
    cols,
    rows,
    tileSize,
    gap,
    seamlessPanels,
    totalHeight,
    foldCount,
    pleatAngle,
    crestHeight,
    pattern,
    chamfer,
    splitMode,
    baseColor,
    ...bowtie,
  };
}

function buildHerringboneTileMeshes(
  p: ReturnType<typeof getHerringboneParams>,
  offsetX: number = 0,
  offsetZ: number = 0,
  totalW: number = p.tileSize
) {
  const hs = p.tileSize * 0.5;
  const tanAngle = Math.tan((p.pleatAngle * Math.PI) / 180);
  const chamferFrac = Math.min(0.28, (p.chamfer / Math.max(3, p.crestHeight)) * 0.8);

  const foldWave = (phaseCoord: number): number => {
    const f = phaseCoord - Math.floor(phaseCoord);
    const tri = 1 - Math.abs(f * 2 - 1); // 0..1..0 crisp triangle pleat
    if (chamferFrac <= 0.01) return tri;
    // Soft flat plateau chamfer at both crest peak and valley trough
    const scaled = Math.min(1, Math.max(0, (tri - chamferFrac * 0.4) / (1 - chamferFrac * 0.8)));
    return scaled;
  };

  const sampleHeight = (x: number, z: number): number => {
    const wx = p.seamlessPanels ? offsetX + x : x;
    const wz = p.seamlessPanels ? offsetZ + z : z;
    let phase = 0;
    const nx = (wx + hs) / p.tileSize;
    const nz = (wz + hs) / p.tileSize;

    if (p.pattern === 'chevron') {
      const vDist = Math.abs(wx) / p.tileSize;
      phase = (nz + vDist * tanAngle) * p.foldCount;
    } else if (p.pattern === 'herringbone') {
      const bandWidth = p.tileSize * 0.5;
      const bandCoord = (wx + totalW * 0.5) / bandWidth;
      const band = Math.floor(bandCoord);
      const localBand = bandCoord - band;
      const localX = band % 2 === 0 ? localBand * 0.5 : (1 - localBand) * 0.5;
      phase = (nz + localX * tanAngle * 0.85 + (band % 2) * 0.5) * p.foldCount;
    } else if (p.pattern === 'diamond') {
      const dx = Math.abs(wx) / p.tileSize;
      const dz = Math.abs(wz) / p.tileSize;
      phase = (dx + dz * tanAngle) * p.foldCount;
    } else {
      // 'vertical': diagonal angled micro-pleats
      phase = (nx + nz * tanAngle * 0.65) * p.foldCount;
    }

    return p.baseThickness + foldWave(phase) * p.crestHeight;
  };

  return buildWatertightHeightfieldTile({
    tileSize: p.tileSize,
    baseThickness: p.baseThickness,
    gridDivisions: 96,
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

export const herringboneGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getHerringboneParams(config);
    const { positions, totalW, totalD } = computeSquareGridPositions(
      'herringbone',
      p.cols,
      p.rows,
      p.tileSize,
      p.gap
    );

    const cellsByKey = new Map<string, CellData>();
    cells.forEach((c) => cellsByKey.set(c.id, c));

    const template = p.seamlessPanels ? null : buildHerringboneTileMeshes(p);
    const meshes: PreviewMeshSpec[] = [];
    const dirByCellId = new Map<string, number>();

    for (let r = 0; r < p.rows; r++) {
      for (let c = 0; c < p.cols; c++) {
        const id = `herringbone-${c}-${r}`;
        const cell = cellsByKey.get(id);
        const pos = positions.get(id);
        if (!pos) continue;

        const dir = p.seamlessPanels ? 0 : (cell?.angleDirection ?? 0);
        dirByCellId.set(id, dir);
        const rotY = (-dir * Math.PI) / 2;
        const color = cell?.color || config.activeColor || HERRINGBONE_DEFAULT_COLOR;
        const built = template ?? buildHerringboneTileMeshes(p, pos.x, pos.z, totalW);

        if (p.splitMode === 'elevation' && built.baseGeom && built.reliefGeom) {
          meshes.push({
            id: `${id}-base`,
            geometry: template ? built.baseGeom.clone() : built.baseGeom,
            material: { kind: 'color', color: p.baseColor, roughness: 0.58, metalness: 0.04 },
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
            material: { kind: 'color', color, roughness: 0.36, metalness: 0.12 },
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
            material: { kind: 'color', color, roughness: 0.36, metalness: 0.12 },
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
      'herringbone',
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
    const p = getHerringboneParams(config);
    const { positions, totalW } = computeSquareGridPositions('herringbone', p.cols, p.rows, p.tileSize, p.gap);
    const cellsByKey = new Map<string, CellData>();
    cells.forEach((c) => cellsByKey.set(c.id, c));

    const template = p.seamlessPanels ? null : buildHerringboneTileMeshes(p);
    const bundle = buildSquareGridExportBundle({
      prefix: 'herringbone',
      fileSlug: `herringbone_${p.pattern}_${p.foldCount}f`,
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
            unified: template.unifiedGeom?.clone() as THREE.BufferGeometry | undefined,
            base: template.baseGeom?.clone() as THREE.BufferGeometry | undefined,
            relief: template.reliefGeom?.clone() as THREE.BufferGeometry | undefined,
            color: cell?.color || config.activeColor || HERRINGBONE_DEFAULT_COLOR,
          };
        }
        const pos = positions.get(`herringbone-${c}-${r}`) ?? { x: 0, z: 0 };
        const built = buildHerringboneTileMeshes(p, pos.x, pos.z, totalW);
        return {
          unified: built.unifiedGeom as THREE.BufferGeometry | undefined,
          base: built.baseGeom as THREE.BufferGeometry | undefined,
          relief: built.reliefGeom as THREE.BufferGeometry | undefined,
          color: cell?.color || config.activeColor || HERRINGBONE_DEFAULT_COLOR,
        };
      },
    });
    template?.baseGeom?.dispose();
    template?.reliefGeom?.dispose();
    template?.unifiedGeom?.dispose();
    return bundle;
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getHerringboneParams(config);
    const totalW = Math.round(p.cols * p.tileSize + (p.cols - 1) * p.gap);
    const totalD = Math.round(p.rows * p.tileSize + (p.rows - 1) * p.gap);
    const isSplit = p.splitMode === 'elevation';

    return {
      items: [
        { label: 'Pleats', value: `${p.foldCount} folds`, accent: 'cyan' },
        { label: 'Miter', value: `${p.pleatAngle}°`, accent: 'emerald' },
        { label: 'AMS', value: isSplit ? '2-Tone' : 'Unified', accent: 'amber' },
      ],
      dimensionsSummary: `${p.cols}×${p.rows} · ${totalW}×${totalD}mm`,
      heightsSummary: `${p.crestHeight.toFixed(1)}mm · ${p.pattern}`,
      presetsSummary: 'Click Tile to Rotate (+90°)',
      heightsSectionTitle: 'Accordion Pleat Geometry',
      presetsSectionTitle: 'Pleat Pattern & Presets',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: isSplit || p.hasConnector,
      supportsColorPalette: true,
      customExportLabels: {
        baseTitle: isSplit ? 'Base Slabs Only (STL)' : 'Tiles Only (STL)',
        baseSubtitle: isSplit ? `Lower ${p.baseThickness.toFixed(1)}mm slabs` : 'Herringbone pleat tiles',
        blocksTitle: isSplit ? 'Accordion Pleats Only (STL)' : 'Tiles Only (STL)',
        blocksSubtitle: isSplit ? 'Upper folded chevron pleats' : 'Complete pleated assembly',
        allTitle: 'Complete Assembly (STL)',
        allSubtitle: p.hasConnector ? 'Tiles + printable bowtie keys' : 'Full wall assembly',
      },
    };
  },
};
