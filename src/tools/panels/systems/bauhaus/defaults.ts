/**
 * systems/bauhaus/defaults.ts
 * Default configuration, grid synchronization, +90° rotation handler,
 * 6-primitive building-block brush assignment, and modernist relief presets.
 */

import { BauhausShapeType, CellData, GridConfig } from '../../types/grid';
import { AnglePatternType } from '../types';

export const BAUHAUS_SHAPES: BauhausShapeType[] = [
  'circle',
  'semicircle',
  'quarter',
  'triangle',
  'rectangle',
  'bars',
];

// Clean architectural light gray defaults (supports two-tone AMS)
export const BAUHAUS_DEFAULT_BASE_COLOR = '#cbd5e1';
export const BAUHAUS_DEFAULT_SHAPE_COLOR = '#bfc4bd';

// Curated 4x4 composition inspired by modernist architectural relief tiles:
// Combines Quarter-Circles, Rectangles, Parallel Bars, Triangles, Semicircles, and Circles.
const GALLERY_4X4_MAP: Array<{
  shape: BauhausShapeType;
  dir: number;
  nx?: number;
  ny?: number;
  size?: number;
  barCount?: number;
}> = [
  // Row 0
  { shape: 'quarter', dir: 1 },
  { shape: 'rectangle', dir: 0, size: 1.0 },
  { shape: 'rectangle', dir: 0, nx: 0.34, ny: 0.34, size: 0.52 },
  { shape: 'quarter', dir: 2 },
  // Row 1
  { shape: 'bars', dir: 0, barCount: 3 },
  { shape: 'circle', dir: 0, size: 1.0 },
  { shape: 'rectangle', dir: 1, nx: 0.66, ny: 0.66, size: 0.52 },
  { shape: 'triangle', dir: 1 },
  // Row 2
  { shape: 'triangle', dir: 0 },
  { shape: 'quarter', dir: 2 },
  { shape: 'quarter', dir: 1 },
  { shape: 'triangle', dir: 3 },
  // Row 3
  { shape: 'triangle', dir: 2 },
  { shape: 'quarter', dir: 3 },
  { shape: 'quarter', dir: 0 },
  { shape: 'semicircle', dir: 0 },
];

