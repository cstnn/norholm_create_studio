/**
 * systems/voronoi/defaults.ts
 * Default configuration, grid synchronization, +90° rotation handler,
 * rotatable sibling pattern assignment, and curated Voronoi presets.
 */

import { CellData, GridConfig, VoronoiSiblingPattern } from '../../types/grid';
import { AnglePatternType } from '../types';

export const VORONOI_SIBLING_PATTERNS: VoronoiSiblingPattern[] = [
  'shard',
  'canyon',
  'basalt',
  'organic',
];

export const VORONOI_DEFAULT_COLOR = '#b5bab2';
export const VORONOI_DEFAULT_BASE_COLOR = '#cbd5e1';

function buildVoronoiPresetCell(
  col: number,
  row: number,
  cols: number,
  rows: number,
  preset: AnglePatternType,
  currentCell?: CellData
): { voronoiPattern: VoronoiSiblingPattern; angleDirection: number } {
  switch (preset) {
    case 'spiral': {
      const cx = (cols - 1) * 0.5;
      const cy = (rows - 1) * 0.5;
      const right = col > cx;
      const bottom = row > cy;
      let dir = 0;
      if (!right && !bottom) dir = 0;
      else if (right && !bottom) dir = 1;
      else if (right && bottom) dir = 2;
      else dir = 3;
      return { voronoiPattern: 'canyon', angleDirection: dir };
    }

    case 'checker': {
      const isEven = (col + row) % 2 === 0;
      return {
        voronoiPattern: isEven ? 'shard' : 'basalt',
        angleDirection: (col + row) % 4,
      };
    }

    case 'chevron': {
      return {
        voronoiPattern: 'canyon',
        angleDirection: col % 2 === 0 ? 0 : 1,
      };
    }

    case 'pyramid': {
      const motifs: VoronoiSiblingPattern[] = ['shard', 'canyon', 'basalt', 'organic'];
      return {
        voronoiPattern: motifs[(col + row) % motifs.length],
        angleDirection: (col * 2 + row) % 4,
      };
    }

    case 'uniform':
      return {
        voronoiPattern: currentCell?.voronoiPattern ?? 'shard',
        angleDirection: 0,
      };

    case 'rotate-cw':
      return {
        voronoiPattern: currentCell?.voronoiPattern ?? 'shard',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 1) % 4,
      };

    case 'invert':
      return {
        voronoiPattern: currentCell?.voronoiPattern ?? 'shard',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 2) % 4,
      };

    case 'random':
      return {
        voronoiPattern:
          VORONOI_SIBLING_PATTERNS[Math.floor(Math.random() * VORONOI_SIBLING_PATTERNS.length)],
        angleDirection: Math.floor(Math.random() * 4),
      };

    case 'gallery':
    default: {
      // Curated interlocking rotatable gallery alternating shard & organic siblings rotated by quadrant
      const motifs: VoronoiSiblingPattern[] = ['shard', 'organic', 'canyon', 'basalt'];
      return {
        voronoiPattern: motifs[(col + row * 2) % motifs.length],
        angleDirection: (col + row) % 4,
      };
    }
  }
}

export function buildVoronoiCells(
  cols: number,
  rows: number,
  activePalette: string[],
  colorMode: GridConfig['colorAssignmentMode'] = 'manual',
  defaultColor: string = VORONOI_DEFAULT_COLOR,
  existingCells?: CellData[]
): CellData[] {
  const existingMap = new Map<string, CellData>();
  existingCells?.forEach((c) => existingMap.set(`${c.col}-${c.row}`, c));

  const cells: CellData[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const prev = existingMap.get(`${c}-${r}`);
      const seeded = buildVoronoiPresetCell(c, r, cols, rows, 'gallery');
      const voronoiPattern = prev?.voronoiPattern ?? seeded.voronoiPattern;
      const angleDirection = prev?.angleDirection ?? seeded.angleDirection;
      const color =
        prev?.color ??
        (colorMode === 'by-angle'
          ? activePalette[angleDirection % activePalette.length]
          : defaultColor);

      cells.push({
        id: `voronoi-${c}-${r}`,
        col: c,
        row: r,
        heightTier: 0,
        angleDirection,
        voronoiPattern,
        color,
        active: true,
      });
    }
  }
  return cells;
}

