/**
 * systems/elevation/defaults.ts
 * Default configuration and state mutation logic for Square Plate & Multi-Height Cubes.
 */

import { CellData, GridConfig, GridDerivedMetrics } from '../../types/grid';
import { DEFAULT_LIGHT_GRAY, getActiveTierIndices } from '../../utils/cadPrimitives';
import { PresetType } from '../types';

export function getElevationDefaults(): { config: GridConfig; cells: CellData[] } {
  const cells: CellData[] = [];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      cells.push({
        id: `cell-${c}-${r}`,
        col: c,
        row: r,
        heightTier: 0,
        angleDirection: (c + r) % 4,
        color: DEFAULT_LIGHT_GRAY,
        active: true,
      });
    }
  }

  return {
    config: {
      panelSystem: 'elevation',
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

export function handleElevationCellClick(
  cell: CellData,
  config: GridConfig,
  activePalette: string[]
): CellData {
  const activeIndices = getActiveTierIndices(config);
  const currentIdx = activeIndices.indexOf(cell.heightTier);
  const nextTier =
    currentIdx === -1
      ? activeIndices[0]
      : activeIndices[(currentIdx + 1) % activeIndices.length];

  const newColor =
    config.colorAssignmentMode === 'by-height'
      ? activePalette[nextTier % activePalette.length]
      : cell.color;

  return { ...cell, heightTier: nextTier, color: newColor };
}

export function applyElevationHeightPreset(
  preset: PresetType,
  config: GridConfig,
  cells: CellData[],
  metrics: GridDerivedMetrics,
  activePalette: string[]
): CellData[] {
  const activeIndices = getActiveTierIndices(config);
  const count = activeIndices.length;
  const { cols, rows } = metrics;
  const centerCol = (cols - 1) / 2;
  const centerRow = (rows - 1) / 2;
  const maxDist = Math.hypot(centerCol, centerRow) || 1;

  return cells.map((cell) => {
    let rank = 0;
    switch (preset) {
      case 'flat':
        rank = 0;
        break;
      case 'stepped':
        rank = (cell.col + cell.row) % count;
        break;
      case 'pyramid': {
        const dist = Math.hypot(cell.col - centerCol, cell.row - centerRow);
        rank = Math.max(0, count - 1 - Math.min(count - 1, Math.floor((dist / maxDist) * count)));
        break;
      }
      case 'checker':
        rank = (cell.col + cell.row) % 2 === 0 ? 0 : Math.min(1, count - 1);
        break;
      case 'wave': {
        const dist = Math.hypot(cell.col - centerCol, cell.row - centerRow);
        const waveVal = Math.sin((dist / maxDist) * Math.PI * 2);
        const normalized = (waveVal + 1) / 2;
        rank = Math.min(count - 1, Math.floor(normalized * count));
        break;
      }
      case 'valley': {
        const dist = Math.hypot(cell.col - centerCol, cell.row - centerRow);
        rank = Math.min(count - 1, Math.floor((dist / maxDist) * count));
        break;
      }
      case 'ridge': {
        const lineDist = Math.abs(cell.col - cell.row) / Math.SQRT2;
        const maxLineDist = Math.max(cols, rows) / Math.SQRT2 || 1;
        rank = Math.max(0, count - 1 - Math.min(count - 1, Math.floor((lineDist / maxLineDist) * count)));
        break;
      }
    }
    const tier = activeIndices[rank];
    const color =
      config.colorAssignmentMode === 'by-height'
        ? activePalette[tier % activePalette.length]
        : cell.color;
    return { ...cell, heightTier: tier, color };
  });
}
