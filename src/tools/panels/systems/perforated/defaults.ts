/**
 * systems/perforated/defaults.ts
 * Default configuration, grid synchronization, +90° rotation handler,
 * rotatable sibling pattern assignment, and curated Perforated Gradient presets.
 */

import { CellData, GridConfig, PerforatedSiblingPattern } from '../../types/grid';
import { AnglePatternType } from '../types';

export const PERFORATED_SIBLING_PATTERNS: PerforatedSiblingPattern[] = [
  'diagonal',
  'corner',
  'radial',
  'split',
];

export const PERFORATED_DEFAULT_COLOR = '#bfc4bd';
export const PERFORATED_DEFAULT_BASE_COLOR = '#1e293b';

function buildPerforatedPresetCell(
  col: number,
  row: number,
  cols: number,
  rows: number,
  preset: AnglePatternType,
  currentCell?: CellData
): { perforatedPattern: PerforatedSiblingPattern; angleDirection: number } {
  switch (preset) {
    case 'spiral': {
      // 4-tile radial sunburst medallion arranged by quadrant
      const cx = (cols - 1) * 0.5;
      const cy = (rows - 1) * 0.5;
      const right = col > cx;
      const bottom = row > cy;
      let dir = 0;
      if (!right && !bottom) dir = 1;
      else if (right && !bottom) dir = 2;
      else if (right && bottom) dir = 3;
      else dir = 0;
      return { perforatedPattern: 'corner', angleDirection: dir };
    }

    case 'checker': {
      const isEven = (col + row) % 2 === 0;
      return {
        perforatedPattern: isEven ? 'diagonal' : 'split',
        angleDirection: (col + row) % 4,
      };
    }

    case 'chevron': {
      return {
        perforatedPattern: 'diagonal',
        angleDirection: col % 2 === 0 ? 0 : 1,
      };
    }

    case 'pyramid': {
      const motifs: PerforatedSiblingPattern[] = ['diagonal', 'corner', 'radial', 'split'];
      return {
        perforatedPattern: motifs[(col + row) % motifs.length],
        angleDirection: (col * 2 + row) % 4,
      };
    }

    case 'uniform':
      return {
        perforatedPattern: currentCell?.perforatedPattern ?? 'diagonal',
        angleDirection: 0,
      };

    case 'rotate-cw':
      return {
        perforatedPattern: currentCell?.perforatedPattern ?? 'diagonal',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 1) % 4,
      };

    case 'invert':
      return {
        perforatedPattern: currentCell?.perforatedPattern ?? 'diagonal',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 2) % 4,
      };

    case 'random':
      return {
        perforatedPattern:
          PERFORATED_SIBLING_PATTERNS[
            Math.floor(Math.random() * PERFORATED_SIBLING_PATTERNS.length)
          ],
        angleDirection: Math.floor(Math.random() * 4),
      };

    case 'gallery':
    default: {
      // Pinwheel-rotated diagonal sweep matching architectural acoustic mosaic compositions
      return {
        perforatedPattern: 'diagonal',
        angleDirection: (col + row) % 4,
      };
    }
  }
}

export function buildPerforatedCells(
  cols: number,
  rows: number,
  activePalette: string[],
  colorMode: GridConfig['colorAssignmentMode'] = 'manual',
  defaultColor: string = PERFORATED_DEFAULT_COLOR,
  existingCells?: CellData[]
): CellData[] {
  const existingMap = new Map<string, CellData>();
  existingCells?.forEach((c) => existingMap.set(`${c.col}-${c.row}`, c));

  const cells: CellData[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const prev = existingMap.get(`${c}-${r}`);
      const seeded = buildPerforatedPresetCell(c, r, cols, rows, 'gallery');
      const perforatedPattern = prev?.perforatedPattern ?? seeded.perforatedPattern;
      const angleDirection = prev?.angleDirection ?? seeded.angleDirection;
      const color =
        prev?.color ??
        (colorMode === 'by-angle'
          ? activePalette[angleDirection % activePalette.length]
          : defaultColor);

      cells.push({
        id: `perforated-${c}-${r}`,
        col: c,
        row: r,
        heightTier: 0,
        angleDirection,
        perforatedPattern,
        color,
        active: true,
      });
    }
  }
  return cells;
}

