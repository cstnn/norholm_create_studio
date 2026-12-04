/**
 * systems/scallop/index.ts
 */

import { CellData } from '../../types/grid';
import { resizeSquareTileCells } from '../../utils/squareGridSystem';
import { ScallopSystemIcon } from '../../components/shared/SystemIcons';
import { AnglePatternType, TileSystemModule } from '../types';
import {
  ScallopDimensionsSection,
  ScallopModularSection,
  ScallopPresetsSection,
  ScallopReliefSection,
} from './configurator';
import { getScallopDefaults, SCALLOP_DEFAULT_COLOR } from './defaults';
import { scallopGenerator } from './generator';

export const scallopSystem: TileSystemModule = {
  id: 'scallop',
  meta: {
    id: 'scallop',
    categoryTag: 'ARCHITECTURAL FLUTED RELIEF',
    filterCategory: 'fluted',
    categoryAccent: 'cyan',
    hoverBorderClass: 'hover:border-cyan-500/40',
    shortTitle: 'Concave Scallop Fluting',
    fullTitle: 'CONCAVE SCALLOP & BEAD FLUTING',
    sidebarSubtitle: 'Classical Scallop CAD',
    badgeLabel: 'Concave Cove',
    cardDescription:
      'Inverse half-round carved concave flutes with crisp raised bead lands, optional arched pill ends, directional chevrons & 2-tone AMS base splits.',
    tooltip: 'Open Concave Scallop & Bead Fluting Studio',
    IconComponent: ScallopSystemIcon,
  },
  generator: scallopGenerator,
  configurator: {
    getDefaults: getScallopDefaults,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Orientation',
    onConfigUpdate: (prevConfig, updates, currentCells, activePalette) => {
      const cols = updates.scallopCols ?? prevConfig.scallopCols ?? 3;
      const rows = updates.scallopRows ?? prevConfig.scallopRows ?? 3;
      if (updates.scallopCols !== undefined || updates.scallopRows !== undefined) {
        return resizeSquareTileCells(
          'scallop',
          cols,
          rows,
          currentCells,
          activePalette[0] ?? SCALLOP_DEFAULT_COLOR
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
          pattern === 'checker' ? ((c.col + c.row) % 2) : pattern === 'rotate-cw' ? ((c.angleDirection ?? 0) + 1) % 4 : 0,
      })),
    DimensionsSection: ScallopDimensionsSection,
    ModularSection: ScallopModularSection,
    ReliefSection: ScallopReliefSection,
    PresetsSection: ScallopPresetsSection,
  },
};
