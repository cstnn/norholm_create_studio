/**
 * systems/triangle/defaults.ts
 * Default configuration and state mutation logic for Equilateral Tri-Grid tiles.
 */

import { CellData, GridConfig, GridDerivedMetrics } from '../../types/grid';
import { DEFAULT_LIGHT_GRAY, getActiveTierIndices } from '../../utils/cadPrimitives';
import { PresetType } from '../types';

export function buildTriangleCells(
  N: number,
  activeIndices: number[],
  activePalette: string[],
  colorMode: GridConfig['colorAssignmentMode'] = 'manual',
  defaultColor: string = DEFAULT_LIGHT_GRAY
): CellData[] {
  const cells: CellData[] = [];
  for (let r = 0; r < N; r++) {
    const totalInRow = 2 * r + 1;
    for (let k = 0; k < totalInRow; k++) {
      const isUp = k % 2 === 0;
      const tier =
        activeIndices.length <= 1 ? activeIndices[0] ?? 0 : (r + k) % activeIndices.length;
      cells.push({
        id: `tri-${r}-${k}`,
        col: k,
        row: r,
        isUpTriangle: isUp,
        heightTier: tier,
        color:
          colorMode === 'by-height'
            ? activePalette[tier % activePalette.length]
            : defaultColor,
        active: true,
      });
    }
  }
  return cells;
}

export function getTriangleDefaults(): { config: GridConfig; cells: CellData[] } {
  const N = 3;
  const cells: CellData[] = [];
  for (let r = 0; r < N; r++) {
    const totalInRow = 2 * r + 1;
    for (let k = 0; k < totalInRow; k++) {
      cells.push({
        id: `tri-${r}-${k}`,
        col: k,
        row: r,
        isUpTriangle: k % 2 === 0,
        heightTier: 0,
        color: DEFAULT_LIGHT_GRAY,
        active: true,
      });
    }
  }

  return {
    config: {
      panelSystem: 'triangle',
      dimensions: {
        width: 200,
        depth: Math.round((200 * Math.sqrt(3)) / 2),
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
      triangleSideLength: 200,
      triangleSubdivisions: 3,
      triangleTipRatio: 1.0,
      triangleConnectorLength: 10.0,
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

export function handleTriangleConfigUpdate(
  prevConfig: GridConfig,
  updates: Partial<GridConfig>,
  _currentCells: CellData[],
  activePalette: string[]
): CellData[] | null {
  if (updates.triangleSubdivisions !== undefined) {
    const nextConfig = { ...prevConfig, ...updates };
    const activeIndices = getActiveTierIndices(nextConfig);
    return buildTriangleCells(
      updates.triangleSubdivisions,
      activeIndices,
      activePalette,
      nextConfig.colorAssignmentMode,
      nextConfig.activeColor ?? DEFAULT_LIGHT_GRAY
    );
  }
  return null;
}

export function handleTriangleCellClick(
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

export function applyTriangleHeightPreset(
  preset: PresetType,
  config: GridConfig,
  cells: CellData[],
  _metrics: GridDerivedMetrics,
  activePalette: string[]
): CellData[] {
  const activeIndices = getActiveTierIndices(config);
  const count = activeIndices.length;
  const N = config.triangleSubdivisions ?? 3;

  return cells.map((cell) => {
    let rank = 0;
    switch (preset) {
      case 'flat':
        rank = 0;
        break;
      case 'stepped':
        rank = cell.row % count;
        break;
      case 'pyramid':
        rank = Math.max(0, count - 1 - Math.min(count - 1, cell.row));
        break;
      case 'checker':
        rank = cell.isUpTriangle ? 0 : Math.min(1, count - 1);
        break;
      case 'wave': {
        const normRow = (cell.row / Math.max(1, N - 1)) * Math.PI * 2;
        const waveVal = (Math.sin(normRow) + 1) / 2;
        rank = Math.min(count - 1, Math.floor(waveVal * count));
        break;
      }
      case 'valley':
        rank = Math.min(count - 1, cell.row);
        break;
      case 'ridge': {
        const mid = cell.row;
        const distFromMid = Math.abs(cell.col - mid);
        rank = Math.max(0, count - 1 - (distFromMid % count));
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
