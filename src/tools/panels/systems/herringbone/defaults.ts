/**
 * systems/herringbone/defaults.ts
 * Defaults for Accordion Herringbone & Chevron Pleats Wall Tile System.
 */

import { CellData, GridConfig } from '../../types/grid';
import { DEFAULT_LIGHT_GRAY } from '../../utils/cadPrimitives';
import { buildSquareTileCells } from '../../utils/squareGridSystem';

export const HERRINGBONE_DEFAULT_COLOR = DEFAULT_LIGHT_GRAY;
export const HERRINGBONE_DEFAULT_BASE_COLOR = '#475569';

export function buildHerringboneCells(
  cols: number,
  rows: number,
  defaultColor: string = HERRINGBONE_DEFAULT_COLOR
): CellData[] {
  return buildSquareTileCells('herringbone', cols, rows, {
    color: defaultColor,
    defaultDir: (c, r) => (c + r) % 4,
  });
}

export function getHerringboneDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 3;
  const rows = 3;
  const tileSize = 150;

  return {
    config: {
      panelSystem: 'herringbone',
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
      herringboneCols: cols,
      herringboneRows: rows,
      herringboneTileSize: tileSize,
      herringboneGap: 0.4,
      herringboneBaseThickness: 6.5,
      herringboneFoldCount: 7,
      herringbonePleatAngle: 42,
      herringboneCrestHeight: 9.0,
      herringbonePattern: 'chevron',
      herringboneChamfer: 0.6,
      herringboneSplitMode: 'elevation',
      herringboneBaseColor: HERRINGBONE_DEFAULT_BASE_COLOR,
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: HERRINGBONE_DEFAULT_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 4,
      showDimensions: false,
      showWireframe: false,
      showConnectorDebug: false,
    },
    cells: buildHerringboneCells(cols, rows, HERRINGBONE_DEFAULT_COLOR),
  };
}
