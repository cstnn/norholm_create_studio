/**
 * systems/hilbert/index.ts
 * Hilbert Curve Relief modular plugin registration.
 */

import { CellData, GridConfig, HilbertSiblingPattern } from '../../types/grid';
import { resizeSquareTileCells } from '../../utils/squareGridSystem';
import { HilbertSystemIcon } from '../../components/shared/SystemIcons';
import { AnglePatternType, TileSystemModule } from '../types';
import {
  HilbertDimensionsSection,
  HilbertModularSection,
  HilbertPresetsSection,
  HilbertReliefSection,
} from './configurator';
import { getHilbertDefaults, HILBERT_DEFAULT_COLOR } from './defaults';
import { hilbertGenerator } from './generator';

export const hilbertSystem: TileSystemModule = {
  id: 'hilbert',
  meta: {
    id: 'hilbert',
    categoryTag: 'SPACE-FILLING LABYRINTH',
    filterCategory: 'tessellations',
    categoryAccent: 'cyan',
    hoverBorderClass: 'hover:border-cyan-500/40',
    shortTitle: 'Hilbert Curve Relief',
    fullTitle: 'HILBERT CURVE RELIEF',
    sidebarSubtitle: 'Hilbert Space-Filling CAD',
    badgeLabel: 'Order 2–4',
    cardDescription:
      'Continuous order 2–4 space-filling Hilbert curves sculpted as raised ridges or carved grooves with Rounded, Beveled & Flat profiles, Global/Rotatable modes & 2-tone AMS splits.',
    tooltip: 'Open Hilbert Curve Relief Studio',
    IconComponent: HilbertSystemIcon,
  },
  generator: hilbertGenerator,
  configurator: {
    getDefaults: getHilbertDefaults,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Orientation',
    onConfigUpdate: (prevConfig, updates, currentCells, activePalette) => {
      const nextCols = updates.hilbertCols ?? prevConfig.hilbertCols ?? 3;
      const nextRows = updates.hilbertRows ?? prevConfig.hilbertRows ?? 3;
      if (
        updates.hilbertCols !== undefined ||
        updates.hilbertRows !== undefined
      ) {
        return resizeSquareTileCells(
          'hilbert',
          nextCols,
          nextRows,
          currentCells,
          activePalette[0] ?? HILBERT_DEFAULT_COLOR
        );
      }
      return null;
    },
    onCellClick: (cell: CellData, config: GridConfig): CellData => {
      if (config.hilbertContinuityMode !== 'rotatable') return cell;
      if (config.toolMode === 'pattern') {
        return {
          ...cell,
          hilbertPattern: (config.hilbertActivePattern ?? 'hilbert') as HilbertSiblingPattern,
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
              : 2
            : pattern === 'chevron'
            ? cell.row % 2 === 0
              ? 0
              : 1
            : pattern === 'spiral'
            ? ((cell.col % 2) + (cell.row % 2) * 2) % 4
            : pattern === 'rotate-cw'
            ? ((cell.angleDirection ?? 0) + 1) % 4
            : 0;
        return { ...cell, angleDirection: dir };
      }),
    DimensionsSection: HilbertDimensionsSection,
    ModularSection: HilbertModularSection,
    ReliefSection: HilbertReliefSection,
    PresetsSection: HilbertPresetsSection,
  },
};
