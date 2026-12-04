/**
 * systems/triangle/index.ts
 * Modular bundle exporting the Equilateral Tri-Grid Tessellation system.
 */

import { TriangleSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  TriangleDimensionsSection,
  TriangleModularSection,
  TrianglePresetsSection,
  TriangleReliefSection,
} from './configurator';
import {
  applyTriangleHeightPreset,
  getTriangleDefaults,
  handleTriangleCellClick,
  handleTriangleConfigUpdate,
} from './defaults';
import { triangleGenerator } from './generator';

export const triangleSystem: TileSystemModule = {
  id: 'triangle',
  meta: {
    id: 'triangle',
    categoryTag: 'TRI-GRID TESSELLATION',
    filterCategory: 'tessellations',
    categoryAccent: 'emerald',
    hoverBorderClass: 'hover:border-cyan-500/40',
    shortTitle: 'Equilateral Tri-Grid',
    fullTitle: 'EQUILATERAL TRIANGLE & FULL TRI-TILES',
    sidebarSubtitle: 'TRI-GRID TESSELLATION · PARAMETRIC CAD',
    badgeLabel: 'triangle',
    cardDescription:
      'Equilateral triangle base plate housing full or frustum equilateral triangular tiles in alternating up and down orientations. Default 1-height flat profile with optional multi-tier heights. 10mm 3-way star connectors with 3× corner M3 screw holes (outside connector).',
    tooltip: 'Open Equilateral Triangle Studio',
    IconComponent: TriangleSystemIcon,
  },
  generator: triangleGenerator,
  configurator: {
    getDefaults: getTriangleDefaults,
    onConfigUpdate: handleTriangleConfigUpdate,
    onCellClick: handleTriangleCellClick,
    onApplyHeightPreset: applyTriangleHeightPreset,
    colorStrategyMode: 'by-height',
    colorStrategyLabel: 'By Height',
    DimensionsSection: TriangleDimensionsSection,
    ModularSection: TriangleModularSection,
    ReliefSection: TriangleReliefSection,
    PresetsSection: TrianglePresetsSection,
  },
};