/**
 * Default Preset: Crystalline Faceted ★
 * 3×3 matrix · 150 mm · 16 cells/tile · Regularity 0.30 · Height Range 6.0 mm · Seed 4827
 * Starts in Rotatable Sibling mode with interlocking repeatable patterns & 4-sided bowtie pockets.
 */
export function getVoronoiDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 3;
  const rows = 3;
  const tileSize = 150;
  const cells = buildVoronoiCells(
    cols,
    rows,
    [VORONOI_DEFAULT_COLOR],
    'manual',
    VORONOI_DEFAULT_COLOR
  );

  return {
    config: {
      panelSystem: 'voronoi',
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
      voronoiCols: cols,
      voronoiRows: rows,
      voronoiTileSize: tileSize,
      voronoiGap: 0.4,
      voronoiContinuityMode: 'rotatable',
      voronoiCellCount: 16,
      voronoiRegularity: 0.30,
      voronoiSeed: 4827,
      voronoiCellStyle: 'planar',
      voronoiHeightRange: 6.0,
      voronoiHeightVariation: 0.85,
      voronoiHeightDist: 'linear',
      voronoiTerraceLevels: 5,
      voronoiInvert: false,
      voronoiGradientAngle: 35,
      voronoiGradientStrength: 0.25,
      voronoiEdgeMode: 'sharp',
      voronoiEdgeBevel: 0.3,
      voronoiCellGap: 0.0,
      voronoiBaseThickness: 7.5,
      voronoiSplitMode: 'unified',
      voronoiBaseColor: VORONOI_DEFAULT_BASE_COLOR,
      voronoiActivePattern: 'shard',
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: VORONOI_DEFAULT_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 6,
      showDimensions: true,
      showWireframe: false,
    },
    cells,
  };
}

export function handleVoronoiConfigUpdate(
  prevConfig: GridConfig,
  updates: Partial<GridConfig>,
  currentCells: CellData[],
  activePalette: string[]
): CellData[] | null {
  const nextCols = updates.voronoiCols ?? prevConfig.voronoiCols ?? 3;
  const nextRows = updates.voronoiRows ?? prevConfig.voronoiRows ?? 3;
  if (
    (updates.voronoiCols !== undefined && updates.voronoiCols !== prevConfig.voronoiCols) ||
    (updates.voronoiRows !== undefined && updates.voronoiRows !== prevConfig.voronoiRows)
  ) {
    return buildVoronoiCells(
      nextCols,
      nextRows,
      activePalette,
      updates.colorAssignmentMode ?? prevConfig.colorAssignmentMode,
      VORONOI_DEFAULT_COLOR,
      currentCells
    );
  }
  return null;
}

export function handleVoronoiCellClick(
  cell: CellData,
  config: GridConfig,
  activePalette: string[]
): CellData {
  if (config.toolMode === 'pattern') {
    return {
      ...cell,
      voronoiPattern: config.voronoiActivePattern ?? 'shard',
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

export function applyVoronoiPattern(
  preset: AnglePatternType,
  cells: CellData[],
  config: GridConfig,
  activePalette: string[]
): CellData[] {
  const cols = Math.max(1, Math.min(5, Math.round(config.voronoiCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.voronoiRows ?? 3)));

  return cells.map((cell) => {
    const seeded = buildVoronoiPresetCell(cell.col, cell.row, cols, rows, preset, cell);
    const color =
      config.colorAssignmentMode === 'by-angle'
        ? activePalette[seeded.angleDirection % activePalette.length]
        : cell.color;
    return {
      ...cell,
      voronoiPattern: seeded.voronoiPattern,
      angleDirection: seeded.angleDirection,
      color,
    };
  });
}
