/**
 * systems/herringbone/index.ts
 * Accordion Herringbone & Chevron Pleats modular plugin registration.
 */

import { CellData } from '../../types/grid';
import { resizeSquareTileCells } from '../../utils/squareGridSystem';
import { HerringboneSystemIcon } from '../../components/shared/SystemIcons';
import { AnglePatternType, TileSystemModule } from '../types';
import {
  HerringboneDimensionsSection,
  HerringboneModularSection,
  HerringbonePresetsSection,
  HerringboneReliefSection,
} from './configurator';
import { getHerringboneDefaults, HERRINGBONE_DEFAULT_COLOR } from './defaults';
import { herringboneGenerator } from './generator';

export const herringboneSystem: TileSystemModule = {
  id: 'herringbone',
  meta: {
    id: 'herringbone',
    categoryTag: 'ACCORDION CHEVRON PLEATS',
    filterCategory: 'fluted',
    categoryAccent: 'cyan',
    hoverBorderClass: 'hover:border-cyan-500/40',
    shortTitle: 'Herringbone & Chevron Pleats',
    fullTitle: 'ACCORDION HERRINGBONE & CHEVRON PLEATS',
    sidebarSubtitle: 'Folded Parquet Acoustic CAD',
    badgeLabel: 'Miter Fold',
    cardDescription:
      'Crisp folded accordion chevron, herringbone parquet & diamond coffer pleats with adjustable miter sweep angles, peak chamfers & 2-tone AMS filament splits.',
    tooltip: 'Open Herringbone & Chevron Pleats Studio',
    IconComponent: HerringboneSystemIcon,
  },
  generator: herringboneGenerator,
  configurator: {
    getDefaults: getHerringboneDefaults,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Orientation',
    onConfigUpdate: (prevConfig, updates, currentCells, activePalette) => {
      const nextCols = updates.herringboneCols ?? prevConfig.herringboneCols ?? 3;
      const nextRows = updates.herringboneRows ?? prevConfig.herringboneRows ?? 3;
      if (updates.herringboneCols !== undefined || updates.herringboneRows !== undefined) {
        return resizeSquareTileCells(
          'herringbone',
          nextCols,
          nextRows,
          currentCells,
          activePalette[0] ?? HERRINGBONE_DEFAULT_COLOR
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
              : 1
            : pattern === 'chevron'
            ? cell.row % 2 === 0
              ? 0
              : 2
            : pattern === 'rotate-cw'
            ? ((cell.angleDirection ?? 0) + 1) % 4
            : 0;
        return { ...cell, angleDirection: dir };
      }),
    DimensionsSection: HerringboneDimensionsSection,
    ModularSection: HerringboneModularSection,
    ReliefSection: HerringboneReliefSection,
    PresetsSection: HerringbonePresetsSection,
  },
};
