/**
 * systems/voxel/generator.ts
 * Pure CAD Generator Backend for Stepped Micro-Voxel Canyon / QRD Diffuser Tiles.
 */

import * as THREE from 'three';
import {
  CellData,
  GridConfig,
  LegacyAmsSplitMode,
  VoxelAlgoMode,
} from '../../types/grid';
import { createBauhausBaseSlabGeometry } from '../bauhaus/generator';
import { buildWatertightPolygonColumnGeometry } from '../../utils/amsSplit';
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
import { VOXEL_DEFAULT_BASE_COLOR, VOXEL_DEFAULT_COLOR } from './defaults';

export function getVoxelParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(5, Math.round(config.voxelCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.voxelRows ?? 3)));
  const tileSize = Math.max(100, Math.min(220, config.voxelTileSize ?? 150));
  const seamlessPanels = Boolean(config.seamlessPanels);
  const gap = seamlessPanels ? 0 : Math.max(0, Math.min(2.0, config.voxelGap ?? 0.4));
  const rawBase = Math.max(4.0, Math.min(16.0, config.voxelBaseThickness ?? 6.5));

  const density = Math.max(6, Math.min(12, Math.round(config.voxelDensity ?? 8)));
  const algoMode: VoxelAlgoMode = config.voxelAlgoMode ?? 'qrd';
  const maxHeight = Math.max(5.0, Math.min(28.0, config.voxelMaxHeight ?? 16.0));
  const towerGap = Math.max(0.4, Math.min(2.2, config.voxelTowerGap ?? 0.8));
  const stepQuant = Math.max(3, Math.min(12, Math.round(config.voxelStepQuant ?? 7)));
  const seed = Math.round(config.voxelSeed ?? 907);
  const splitMode: LegacyAmsSplitMode =
    config.voxelSplitMode === 'unified' ? 'unified' : 'elevation';
  const baseColor = config.voxelBaseColor ?? VOXEL_DEFAULT_BASE_COLOR;

  const bowtie = resolveBowtieParams(config, tileSize, rawBase);
  const baseThickness = bowtie.baseThickness;
  const totalHeight = baseThickness + maxHeight;

  return {
    cols,
    rows,
    tileSize,
    gap,
    seamlessPanels,
    totalHeight,
    density,
    algoMode,
    maxHeight,
    towerGap,
    stepQuant,
    seed,
    splitMode,
    baseColor,
    ...bowtie,
  };
}

function hash2D(i: number, j: number, seed: number): number {
  const s = Math.sin(i * 127.1 + j * 311.7 + seed * 61.3) * 43758.5453123;
  return s - Math.floor(s);
}

function buildVoxelTowersGeometry(
  p: ReturnType<typeof getVoxelParams>,
  yBottom: number,
  tileCol: number = 0,
  tileRow: number = 0
): THREE.BufferGeometry {
  const hs = p.tileSize * 0.5;
  const cellPitch = p.tileSize / p.density;
  const halfTower = Math.max(2.0, (cellPitch - p.towerGap) * 0.5);
  const totalGridX = p.seamlessPanels ? p.cols * p.density : p.density;
  const totalGridZ = p.seamlessPanels ? p.rows * p.density : p.density;
  const primeP = p.seamlessPanels
    ? totalGridX <= 17
      ? 17
      : totalGridX <= 23
      ? 23
      : 31
    : p.density <= 7
    ? 7
    : p.density <= 10
    ? 11
    : 13;
  const geoms: THREE.BufferGeometry[] = [];

  for (let iz = 0; iz < p.density; iz++) {
    const cz = -hs + (iz + 0.5) * cellPitch;
    const gz = p.seamlessPanels ? tileRow * p.density + iz : iz;
    for (let ix = 0; ix < p.density; ix++) {
      const cx = -hs + (ix + 0.5) * cellPitch;
      const gx = p.seamlessPanels ? tileCol * p.density + ix : ix;

      let norm = 0;
      if (p.algoMode === 'qrd') {
        // 2D Quadratic Residue Diffuser sequence (i^2 + j^2) mod p
        const rem = (gx * gx + gz * gz) % primeP;
        norm = rem / Math.max(1, primeP - 1);
      } else if (p.algoMode === 'canyon') {
        const diagDist =
          Math.abs(gx / Math.max(1, totalGridX - 1) - gz / Math.max(1, totalGridZ - 1));
        norm = 0.25 + 0.75 * diagDist;
      } else if (p.algoMode === 'spiral') {
        const dx = (gx - (totalGridX - 1) * 0.5) / Math.max(1, totalGridX);
        const dz = (gz - (totalGridZ - 1) * 0.5) / Math.max(1, totalGridZ);
        const ang = (Math.atan2(dz, dx) + Math.PI) / (Math.PI * 2);
        const rad = Math.hypot(dx, dz) * 1.4;
        norm = (ang + rad * 0.6) % 1.0;
      } else {
        // 'skyline'
        norm = hash2D(gx, gz, p.seed);
      }

      const stepIdx = Math.round(norm * (p.stepQuant - 1));
      const quantNorm = stepIdx / Math.max(1, p.stepQuant - 1);
      const h = 1.6 + quantNorm * (p.maxHeight - 1.6);
      const topY = p.baseThickness + h;

      const boxPoly: Array<[number, number]> = [
        [cx - halfTower, cz - halfTower],
        [cx + halfTower, cz - halfTower],
        [cx + halfTower, cz + halfTower],
        [cx - halfTower, cz + halfTower],
      ];

      geoms.push(
        buildWatertightPolygonColumnGeometry(boxPoly, yBottom, () => topY, 0.28)
      );
    }
  }

  const merged = safeMergeGeometries(geoms);
  geoms.forEach((g) => g.dispose());
  return merged;
}

