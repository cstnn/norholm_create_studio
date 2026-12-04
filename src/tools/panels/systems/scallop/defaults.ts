/**
 * systems/scallop/defaults.ts
 */

import { CellData, GridConfig } from '../../types/grid';
import { DEFAULT_LIGHT_GRAY } from '../../utils/cadPrimitives';
import { buildSquareTileCells } from '../../utils/squareGridSystem';

export const SCALLOP_DEFAULT_COLOR = DEFAULT_LIGHT_GRAY;
export const SCALLOP_DEFAULT_BASE_COLOR = '#475569';

export function buildScallopCells(
  cols: number,
  rows: number,
  defaultColor: string = SCALLOP_DEFAULT_COLOR
): CellData[] {
  return buildSquareTileCells('scallop', cols, rows, {
    color: defaultColor,
    defaultDir: () => 0,
  });
}

export function getScallopDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 3;
  const rows = 3;
  const tileSize = 150;

  return {
    config: {
      panelSystem: 'scallop',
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
      scallopCols: cols,
      scallopRows: rows,
      scallopTileSize: tileSize,
      scallopGap: 0.4,
      scallopBaseThickness: 6.5,
      scallopCount: 8,
      scallopDepth: 5.5,
      scallopBeadRatio: 0.18,
      scallopDirection: 'vertical',
      scallopEndTaper: false,
      scallopSplitMode: 'unified',
      scallopBaseColor: SCALLOP_DEFAULT_BASE_COLOR,
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: SCALLOP_DEFAULT_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 4,
      showDimensions: false,
      showWireframe: false,
      showConnectorDebug: false,
    },
    cells: buildScallopCells(cols, rows, SCALLOP_DEFAULT_COLOR),
  };
}
