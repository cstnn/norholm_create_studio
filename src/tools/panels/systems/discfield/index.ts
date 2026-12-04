/**
 * systems/discfield/index.ts
 * Assembles the Parametric Disc Field TileSystemModule.
 */

import { DiscFieldSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  DiscFieldDimensionsSection,
  DiscFieldModularSection,
  DiscFieldPresetsSection,
  DiscFieldReliefSection,
} from './configurator';
import {
  applyDiscFieldPattern,
  getDiscFieldDefaults,
  handleDiscFieldCellClick,
  handleDiscFieldConfigUpdate,
} from './defaults';
import { discFieldGenerator } from './generator';

export const discFieldSystem: TileSystemModule = {
  id: 'discfield',
  meta: {
    id: 'discfield',
    categoryTag: 'PARAMETRIC ARCHITECTURAL RELIEF',
    filterCategory: 'modular',
    categoryAccent: 'amber',
    hoverBorderClass: 'hover:border-amber-500/40',
    shortTitle: 'Parametric Disc Field',
    fullTitle: 'PARAMETRIC DISC FIELD',
    sidebarSubtitle: 'ROTATABLE SIBLINGS & GLOBAL FIELD',
    badgeLabel: 'Disc Field · +90°',
    cardDescription:
      'Composed cylindrical disc relief across Orthogonal, Staggered, Brick & Loose grids—featuring Flat, Chamfered & Domed profiles with Edge Fillets, ±X/Y controlled jitter, density pockets, +90° rotatable sibling motifs, optional border margins & AMS multi-tone splits.',
    tooltip: 'Open Parametric Disc Field Generator',
    IconComponent: DiscFieldSystemIcon,
  },
  generator: discFieldGenerator,
  configurator: {
    getDefaults: getDiscFieldDefaults,
    onConfigUpdate: handleDiscFieldConfigUpdate,
    onCellClick: handleDiscFieldCellClick,
    onApplyAnglePattern: applyDiscFieldPattern,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Angle',
    DimensionsSection: DiscFieldDimensionsSection,
    ModularSection: DiscFieldModularSection,
    ReliefSection: DiscFieldReliefSection,
    PresetsSection: DiscFieldPresetsSection,
  },
};
