/**
 * systems/ashlar/defaults.ts
 */

import { CellData, GridConfig } from '../../types/grid';
import { DEFAULT_LIGHT_GRAY } from '../../utils/cadPrimitives';
import { buildSquareTileCells } from '../../utils/squareGridSystem';

export const ASHLAR_DEFAULT_COLOR = DEFAULT_LIGHT_GRAY;
export const ASHLAR_DEFAULT_BASE_COLOR = '#475569';

export function buildAshlarCells(
  cols: number,
  rows: number,
  defaultColor: string = ASHLAR_DEFAULT_COLOR
): CellData[] {
  return buildSquareTileCells('ashlar', cols, rows, {
    color: defaultColor,
    defaultDir: () => 0,
  });
}

export function getAshlarDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 3;
  const rows = 3;
  const tileSize = 150;

  return {
    config: {
      panelSystem: 'ashlar',
      mode: 'modular',
      dimensions: {
        width: tileSize,
        depth: tileSize,
        pitch: tileSize,
        outerRim: 2,
        dividerWidth: 2,
        wallHeight: 3,
        floorHeight: 6.5,
      },
      tolerance: 0.15,
      connectorTolerance: 0.15,
      showConnectorCross: true,
      connectorHeight: 5.0,
      heightTiers: [12, 16, 20, 24],
      enableTier2: false,
      enableTier3: false,
      enableTier4: false,
      showHexConnector: true,
      hexConnectorDepth: 8.0,
      hexConnectorWidth: 14.0,
      hexConnectorNeck: 6.0,
      hexConnectorHeight: 5.0,
      hexConnectorTolerance: 0.15,
      ashlarCols: cols,
      ashlarRows: rows,
      ashlarTileSize: tileSize,
      ashlarGap: 0.4,
      ashlarBaseThickness: 6.5,
      ashlarCourseCount: 5,
      ashlarBondOffset: 0.45,
      ashlarDepthVariance: 0.75,
      ashlarMaxProtrusion: 11.0,
      ashlarTiltAngle: 8,
      ashlarGroutGap: 2.0,
      ashlarSeed: 512,
      ashlarSplitMode: 'elevation',
      ashlarBaseColor: ASHLAR_DEFAULT_BASE_COLOR,
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: ASHLAR_DEFAULT_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 4,
      showDimensions: false,
      showWireframe: false,
      showConnectorDebug: false,
    },
    cells: buildAshlarCells(cols, rows, ASHLAR_DEFAULT_COLOR),
  };
}
