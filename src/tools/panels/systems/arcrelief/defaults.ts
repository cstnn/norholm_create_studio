/**
 * systems/arcrelief/defaults.ts
 * Default configuration, grid synchronization, +90° click handler, Pattern brush,
 * and photo-inspired architectural wall compositions for the Concentric Arc Relief system.
 */

import { ArcReliefPatternType, CellData, GridConfig } from '../../types/grid';
import { AnglePatternType } from '../types';

export const ARC_RELIEF_PATTERNS: ArcReliefPatternType[] = [
  'quarter',
  'twin',
  'arch',
  'straight',
];

// Default architectural light gray matte finish
export const ARC_DEFAULT_COLOR = '#bfc4bd';

// Curated 4×3 composition inspired by the reference architectural relief wall photo:
// Pairs quarter-arc sweeps, edge semi-arch domes, opposing Truchet twin-arcs, and parallel ribs
// with exact edge-port alignment across seams.
const GALLERY_4X3_MAP: Array<{ pattern: ArcReliefPatternType; dir: number }> = [
  // Row 0
  { pattern: 'quarter', dir: 0 },
  { pattern: 'arch', dir: 0 },
  { pattern: 'quarter', dir: 1 },
  { pattern: 'straight', dir: 0 },
  // Row 1
  { pattern: 'straight', dir: 1 },
  { pattern: 'twin', dir: 0 },
  { pattern: 'arch', dir: 2 },
  { pattern: 'quarter', dir: 3 },
  // Row 2
  { pattern: 'quarter', dir: 3 },
  { pattern: 'quarter', dir: 2 },
  { pattern: 'twin', dir: 1 },
  { pattern: 'arch', dir: 1 },
];

function buildPresetCell(
  col: number,
  row: number,
  cols: number,
  rows: number,
  preset: AnglePatternType,
  currentCell?: CellData
): { arcPattern: ArcReliefPatternType; angleDirection: number } {
  switch (preset) {
    case 'gallery': {
      if (cols === 4 && rows === 3) {
        const entry = GALLERY_4X3_MAP[row * 4 + col];
        if (entry) return { arcPattern: entry.pattern, angleDirection: entry.dir };
      }
      const mappedCol = col % 4;
      const mappedRow = row % 3;
      const entry = GALLERY_4X3_MAP[mappedRow * 4 + mappedCol];
      return {
        arcPattern: entry?.pattern ?? 'quarter',
        angleDirection: entry?.dir ?? ((col + row) % 4),
      };
    }

    case 'spiral': {
      // 2x2 Concentric Bullseye Rosette Ripples from Quarter-Arcs
      const qx = col % 2;
      const qy = row % 2;
      const dir = qx === 0 && qy === 0 ? 0 : qx === 1 && qy === 0 ? 1 : qx === 1 && qy === 1 ? 2 : 3;
      return { arcPattern: 'quarter', angleDirection: dir };
    }

    case 'chevron': {
      // Flowing serpentine S-curve Truchet Labyrinth using opposing Twin-Arcs
      const dir = (col + row) % 2;
      return { arcPattern: 'twin', angleDirection: dir };
    }

    case 'checker': {
      // Interlocking Edge Semi-Arches forming full circular bullseyes across seams
      const dir = row % 2 === 0 ? (col % 2 === 0 ? 0 : 2) : col % 2 === 0 ? 2 : 0;
      return { arcPattern: 'arch', angleDirection: dir };
    }

    case 'pyramid': {
      // Framed Straight Rib Border around sweeping Quarter-Arc center
      const isBorder =
        (cols >= 3 && (col === 0 || col === cols - 1)) ||
        (rows >= 3 && (row === 0 || row === rows - 1));
      if (isBorder) {
        const isVert = col === 0 || col === cols - 1;
        return { arcPattern: 'straight', angleDirection: isVert ? 1 : 0 };
      }
      return {
        arcPattern: (col + row) % 2 === 0 ? 'quarter' : 'twin',
        angleDirection: (col + row * 2) % 4,
      };
    }

    case 'uniform':
      return {
        arcPattern: currentCell?.arcPattern ?? 'quarter',
        angleDirection: 0,
      };

    case 'rotate-cw':
      return {
        arcPattern: currentCell?.arcPattern ?? 'quarter',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 1) % 4,
      };

    case 'invert':
      return {
        arcPattern: currentCell?.arcPattern ?? 'quarter',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 2) % 4,
      };

    case 'random':
    default:
      return {
        arcPattern: ARC_RELIEF_PATTERNS[Math.floor(Math.random() * ARC_RELIEF_PATTERNS.length)],
        angleDirection: Math.floor(Math.random() * 4),
      };
  }
}

