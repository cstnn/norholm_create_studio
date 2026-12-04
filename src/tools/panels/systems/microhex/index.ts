/**
 * systems/microhex/index.ts
 */

import { CellData } from '../../types/grid';
import { resizeSquareTileCells } from '../../utils/squareGridSystem';
import { MicroHexSystemIcon } from '../../components/shared/SystemIcons';
import { AnglePatternType, TileSystemModule } from '../types';
import {
  MicroHexDimensionsSection,
  MicroHexModularSection,
  MicroHexPresetsSection,
  MicroHexReliefSection,
} from './configurator';
import { getMicroHexDefaults, MICROHEX_DEFAULT_COLOR } from './defaults';
import { microhexGenerator } from './generator';

export const microhexSystem: TileSystemModule = {
  id: 'microhex',
  meta: {
    id: 'microhex',
    categoryTag: 'MINERAL HONEYCOMB RELIEF',
    filterCategory: 'terrains',
    categoryAccent: 'emerald',
    hoverBorderClass: 'hover:border-emerald-500/40',
    shortTitle: 'Basalt Micro-Hex Array',
    fullTitle: 'BASALT / MICRO-HEX COLUMN ARRAY',
    sidebarSubtitle: 'Basalt Column CAD',
    badgeLabel: 'Clipped Hex',
    cardDescription:
      'Dense staggered micro-hexagonal basalt columns precision-clipped to square connectable tiles with Flat Stepped, Angled Cut & Hollowed Cup tops and 2-tone AMS bases.',
    tooltip: 'Open Basalt / Micro-Hex Column Array Studio',
    IconComponent: MicroHexSystemIcon,
  },
  generator: microhexGenerator,
  configurator: {
    getDefaults: getMicroHexDefaults,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Orientation',
    onConfigUpdate: (prevConfig, updates, currentCells, activePalette) => {
      const cols = updates.microhexCols ?? prevConfig.microhexCols ?? 3;
      const rows = updates.microhexRows ?? prevConfig.microhexRows ?? 3;
      if (updates.microhexCols !== undefined || updates.microhexRows !== undefined) {
        return resizeSquareTileCells(
          'microhex',
          cols,
          rows,
          currentCells,
          activePalette[0] ?? MICROHEX_DEFAULT_COLOR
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
    DimensionsSection: MicroHexDimensionsSection,
    ModularSection: MicroHexModularSection,
    ReliefSection: MicroHexReliefSection,
    PresetsSection: MicroHexPresetsSection,
  },
};
