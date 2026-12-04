/**
 * systems/louver/defaults.ts
 */

import { CellData, GridConfig } from '../../types/grid';
import { DEFAULT_LIGHT_GRAY } from '../../utils/cadPrimitives';
import { buildSquareTileCells } from '../../utils/squareGridSystem';

export const LOUVER_DEFAULT_COLOR = DEFAULT_LIGHT_GRAY;
export const LOUVER_DEFAULT_BASE_COLOR = '#475569';

export function buildLouverCells(
  cols: number,
  rows: number,
  defaultColor: string = LOUVER_DEFAULT_COLOR
): CellData[] {
  return buildSquareTileCells('louver', cols, rows, {
    color: defaultColor,
    defaultDir: () => 0,
  });
}

export function getLouverDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 3;
  const rows = 3;
  const tileSize = 150;

  return {
    config: {
      panelSystem: 'louver',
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
      louverCols: cols,
      louverRows: rows,
      louverTileSize: tileSize,
      louverGap: 0.4,
      louverBaseThickness: 6.5,
      louverBladeCount: 8,
      louverFinThickness: 4.2,
      louverMaxHeight: 15.0,
      louverTwistDeg: 34,
      louverTiltDeg: 18,
      louverEnvelope: 'wave',
      louverSplitMode: 'elevation',
      louverBaseColor: LOUVER_DEFAULT_BASE_COLOR,
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: LOUVER_DEFAULT_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 4,
      showDimensions: false,
      showWireframe: false,
      showConnectorDebug: false,
    },
    cells: buildLouverCells(cols, rows, LOUVER_DEFAULT_COLOR),
  };
}
