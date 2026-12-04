/**
 * systems/angled/defaults.ts
 * Default configuration and state mutation logic for Square Plate & Angled-Cut Tiles.
 */

import { CellData, GridConfig } from '../../types/grid';
import { DEFAULT_LIGHT_GRAY } from '../../utils/cadPrimitives';
import { AnglePatternType } from '../types';

export function getAngledDefaults(): { config: GridConfig; cells: CellData[] } {
  const cells: CellData[] = [];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      const dir = (c + r) % 4;
      cells.push({
        id: `cell-${c}-${r}`,
        col: c,
        row: r,
        heightTier: 0,
        angleDirection: dir,
        color: DEFAULT_LIGHT_GRAY,
        active: true,
      });
    }
  }

  return {
    config: {
      panelSystem: 'angled',
      dimensions: {
        width: 100,
        depth: 100,
        pitch: 50,
        outerRim: 1.0,
        dividerWidth: 2.0,
        wallHeight: 3.0,
        floorHeight: 2.5,
      },
      mode: 'modular',
      tolerance: 0.10,
      connectorTolerance: 0.10,
      showConnectorCross: true,
      heightTiers: [10, 20, 30, 40],
      enableTier2: false,
      enableTier3: false,
      enableTier4: false,
      triangleTipRatio: 1.0,
      cutAngle: 25.0,
      cubeBaseHeight: 18.0,
      showScrewHoles: true,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: DEFAULT_LIGHT_GRAY,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 4,
      showDimensions: true,
      showWireframe: false,
    },
    cells,
  };
}

export function handleAngledCellClick(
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

export function applyAngledPattern(
  preset: AnglePatternType,
  cells: CellData[],
  config: GridConfig,
  activePalette: string[]
): CellData[] {
  return cells.map((cell) => {
    let dir = 0;
    switch (preset) {
      case 'checker':
        dir = (cell.col + cell.row) % 2 === 0 ? 0 : 2;
        break;
      case 'chevron':
        dir = cell.row % 2 === 0 ? 1 : 3;
        break;
      case 'spiral':
        dir = (cell.col * 2 + cell.row) % 4;
        break;
      case 'pyramid':
        dir = cell.col % 2 === 0 ? (cell.row % 2 === 0 ? 0 : 1) : (cell.row % 2 === 0 ? 3 : 2);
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
