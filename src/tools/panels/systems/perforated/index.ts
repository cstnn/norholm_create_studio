/**
 * systems/perforated/index.ts
 * Assembles the Perforated Gradient TileSystemModule.
 */

import { PerforatedSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  PerforatedDimensionsSection,
  PerforatedModularSection,
  PerforatedPresetsSection,
  PerforatedReliefSection,
} from './configurator';
import {
  applyPerforatedPattern,
  getPerforatedDefaults,
  handlePerforatedCellClick,
  handlePerforatedConfigUpdate,
} from './defaults';
import { perforatedGenerator } from './generator';

export const perforatedSystem: TileSystemModule = {
  id: 'perforated',
  meta: {
    id: 'perforated',
    categoryTag: 'PARAMETRIC APERTURE GRADIENT',
    filterCategory: 'modular',
    categoryAccent: 'cyan',
    hoverBorderClass: 'hover:border-cyan-500/40',
    shortTitle: 'Perforated Gradient',
    fullTitle: 'PERFORATED GRADIENT',
    sidebarSubtitle: 'ROTATABLE SIBLINGS & GLOBAL SWEEP',
    badgeLabel: 'Perforated · +90°',
    cardDescription:
      'Architectural aperture matrix with Circle, Square, and Triangle openings driven by Linear, Radial, or Corner gradients—supporting Blind Recesses, full Through-Holes, Variable-Depth sculpting, automatic FDM web wall clamping, +90° rotatable sibling patterns & AMS contrast backing splits.',
    tooltip: 'Open Perforated Gradient Tile Generator',
    IconComponent: PerforatedSystemIcon,
  },
  generator: perforatedGenerator,
  configurator: {
    getDefaults: getPerforatedDefaults,
    onConfigUpdate: handlePerforatedConfigUpdate,
    onCellClick: handlePerforatedCellClick,
    onApplyAnglePattern: applyPerforatedPattern,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Angle',
    DimensionsSection: PerforatedDimensionsSection,
    ModularSection: PerforatedModularSection,
    ReliefSection: PerforatedReliefSection,
    PresetsSection: PerforatedPresetsSection,
  },
};
