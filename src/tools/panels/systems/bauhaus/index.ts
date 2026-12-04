/**
 * systems/bauhaus/index.ts
 * Assembles the Geometric Relief Blocks TileSystemModule.
 */

import { BauhausSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  BauhausDimensionsSection,
  BauhausModularSection,
  BauhausPresetsSection,
  BauhausReliefSection,
} from './configurator';
import {
  applyBauhausPattern,
  getBauhausDefaults,
  handleBauhausCellClick,
  handleBauhausConfigUpdate,
} from './defaults';
import { bauhausGenerator } from './generator';

export const bauhausSystem: TileSystemModule = {
  id: 'bauhaus',
  meta: {
    id: 'bauhaus',
    categoryTag: 'NORMALIZED PRIMITIVE RELIEF',
    filterCategory: 'tessellations',
    categoryAccent: 'amber',
    hoverBorderClass: 'hover:border-amber-500/40',
    shortTitle: 'Geometric Relief Blocks',
    fullTitle: 'GEOMETRIC RELIEF BLOCKS',
    sidebarSubtitle: 'NORMALIZED 0..1 BUILDING BLOCKS',
    badgeLabel: '6 Primitives · +90°',
    cardDescription:
      'Scale-independent architectural relief tiles built from 6 normalized [0..1] geometric primitives (Circle, Semicircle, Quarter-Circle, Triangle, Rectangle & Parallel Bars) with live X/Y/Size/Relief editing, subtle beveled tops, two-tone AMS materials & 4-sided bowtie joinery.',
    tooltip: 'Open Geometric Relief Blocks Tile Generator',
    IconComponent: BauhausSystemIcon,
  },
  generator: bauhausGenerator,
  configurator: {
    getDefaults: getBauhausDefaults,
    onConfigUpdate: handleBauhausConfigUpdate,
    onCellClick: handleBauhausCellClick,
    onApplyAnglePattern: applyBauhausPattern,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Angle',
    DimensionsSection: BauhausDimensionsSection,
    ModularSection: BauhausModularSection,
    ReliefSection: BauhausReliefSection,
    PresetsSection: BauhausPresetsSection,
  },
};
