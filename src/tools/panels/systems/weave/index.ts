/**
 * systems/weave/index.ts
 * Interlocking Over-Under Basketweave modular plugin registration.
 */

import { CellData, GridConfig, WeaveSiblingPattern } from '../../types/grid';
import { resizeSquareTileCells } from '../../utils/squareGridSystem';
import { WeaveSystemIcon } from '../../components/shared/SystemIcons';
import { AnglePatternType, TileSystemModule } from '../types';
import {
  WeaveDimensionsSection,
  WeaveModularSection,
  WeavePresetsSection,
  WeaveReliefSection,
} from './configurator';
import { getWeaveDefaults, WEAVE_DEFAULT_COLOR } from './defaults';
import { weaveGenerator } from './generator';

export const weaveSystem: TileSystemModule = {
  id: 'weave',
  meta: {
    id: 'weave',
    categoryTag: 'OVER-UNDER BASKETWEAVE',
    filterCategory: 'tessellations',
    categoryAccent: 'amber',
    hoverBorderClass: 'hover:border-amber-500/40',
    shortTitle: 'Over-Under Basketweave',
    fullTitle: 'INTERLOCKING OVER-UNDER BASKETWEAVE',
    sidebarSubtitle: 'Overhang-Safe Woven CAD',
    badgeLabel: '≤45° Safe',
    cardDescription:
      'Woven architectural straps with smooth cosine over-under crossings, Crowned/Beveled profiles, Rotatable & Global continuity, strict ≤45° overhangs & 2-tone AMS.',
    tooltip: 'Open Over-Under Basketweave Studio',
    IconComponent: WeaveSystemIcon,
  },
  generator: weaveGenerator,
  configurator: {
    getDefaults: getWeaveDefaults,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Orientation',
    onConfigUpdate: (prevConfig, updates, currentCells, activePalette) => {
      const nextCols = updates.weaveCols ?? prevConfig.weaveCols ?? 3;
      const nextRows = updates.weaveRows ?? prevConfig.weaveRows ?? 3;
      if (updates.weaveCols !== undefined || updates.weaveRows !== undefined) {
        return resizeSquareTileCells(
          'weave',
          nextCols,
          nextRows,
          currentCells,
          activePalette[0] ?? WEAVE_DEFAULT_COLOR
        );
      }
      return null;
    },
    onCellClick: (cell: CellData, config: GridConfig): CellData => {
      if (config.weaveContinuityMode === 'global') return cell;
      if (config.toolMode === 'pattern') {
        return {
          ...cell,
          weavePattern: (config.weaveActivePattern ?? 'basket') as WeaveSiblingPattern,
        };
      }
      return {
        ...cell,
        angleDirection: ((cell.angleDirection ?? 0) + 1) % 4,
      };
    },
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
    DimensionsSection: WeaveDimensionsSection,
    ModularSection: WeaveModularSection,
    ReliefSection: WeaveReliefSection,
    PresetsSection: WeavePresetsSection,
  },
};
