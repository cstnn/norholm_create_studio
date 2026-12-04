/**
 * systems/lattice/index.ts
 * Modular plugin bundle exporting the Truchet Fin Lattice Modular Wall Tile System.
 */

import { LatticeSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  LatticeDimensionsSection,
  LatticeModularSection,
  LatticePresetsSection,
  LatticeReliefSection,
} from './configurator';
import {
  applyLatticePattern,
  getLatticeDefaults,
  handleLatticeCellClick,
  handleLatticeConfigUpdate,
} from './defaults';
import { latticeGenerator } from './generator';

export const latticeSystem: TileSystemModule = {
  id: 'lattice',
  meta: {
    id: 'lattice',
    categoryTag: 'ARCHITECTURAL LATTICE',
    filterCategory: 'tessellations',
    categoryAccent: 'cyan',
    hoverBorderClass: 'hover:border-cyan-500/40',
    shortTitle: 'Truchet Fin Lattice',
    fullTitle: 'TRUCHET FIN LATTICE SYSTEM (MODULAR WALL GRILLE)',
    sidebarSubtitle: 'ARCHITECTURAL LATTICE · 4 MOTIFS',
    badgeLabel: '4 Motifs · +90° · 4-Way & 2-Way Clips',
    cardDescription:
      'Seamless modular wall grille uniting 4 rotatable fin motifs (Diagonal, Chevron, Quarter-Arc, Straight) in hollow Open-Frame or Solid Plate builds, joined by 4-Way interior (+) crosses and flush 2-Way perimeter (T) clips.',
    tooltip: 'Open Truchet Fin Lattice Studio',
    IconComponent: LatticeSystemIcon,
  },
  generator: latticeGenerator,
  configurator: {
    getDefaults: getLatticeDefaults,
    onConfigUpdate: handleLatticeConfigUpdate,
    onCellClick: handleLatticeCellClick,
    onApplyAnglePattern: applyLatticePattern,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Rotation',
    DimensionsSection: LatticeDimensionsSection,
    ModularSection: LatticeModularSection,
    ReliefSection: LatticeReliefSection,
    PresetsSection: LatticePresetsSection,
  },
};
