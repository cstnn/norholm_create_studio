/**
 * systems/wave/index.ts
 * Assembles the Parametric Wave Field TileSystemModule.
 */

import { WaveSystemIcon } from '../../components/shared/SystemIcons';
import { TileSystemModule } from '../types';
import {
  WaveDimensionsSection,
  WaveModularSection,
  WavePresetsSection,
  WaveReliefSection,
} from './configurator';
import {
  applyWavePattern,
  getWaveDefaults,
  handleWaveCellClick,
  handleWaveConfigUpdate,
} from './defaults';
import { waveGenerator } from './generator';

export const waveSystem: TileSystemModule = {
  id: 'wave',
  meta: {
    id: 'wave',
    categoryTag: 'PARAMETRIC MATHEMATICAL SURFACE',
    filterCategory: 'terrains',
    categoryAccent: 'cyan',
    hoverBorderClass: 'hover:border-cyan-500/40',
    shortTitle: 'Parametric Wave Field',
    fullTitle: 'PARAMETRIC WAVE FIELD',
    sidebarSubtitle: 'GLOBAL FIELD & ROTATABLE WAVES',
    badgeLabel: 'Wave Field · +90°',
    cardDescription:
      'Seamless architectural wave surfaces across multi-tile installations—combine Global Wave Fields (Sine, Cosine, Multi-Wave, Ripple, Cross-Wave) with 4 Rotatable Sibling wave motifs, Smoothness control (crisp bands to rolling waves), seeded organic noise, two-tone AMS Base + Crest split & 4-sided bowtie joinery.',
    tooltip: 'Open Parametric Wave Field Tile Generator',
    IconComponent: WaveSystemIcon,
  },
  generator: waveGenerator,
  configurator: {
    getDefaults: getWaveDefaults,
    onConfigUpdate: handleWaveConfigUpdate,
    onCellClick: handleWaveCellClick,
    onApplyAnglePattern: applyWavePattern,
    colorStrategyMode: 'by-angle',
    colorStrategyLabel: 'By Angle',
    DimensionsSection: WaveDimensionsSection,
    ModularSection: WaveModularSection,
    ReliefSection: WaveReliefSection,
    PresetsSection: WavePresetsSection,
  },
};