export function buildArcReliefCells(
  cols: number,
  rows: number,
  activePalette: string[],
  colorMode: GridConfig['colorAssignmentMode'] = 'manual',
  defaultColor: string = ARC_DEFAULT_COLOR,
  existingCells?: CellData[]
): CellData[] {
  const existingMap = new Map<string, CellData>();
  existingCells?.forEach((c) => existingMap.set(`${c.col}-${c.row}`, c));

  const cells: CellData[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const prev = existingMap.get(`${c}-${r}`);
      const seeded = buildPresetCell(c, r, cols, rows, 'gallery');
      const arcPattern = prev?.arcPattern ?? seeded.arcPattern;
      const angleDirection = prev?.angleDirection ?? seeded.angleDirection;
      const color =
        prev?.color ??
        (colorMode === 'by-angle'
          ? activePalette[angleDirection % activePalette.length]
          : defaultColor);

      cells.push({
        id: `arcrelief-${c}-${r}`,
        col: c,
        row: r,
        heightTier: 0,
        angleDirection,
        arcPattern,
        color,
        active: true,
      });
    }
  }
  return cells;
}

export function getArcReliefDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 4;
  const rows = 3;
  const tileSize = 140;
  const cells = buildArcReliefCells(cols, rows, [ARC_DEFAULT_COLOR], 'manual', ARC_DEFAULT_COLOR);

  return {
    config: {
      panelSystem: 'arcrelief',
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
      cubeBaseHeight: 12.5,
      arcCols: cols,
      arcRows: rows,
      arcTileSize: tileSize,
      arcGap: 0.4,
      arcRibCount: 4,
      arcRibDepth: 4.5,
      arcBaseThickness: 8.0,
      arcRibProfile: 'rounded',
      arcGrooveRatio: 0.28,
      arcActivePattern: 'quarter',
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: ARC_DEFAULT_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 6,
      showDimensions: true,
      showWireframe: false,
    },
    cells,
  };
}

export function handleArcReliefConfigUpdate(
  prevConfig: GridConfig,
  updates: Partial<GridConfig>,
  currentCells: CellData[],
  activePalette: string[]
): CellData[] | null {
  const nextCols = updates.arcCols ?? prevConfig.arcCols ?? 4;
  const nextRows = updates.arcRows ?? prevConfig.arcRows ?? 3;
  if (
    (updates.arcCols !== undefined && updates.arcCols !== prevConfig.arcCols) ||
    (updates.arcRows !== undefined && updates.arcRows !== prevConfig.arcRows)
  ) {
    return buildArcReliefCells(
      nextCols,
      nextRows,
      activePalette,
      updates.colorAssignmentMode ?? prevConfig.colorAssignmentMode,
      updates.activeColor ?? prevConfig.activeColor ?? ARC_DEFAULT_COLOR,
      currentCells
    );
  }
  return null;
}

export function handleArcReliefCellClick(
  cell: CellData,
  config: GridConfig,
  activePalette: string[]
): CellData {
  if (config.toolMode === 'pattern') {
    return {
      ...cell,
      arcPattern: config.arcActivePattern ?? 'quarter',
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

export function applyArcReliefPattern(
  preset: AnglePatternType,
  cells: CellData[],
  config: GridConfig,
  activePalette: string[]
): CellData[] {
  const cols = Math.max(1, Math.min(6, Math.round(config.arcCols ?? 4)));
  const rows = Math.max(1, Math.min(4, Math.round(config.arcRows ?? 3)));

  return cells.map((cell) => {
    const { arcPattern, angleDirection } = buildPresetCell(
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
      arcPattern,
      angleDirection,
      color,
    };
  });
}
