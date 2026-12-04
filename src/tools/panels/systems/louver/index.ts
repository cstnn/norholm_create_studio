/**
 * systems/louver/index.ts
 */

import { CellData } from '../../types/grid';
import { resizeSquareTileCells } from '../../utils/squareGridSystem';
import { LouverSystemIcon } from '../../components/shared/SystemIcons';
import { AnglePatternType, TileSystemModule } from '../types';
import {
  LouverDimensionsSection,
  LouverModularSection,
  LouverPresetsSection,
  LouverReliefSection,
} from './configurator';
import { getLouverDefaults, LOUVER_DEFAULT_COLOR } from './defaults';
import { louverGenerator } from './generator';

export const louverSystem: TileSystemModule = {
  id: 'louver',
  meta: {
    id: 'louver',
    categoryTag: 'KINETIC BLADE ARCHITECTURE',
    filterCategory: 'fluted',
    categoryAccent: 'cyan',
    hoverBorderClass: 'hover:border-cyan-500/40',
    shortTitle: 'Kinetic Twisted Louvers',
    fullTitle: 'KINETIC TWISTED LOUVER BLADES',
    sidebarSubtitle: 'Kinetic Louver CAD',
    badgeLabel: '≤45° Safe',
    cardDescription:
      'Parallel lofted architectural louver fins twisting along wave, dome & linear envelopes—overhangs strictly clamped ≤ 45° for support-free FDM & 2-tone AMS.',
    tooltip: 'Open Kinetic Twisted Louver Blades Studio',
    IconComponent: LouverSystemIcon,
  },
  generator: louverGenerator,
  configurator: {
    getDefaults: getLouverDefaults,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Orientation',
    onConfigUpdate: (prevConfig, updates, currentCells, activePalette) => {
      const cols = updates.louverCols ?? prevConfig.louverCols ?? 3;
      const rows = updates.louverRows ?? prevConfig.louverRows ?? 3;
      if (updates.louverCols !== undefined || updates.louverRows !== undefined) {
        return resizeSquareTileCells(
          'louver',
          cols,
          rows,
          currentCells,
          activePalette[0] ?? LOUVER_DEFAULT_COLOR
        );
      }
      return null;
    },
    onCellClick: (cell: CellData): CellData => ({
      ...cell,
      angleDirection: ((cell.angleDirection ?? 0) + 1) % 4,
    }),
    onApplyAnglePattern: (pattern: AnglePatternType, cells: CellData[]): CellData[] =>
      cells.map((c) => ({
        ...c,
        angleDirection:
          pattern === 'checker' ? (c.col + c.row) % 2 : pattern === 'rotate-cw' ? ((c.angleDirection ?? 0) + 1) % 4 : 0,
      })),
    DimensionsSection: LouverDimensionsSection,
    ModularSection: LouverModularSection,
    ReliefSection: LouverReliefSection,
    PresetsSection: LouverPresetsSection,
  },
};