function buildVoxelTileParts(
  p: ReturnType<typeof getVoxelParams>,
  tileCol: number = 0,
  tileRow: number = 0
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
    const reliefGeom = buildVoxelTowersGeometry(p, p.baseThickness, tileCol, tileRow);
    return { baseGeom, reliefGeom };
  }

  const towersGeom = buildVoxelTowersGeometry(p, p.baseThickness - 0.05, tileCol, tileRow);
  const unifiedGeom = safeMergeGeometries([baseGeom, towersGeom]);
  baseGeom.dispose();
  towersGeom.dispose();
  return { unifiedGeom };
}

export const voxelGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getVoxelParams(config);
    const { positions, totalW, totalD } = computeSquareGridPositions(
      'voxel',
      p.cols,
      p.rows,
      p.tileSize,
      p.gap
    );

    const cellsByKey = new Map<string, CellData>();
    cells.forEach((c) => cellsByKey.set(c.id, c));

    const template = p.seamlessPanels ? null : buildVoxelTileParts(p);
    const meshes: PreviewMeshSpec[] = [];
    const dirByCellId = new Map<string, number>();

    for (let r = 0; r < p.rows; r++) {
      for (let c = 0; c < p.cols; c++) {
        const id = `voxel-${c}-${r}`;
        const cell = cellsByKey.get(id);
        const pos = positions.get(id);
        if (!pos) continue;

        const dir = p.seamlessPanels ? 0 : (cell?.angleDirection ?? 0);
        dirByCellId.set(id, dir);
        const rotY = (-dir * Math.PI) / 2;
        const color = cell?.color || config.activeColor || VOXEL_DEFAULT_COLOR;
        const built = template ?? buildVoxelTileParts(p, c, r);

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
            material: { kind: 'color', color, roughness: 0.34, metalness: 0.14 },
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
            material: { kind: 'color', color, roughness: 0.34, metalness: 0.14 },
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
      'voxel',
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
    const p = getVoxelParams(config);
    const { positions } = computeSquareGridPositions('voxel', p.cols, p.rows, p.tileSize, p.gap);
    const cellsByKey = new Map<string, CellData>();
    cells.forEach((c) => cellsByKey.set(c.id, c));

    const template = p.seamlessPanels ? null : buildVoxelTileParts(p);
    const bundle = buildSquareGridExportBundle({
      prefix: 'voxel',
      fileSlug: `voxel_${p.algoMode}_${p.density}x${p.density}`,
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
            color: cell?.color || config.activeColor || VOXEL_DEFAULT_COLOR,
          };
        }
        const built = buildVoxelTileParts(p, c, r);
        return {
          unified: built.unifiedGeom as THREE.BufferGeometry | undefined,
          base: built.baseGeom as THREE.BufferGeometry | undefined,
          relief: built.reliefGeom as THREE.BufferGeometry | undefined,
          color: cell?.color || config.activeColor || VOXEL_DEFAULT_COLOR,
        };
      },
    });
    template?.baseGeom?.dispose();
    template?.reliefGeom?.dispose();
    template?.unifiedGeom?.dispose();
    return bundle;
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getVoxelParams(config);
    const totalW = Math.round(p.cols * p.tileSize + (p.cols - 1) * p.gap);
    const totalD = Math.round(p.rows * p.tileSize + (p.rows - 1) * p.gap);
    const isSplit = p.splitMode === 'elevation';

    return {
      items: [
        { label: 'Wells', value: `${p.density}×${p.density}`, accent: 'cyan' },
        { label: 'Steps', value: `${p.stepQuant} tiers`, accent: 'emerald' },
        { label: 'AMS', value: isSplit ? '2-Tone' : 'Unified', accent: 'amber' },
      ],
      dimensionsSummary: `${p.cols}×${p.rows} · ${totalW}×${totalD}mm`,
      heightsSummary: `${p.maxHeight.toFixed(1)}mm · ${p.algoMode.toUpperCase()}`,
      presetsSummary: 'Click Tile to Rotate (+90°)',
      heightsSectionTitle: 'QRD Voxel Diffuser Array',
      presetsSectionTitle: 'Diffuser Presets',
      supportsRandomizer: true,
      supportsInteractiveClick: true,
      supportsExplodedView: isSplit || p.hasConnector,
      supportsColorPalette: true,
      customExportLabels: {
        baseTitle: isSplit ? 'Base Slabs Only (STL)' : 'Tiles Only (STL)',
        baseSubtitle: isSplit ? `Lower ${p.baseThickness.toFixed(1)}mm slabs` : 'QRD voxel tiles',
        blocksTitle: isSplit ? 'Micro-Voxel Pillars (STL)' : 'Tiles Only (STL)',
        blocksSubtitle: isSplit ? 'Upper quantized acoustic pillars' : 'Complete QRD array',
        allTitle: 'Complete Assembly (STL)',
        allSubtitle: p.hasConnector ? 'Tiles + printable bowtie keys' : 'Full wall assembly',
      },
    };
  },
};
