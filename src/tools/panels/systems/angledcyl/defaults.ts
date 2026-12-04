/**
 * systems/angledcyl/defaults.ts
 * Default configuration, grid synchronization, +90° rotation handler,
 * repeatable sibling motif assignments, and curated presets for Angled Cylinder Array.
 */

import { AngledCylSiblingPattern, CellData, GridConfig } from '../../types/grid';
import { DEFAULT_LIGHT_GRAY } from '../../utils/cadPrimitives';
import { AnglePatternType } from '../types';

export const ANGLEDCYL_SIBLING_PATTERNS: AngledCylSiblingPattern[] = [
  'uniform',
  'chevron',
  'spiral',
  'radial',
];

export const ANGLEDCYL_DEFAULT_COLOR = DEFAULT_LIGHT_GRAY;
export const ANGLEDCYL_DEFAULT_BASE_COLOR = '#cbd5e1';

function buildAngledCylPresetCell(
  col: number,
  row: number,
  cols: number,
  rows: number,
  preset: AnglePatternType,
  currentCell?: CellData
): { angledCylPattern: AngledCylSiblingPattern; angleDirection: number } {
  switch (preset) {
    case 'spiral': {
      const cx = (cols - 1) * 0.5;
      const cy = (rows - 1) * 0.5;
      const right = col > cx;
      const bottom = row > cy;
      let dir = 0;
      if (!right && !bottom) dir = 1;
      else if (right && !bottom) dir = 2;
      else if (right && bottom) dir = 3;
      else dir = 0;
      return { angledCylPattern: 'spiral', angleDirection: dir };
    }

    case 'checker':
      return {
        angledCylPattern: 'uniform',
        angleDirection: (col + row) % 2 === 0 ? 0 : 2,
      };

    case 'chevron':
      return {
        angledCylPattern: 'chevron',
        angleDirection: col % 2 === 0 ? 0 : 2,
      };

    case 'pyramid': {
      const motifs: AngledCylSiblingPattern[] = ['uniform', 'chevron', 'spiral', 'radial'];
      return {
        angledCylPattern: motifs[(col + row) % motifs.length],
        angleDirection: (col + row) % 4,
      };
    }

    case 'uniform':
      return {
        angledCylPattern: currentCell?.angledCylPattern ?? 'uniform',
        angleDirection: 0,
      };

    case 'rotate-cw':
      return {
        angledCylPattern: currentCell?.angledCylPattern ?? 'uniform',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 1) % 4,
      };

    case 'invert':
      return {
        angledCylPattern: currentCell?.angledCylPattern ?? 'uniform',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 2) % 4,
      };

    case 'random':
      return {
        angledCylPattern:
          ANGLEDCYL_SIBLING_PATTERNS[
            Math.floor(Math.random() * ANGLEDCYL_SIBLING_PATTERNS.length)
          ],
        angleDirection: Math.floor(Math.random() * 4),
      };

    case 'gallery':
    default:
      return {
        angledCylPattern: 'uniform',
        angleDirection: (col + row * 2) % 4,
      };
  }
}

export function buildAngledCylCells(
  cols: number,
  rows: number,
  activePalette: string[],
  colorMode: GridConfig['colorAssignmentMode'] = 'manual',
  defaultColor: string = ANGLEDCYL_DEFAULT_COLOR,
  existingCells?: CellData[]
): CellData[] {
  const existingMap = new Map<string, CellData>();
  existingCells?.forEach((c) => existingMap.set(`${c.col}-${c.row}`, c));

  const cells: CellData[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const prev = existingMap.get(`${c}-${r}`);
      const seeded = buildAngledCylPresetCell(c, r, cols, rows, 'gallery');
      const angledCylPattern = prev?.angledCylPattern ?? seeded.angledCylPattern;
      const angleDirection = prev?.angleDirection ?? seeded.angleDirection;
      const color =
        prev?.color ??
        (colorMode === 'by-angle'
          ? activePalette[angleDirection % activePalette.length]
          : defaultColor);

      cells.push({
        id: `angledcyl-${c}-${r}`,
        col: c,
        row: r,
        heightTier: 0,
        angleDirection,
        angledCylPattern,
        color,
        active: true,
      });
    }
  }
  return cells;
}

/**
 * Default Preset: Architectural Slant ★
 * 3×3 matrix · 150 mm · Aligned 5×5 cylinders · Ø22mm · H12mm · 30° cut @ 45° · 0.6mm bevel
 */
export function getAngledCylDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 3;
  const rows = 3;
  const tileSize = 150;
  const cells = buildAngledCylCells(
    cols,
    rows,
    [ANGLEDCYL_DEFAULT_COLOR],
    'manual',
    ANGLEDCYL_DEFAULT_COLOR
  );

  return {
    config: {
      panelSystem: 'angledcyl',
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
      cutAngle: 30.0,
      cubeBaseHeight: 12.0,
      acCols: cols,
      acRows: rows,
      acTileSize: tileSize,
      acGap: 0.4,
      acBaseThickness: 7.5,
      acBorderMargin: 0.0,
      acCornerRadius: 0.0,
      acContinuityMode: 'rotatable',
      acActivePattern: 'uniform',
      acCellCols: 5,
      acCellRows: 5,
      acEqualSpacing: true,
      acDiameter: 22.0,
      acCylinderHeight: 12.0,
      acCutAngle: 30.0,
      acRotation: 45.0,
      acBevel: 0.6,
      acSplitMode: 'unified',
      acBaseColor: ANGLEDCYL_DEFAULT_BASE_COLOR,
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: ANGLEDCYL_DEFAULT_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 6,
      showDimensions: true,
      showWireframe: false,
    },
    cells,
  };
}

export function handleAngledCylConfigUpdate(
  prevConfig: GridConfig,
  updates: Partial<GridConfig>,
  currentCells: CellData[],
  activePalette: string[]
): CellData[] | null {
  const nextCols = updates.acCols ?? prevConfig.acCols ?? 3;
  const nextRows = updates.acRows ?? prevConfig.acRows ?? 3;
  if (
    (updates.acCols !== undefined && updates.acCols !== prevConfig.acCols) ||
    (updates.acRows !== undefined && updates.acRows !== prevConfig.acRows)
  ) {
    return buildAngledCylCells(
      nextCols,
      nextRows,
      activePalette,
      updates.colorAssignmentMode ?? prevConfig.colorAssignmentMode,
      ANGLEDCYL_DEFAULT_COLOR,
      currentCells
    );
  }
  return null;
}

export function handleAngledCylCellClick(
  cell: CellData,
  config: GridConfig,
  activePalette: string[]
): CellData {
  if (config.toolMode === 'pattern') {
    return {
      ...cell,
      angledCylPattern: config.acActivePattern ?? 'uniform',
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

export function applyAngledCylPattern(
  preset: AnglePatternType,
  cells: CellData[],
  config: GridConfig,
  activePalette: string[]
): CellData[] {
  const cols = Math.max(1, Math.min(5, Math.round(config.acCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.acRows ?? 3)));

  return cells.map((cell) => {
    const seeded = buildAngledCylPresetCell(cell.col, cell.row, cols, rows, preset, cell);
    const color =
      config.colorAssignmentMode === 'by-angle'
        ? activePalette[seeded.angleDirection % activePalette.length]
        : cell.color;
    return {
      ...cell,
      angledCylPattern: seeded.angledCylPattern,
      angleDirection: seeded.angleDirection,
      color,
    };
  });
}
