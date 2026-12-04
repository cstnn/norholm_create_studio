/**
 * systems/lattice/defaults.ts
 * Default configuration, grid synchronization, +90° click handler, and multi-pattern
 * wall presets for the Truchet Fin Lattice modular wall tile system.
 */

import { CellData, GridConfig, LatticePatternType } from '../../types/grid';
import { DEFAULT_LIGHT_GRAY } from '../../utils/cadPrimitives';
import { AnglePatternType } from '../types';

export const LATTICE_PATTERNS: LatticePatternType[] = [
  'diagonal',
  'chevron',
  'arc',
  'straight',
];

function buildPresetCell(
  col: number,
  row: number,
  cols: number,
  rows: number,
  preset: AnglePatternType,
  currentCell?: CellData
): { patternType: LatticePatternType; angleDirection: number } {
  const idx = col + row * cols;

  switch (preset) {
    case 'gallery': {
      // Architectural framed wave inspired by panoramic slat wall compositions:
      // Outer left/right columns use diagonal/chevron framing, center forms flowing concentric arcs.
      const isLeft = col === 0;
      const isRight = col === cols - 1;
      const isTop = row === 0;
      const isBottom = row === rows - 1;

      if (cols >= 3 && (isLeft || isRight)) {
        if (isLeft && isTop) return { patternType: 'diagonal', angleDirection: 0 };
        if (isLeft && isBottom) return { patternType: 'diagonal', angleDirection: 1 };
        if (isRight && isTop) return { patternType: 'diagonal', angleDirection: 1 };
        if (isRight && isBottom) return { patternType: 'diagonal', angleDirection: 0 };
        return { patternType: 'chevron', angleDirection: isLeft ? 0 : 2 };
      }
      // Flowing serpentine / ripple arc center
      const waveDir = (col + row * 2) % 4;
      return {
        patternType: idx % 5 === 2 ? 'chevron' : 'arc',
        angleDirection: waveDir,
      };
    }

    case 'spiral': {
      // 2x2 Concentric Rosette Rings built from Quarter-Arcs
      const qx = col % 2;
      const qy = row % 2;
      // Rotate SE corner (0°) toward shared center of each 2x2 quad:
      // (0,0)->SE(0°=0), (1,0)->SW(90°=1), (1,1)->NW(180°=2), (0,1)->NE(270°=3)
      const ringDir = qx === 0 && qy === 0 ? 0 : qx === 1 && qy === 0 ? 1 : qx === 1 && qy === 1 ? 2 : 3;
      return { patternType: 'arc', angleDirection: ringDir };
    }

    case 'chevron': {
      // Repeating herringbone / diamond chevron bends
      const dir = (col + row) % 2 === 0 ? (col % 2 === 0 ? 0 : 1) : col % 2 === 0 ? 3 : 2;
      return { patternType: 'chevron', angleDirection: dir };
    }

    case 'checker': {
      // Woven diagonal + straight architectural grille
      const isDiag = (col + row) % 2 === 0;
      return {
        patternType: isDiag ? 'diagonal' : 'straight',
        angleDirection: (col + row) % 2,
      };
    }

    case 'pyramid': {
      // Framed diamond echo mixing diagonal border + interior chevrons
      const isEdge = col === 0 || col === cols - 1 || row === 0 || row === rows - 1;
      return {
        patternType: isEdge ? 'diagonal' : 'chevron',
        angleDirection: (col < cols / 2 ? 0 : 1) ^ (row < rows / 2 ? 0 : 2),
      };
    }

    case 'uniform':
      return {
        patternType: currentCell?.patternType ?? 'arc',
        angleDirection: 0,
      };

    case 'rotate-cw':
      return {
        patternType: currentCell?.patternType ?? 'arc',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 1) % 4,
      };

    case 'invert':
      return {
        patternType: currentCell?.patternType ?? 'arc',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 2) % 4,
      };

    case 'random':
    default:
      return {
        patternType: LATTICE_PATTERNS[Math.floor(Math.random() * LATTICE_PATTERNS.length)],
        angleDirection: Math.floor(Math.random() * 4),
      };
  }
}

