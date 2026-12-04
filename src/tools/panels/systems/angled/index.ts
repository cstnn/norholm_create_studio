/**
 * systems/angled/index.ts
 * Modular bundle exporting the Angled-Cut Tiles system.
 */

import { AngledSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  AngledDimensionsSection,
  AngledModularSection,
  AngledPresetsSection,
  AngledReliefSection,
} from './configurator';
import {
  applyAngledPattern,
  getAngledDefaults,
  handleAngledCellClick,
} from './defaults';
import { angledGenerator } from './generator';

export const angledSystem: TileSystemModule = {
  id: 'angled',
  meta: {
    id: 'angled',
    categoryTag: 'ANGLED FACETS',
    filterCategory: 'modular',
    categoryAccent: 'cyan',
    hoverBorderClass: 'hover:border-cyan-500/40',
    shortTitle: 'Angled-Cut Tiles',
    fullTitle: 'SQUARE PLATE & ANGLED-CUT TILES',
    sidebarSubtitle: 'ANGLED FACETS · PARAMETRIC CAD',
    badgeLabel: 'Angled',
    cardDescription:
      'Identical footprint blocks with top faces sliced on a customizable angle (0° to 55°). Includes 4-way 90° orientation presets, diamond facets, chevron ridges, and per-direction color mapping.',
    tooltip: 'Open Angled Cut Studio',
    IconComponent: AngledSystemIcon,
  },
  generator: angledGenerator,
  configurator: {
    getDefaults: getAngledDefaults,
    onCellClick: handleAngledCellClick,
    onApplyAnglePattern: applyAngledPattern,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Angle',
    DimensionsSection: AngledDimensionsSection,
    ModularSection: AngledModularSection,
    ReliefSection: AngledReliefSection,
    PresetsSection: AngledPresetsSection,
  },
};
