/**
 * engine/seamlessTransitions.ts
 * Coordinates flush zero-gap alignment and cross-panel continuous relief fields
 * across adjacent tiles for all multi-panel architectural systems (P1).
 */

import { GridConfig, PanelSystem } from '../types/grid';

const SEAMLESS_GAP_KEYS: Partial<Record<PanelSystem, keyof GridConfig>> = {
  hexagon: 'hexagonGap',
  origami: 'origamiGap',
  fluted: 'flutedGap',
  hexslat: 'hexSlatGap',
  lattice: 'latticeGap',
  arcrelief: 'arcGap',
  ribbon: 'ribbonGap',
  bauhaus: 'bauhausGap',
  wave: 'waveGap',
  topo: 'topoGap',
  voronoi: 'voronoiGap',
  perforated: 'perforatedGap',
  discfield: 'discGap',
  angledcyl: 'acGap',
  hilbert: 'hilbertGap',
  scallop: 'scallopGap',
  microhex: 'microhexGap',
  ashlar: 'ashlarGap',
  louver: 'louverGap',
  weave: 'weaveGap',
  herringbone: 'herringboneGap',
  voxel: 'voxelGap',
};

const CONTINUITY_FIELD_KEYS: Partial<Record<PanelSystem, keyof GridConfig>> = {
  wave: 'waveContinuityMode',
  voronoi: 'voronoiContinuityMode',
  perforated: 'perforatedContinuityMode',
  discfield: 'discContinuityMode',
  angledcyl: 'acContinuityMode',
  hilbert: 'hilbertContinuityMode',
  weave: 'weaveContinuityMode',
};

/**
 * Applies or disables seamless panel-to-panel transitions for the active system:
 * - Zeroes out physical reveal gap between neighboring panels for flush wall seams
 * - Enables continuous global wall-field coordinate evaluation across tile borders
 * - Aligns square-plate outer rims to exact half-divider width (2 * outerRim == dividerWidth)
 */
export function applySeamlessTransitions(config: GridConfig, enabled: boolean): GridConfig {
  const sys: PanelSystem = config.panelSystem ?? 'elevation';
  const next: GridConfig = {
    ...config,
    seamlessPanels: enabled,
    dimensions: { ...config.dimensions },
  };

  if (sys === 'elevation' || sys === 'angled') {
    if (enabled) {
      next.dimensions.outerRim = Math.max(0.8, next.dimensions.dividerWidth * 0.5);
    }
    return next;
  }

  const gapKey = SEAMLESS_GAP_KEYS[sys];
  if (gapKey) {
    (next as unknown as Record<string, unknown>)[gapKey] = enabled ? 0.0 : 0.4;
  }

  const contKey = CONTINUITY_FIELD_KEYS[sys];
  if (contKey && enabled) {
    (next as unknown as Record<string, unknown>)[contKey] = 'global';
  }

  if (sys === 'topo' && enabled) {
    next.topoBoundaryMode = 'clipped';
  }

  if (sys === 'hilbert' && enabled) {
    next.hilbertMargin = 0;
  }

  return next;
}
