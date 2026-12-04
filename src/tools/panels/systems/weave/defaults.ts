/**
 * systems/weave/defaults.ts
 * Defaults for the Interlocking Over-Under Basketweave Wall Tile System.
 */

import { CellData, GridConfig, WeaveSiblingPattern } from '../../types/grid';
import { DEFAULT_LIGHT_GRAY } from '../../utils/cadPrimitives';
import { buildSquareTileCells } from '../../utils/squareGridSystem';

export const WEAVE_DEFAULT_COLOR = DEFAULT_LIGHT_GRAY;
export const WEAVE_DEFAULT_BASE_COLOR = '#475569';

export function buildWeaveCells(
  cols: number,
  rows: number,
  defaultColor: string = WEAVE_DEFAULT_COLOR
): CellData[] {
  const patterns: WeaveSiblingPattern[] = ['basket', 'corner', 'basket', 'diagonal'];
  return buildSquareTileCells('weave', cols, rows, {
    color: defaultColor,
    defaultDir: (c, r) => (c + r) % 4,
    extraPatch: (c, r) => ({
      weavePattern: patterns[(c + r) % patterns.length],
    }),
  });
}

export function getWeaveDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 3;
  const rows = 3;
  const tileSize = 150;

  return {
    config: {
      panelSystem: 'weave',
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
      weaveCols: cols,
      weaveRows: rows,
      weaveTileSize: tileSize,
      weaveGap: 0.4,
      weaveBaseThickness: 6.5,
      weaveContinuityMode: 'rotatable',
      weaveActivePattern: 'basket',
      weaveBandCount: 3,
      weaveStrapWidth: 0.62,
      weaveCrestHeight: 7.5,
      weaveProfile: 'crowned',
      weaveSplitMode: 'elevation',
      weaveBaseColor: WEAVE_DEFAULT_BASE_COLOR,
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: WEAVE_DEFAULT_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 4,
      showDimensions: false,
      showWireframe: false,
      showConnectorDebug: false,
    },
    cells: buildWeaveCells(cols, rows, WEAVE_DEFAULT_COLOR),
  };
}
