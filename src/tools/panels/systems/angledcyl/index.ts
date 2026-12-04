/**
 * systems/angledcyl/index.ts
 * Assembles the Angled Cylinder Array TileSystemModule.
 */

import { AngledCylinderSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  AngledCylDimensionsSection,
  AngledCylModularSection,
  AngledCylPresetsSection,
  AngledCylReliefSection,
} from './configurator';
import {
  applyAngledCylPattern,
  getAngledCylDefaults,
  handleAngledCylCellClick,
  handleAngledCylConfigUpdate,
} from './defaults';
import { angledCylGenerator } from './generator';

export const angledCylinderSystem: TileSystemModule = {
  id: 'angledcyl',
  meta: {
    id: 'angledcyl',
    categoryTag: 'PARAMETRIC ARCHITECTURAL RELIEF',
    filterCategory: 'modular',
    categoryAccent: 'cyan',
    hoverBorderClass: 'hover:border-cyan-500/40',
    shortTitle: 'Angled Cylinder Array',
    fullTitle: 'ANGLED CYLINDER ARRAY',
    sidebarSubtitle: 'ALIGNED LATTICE · SLANT CUT',
    badgeLabel: 'Angled Cyl · +90°',
    cardDescription:
      'Strictly aligned, equal-spaced orthogonal rows and columns of cylindrical columns sliced cleanly at an adjustable cut angle (0°–55°), height, diameter, bevel, and rotation—with +90° repeatable sibling motifs, Global Field mode, 4-sided bowtie keys & AMS base splits.',
    tooltip: 'Open Angled Cylinder Array Generator',
    IconComponent: AngledCylinderSystemIcon,
  },
  generator: angledCylGenerator,
  configurator: {
    getDefaults: getAngledCylDefaults,
    onConfigUpdate: handleAngledCylConfigUpdate,
    onCellClick: handleAngledCylCellClick,
    onApplyAnglePattern: applyAngledCylPattern,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Angle',
    DimensionsSection: AngledCylDimensionsSection,
    ModularSection: AngledCylModularSection,
    ReliefSection: AngledCylReliefSection,
    PresetsSection: AngledCylPresetsSection,
  },
};
