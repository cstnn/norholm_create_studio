/**
 * systems/defaultsRegistry.ts
 * Pure TypeScript registry of default configurations and system titles (ZERO React / DOM dependencies).
 */

import { CellData, GridConfig, PanelSystem } from '../types/grid';
import { getAngledDefaults } from './angled/defaults';
import { getAngledCylDefaults } from './angledcyl/defaults';
import { getArcReliefDefaults } from './arcrelief/defaults';
import { getAshlarDefaults } from './ashlar/defaults';
import { getBauhausDefaults } from './bauhaus/defaults';
import { getDiscFieldDefaults } from './discfield/defaults';
import { getElevationDefaults } from './elevation/defaults';
import { getFlutedDefaults } from './fluted/defaults';
import { getHerringboneDefaults } from './herringbone/defaults';
import { getHexagonDefaults } from './hexagon/defaults';
import { getHexSlatDefaults } from './hexslat/defaults';
import { getHilbertDefaults } from './hilbert/defaults';
import { getLatticeDefaults } from './lattice/defaults';
import { getLouverDefaults } from './louver/defaults';
import { getMicroHexDefaults } from './microhex/defaults';
import { getOrigamiDefaults } from './origami/defaults';
import { getPerforatedDefaults } from './perforated/defaults';
import { getRibbonDefaults } from './ribbon/defaults';
import { getScallopDefaults } from './scallop/defaults';
import { getTopoDefaults } from './topo/defaults';
import { getTriangleDefaults } from './triangle/defaults';
import { getVoronoiDefaults } from './voronoi/defaults';
import { getVoxelDefaults } from './voxel/defaults';
import { getWaveDefaults } from './wave/defaults';
import { getWeaveDefaults } from './weave/defaults';

export const ALL_SYSTEM_IDS: PanelSystem[] = [
  'elevation',
  'angled',
  'triangle',
  'hexagon',
  'origami',
  'fluted',
  'hexslat',
  'lattice',
  'arcrelief',
  'ribbon',
  'bauhaus',
  'wave',
  'topo',
  'voronoi',
  'perforated',
  'discfield',
  'angledcyl',
  'hilbert',
  'scallop',
  'microhex',
  'ashlar',
  'louver',
  'weave',
  'herringbone',
  'voxel',
];

export const SYSTEM_DEFAULTS_REGISTRY: Record<
  PanelSystem,
  () => { config: GridConfig; cells: CellData[] }
> = {
  elevation: getElevationDefaults,
  angled: getAngledDefaults,
  triangle: getTriangleDefaults,
  hexagon: getHexagonDefaults,
  origami: getOrigamiDefaults,
  fluted: getFlutedDefaults,
  hexslat: getHexSlatDefaults,
  lattice: getLatticeDefaults,
  arcrelief: getArcReliefDefaults,
  ribbon: getRibbonDefaults,
  bauhaus: getBauhausDefaults,
  wave: getWaveDefaults,
  topo: getTopoDefaults,
  voronoi: getVoronoiDefaults,
  perforated: getPerforatedDefaults,
  discfield: getDiscFieldDefaults,
  angledcyl: getAngledCylDefaults,
  hilbert: getHilbertDefaults,
  scallop: getScallopDefaults,
  microhex: getMicroHexDefaults,
  ashlar: getAshlarDefaults,
  louver: getLouverDefaults,
  weave: getWeaveDefaults,
  herringbone: getHerringboneDefaults,
  voxel: getVoxelDefaults,
};

export const SYSTEM_TITLES: Record<PanelSystem, { shortTitle: string; fullTitle: string }> = {
  elevation: { shortTitle: 'Multi-Height Elevation', fullTitle: 'SQUARE PLATE & MULTI-HEIGHT CUBES' },
  angled: { shortTitle: 'Angled Cut Grid', fullTitle: 'ANGLED CUT SQUARE PLATE' },
  triangle: { shortTitle: 'Equilateral Triangle', fullTitle: 'EQUILATERAL TRIANGLE SYSTEM' },
  hexagon: { shortTitle: 'Prismatic Hexagon', fullTitle: 'PRISMATIC HEXAGON PANEL' },
  origami: { shortTitle: 'Origami Tessellation', fullTitle: 'ORIGAMI TESSELLATION PANEL' },
  fluted: { shortTitle: 'Fluted Acoustic Wedge', fullTitle: 'FLUTED WEDGE ACOUSTIC TILE' },
  hexslat: { shortTitle: 'Mirrored Hex Slat', fullTitle: 'HEXAGONAL SLATTED TILE' },
  lattice: { shortTitle: 'Truchet Fin Lattice', fullTitle: 'TRUCHET FIN LATTICE TILE' },
  arcrelief: { shortTitle: 'Concentric Arc Relief', fullTitle: 'CONCENTRIC ARC RELIEF' },
  ribbon: { shortTitle: 'Fluted Ribbon Tracks', fullTitle: 'FLUTED RIBBON TRACKS' },
  bauhaus: { shortTitle: 'Geometric Relief Blocks', fullTitle: 'GEOMETRIC RELIEF BLOCKS' },
  wave: { shortTitle: 'Parametric Wave Field', fullTitle: 'PARAMETRIC WAVE FIELD' },
  topo: { shortTitle: 'Topographic Contours', fullTitle: 'TOPOGRAPHIC CONTOURS' },
  voronoi: { shortTitle: 'Voronoi Terrain', fullTitle: 'VORONOI TERRAIN' },
  perforated: { shortTitle: 'Perforated Gradient', fullTitle: 'PERFORATED GRADIENT' },
  discfield: { shortTitle: 'Parametric Disc Field', fullTitle: 'PARAMETRIC DISC FIELD' },
  angledcyl: { shortTitle: 'Angled Cylinder Array', fullTitle: 'ANGLED CYLINDER ARRAY' },
  hilbert: { shortTitle: 'Hilbert Curve Relief', fullTitle: 'HILBERT CURVE RELIEF' },
  scallop: { shortTitle: 'Concave Scallop Fluting', fullTitle: 'CONCAVE SCALLOP & BEAD FLUTING' },
  microhex: { shortTitle: 'Basalt Micro-Hex Array', fullTitle: 'BASALT MICRO-HEX ARRAY' },
  ashlar: { shortTitle: 'Split-Face Tilted Ashlar', fullTitle: 'SPLIT-FACE TILTED ASHLAR' },
  louver: { shortTitle: 'Kinetic Twisted Louvers', fullTitle: 'KINETIC TWISTED LOUVER BLADES' },
  weave: { shortTitle: 'Over-Under Basketweave', fullTitle: 'INTERLOCKING OVER-UNDER BASKETWEAVE' },
  herringbone: { shortTitle: 'Accordion Herringbone', fullTitle: 'ACCORDION HERRINGBONE PLEATS' },
  voxel: { shortTitle: 'Micro-Voxel QRD Diffuser', fullTitle: 'MICRO-VOXEL QRD DIFFUSER' },
};

export function getSystemDefaultsPure(systemId?: PanelSystem): { config: GridConfig; cells: CellData[] } {
  const fn = systemId && SYSTEM_DEFAULTS_REGISTRY[systemId]
    ? SYSTEM_DEFAULTS_REGISTRY[systemId]
    : getElevationDefaults;
  return fn();
}
