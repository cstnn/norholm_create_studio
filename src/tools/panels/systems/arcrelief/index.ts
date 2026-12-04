/**
 * systems/arcrelief/index.ts
 * Assembles the Concentric Arc Relief TileSystemModule.
 */

import { ArcReliefSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  ArcReliefDimensionsSection,
  ArcReliefModularSection,
  ArcReliefPresetsSection,
  ArcReliefReliefSection,
} from './configurator';
import {
  applyArcReliefPattern,
  getArcReliefDefaults,
  handleArcReliefCellClick,
  handleArcReliefConfigUpdate,
} from './defaults';
import { arcReliefGenerator } from './generator';

export const arcReliefSystem: TileSystemModule = {
  id: 'arcrelief',
  meta: {
    id: 'arcrelief',
    categoryTag: 'SOLID ARCHITECTURAL RELIEF',
    filterCategory: 'fluted',
    categoryAccent: 'amber',
    hoverBorderClass: 'hover:border-amber-500/40',
    shortTitle: 'Concentric Arc Relief',
    fullTitle: 'CONCENTRIC ARC RELIEF',
    sidebarSubtitle: 'ARCHITECTURAL WAVE TILE',
    badgeLabel: '4 Motifs · +90°',
    cardDescription:
      'Solid-backed embossed architectural wall tiles with 4 port-aligned concentric rib motifs (Quarter-Arc, Twin-Arc, Edge Arch & Parallel Rib), +90° rotation, rounded/beveled profiles & 4-sided bowtie joinery.',
    tooltip: 'Open Concentric Arc Relief Tile Generator',
    IconComponent: ArcReliefSystemIcon,
  },
  generator: arcReliefGenerator,
  configurator: {
    getDefaults: getArcReliefDefaults,
    onConfigUpdate: handleArcReliefConfigUpdate,
    onCellClick: handleArcReliefCellClick,
    onApplyAnglePattern: applyArcReliefPattern,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Angle',
    DimensionsSection: ArcReliefDimensionsSection,
    ModularSection: ArcReliefModularSection,
    ReliefSection: ArcReliefReliefSection,
    PresetsSection: ArcReliefPresetsSection,
  },
};
