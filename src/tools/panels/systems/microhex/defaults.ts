/**
 * systems/microhex/defaults.ts
 */

import { CellData, GridConfig } from '../../types/grid';
import { DEFAULT_LIGHT_GRAY } from '../../utils/cadPrimitives';
import { buildSquareTileCells } from '../../utils/squareGridSystem';

export const MICROHEX_DEFAULT_COLOR = DEFAULT_LIGHT_GRAY;
export const MICROHEX_DEFAULT_BASE_COLOR = '#475569';

export function buildMicroHexCells(
  cols: number,
  rows: number,
  defaultColor: string = MICROHEX_DEFAULT_COLOR
): CellData[] {
  return buildSquareTileCells('microhex', cols, rows, {
    color: defaultColor,
    defaultDir: (c, r) => (c + r) % 4,
  });
}

export function getMicroHexDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 3;
  const rows = 3;
  const tileSize = 150;

  return {
    config: {
      panelSystem: 'microhex',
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
      microhexCols: cols,
      microhexRows: rows,
      microhexTileSize: tileSize,
      microhexGap: 0.4,
      microhexBaseThickness: 6.5,
      microhexRadius: 11.5,
      microhexMaxHeight: 14.0,
      microhexVariance: 0.72,
      microhexTopStyle: 'angled',
      microhexSlopeAngle: 22,
      microhexSeed: 707,
      microhexMargin: 3.0,
      microhexSplitMode: 'elevation',
      microhexBaseColor: MICROHEX_DEFAULT_BASE_COLOR,
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: MICROHEX_DEFAULT_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 4,
      showDimensions: false,
      showWireframe: false,
      showConnectorDebug: false,
    },
    cells: buildMicroHexCells(cols, rows, MICROHEX_DEFAULT_COLOR),
  };
}