export function buildLatticeCells(
  cols: number,
  rows: number,
  activePalette: string[],
  colorMode: GridConfig['colorAssignmentMode'] = 'manual',
  defaultColor: string = DEFAULT_LIGHT_GRAY,
  existingCells?: CellData[]
): CellData[] {
  const existingMap = new Map<string, CellData>();
  existingCells?.forEach((c) => existingMap.set(`${c.col}-${c.row}`, c));

  const cells: CellData[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const prev = existingMap.get(`${c}-${r}`);
      const seeded = buildPresetCell(c, r, cols, rows, 'gallery');
      const patternType = prev?.patternType ?? seeded.patternType;
      const angleDirection = prev?.angleDirection ?? seeded.angleDirection;
      const color =
        prev?.color ??
        (colorMode === 'by-angle'
          ? activePalette[angleDirection % activePalette.length]
          : defaultColor);

      cells.push({
        id: `lattice-${c}-${r}`,
        col: c,
        row: r,
        heightTier: 0,
        angleDirection,
        patternType,
        color,
        active: true,
      });
    }
  }
  return cells;
}

export function getLatticeDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 4;
  const rows = 2;
  const tileSize = 140;
  const defaultColor = DEFAULT_LIGHT_GRAY;
  const cells = buildLatticeCells(cols, rows, [defaultColor], 'manual', defaultColor);

  return {
    config: {
      panelSystem: 'lattice',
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
      showConnectorCross: true,
      heightTiers: [10, 20, 30, 40],
      enableTier2: false,
      enableTier3: false,
      enableTier4: false,
      cutAngle: 25.0,
      cubeBaseHeight: 20.0,
      latticeCols: cols,
      latticeRows: rows,
      latticeTileSize: tileSize,
      latticeGap: 0.4,
      latticeBackingMode: 'open',
      latticeFinCount: 5,
      latticeFinThickness: 2.2,
      latticeFinHeight: 20.0,
      latticeBaseThickness: 4.0,
      latticeActivePattern: 'arc',
      latticeConnectorArmLen: 11.0,
      latticeConnectorArmWidth: 4.4,
      latticeConnectorHeight: 6.0,
      latticeConnectorTolerance: 0.15,
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: defaultColor,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 4,
      showDimensions: true,
      showWireframe: false,
    },
    cells,
  };
}

export function handleLatticeConfigUpdate(
  prevConfig: GridConfig,
  updates: Partial<GridConfig>,
  currentCells: CellData[],
  activePalette: string[]
): CellData[] | null {
  const nextCols = updates.latticeCols ?? prevConfig.latticeCols ?? 4;
  const nextRows = updates.latticeRows ?? prevConfig.latticeRows ?? 2;
  if (
    (updates.latticeCols !== undefined && updates.latticeCols !== prevConfig.latticeCols) ||
    (updates.latticeRows !== undefined && updates.latticeRows !== prevConfig.latticeRows)
  ) {
    return buildLatticeCells(
      nextCols,
      nextRows,
      activePalette,
      updates.colorAssignmentMode ?? prevConfig.colorAssignmentMode,
      updates.activeColor ?? prevConfig.activeColor ?? DEFAULT_LIGHT_GRAY,
      currentCells
    );
  }
  return null;
}

export function handleLatticeCellClick(
  cell: CellData,
  config: GridConfig,
  activePalette: string[]
): CellData {
  if (config.toolMode === 'pattern') {
    return {
      ...cell,
      patternType: config.latticeActivePattern ?? 'arc',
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

export function applyLatticePattern(
  preset: AnglePatternType,
  cells: CellData[],
  config: GridConfig,
  activePalette: string[]
): CellData[] {
  const cols = Math.max(1, Math.min(6, Math.round(config.latticeCols ?? 4)));
  const rows = Math.max(1, Math.min(4, Math.round(config.latticeRows ?? 2)));

  return cells.map((cell) => {
    const { patternType, angleDirection } = buildPresetCell(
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
      patternType,
      angleDirection,
      color,
    };
  });
}
