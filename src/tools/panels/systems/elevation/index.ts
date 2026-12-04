/**
 * systems/elevation/index.ts
 * Modular bundle exporting the Multi-Height Elevation tile system.
 */

import { ElevationSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  ElevationDimensionsSection,
  ElevationModularSection,
  ElevationPresetsSection,
  ElevationReliefSection,
} from './configurator';
import {
  applyElevationHeightPreset,
  getElevationDefaults,
  handleElevationCellClick,
} from './defaults';
import { elevationGenerator } from './generator';

export const elevationSystem: TileSystemModule = {
  id: 'elevation',
  meta: {
    id: 'elevation',
    categoryTag: 'MODULAR GRID',
    filterCategory: 'modular',
    categoryAccent: 'slate',
    hoverBorderClass: 'hover:border-cyan-500/40',
    shortTitle: 'Multi-Height Elevation',
    fullTitle: 'SQUARE PLATE & MULTI-HEIGHT CUBES',
    sidebarSubtitle: 'MODULAR GRID · PARAMETRIC CAD',
    badgeLabel: 'elevation',
    cardDescription:
      'Stepped elevation grid with 1 uniform height (default) or multi-tier (2 to 4 heights from 5mm to 70mm). (+) cross socket bosses with 1.4mm lead-in chamfers and corner M3 screw mounting outside connectors.',
    tooltip: 'Open Multi-Height Elevation Studio',
    IconComponent: ElevationSystemIcon,
  },
  generator: elevationGenerator,
  configurator: {
    getDefaults: getElevationDefaults,
    onCellClick: handleElevationCellClick,
    onApplyHeightPreset: applyElevationHeightPreset,
    colorStrategyMode: 'by-height',
    colorStrategyLabel: 'By Height',
    DimensionsSection: ElevationDimensionsSection,
    ModularSection: ElevationModularSection,
    ReliefSection: ElevationReliefSection,
    PresetsSection: ElevationPresetsSection,
  },
};
