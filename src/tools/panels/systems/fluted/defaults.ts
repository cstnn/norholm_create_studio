/**
 * systems/fluted/defaults.ts
 * Default configuration and rotation presets for Fluted Wedge Acoustic tiles.
 */

import { CellData, GridConfig } from '../../types/grid';
import { AnglePatternType } from '../types';

/**
 * Matches the 2x2 orthogonal handheld acoustic arrangement from the reference image:
 * Top-Left: Vertical (0°), Top-Right: Horizontal (90°),
 * Bottom-Left: Horizontal (270°), Bottom-Right: Vertical (180°).
 */
const PINWHEEL_2X2_ROTATIONS = [0, 1, 3, 2];

function getAcousticPinwheelRotation(col: number, row: number, gridSize: number): number {
  if (gridSize === 2) {
    return PINWHEEL_2X2_ROTATIONS[row * 2 + col] ?? 0;
  }
  const c2 = col % 2;
  const r2 = row % 2;
  return PINWHEEL_2X2_ROTATIONS[r2 * 2 + c2] ?? 0;
}

export function buildFlutedCells(
  gridSize: number,
  activePalette: string[],
  colorMode: GridConfig['colorAssignmentMode'] = 'manual',
  defaultColor: string = '#b5bab2',
  existingCells?: CellData[]
): CellData[] {
  const existingMap = new Map<string, CellData>();
  existingCells?.forEach((c) => existingMap.set(`${c.col}-${c.row}`, c));

  const cells: CellData[] = [];
  for (let row = 0; row < gridSize; row++) {
    for (let col = 0; col < gridSize; col++) {
      const prev = existingMap.get(`${col}-${row}`);
      const dir = prev?.angleDirection ?? getAcousticPinwheelRotation(col, row, gridSize);
      const color =
        prev?.color ??
        (colorMode === 'by-angle'
          ? activePalette[dir % activePalette.length]
          : defaultColor);
      cells.push({
        id: `fluted-${col}-${row}`,
        col,
        row,
        heightTier: 0,
        angleDirection: dir,
        color,
        active: true,
      });
    }
  }
  return cells;
}

export function getFlutedDefaults(): { config: GridConfig; cells: CellData[] } {
  const gridSize = 2;
  const tileSize = 150;
  const defaultColor = '#b5bab2';

  const cells = buildFlutedCells(gridSize, [defaultColor], 'manual', defaultColor);

  return {
    config: {
      panelSystem: 'fluted',
      mode: 'modular',
      dimensions: {
        width: gridSize * tileSize,
        depth: gridSize * tileSize,
        pitch: tileSize,
        outerRim: 1.0,
        dividerWidth: 2.0,
        wallHeight: 3.0,
        floorHeight: 2.5,
      },
      flutedGridSize: gridSize,
      flutedTileSize: tileSize,
      flutedRibCount: 8,
      flutedRidgeDepth: 10,
      flutedBaseThickness: 9,
      flutedWedgeAngle: 0,
      flutedGap: 0.3,
      tolerance: 0.10,
      connectorTolerance: 0.10,
      showConnectorCross: false,
      showHexConnector: true,
      hexConnectorDepth: 8.0,
      hexConnectorNeck: 6.0,
      hexConnectorWidth: 14.0,
      hexConnectorHeight: 6.0,
      hexConnectorTolerance: 0.15,
      heightTiers: [10, 20, 30, 40],
      enableTier2: false,
      enableTier3: false,
      enableTier4: false,
      cutAngle: 25,
      cubeBaseHeight: 19,
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: '#b5bab2',
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 4,
      showDimensions: true,
      showWireframe: false,
    },
    cells,
  };
}

export function handleFlutedConfigUpdate(
  prevConfig: GridConfig,
  updates: Partial<GridConfig>,
  currentCells: CellData[],
  activePalette: string[]
): CellData[] | null {
  if (updates.flutedGridSize !== undefined && updates.flutedGridSize !== prevConfig.flutedGridSize) {
    const nextSize = Math.max(1, Math.min(4, Math.round(updates.flutedGridSize)));
    return buildFlutedCells(
      nextSize,
      activePalette,
      updates.colorAssignmentMode ?? prevConfig.colorAssignmentMode,
      updates.activeColor ?? prevConfig.activeColor ?? '#b5bab2',
      currentCells
    );
  }
  return null;
}

export function handleFlutedCellClick(
  cell: CellData,
  config: GridConfig,
  activePalette: string[]
): CellData {
  const currentDir = cell.angleDirection ?? 0;
  const nextDir = (currentDir + 1) % 4;
  const newColor =
    config.colorAssignmentMode === 'by-angle'
      ? activePalette[nextDir % activePalette.length]
      : cell.color;
  return { ...cell, angleDirection: nextDir, color: newColor };
}

export function applyFlutedPattern(
  preset: AnglePatternType,
  cells: CellData[],
  config: GridConfig,
  activePalette: string[]
): CellData[] {
  const gridSize = config.flutedGridSize ?? 2;
  return cells.map((cell) => {
    let dir = 0;
    switch (preset) {
      case 'gallery':
        dir = getAcousticPinwheelRotation(cell.col, cell.row, gridSize);
        break;
      case 'checker':
        dir = (cell.col + cell.row) % 2 === 0 ? 0 : 1;
        break;
      case 'chevron':
        dir = cell.row % 2 === 0 ? 0 : 2;
        break;
      case 'spiral': {
        const rightHalf = cell.col >= gridSize / 2;
        const bottomHalf = cell.row >= gridSize / 2;
        if (!rightHalf && !bottomHalf) dir = 0;
        else if (rightHalf && !bottomHalf) dir = 1;
        else if (rightHalf && bottomHalf) dir = 2;
        else dir = 3;
        break;
      }
      case 'uniform':
        dir = 0;
        break;
      case 'rotate-cw':
        dir = ((cell.angleDirection ?? 0) + 1) % 4;
        break;
      case 'invert':
        dir = ((cell.angleDirection ?? 0) + 2) % 4;
        break;
      case 'pyramid':
        dir = cell.col % 2 === 0 ? (cell.row % 2 === 0 ? 0 : 3) : cell.row % 2 === 0 ? 1 : 2;
        break;
      case 'random':
      default:
        dir = Math.floor(Math.random() * 4);
        break;
    }

    const color =
      config.colorAssignmentMode === 'by-angle'
        ? activePalette[dir % activePalette.length]
        : cell.color;
    return { ...cell, angleDirection: dir, color };
  });
}
