/**
 * systems/fluted/index.ts
 * Module assembly for the Fluted Wedge Acoustic Rotatable Tile System.
 */

import { FlutedSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  FlutedDimensionsSection,
  FlutedModularSection,
  FlutedPresetsSection,
  FlutedReliefSection,
} from './configurator';
import {
  applyFlutedPattern,
  getFlutedDefaults,
  handleFlutedCellClick,
  handleFlutedConfigUpdate,
} from './defaults';
import { flutedGenerator } from './generator';

export const flutedSystem: TileSystemModule = {
  id: 'fluted',
  meta: {
    id: 'fluted',
    categoryTag: 'Acoustic Fluted Matrix',
    filterCategory: 'fluted',
    categoryAccent: 'amber',
    hoverBorderClass: 'hover:border-amber-500/40',
    shortTitle: 'Fluted Wedge Acoustic',
    fullTitle: 'Fluted Wedge Acoustic Tile',
    sidebarSubtitle: 'Rotatable Acoustic Flutes',
    badgeLabel: 'Single Pattern · 1×1 to 4×4',
    cardDescription:
      'One triangular-ribbed acoustic square tile with optional wedge taper arranged in 1×1 to 4×4 grids. Click any tile to rotate 90° and lock siblings with 4-sided edge dovetails.',
    tooltip: 'Launch Fluted Wedge Acoustic Tile Generator',
    IconComponent: FlutedSystemIcon,
  },
  generator: flutedGenerator,
  configurator: {
    getDefaults: getFlutedDefaults,
    onConfigUpdate: handleFlutedConfigUpdate,
    onCellClick: handleFlutedCellClick,
    onApplyAnglePattern: applyFlutedPattern,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Rotation',
    DimensionsSection: FlutedDimensionsSection,
    ModularSection: FlutedModularSection,
    ReliefSection: FlutedReliefSection,
    PresetsSection: FlutedPresetsSection,
  },
};
