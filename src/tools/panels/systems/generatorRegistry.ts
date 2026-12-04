/**
 * systems/generatorRegistry.ts
 * Pure TypeScript CAD Generator Registry (ZERO React / DOM dependencies).
 * Safely usable inside Web Workers, CLI verification scripts, and headless export pipelines.
 */

import { CellData, GridConfig, PanelSystem } from '../types/grid';
import { SystemTelemetry, TileSystemGeneratorBackend } from './generatorTypes';
import { angledGenerator } from './angled/generator';
import { angledCylGenerator } from './angledcyl/generator';
import { arcReliefGenerator } from './arcrelief/generator';
import { ashlarGenerator } from './ashlar/generator';
import { bauhausGenerator } from './bauhaus/generator';
import { discFieldGenerator } from './discfield/generator';
import { elevationGenerator } from './elevation/generator';
import { flutedGenerator } from './fluted/generator';
import { herringboneGenerator } from './herringbone/generator';
import { hexagonGenerator } from './hexagon/generator';
import { hexSlatGenerator } from './hexslat/generator';
import { hilbertGenerator } from './hilbert/generator';
import { latticeGenerator } from './lattice/generator';
import { louverGenerator } from './louver/generator';
import { microhexGenerator } from './microhex/generator';
import { origamiGenerator } from './origami/generator';
import { perforatedGenerator } from './perforated/generator';
import { ribbonGenerator } from './ribbon/generator';
import { scallopGenerator } from './scallop/generator';
import { topoGenerator } from './topo/generator';
import { triangleGenerator } from './triangle/generator';
import { voronoiGenerator } from './voronoi/generator';
import { voxelGenerator } from './voxel/generator';
import { waveGenerator } from './wave/generator';
import { weaveGenerator } from './weave/generator';

export const GENERATOR_REGISTRY: Record<PanelSystem, TileSystemGeneratorBackend> = {
  elevation: elevationGenerator,
  angled: angledGenerator,
  triangle: triangleGenerator,
  hexagon: hexagonGenerator,
  origami: origamiGenerator,
  fluted: flutedGenerator,
  hexslat: hexSlatGenerator,
  lattice: latticeGenerator,
  arcrelief: arcReliefGenerator,
  ribbon: ribbonGenerator,
  bauhaus: bauhausGenerator,
  wave: waveGenerator,
  topo: topoGenerator,
  voronoi: voronoiGenerator,
  perforated: perforatedGenerator,
  discfield: discFieldGenerator,
  angledcyl: angledCylGenerator,
  hilbert: hilbertGenerator,
  scallop: scallopGenerator,
  microhex: microhexGenerator,
  ashlar: ashlarGenerator,
  louver: louverGenerator,
  weave: weaveGenerator,
  herringbone: herringboneGenerator,
  voxel: voxelGenerator,
};

export function getTileGenerator(systemId?: PanelSystem): TileSystemGeneratorBackend {
  if (systemId && GENERATOR_REGISTRY[systemId]) {
    return GENERATOR_REGISTRY[systemId];
  }
  return elevationGenerator;
}

export function computeTileSystemTelemetry(
  config: GridConfig,
  cells: CellData[]
): SystemTelemetry {
  return getTileGenerator(config.panelSystem).computeTelemetry(config, cells);
}