function buildPresetCell(
  col: number,
  row: number,
  cols: number,
  rows: number,
  preset: AnglePatternType,
  currentCell?: CellData
): {
  bauhausShape: BauhausShapeType;
  angleDirection: number;
  bauhausNx: number;
  bauhausNy: number;
  bauhausSize: number;
  bauhausBarCount: number;
} {
  switch (preset) {
    case 'gallery': {
      const entry = GALLERY_4X4_MAP[(row % 4) * 4 + (col % 4)];
      return {
        bauhausShape: entry?.shape ?? 'quarter',
        angleDirection: entry?.dir ?? ((col + row) % 4),
        bauhausNx: entry?.nx ?? 0.5,
        bauhausNy: entry?.ny ?? 0.5,
        bauhausSize: entry?.size ?? 1.0,
        bauhausBarCount: entry?.barCount ?? 4,
      };
    }

    case 'spiral': {
      // 2x2 Quarter-Circle Medallions forming full concentric discs across seams
      const qx = col % 2;
      const qy = row % 2;
      const dir = qx === 0 && qy === 0 ? 2 : qx === 1 && qy === 0 ? 3 : qx === 1 && qy === 1 ? 0 : 1;
      return {
        bauhausShape: 'quarter',
        angleDirection: dir,
        bauhausNx: 0.5,
        bauhausNy: 0.5,
        bauhausSize: 1.0,
        bauhausBarCount: 4,
      };
    }

    case 'chevron': {
      // Alternating opposing Semicircles creating wave crests
      const isEven = (col + row) % 2 === 0;
      return {
        bauhausShape: 'semicircle',
        angleDirection: isEven ? 0 : 2,
        bauhausNx: 0.5,
        bauhausNy: 0.5,
        bauhausSize: 1.0,
        bauhausBarCount: 4,
      };
    }

    case 'checker': {
      // Diagonal Triangles & Parallel Bars checkerboard rhythm
      const isEven = (col + row) % 2 === 0;
      return {
        bauhausShape: isEven ? 'triangle' : 'bars',
        angleDirection: isEven ? (col + row * 2) % 4 : col % 2,
        bauhausNx: 0.5,
        bauhausNy: 0.5,
        bauhausSize: 1.0,
        bauhausBarCount: 4,
      };
    }

    case 'pyramid': {
      // Framed Parallel Bars border with centered Circles + Rectangles core
      const isEdge =
        (cols >= 3 && (col === 0 || col === cols - 1)) ||
        (rows >= 3 && (row === 0 || row === rows - 1));
      if (isEdge) {
        const isVert = col === 0 || col === cols - 1;
        return {
          bauhausShape: 'bars',
          angleDirection: isVert ? 0 : 1,
          bauhausNx: 0.5,
          bauhausNy: 0.5,
          bauhausSize: 1.0,
          bauhausBarCount: 4,
        };
      }
      return {
        bauhausShape: (col + row) % 2 === 0 ? 'circle' : 'rectangle',
        angleDirection: (col + row) % 4,
        bauhausNx: 0.5,
        bauhausNy: 0.5,
        bauhausSize: 1.0,
        bauhausBarCount: 4,
      };
    }

    case 'uniform':
      return {
        bauhausShape: currentCell?.bauhausShape ?? 'quarter',
        angleDirection: 0,
        bauhausNx: currentCell?.bauhausNx ?? 0.5,
        bauhausNy: currentCell?.bauhausNy ?? 0.5,
        bauhausSize: currentCell?.bauhausSize ?? 1.0,
        bauhausBarCount: currentCell?.bauhausBarCount ?? 4,
      };

    case 'rotate-cw':
      return {
        bauhausShape: currentCell?.bauhausShape ?? 'quarter',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 1) % 4,
        bauhausNx: currentCell?.bauhausNx ?? 0.5,
        bauhausNy: currentCell?.bauhausNy ?? 0.5,
        bauhausSize: currentCell?.bauhausSize ?? 1.0,
        bauhausBarCount: currentCell?.bauhausBarCount ?? 4,
      };

    case 'invert':
      return {
        bauhausShape: currentCell?.bauhausShape ?? 'quarter',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 2) % 4,
        bauhausNx: currentCell?.bauhausNx ?? 0.5,
        bauhausNy: currentCell?.bauhausNy ?? 0.5,
        bauhausSize: currentCell?.bauhausSize ?? 1.0,
        bauhausBarCount: currentCell?.bauhausBarCount ?? 4,
      };

    case 'random':
    default:
      return {
        bauhausShape: BAUHAUS_SHAPES[Math.floor(Math.random() * BAUHAUS_SHAPES.length)],
        angleDirection: Math.floor(Math.random() * 4),
        bauhausNx: 0.5,
        bauhausNy: 0.5,
        bauhausSize: 1.0,
        bauhausBarCount: 4,
      };
  }
}

export function buildBauhausCells(
  cols: number,
  rows: number,
  activePalette: string[],
  colorMode: GridConfig['colorAssignmentMode'] = 'manual',
  defaultColor: string = BAUHAUS_DEFAULT_SHAPE_COLOR,
  existingCells?: CellData[]
): CellData[] {
  const existingMap = new Map<string, CellData>();
  existingCells?.forEach((c) => existingMap.set(`${c.col}-${c.row}`, c));

  const cells: CellData[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const prev = existingMap.get(`${c}-${r}`);
      const seeded = buildPresetCell(c, r, cols, rows, 'gallery');
      const bauhausShape = prev?.bauhausShape ?? seeded.bauhausShape;
      const angleDirection = prev?.angleDirection ?? seeded.angleDirection;
      const color =
        prev?.color ??
        (colorMode === 'by-angle'
          ? activePalette[angleDirection % activePalette.length]
          : defaultColor);

      cells.push({
        id: `bauhaus-${c}-${r}`,
        col: c,
        row: r,
        heightTier: 0,
        angleDirection,
        bauhausShape,
        bauhausNx: prev?.bauhausNx ?? seeded.bauhausNx,
        bauhausNy: prev?.bauhausNy ?? seeded.bauhausNy,
        bauhausSize: prev?.bauhausSize ?? seeded.bauhausSize,
        bauhausRelief: prev?.bauhausRelief,
        bauhausBarCount: prev?.bauhausBarCount ?? seeded.bauhausBarCount,
        color,
        active: true,
      });
    }
  }
  return cells;
}

