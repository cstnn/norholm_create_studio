/**
 * systems/discfield/defaults.ts
 * Default configuration, grid synchronization, +90° rotation handler,
 * repeatable sibling motif assignments, and curated Parametric Disc Field presets.
 */

import { CellData, DiscFieldSiblingPattern, GridConfig } from '../../types/grid';
import { AnglePatternType } from '../types';

export const DISCFIELD_SIBLING_PATTERNS: DiscFieldSiblingPattern[] = [
  'composed',
  'accent',
  'clustered',
  'cadence',
];

export const DISCFIELD_DEFAULT_COLOR = '#9ea79f';
export const DISCFIELD_DEFAULT_BASE_COLOR = '#cbd5e1';

function buildDiscFieldPresetCell(
  col: number,
  row: number,
  cols: number,
  rows: number,
  preset: AnglePatternType,
  currentCell?: CellData
): { discPattern: DiscFieldSiblingPattern; angleDirection: number } {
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
      return { discPattern: 'accent', angleDirection: dir };
    }

    case 'checker': {
      const isEven = (col + row) % 2 === 0;
      return {
        discPattern: isEven ? 'composed' : 'clustered',
        angleDirection: (col + row) % 4,
      };
    }

    case 'chevron': {
      return {
        discPattern: 'cadence',
        angleDirection: col % 2 === 0 ? 0 : 1,
      };
    }

    case 'pyramid': {
      const motifs: DiscFieldSiblingPattern[] = ['composed', 'accent', 'clustered', 'cadence'];
      return {
        discPattern: motifs[(col + row) % motifs.length],
        angleDirection: (col * 2 + row) % 4,
      };
    }

    case 'uniform':
      return {
        discPattern: currentCell?.discPattern ?? 'composed',
        angleDirection: 0,
      };

    case 'rotate-cw':
      return {
        discPattern: currentCell?.discPattern ?? 'composed',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 1) % 4,
      };

    case 'invert':
      return {
        discPattern: currentCell?.discPattern ?? 'composed',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 2) % 4,
      };

    case 'random':
      return {
        discPattern:
          DISCFIELD_SIBLING_PATTERNS[
            Math.floor(Math.random() * DISCFIELD_SIBLING_PATTERNS.length)
          ],
        angleDirection: Math.floor(Math.random() * 4),
      };

    case 'gallery':
    default: {
      const motifs: DiscFieldSiblingPattern[] = ['composed', 'accent', 'composed', 'clustered'];
      return {
        discPattern: motifs[(col + row) % motifs.length],
        angleDirection: (col + row * 2) % 4,
      };
    }
  }
}

export function buildDiscFieldCells(
  cols: number,
  rows: number,
  activePalette: string[],
  colorMode: GridConfig['colorAssignmentMode'] = 'manual',
  defaultColor: string = DISCFIELD_DEFAULT_COLOR,
  existingCells?: CellData[]
): CellData[] {
  const existingMap = new Map<string, CellData>();
  existingCells?.forEach((c) => existingMap.set(`${c.col}-${c.row}`, c));

  const cells: CellData[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const prev = existingMap.get(`${c}-${r}`);
      const seeded = buildDiscFieldPresetCell(c, r, cols, rows, 'gallery');
      const discPattern = prev?.discPattern ?? seeded.discPattern;
      const angleDirection = prev?.angleDirection ?? seeded.angleDirection;
      const color =
        prev?.color ??
        (colorMode === 'by-angle'
          ? activePalette[angleDirection % activePalette.length]
          : defaultColor);

      cells.push({
        id: `discfield-${c}-${r}`,
        col: c,
        row: r,
        heightTier: 0,
        angleDirection,
        discPattern,
        color,
        active: true,
      });
    }
  }
  return cells;
}

/**
 * Default Preset: Gallery Relief ★
 * 3×3 matrix · 150 mm · Orthogonal 5×5 discs · Flat + 0.65mm Fillet · ±15% controlled jitter
 */
export function getDiscFieldDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 3;
  const rows = 3;
  const tileSize = 150;
  const cells = buildDiscFieldCells(
    cols,
    rows,
    [DISCFIELD_DEFAULT_COLOR],
    'manual',
    DISCFIELD_DEFAULT_COLOR
  );

  return {
    config: {
      panelSystem: 'discfield',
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
      discCols: cols,
      discRows: rows,
      discTileSize: tileSize,
      discGap: 0.4,
      discBaseThickness: 7.5,
      discBorderMargin: 0.0,
      discCornerRadius: 0.0,
      discContinuityMode: 'rotatable',
      discActivePattern: 'composed',
      discGridType: 'orthogonal',
      discCellCols: 5,
      discCellRows: 5,
      discSpacingX: 1.0,
      discSpacingY: 1.0,
      discDiameter: 24.0,
      discDiameterVariation: 0.22,
      discSizeClasses: 2,
      discHeight: 4.5,
      discHeightVariation: 0.35,
      discTopProfile: 'flat',
      discEdgeFillet: 0.65,
      discJitterX: 0.15,
      discJitterY: 0.15,
      discSeed: 3142,
      discJitterFalloff: 0.30,
      discAlignmentBias: 0.55,
      discDensity: 0.94,
      discClusterStrength: 0.25,
      discFocalPoints: 0.35,
      discDirectionalDrift: 0.18,
      discDriftAngle: 45,
      discSplitMode: 'unified',
      discBaseColor: DISCFIELD_DEFAULT_BASE_COLOR,
      discMultiShade: true,
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: DISCFIELD_DEFAULT_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 6,
      showDimensions: true,
      showWireframe: false,
    },
    cells,
  };
}

export function handleDiscFieldConfigUpdate(
  prevConfig: GridConfig,
  updates: Partial<GridConfig>,
  currentCells: CellData[],
  activePalette: string[]
): CellData[] | null {
  const nextCols = updates.discCols ?? prevConfig.discCols ?? 3;
  const nextRows = updates.discRows ?? prevConfig.discRows ?? 3;
  if (
    (updates.discCols !== undefined && updates.discCols !== prevConfig.discCols) ||
    (updates.discRows !== undefined && updates.discRows !== prevConfig.discRows)
  ) {
    return buildDiscFieldCells(
      nextCols,
      nextRows,
      activePalette,
      updates.colorAssignmentMode ?? prevConfig.colorAssignmentMode,
      DISCFIELD_DEFAULT_COLOR,
      currentCells
    );
  }
  return null;
}

export function handleDiscFieldCellClick(
  cell: CellData,
  config: GridConfig,
  activePalette: string[]
): CellData {
  if (config.toolMode === 'pattern') {
    return {
      ...cell,
      discPattern: config.discActivePattern ?? 'composed',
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

export function applyDiscFieldPattern(
  preset: AnglePatternType,
  cells: CellData[],
  config: GridConfig,
  activePalette: string[]
): CellData[] {
  const cols = Math.max(1, Math.min(5, Math.round(config.discCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.discRows ?? 3)));

  return cells.map((cell) => {
    const seeded = buildDiscFieldPresetCell(cell.col, cell.row, cols, rows, preset, cell);
    const color =
      config.colorAssignmentMode === 'by-angle'
        ? activePalette[seeded.angleDirection % activePalette.length]
        : cell.color;
    return {
      ...cell,
      discPattern: seeded.discPattern,
      angleDirection: seeded.angleDirection,
      color,
    };
  });
}
