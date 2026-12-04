/**
 * systems/ribbon/defaults.ts
 * Default configuration, grid synchronization, +90° rotation handler,
 * Pattern brush assignment, and architectural fluted-track wall presets.
 */

import { CellData, GridConfig, RibbonPatternType } from '../../types/grid';
import { AnglePatternType } from '../types';

export const RIBBON_PATTERNS: RibbonPatternType[] = [
  'ribbon',
  'fan',
  'split',
  'straight',
];

// Crisp architectural light gray matte finish
export const RIBBON_DEFAULT_COLOR = '#b5bab2';

// Curated 4x4 composition inspired by the reference architectural fluted ribbon wall:
// Pairs sweeping curved tracks, corner fans, perpendicular split flutes, and continuous straight runs.
const GALLERY_4X4_MAP: Array<{ pattern: RibbonPatternType; dir: number }> = [
  // Row 0
  { pattern: 'ribbon', dir: 1 },
  { pattern: 'straight', dir: 1 },
  { pattern: 'split', dir: 0 },
  { pattern: 'straight', dir: 1 },
  // Row 1
  { pattern: 'split', dir: 1 },
  { pattern: 'fan', dir: 3 },
  { pattern: 'straight', dir: 1 },
  { pattern: 'ribbon', dir: 2 },
  // Row 2
  { pattern: 'fan', dir: 0 },
  { pattern: 'ribbon', dir: 0 },
  { pattern: 'straight', dir: 1 },
  { pattern: 'split', dir: 2 },
  // Row 3
  { pattern: 'split', dir: 3 },
  { pattern: 'ribbon', dir: 1 },
  { pattern: 'fan', dir: 1 },
  { pattern: 'fan', dir: 2 },
];

function buildPresetCell(
  col: number,
  row: number,
  cols: number,
  rows: number,
  preset: AnglePatternType,
  currentCell?: CellData
): { ribbonPattern: RibbonPatternType; angleDirection: number } {
  switch (preset) {
    case 'gallery': {
      if (cols === 4 && rows === 4) {
        const entry = GALLERY_4X4_MAP[row * 4 + col];
        if (entry) return { ribbonPattern: entry.pattern, angleDirection: entry.dir };
      }
      const mappedCol = col % 4;
      const mappedRow = row % 4;
      const entry = GALLERY_4X4_MAP[mappedRow * 4 + mappedCol];
      return {
        ribbonPattern: entry?.pattern ?? 'ribbon',
        angleDirection: entry?.dir ?? ((col + row) % 4),
      };
    }

    case 'spiral': {
      // Closed 2x2 Track Loops using Curved Ribbon bends
      const qx = col % 2;
      const qy = row % 2;
      const dir = qx === 0 && qy === 0 ? 0 : qx === 1 && qy === 0 ? 1 : qx === 1 && qy === 1 ? 2 : 3;
      return { ribbonPattern: 'ribbon', angleDirection: dir };
    }

    case 'chevron': {
      // Full Circular Medallions built from 2x2 Corner Fans
      const qx = col % 2;
      const qy = row % 2;
      const dir = qx === 0 && qy === 0 ? 0 : qx === 1 && qy === 0 ? 1 : qx === 1 && qy === 1 ? 2 : 3;
      return { ribbonPattern: 'fan', angleDirection: dir };
    }

    case 'checker': {
      // Alternating Split Flute T-junctions and Straight tracks
      const isEven = (col + row) % 2 === 0;
      return {
        ribbonPattern: isEven ? 'split' : 'straight',
        angleDirection: isEven ? (col + row * 2) % 4 : col % 2,
      };
    }

    case 'pyramid': {
      // Framed Straight border with alternating Curved Ribbon & Fan core
      const isEdge =
        (cols >= 3 && (col === 0 || col === cols - 1)) ||
        (rows >= 3 && (row === 0 || row === rows - 1));
      if (isEdge) {
        const isVert = col === 0 || col === cols - 1;
        return { ribbonPattern: 'straight', angleDirection: isVert ? 1 : 0 };
      }
      return {
        ribbonPattern: (col + row) % 2 === 0 ? 'ribbon' : 'fan',
        angleDirection: (col + row) % 4,
      };
    }

    case 'uniform':
      return {
        ribbonPattern: currentCell?.ribbonPattern ?? 'ribbon',
        angleDirection: 0,
      };

    case 'rotate-cw':
      return {
        ribbonPattern: currentCell?.ribbonPattern ?? 'ribbon',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 1) % 4,
      };

    case 'invert':
      return {
        ribbonPattern: currentCell?.ribbonPattern ?? 'ribbon',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 2) % 4,
      };

    case 'random':
    default:
      return {
        ribbonPattern: RIBBON_PATTERNS[Math.floor(Math.random() * RIBBON_PATTERNS.length)],
        angleDirection: Math.floor(Math.random() * 4),
      };
  }
}

