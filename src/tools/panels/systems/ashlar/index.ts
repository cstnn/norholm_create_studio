/**
 * systems/ashlar/index.ts
 */

import { resizeSquareTileCells } from '../../utils/squareGridSystem';
import { AshlarSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  AshlarDimensionsSection,
  AshlarModularSection,
  AshlarPresetsSection,
  AshlarReliefSection,
} from './configurator';
import { ASHLAR_DEFAULT_COLOR, getAshlarDefaults } from './defaults';
import { ashlarGenerator } from './generator';

export const ashlarSystem: TileSystemModule = {
  id: 'ashlar',
  meta: {
    id: 'ashlar',
    categoryTag: 'ARCHITECTURAL STONE MASONRY',
    filterCategory: 'modular',
    categoryAccent: 'amber',
    hoverBorderClass: 'hover:border-amber-500/40',
    shortTitle: 'Split-Face Tilted Ashlar',
    fullTitle: 'SPLIT-FACE MASONRY & TILTED ASHLAR',
    sidebarSubtitle: 'Running-Bond Masonry CAD',
    badgeLabel: 'Stone Bond',
    cardDescription:
      'Continuous world-aligned running-bond stone courses with micro-tilted beveled facets, crisp mortar grout channels & 2-tone Mortar+Stone AMS printing.',
    tooltip: 'Open Split-Face Masonry / Tilted Ashlar Studio',
    IconComponent: AshlarSystemIcon,
  },
  generator: ashlarGenerator,
  configurator: {
    getDefaults: getAshlarDefaults,
    colorStrategyMode: 'by-height',
    colorStrategyLabel: 'Uniform Stone',
    onConfigUpdate: (prevConfig, updates, currentCells, activePalette) => {
      const cols = updates.ashlarCols ?? prevConfig.ashlarCols ?? 3;
      const rows = updates.ashlarRows ?? prevConfig.ashlarRows ?? 3;
      if (updates.ashlarCols !== undefined || updates.ashlarRows !== undefined) {
        return resizeSquareTileCells(
          'ashlar',
          cols,
          rows,
          currentCells,
          activePalette[0] ?? ASHLAR_DEFAULT_COLOR
        );
      }
      return null;
    },
    DimensionsSection: AshlarDimensionsSection,
    ModularSection: AshlarModularSection,
    ReliefSection: AshlarReliefSection,
    PresetsSection: AshlarPresetsSection,
  },
};