export function getBauhausDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 4;
  const rows = 4;
  const tileSize = 150;
  const cells = buildBauhausCells(
    cols,
    rows,
    [BAUHAUS_DEFAULT_SHAPE_COLOR],
    'manual',
    BAUHAUS_DEFAULT_SHAPE_COLOR
  );

  return {
    config: {
      panelSystem: 'bauhaus',
      dimensions: {
        width: tileSize,
        depth: tileSize,
        pitch: tileSize,
        outerRim: 1.0,
        dividerWidth: 2.0,
        wallHeight: 3.0,
        floorHeight: 2.5,
      },
      mode: 'modular',
      tolerance: 0.10,
      connectorTolerance: 0.15,
      showConnectorCross: false,
      showHexConnector: true,
      hexConnectorDepth: 8.0,
      hexConnectorNeck: 6.0,
      hexConnectorWidth: 14.0,
      hexConnectorHeight: 5.5,
      hexConnectorTolerance: 0.15,
      heightTiers: [10, 20, 30, 40],
      enableTier2: false,
      enableTier3: false,
      enableTier4: false,
      cutAngle: 25.0,
      cubeBaseHeight: 12.4,
      bauhausCols: cols,
      bauhausRows: rows,
      bauhausTileSize: tileSize,
      bauhausGap: 0.4,
      bauhausBaseThickness: 8.0,
      bauhausRelief: 8.0,
      bauhausBevel: 0.8,
      bauhausBaseColor: BAUHAUS_DEFAULT_BASE_COLOR,
      bauhausActiveShape: 'quarter',
      bauhausSelectedCellId: 'bauhaus-0-0',
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: BAUHAUS_DEFAULT_SHAPE_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 6,
      showDimensions: true,
      showWireframe: false,
    },
    cells,
  };
}

export function handleBauhausConfigUpdate(
  prevConfig: GridConfig,
  updates: Partial<GridConfig>,
  currentCells: CellData[],
  activePalette: string[]
): CellData[] | null {
  const nextCols = updates.bauhausCols ?? prevConfig.bauhausCols ?? 4;
  const nextRows = updates.bauhausRows ?? prevConfig.bauhausRows ?? 4;
  if (
    (updates.bauhausCols !== undefined && updates.bauhausCols !== prevConfig.bauhausCols) ||
    (updates.bauhausRows !== undefined && updates.bauhausRows !== prevConfig.bauhausRows)
  ) {
    return buildBauhausCells(
      nextCols,
      nextRows,
      activePalette,
      updates.colorAssignmentMode ?? prevConfig.colorAssignmentMode,
      BAUHAUS_DEFAULT_SHAPE_COLOR,
      currentCells
    );
  }
  return null;
}

export function handleBauhausCellClick(
  cell: CellData,
  config: GridConfig,
  activePalette: string[]
): CellData {
  if (config.toolMode === 'pattern') {
    return {
      ...cell,
      bauhausShape: config.bauhausActiveShape ?? 'quarter',
    };
  }
  const currentDir = cell.angleDirection ?? 0;
  const nextDir = (currentDir + 1) % 4;
  const newColor =
    config.colorAssignmentMode === 'by-angle'
      ? activePalette[nextDir % activePalette.length]
      : cell.color;
  return { ...cell, angleDirection: nextDir, color: newColor };
}

export function applyBauhausPattern(
  preset: AnglePatternType,
  cells: CellData[],
  config: GridConfig,
  activePalette: string[]
): CellData[] {
  const cols = Math.max(1, Math.min(6, Math.round(config.bauhausCols ?? 4)));
  const rows = Math.max(1, Math.min(4, Math.round(config.bauhausRows ?? 4)));

  return cells.map((cell) => {
    const seeded = buildPresetCell(cell.col, cell.row, cols, rows, preset, cell);
    const color =
      config.colorAssignmentMode === 'by-angle'
        ? activePalette[seeded.angleDirection % activePalette.length]
        : cell.color;
    return {
      ...cell,
      bauhausShape: seeded.bauhausShape,
      angleDirection: seeded.angleDirection,
      bauhausNx: seeded.bauhausNx,
      bauhausNy: seeded.bauhausNy,
      bauhausSize: seeded.bauhausSize,
      bauhausBarCount: seeded.bauhausBarCount,
      color,
    };
  });
}
