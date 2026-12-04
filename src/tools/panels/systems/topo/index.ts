/**
 * systems/topo/index.ts
 * Assembles the Continuous Procedural Topographic Contours TileSystemModule.
 */

import { TopoSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  TopoDimensionsSection,
  TopoModularSection,
  TopoPresetsSection,
  TopoReliefSection,
} from './configurator';
import {
  getTopoDefaults,
  handleTopoCellClick,
  handleTopoConfigUpdate,
} from './defaults';
import { topoGenerator } from './generator';

export const topoSystem: TileSystemModule = {
  id: 'topo',
  meta: {
    id: 'topo',
    categoryTag: 'CONTINUOUS PROCEDURAL TOPOGRAPHY',
    filterCategory: 'terrains',
    categoryAccent: 'emerald',
    hoverBorderClass: 'hover:border-emerald-500/40',
    shortTitle: 'Topographic Contours',
    fullTitle: 'TOPOGRAPHIC CONTOURS',
    sidebarSubtitle: 'CONTINUOUS STEPPED TERRACE GRID',
    badgeLabel: 'Iso-Contours · N-Step',
    cardDescription:
      'Stepped architectural contour terraces sculpted from a seamless wall-wide procedural height field across connected tiles—with Gaussian peaks, domain-warped organic noise, crisp vertical or subtle chamfered risers, optional Base + Crest two-tone AMS splits & 4-sided bowtie joinery.',
    tooltip: 'Open Topographic Contours Tile Generator',
    IconComponent: TopoSystemIcon,
  },
  generator: topoGenerator,
  configurator: {
    getDefaults: getTopoDefaults,
    onConfigUpdate: handleTopoConfigUpdate,
    onCellClick: handleTopoCellClick,
    colorStrategyMode: 'by-height',
    colorStrategyLabel: 'By Height',
    DimensionsSection: TopoDimensionsSection,
    ModularSection: TopoModularSection,
    ReliefSection: TopoReliefSection,
    PresetsSection: TopoPresetsSection,
  },
};
