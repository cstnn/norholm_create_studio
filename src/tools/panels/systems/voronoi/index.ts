/**
 * systems/voronoi/index.ts
 * Assembles the Voronoi Terrain TileSystemModule.
 */

import { VoronoiSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  VoronoiDimensionsSection,
  VoronoiModularSection,
  VoronoiPresetsSection,
  VoronoiReliefSection,
} from './configurator';
import {
  applyVoronoiPattern,
  getVoronoiDefaults,
  handleVoronoiCellClick,
  handleVoronoiConfigUpdate,
} from './defaults';
import { voronoiGenerator } from './generator';

export const voronoiSystem: TileSystemModule = {
  id: 'voronoi',
  meta: {
    id: 'voronoi',
    categoryTag: 'CELLULAR VORONOI SCULPTED RELIEF',
    filterCategory: 'terrains',
    categoryAccent: 'amber',
    hoverBorderClass: 'hover:border-amber-500/40',
    shortTitle: 'Voronoi Terrain',
    fullTitle: 'VORONOI TERRAIN',
    sidebarSubtitle: 'ROTATABLE SIBLINGS & GLOBAL FIELD',
    badgeLabel: 'Voronoi · +90°',
    cardDescription:
      'Irregular, cell-based crystalline and organic terrain sculpted from exact half-plane Voronoi diagrams—supporting both 4 repeatable rotatable sibling motifs (+90° snap joinery) and seamless wall-wide continuous fields, with Planar facets, Stepped terraces, Smooth domes, edge bevels, cell gap channels & AMS Base+Crest splits.',
    tooltip: 'Open Voronoi Terrain Tile Generator',
    IconComponent: VoronoiSystemIcon,
  },
  generator: voronoiGenerator,
  configurator: {
    getDefaults: getVoronoiDefaults,
    onConfigUpdate: handleVoronoiConfigUpdate,
    onCellClick: handleVoronoiCellClick,
    onApplyAnglePattern: applyVoronoiPattern,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Angle',
    DimensionsSection: VoronoiDimensionsSection,
    ModularSection: VoronoiModularSection,
    ReliefSection: VoronoiReliefSection,
    PresetsSection: VoronoiPresetsSection,
  },
};