/**
 * Default Preset: Diagonal Circle Sweep ★
 * 3×3 matrix · 150 mm · 10×10 divisions · Circle · Linear · Blind recesses · 2..17mm @ 45°
 */
export function getPerforatedDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 3;
  const rows = 3;
  const tileSize = 150;
  const cells = buildPerforatedCells(
    cols,
    rows,
    [PERFORATED_DEFAULT_COLOR],
    'manual',
    PERFORATED_DEFAULT_COLOR
  );

  return {
    config: {
      panelSystem: 'perforated',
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
      cubeBaseHeight: 10.0,
      perforatedCols: cols,
      perforatedRows: rows,
      perforatedTileSize: tileSize,
      perforatedGap: 0.4,
      perforatedContinuityMode: 'rotatable',
      perforatedShape: 'circle',
      perforatedGradientType: 'linear',
      perforatedConstruction: 'blind',
      perforatedDivisions: 10,
      perforatedMinOpening: 2.0,
      perforatedMaxOpening: 17.0,
      perforatedDirection: 45,
      perforatedRandomness: 0.0,
      perforatedSeed: 2048,
      perforatedInvert: false,
      perforatedPanelThickness: 10.0,
      perforatedPocketDepth: 4.5,
      perforatedMinWeb: 1.6,
      perforatedRimChamfer: 0.25,
      perforatedSplitMode: 'unified',
      perforatedBaseColor: PERFORATED_DEFAULT_BASE_COLOR,
      perforatedActivePattern: 'diagonal',
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: PERFORATED_DEFAULT_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 6,
      showDimensions: true,
      showWireframe: false,
    },
    cells,
  };
}

export function handlePerforatedConfigUpdate(
  prevConfig: GridConfig,
  updates: Partial<GridConfig>,
  currentCells: CellData[],
  activePalette: string[]
): CellData[] | null {
  const nextCols = updates.perforatedCols ?? prevConfig.perforatedCols ?? 3;
  const nextRows = updates.perforatedRows ?? prevConfig.perforatedRows ?? 3;
  if (
    (updates.perforatedCols !== undefined && updates.perforatedCols !== prevConfig.perforatedCols) ||
    (updates.perforatedRows !== undefined && updates.perforatedRows !== prevConfig.perforatedRows)
  ) {
    return buildPerforatedCells(
      nextCols,
      nextRows,
      activePalette,
      updates.colorAssignmentMode ?? prevConfig.colorAssignmentMode,
      PERFORATED_DEFAULT_COLOR,
      currentCells
    );
  }
  return null;
}

export function handlePerforatedCellClick(
  cell: CellData,
  config: GridConfig,
  activePalette: string[]
): CellData {
  if (config.toolMode === 'pattern') {
    return {
      ...cell,
      perforatedPattern: config.perforatedActivePattern ?? 'diagonal',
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

export function applyPerforatedPattern(
  preset: AnglePatternType,
  cells: CellData[],
  config: GridConfig,
  activePalette: string[]
): CellData[] {
  const cols = Math.max(1, Math.min(5, Math.round(config.perforatedCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.perforatedRows ?? 3)));

  return cells.map((cell) => {
    const seeded = buildPerforatedPresetCell(cell.col, cell.row, cols, rows, preset, cell);
    const color =
      config.colorAssignmentMode === 'by-angle'
        ? activePalette[seeded.angleDirection % activePalette.length]
        : cell.color;
    return {
      ...cell,
      perforatedPattern: seeded.perforatedPattern,
      angleDirection: seeded.angleDirection,
      color,
    };
  });
}
