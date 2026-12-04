/**
 * systems/origami/index.ts
 * Module assembly for the Rotatable Single-Pattern Origami Tessellation System.
 */

import { OrigamiSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  OrigamiDimensionsSection,
  OrigamiModularSection,
  OrigamiPresetsSection,
  OrigamiReliefSection,
} from './configurator';
import {
  applyOrigamiPattern,
  getOrigamiDefaults,
  handleOrigamiCellClick,
  handleOrigamiConfigUpdate,
} from './defaults';
import { origamiGenerator } from './generator';

export const origamiSystem: TileSystemModule = {
  id: 'origami',
  meta: {
    id: 'origami',
    categoryTag: 'Rotatable Origami Matrix',
    filterCategory: 'tessellations',
    categoryAccent: 'cyan',
    hoverBorderClass: 'hover:border-cyan-500/40',
    shortTitle: 'Origami Tessellation',
    fullTitle: 'Origami Tessellation Square',
    sidebarSubtitle: 'Rotatable Fold Relief',
    badgeLabel: 'Single Pattern · 1×1 to 4×4',
    cardDescription:
      'One symmetric-edge folded origami tile arranged in 1×1 to 4×4 grids. Click any tile to rotate 90° cleanly with 4-sided edge dovetail interlock keys.',
    tooltip: 'Launch Origami Tessellation Tile Generator',
    IconComponent: OrigamiSystemIcon,
  },
  generator: origamiGenerator,
  configurator: {
    getDefaults: getOrigamiDefaults,
    onConfigUpdate: handleOrigamiConfigUpdate,
    onCellClick: handleOrigamiCellClick,
    onApplyAnglePattern: applyOrigamiPattern,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Rotation',
    DimensionsSection: OrigamiDimensionsSection,
    ModularSection: OrigamiModularSection,
    ReliefSection: OrigamiReliefSection,
    PresetsSection: OrigamiPresetsSection,
  },
};
