/**
 * systems/hexslat/index.ts
 * Module assembly for the 2-Half Mirrored Hexagonal Slatted Acoustic Tile System.
 */

import { HexSlattedSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  HexSlatDimensionsSection,
  HexSlatModularSection,
  HexSlatPresetsSection,
  HexSlatReliefSection,
} from './configurator';
import {
  applyHexSlatPattern,
  getHexSlatDefaults,
  handleHexSlatCellClick,
  handleHexSlatConfigUpdate,
} from './defaults';
import { hexSlatGenerator } from './generator';

export const hexSlatSystem: TileSystemModule = {
  id: 'hexslat',
  meta: {
    id: 'hexslat',
    categoryTag: 'Honeycomb Slat Matrix',
    filterCategory: 'fluted',
    categoryAccent: 'amber',
    hoverBorderClass: 'hover:border-amber-500/40',
    shortTitle: 'Hexagonal Slatted',
    fullTitle: 'Hexagonal Slatted Acoustic Tile',
    sidebarSubtitle: '2-Half Mirrored Slats',
    badgeLabel: 'Honeycomb · +60° Rotate',
    cardDescription:
      'One regular hexagon formed by two mirrored slatted halves with diagonal mitre seams. Arrange in 1, 3, 7, or 10-tile honeycomb clusters, rotate in 60° steps, and interlock via 6-sided edge dovetails.',
    tooltip: 'Launch Hexagonal Slatted Acoustic Tile Generator',
    IconComponent: HexSlattedSystemIcon,
  },
  generator: hexSlatGenerator,
  configurator: {
    getDefaults: getHexSlatDefaults,
    onConfigUpdate: handleHexSlatConfigUpdate,
    onCellClick: handleHexSlatCellClick,
    onApplyAnglePattern: applyHexSlatPattern,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Rotation',
    DimensionsSection: HexSlatDimensionsSection,
    ModularSection: HexSlatModularSection,
    ReliefSection: HexSlatReliefSection,
    PresetsSection: HexSlatPresetsSection,
  },
};
