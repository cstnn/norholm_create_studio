/**
 * systems/hexagon/index.ts
 * Modular bundle exporting the Single Hexagonal Panel (Flat & Amorfic) system.
 */

import { HexagonSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  HexagonDimensionsSection,
  HexagonModularSection,
  HexagonPresetsSection,
  HexagonReliefSection,
} from './configurator';
import {
  applyHexagonPattern,
  getHexagonDefaults,
  handleHexagonCellClick,
  handleHexagonConfigUpdate,
} from './defaults';
import { hexagonGenerator } from './generator';

export const hexagonSystem: TileSystemModule = {
  id: 'hexagon',
  meta: {
    id: 'hexagon',
    categoryTag: 'SCULPTURAL HEXAGON',
    filterCategory: 'tessellations',
    categoryAccent: 'amber',
    hoverBorderClass: 'hover:border-amber-500/40',
    shortTitle: 'Prismatic Hexagon',
    fullTitle: 'PRISMATIC HEXAGON PANEL (FLAT & AMORFIC)',
    sidebarSubtitle: 'SCULPTURAL HEXAGON · PARAMETRIC CAD',
    badgeLabel: 'Honeycomb · +60° Rotate',
    cardDescription:
      'Configurable 1, 3, 7, or 10-tile honeycomb grid featuring sculptural amorfic creased relief or flat beveled profile. Click any tile to rotate 60°, paint per-tile colors, and connect with 6-sided dovetail slots.',
    tooltip: 'Open Prismatic Hexagonal Panel Studio',
    IconComponent: HexagonSystemIcon,
  },
  generator: hexagonGenerator,
  configurator: {
    getDefaults: getHexagonDefaults,
    onConfigUpdate: handleHexagonConfigUpdate,
    onCellClick: handleHexagonCellClick,
    onApplyAnglePattern: applyHexagonPattern,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Rotation',
    DimensionsSection: HexagonDimensionsSection,
    ModularSection: HexagonModularSection,
    ReliefSection: HexagonReliefSection,
    PresetsSection: HexagonPresetsSection,
  },
};
