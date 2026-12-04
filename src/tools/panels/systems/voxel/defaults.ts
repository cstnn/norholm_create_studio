/**
 * systems/voxel/defaults.ts
 * Defaults for Stepped Micro-Voxel Canyon (QRD Acoustic Diffuser) System.
 */

import { CellData, GridConfig } from '../../types/grid';
import { DEFAULT_LIGHT_GRAY } from '../../utils/cadPrimitives';
import { buildSquareTileCells } from '../../utils/squareGridSystem';

export const VOXEL_DEFAULT_COLOR = DEFAULT_LIGHT_GRAY;
export const VOXEL_DEFAULT_BASE_COLOR = '#475569';

export function buildVoxelCells(
  cols: number,
  rows: number,
  defaultColor: string = VOXEL_DEFAULT_COLOR
): CellData[] {
  return buildSquareTileCells('voxel', cols, rows, {
    color: defaultColor,
    defaultDir: (c, r) => (c + r) % 4,
  });
}

export function getVoxelDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 3;
  const rows = 3;
  const tileSize = 150;

  return {
    config: {
      panelSystem: 'voxel',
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
      voxelCols: cols,
      voxelRows: rows,
      voxelTileSize: tileSize,
      voxelGap: 0.4,
      voxelBaseThickness: 6.5,
      voxelDensity: 8,
      voxelAlgoMode: 'qrd',
      voxelMaxHeight: 16.0,
      voxelTowerGap: 0.8,
      voxelStepQuant: 7,
      voxelSeed: 907,
      voxelSplitMode: 'elevation',
      voxelBaseColor: VOXEL_DEFAULT_BASE_COLOR,
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: VOXEL_DEFAULT_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 4,
      showDimensions: false,
      showWireframe: false,
      showConnectorDebug: false,
    },
    cells: buildVoxelCells(cols, rows, VOXEL_DEFAULT_COLOR),
  };
}
