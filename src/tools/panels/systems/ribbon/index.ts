/**
 * systems/ribbon/index.ts
 * Assembles the Fluted Ribbon Tracks TileSystemModule.
 */

import { RibbonSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  RibbonDimensionsSection,
  RibbonModularSection,
  RibbonPresetsSection,
  RibbonReliefSection,
} from './configurator';
import {
  applyRibbonPattern,
  getRibbonDefaults,
  handleRibbonCellClick,
  handleRibbonConfigUpdate,
} from './defaults';
import { ribbonGenerator } from './generator';

export const ribbonSystem: TileSystemModule = {
  id: 'ribbon',
  meta: {
    id: 'ribbon',
    categoryTag: 'FLUTED RELIEF TRACKS',
    filterCategory: 'fluted',
    categoryAccent: 'emerald',
    hoverBorderClass: 'hover:border-emerald-500/40',
    shortTitle: 'Fluted Ribbon Tracks',
    fullTitle: 'FLUTED RIBBON TRACKS',
    sidebarSubtitle: 'ARCHITECTURAL FLUTED TRACKS',
    badgeLabel: '4 Motifs · +90°',
    cardDescription:
      'Raised fine-fluted architectural ribbon tracks stepped above a smooth recessed stone base. Features 4 seam-aligned motifs (Curved Ribbon, Corner Fan, Split Flute & Straight), customizable groove count/amplitude, +90° rotation & 4-sided bowtie joinery.',
    tooltip: 'Open Fluted Ribbon Tracks Tile Generator',
    IconComponent: RibbonSystemIcon,
  },
  generator: ribbonGenerator,
  configurator: {
    getDefaults: getRibbonDefaults,
    onConfigUpdate: handleRibbonConfigUpdate,
    onCellClick: handleRibbonCellClick,
    onApplyAnglePattern: applyRibbonPattern,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Angle',
    DimensionsSection: RibbonDimensionsSection,
    ModularSection: RibbonModularSection,
    ReliefSection: RibbonReliefSection,
    PresetsSection: RibbonPresetsSection,
  },
};
