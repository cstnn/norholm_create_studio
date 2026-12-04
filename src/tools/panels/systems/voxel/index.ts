/**
 * systems/voxel/index.ts
 * Stepped Micro-Voxel Canyon (QRD Diffuser) modular plugin registration.
 */

import { CellData } from '../../types/grid';
import { resizeSquareTileCells } from '../../utils/squareGridSystem';
import { VoxelSystemIcon } from '../../components/shared/SystemIcons';
import { AnglePatternType, TileSystemModule } from '../types';
import {
  VoxelDimensionsSection,
  VoxelModularSection,
  VoxelPresetsSection,
  VoxelReliefSection,
} from './configurator';
import { getVoxelDefaults, VOXEL_DEFAULT_COLOR } from './defaults';
import { voxelGenerator } from './generator';

export const voxelSystem: TileSystemModule = {
  id: 'voxel',
  meta: {
    id: 'voxel',
    categoryTag: 'MICRO-VOXEL QRD DIFFUSER',
    filterCategory: 'modular',
    categoryAccent: 'amber',
    hoverBorderClass: 'hover:border-amber-500/40',
    shortTitle: 'Micro-Voxel QRD Diffuser',
    fullTitle: 'STEPPED MICRO-VOXEL CANYON (QRD)',
    sidebarSubtitle: 'Quadratic Residue Diffuser CAD',
    badgeLabel: 'Acoustic QRD',
    cardDescription:
      'High-density 6×6 to 12×12 stepped acoustic micro-pillars powered by Quadratic Residue Diffuser math, Skyline, Canyon & Spiral topologies with 2-tone AMS.',
    tooltip: 'Open Micro-Voxel QRD Diffuser Studio',
    IconComponent: VoxelSystemIcon,
  },
  generator: voxelGenerator,
  configurator: {
    getDefaults: getVoxelDefaults,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Orientation',
    onConfigUpdate: (prevConfig, updates, currentCells, activePalette) => {
      const nextCols = updates.voxelCols ?? prevConfig.voxelCols ?? 3;
      const nextRows = updates.voxelRows ?? prevConfig.voxelRows ?? 3;
      if (updates.voxelCols !== undefined || updates.voxelRows !== undefined) {
        return resizeSquareTileCells(
          'voxel',
          nextCols,
          nextRows,
          currentCells,
          activePalette[0] ?? VOXEL_DEFAULT_COLOR
        );
      }
      return null;
    },
    onCellClick: (cell: CellData): CellData => ({
      ...cell,
      angleDirection: ((cell.angleDirection ?? 0) + 1) % 4,
    }),
    onApplyAnglePattern: (pattern: AnglePatternType, cells: CellData[]): CellData[] =>
      cells.map((cell) => {
        const dir =
          pattern === 'checker'
            ? (cell.col + cell.row) % 2 === 0
              ? 0
              : 2
            : pattern === 'spiral'
            ? ((cell.col % 2) + (cell.row % 2) * 2) % 4
            : pattern === 'rotate-cw'
            ? ((cell.angleDirection ?? 0) + 1) % 4
            : 0;
        return { ...cell, angleDirection: dir };
      }),
    DimensionsSection: VoxelDimensionsSection,
    ModularSection: VoxelModularSection,
    ReliefSection: VoxelReliefSection,
    PresetsSection: VoxelPresetsSection,
  },
};