export function buildRibbonCells(
  cols: number,
  rows: number,
  activePalette: string[],
  colorMode: GridConfig['colorAssignmentMode'] = 'manual',
  defaultColor: string = RIBBON_DEFAULT_COLOR,
  existingCells?: CellData[]
): CellData[] {
  const existingMap = new Map<string, CellData>();
  existingCells?.forEach((c) => existingMap.set(`${c.col}-${c.row}`, c));

  const cells: CellData[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const prev = existingMap.get(`${c}-${r}`);
      const seeded = buildPresetCell(c, r, cols, rows, 'gallery');
      const ribbonPattern = prev?.ribbonPattern ?? seeded.ribbonPattern;
      const angleDirection = prev?.angleDirection ?? seeded.angleDirection;
      const color =
        prev?.color ??
        (colorMode === 'by-angle'
          ? activePalette[angleDirection % activePalette.length]
          : defaultColor);

      cells.push({
        id: `ribbon-${c}-${r}`,
        col: c,
        row: r,
        heightTier: 0,
        angleDirection,
        ribbonPattern,
        color,
        active: true,
      });
    }
  }
  return cells;
}

export function getRibbonDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 4;
  const rows = 4;
  const tileSize = 140;
  const cells = buildRibbonCells(cols, rows, [RIBBON_DEFAULT_COLOR], 'manual', RIBBON_DEFAULT_COLOR);

  return {
    config: {
      panelSystem: 'ribbon',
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
      ribbonCols: cols,
      ribbonRows: rows,
      ribbonTileSize: tileSize,
      ribbonGap: 0.4,
      ribbonTrackWidth: 0.56,
      ribbonGrooveCount: 16,
      ribbonAmplitude: 2.4,
      ribbonBandStep: 2.0,
      ribbonBaseThickness: 8.0,
      ribbonGrooveProfile: 'rounded',
      ribbonActivePattern: 'ribbon',
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: RIBBON_DEFAULT_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 6,
      showDimensions: true,
      showWireframe: false,
    },
    cells,
  };
}

export function handleRibbonConfigUpdate(
  prevConfig: GridConfig,
  updates: Partial<GridConfig>,
  currentCells: CellData[],
  activePalette: string[]
): CellData[] | null {
  const nextCols = updates.ribbonCols ?? prevConfig.ribbonCols ?? 4;
  const nextRows = updates.ribbonRows ?? prevConfig.ribbonRows ?? 4;
  if (
    (updates.ribbonCols !== undefined && updates.ribbonCols !== prevConfig.ribbonCols) ||
    (updates.ribbonRows !== undefined && updates.ribbonRows !== prevConfig.ribbonRows)
  ) {
    return buildRibbonCells(
      nextCols,
      nextRows,
      activePalette,
      updates.colorAssignmentMode ?? prevConfig.colorAssignmentMode,
      updates.activeColor ?? prevConfig.activeColor ?? RIBBON_DEFAULT_COLOR,
      currentCells
    );
  }
  return null;
}

export function handleRibbonCellClick(
  cell: CellData,
  config: GridConfig,
  activePalette: string[]
): CellData {
  if (config.toolMode === 'pattern') {
    return {
      ...cell,
      ribbonPattern: config.ribbonActivePattern ?? 'ribbon',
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

export function applyRibbonPattern(
  preset: AnglePatternType,
  cells: CellData[],
  config: GridConfig,
  activePalette: string[]
): CellData[] {
  const cols = Math.max(1, Math.min(6, Math.round(config.ribbonCols ?? 4)));
  const rows = Math.max(1, Math.min(4, Math.round(config.ribbonRows ?? 4)));

  return cells.map((cell) => {
    const { ribbonPattern, angleDirection } = buildPresetCell(
      cell.col,
      cell.row,
      cols,
      rows,
      preset,
      cell
    );
    const color =
      config.colorAssignmentMode === 'by-angle'
        ? activePalette[angleDirection % activePalette.length]
        : cell.color;
    return {
      ...cell,
      ribbonPattern,
      angleDirection,
      color,
    };
  });
}
