/**
 * geometryBuilder.ts
 * Backward-compatible CAD facade re-exporting shared primitives and
 * all modular tile system generator backends.
 */

export {
  ALL_FILAMENT_COLORS,
  ALL_FILAMENTS,
  computeDerivedMetrics,
  getSocketCenter,
  getActiveTierIndices,
  safeMergeGeometries,
  createPlusCrossHolePath,
  createPlusCrossShape,
  getPlusConnectorMaxHeight,
  getPlusConnectorHeight,
  getPlusCrossPoints,
  createTaperedPlusConnectorGeometry,
  getCornerScrewHolePositions,
  createBasePlateGeometry,
} from './cadPrimitives';

export {
  createModularBlockGeometry,
  createStandardMonolithicGeometry,
  elevationGenerator,
} from '../systems/elevation/generator';

export {
  createAngledModularBlockGeometry,
  createAngledMonolithicGeometry,
  angledGenerator,
} from '../systems/angled/generator';

export {
  computeTriangleCentroid,
  getTriangleScrewCenters,
  calculateSafe3WayArmLengths,
  get3WayPoints,
  create3WayConnectorShape,
  create3WayConnectorGeometry,
  createTruncatedTriangularPyramidGeometry,
  createEquilateralTriangleBasePlateGeometry,
  createEquilateralTriangleMonolithicGeometry,
  createTriangleBasePlateGeometry,
  createTriangleBlockGeometry,
  triangleGenerator,
} from '../systems/triangle/generator';

export {
  createHexagonPanelGeometry,
  createDualDucktailKeyGeometry,
  hexagonGenerator,
} from '../systems/hexagon/generator';

export {
  createOrigamiTileGeometry,
  origamiGenerator,
} from '../systems/origami/generator';

export {
  createFlutedTileGeometry,
  flutedGenerator,
} from '../systems/fluted/generator';

export {
  createHexSlatHalfGeometry,
  createHexSlatTilePairGeometries,
  hexSlatGenerator,
} from '../systems/hexslat/generator';
