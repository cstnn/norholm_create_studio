/**
 * systems/registry.ts
 * Central Plugin Registry uniting every architectural tile system's
 * Metadata, Configurator Frontend, and CAD Generator Backend.
 */

import { CellData, GridConfig, PanelSystem } from '../types/grid';
import { angledSystem } from './angled';
import { angledCylinderSystem } from './angledcyl';
import { arcReliefSystem } from './arcrelief';
import { ashlarSystem } from './ashlar';
import { bauhausSystem } from './bauhaus';
import { discFieldSystem } from './discfield';
import { elevationSystem } from './elevation';
import { flutedSystem } from './fluted';
import { herringboneSystem } from './herringbone';
import { hexagonSystem } from './hexagon';
import { hexSlatSystem } from './hexslat';
import { hilbertSystem } from './hilbert';
import { latticeSystem } from './lattice';
import { louverSystem } from './louver';
import { microhexSystem } from './microhex';
import { origamiSystem } from './origami';
import { perforatedSystem } from './perforated';
import { ribbonSystem } from './ribbon';
import { scallopSystem } from './scallop';
import { triangleSystem } from './triangle';
import { SystemTelemetry, TileSystemModule } from './types';
import { topoSystem } from './topo';
import { voronoiSystem } from './voronoi';
import { voxelSystem } from './voxel';
import { waveSystem } from './wave';
import { weaveSystem } from './weave';

export const TILE_SYSTEM_REGISTRY: Record<PanelSystem, TileSystemModule> = {
  elevation: elevationSystem,
  angled: angledSystem,
  triangle: triangleSystem,
  hexagon: hexagonSystem,
  origami: origamiSystem,
  fluted: flutedSystem,
  hexslat: hexSlatSystem,
  lattice: latticeSystem,
  arcrelief: arcReliefSystem,
  ribbon: ribbonSystem,
  bauhaus: bauhausSystem,
  wave: waveSystem,
  topo: topoSystem,
  voronoi: voronoiSystem,
  perforated: perforatedSystem,
  discfield: discFieldSystem,
  angledcyl: angledCylinderSystem,
  hilbert: hilbertSystem,
  scallop: scallopSystem,
  microhex: microhexSystem,
  ashlar: ashlarSystem,
  louver: louverSystem,
  weave: weaveSystem,
  herringbone: herringboneSystem,
  voxel: voxelSystem,
};

export const ALL_TILE_SYSTEMS: TileSystemModule[] = [
  elevationSystem,
  angledSystem,
  triangleSystem,
  hexagonSystem,
  origamiSystem,
  flutedSystem,
  hexSlatSystem,
  latticeSystem,
  arcReliefSystem,
  ribbonSystem,
  bauhausSystem,
  waveSystem,
  topoSystem,
  voronoiSystem,
  perforatedSystem,
  discFieldSystem,
  angledCylinderSystem,
  hilbertSystem,
  scallopSystem,
  microhexSystem,
  ashlarSystem,
  louverSystem,
  weaveSystem,
  herringboneSystem,
  voxelSystem,
];

export function getTileSystem(systemId?: PanelSystem): TileSystemModule {
  if (systemId && TILE_SYSTEM_REGISTRY[systemId]) {
    return TILE_SYSTEM_REGISTRY[systemId];
  }
  return elevationSystem;
}

export function getTileSystemTelemetry(
  config: GridConfig,
  cells: CellData[]
): SystemTelemetry {
  return getTileSystem(config.panelSystem).generator.computeTelemetry(config, cells);
}
