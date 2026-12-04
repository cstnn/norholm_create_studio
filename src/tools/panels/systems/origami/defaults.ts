/**
 * systems/origami/defaults.ts
 * Default configuration and rotation state mutations for Origami Tessellation tiles.
 */

import { CellData, GridConfig } from '../../types/grid';
import { AnglePatternType } from '../types';

/**
 * Curated asymmetric gallery composition inspired by the 3x3 sculptural reference.
 */
const GALLERY_3X3_ROTATIONS = [
  0, 1, 2,
  0, 0, 0,
  1, 2, 0,
];

function getGalleryRotation(col: number, row: number, gridSize: number): number {
  if (gridSize === 3) {
    return GALLERY_3X3_ROTATIONS[row * 3 + col] ?? 0;
  }
  return (col * 3 + row * 2 + (col === row ? 1 : 0)) % 4;
}

export function buildOrigamiCells(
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
      const dir = prev?.angleDirection ?? getGalleryRotation(col, row, gridSize);
      const color =
        prev?.color ??
        (colorMode === 'by-angle'
          ? activePalette[dir % activePalette.length]
          : defaultColor);
      cells.push({
        id: `origami-${col}-${row}`,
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

export function getOrigamiDefaults(): { config: GridConfig; cells: CellData[] } {
  const gridSize = 3;
  const tileSize = 150;
  const defaultColor = '#b5bab2';

  const cells = buildOrigamiCells(gridSize, [defaultColor], 'manual', defaultColor);

  return {
    config: {
      panelSystem: 'origami',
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
      origamiGridSize: gridSize,
      origamiTileSize: tileSize,
      origamiHeight: 28,
      origamiValleyDepth: 14,
      origamiGap: 0.4,
      tolerance: 0.10,
      connectorTolerance: 0.10,
      showConnectorCross: false,
      showHexConnector: true,
      hexConnectorDepth: 8.0,
      hexConnectorNeck: 6.0,
      hexConnectorWidth: 14.0,
      hexConnectorHeight: 6.0,
      hexConnectorTolerance: 0.15,
      heightTiers: [18, 28, 36, 44],
      enableTier2: false,
      enableTier3: false,
      enableTier4: false,
      cutAngle: 25,
      cubeBaseHeight: 28,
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

export function handleOrigamiConfigUpdate(
  prevConfig: GridConfig,
  updates: Partial<GridConfig>,
  currentCells: CellData[],
  activePalette: string[]
): CellData[] | null {
  if (updates.origamiGridSize !== undefined && updates.origamiGridSize !== prevConfig.origamiGridSize) {
    const nextSize = Math.max(1, Math.min(4, Math.round(updates.origamiGridSize)));
    return buildOrigamiCells(
      nextSize,
      activePalette,
      updates.colorAssignmentMode ?? prevConfig.colorAssignmentMode,
      updates.activeColor ?? prevConfig.activeColor ?? '#b5bab2',
      currentCells
    );
  }
  return null;
}

export function handleOrigamiCellClick(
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

export function applyOrigamiPattern(
  preset: AnglePatternType,
  cells: CellData[],
  config: GridConfig,
  activePalette: string[]
): CellData[] {
  const gridSize = config.origamiGridSize ?? 3;
  return cells.map((cell) => {
    let dir = 0;
    switch (preset) {
      case 'gallery':
        dir = getGalleryRotation(cell.col, cell.row, gridSize);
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
      case 'chevron':
        dir = (cell.col + cell.row) % 2 === 0 ? 0 : 1;
        break;
      case 'checker':
        dir = (cell.col + cell.row) % 2 === 0 ? 0 : 2;
        break;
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
        dir = cell.col % 2 === 0 ? (cell.row % 2 === 0 ? 0 : 1) : cell.row % 2 === 0 ? 3 : 2;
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
