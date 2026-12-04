/**
 * systems/wave/defaults.ts
 * Default configuration, grid synchronization, +90° rotation handler,
 * rotatable sibling pattern assignment, and curated wave presets.
 */

import { CellData, GridConfig, WaveSiblingPattern } from '../../types/grid';
import { AnglePatternType } from '../types';

export const WAVE_SIBLING_PATTERNS: WaveSiblingPattern[] = [
  'diagonal',
  'ripple',
  'cross',
  'flow',
];

export const WAVE_DEFAULT_BASE_COLOR = '#cbd5e1';
export const WAVE_DEFAULT_COLOR = '#e2e8f0';

function buildWavePresetCell(
  col: number,
  row: number,
  cols: number,
  rows: number,
  preset: AnglePatternType,
  currentCell?: CellData
): { wavePattern: WaveSiblingPattern; angleDirection: number } {
  switch (preset) {
    case 'spiral': {
      // 4-Quadrant Rotating Pinwheel matching the "Rotating direction" composition diagram
      const cx = (cols - 1) * 0.5;
      const cy = (rows - 1) * 0.5;
      const right = col > cx;
      const bottom = row > cy;
      let dir = 0;
      if (!right && !bottom) dir = 0;
      else if (right && !bottom) dir = 1;
      else if (right && bottom) dir = 2;
      else dir = 3;
      return { wavePattern: 'diagonal', angleDirection: dir };
    }

    case 'checker': {
      const isEven = (col + row) % 2 === 0;
      return {
        wavePattern: isEven ? 'ripple' : 'diagonal',
        angleDirection: (col + row) % 4,
      };
    }

    case 'chevron': {
      return {
        wavePattern: 'flow',
        angleDirection: col % 2 === 0 ? 0 : 1,
      };
    }

    case 'pyramid': {
      const patterns: WaveSiblingPattern[] = ['ripple', 'flow', 'diagonal', 'cross'];
      return {
        wavePattern: patterns[(col + row) % patterns.length],
        angleDirection: 0,
      };
    }

    case 'uniform':
      return {
        wavePattern: currentCell?.wavePattern ?? 'diagonal',
        angleDirection: 0,
      };

    case 'rotate-cw':
      return {
        wavePattern: currentCell?.wavePattern ?? 'diagonal',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 1) % 4,
      };

    case 'invert':
      return {
        wavePattern: currentCell?.wavePattern ?? 'diagonal',
        angleDirection: ((currentCell?.angleDirection ?? 0) + 2) % 4,
      };

    case 'random':
      return {
        wavePattern:
          WAVE_SIBLING_PATTERNS[Math.floor(Math.random() * WAVE_SIBLING_PATTERNS.length)],
        angleDirection: Math.floor(Math.random() * 4),
      };

    case 'gallery':
    default:
      // Smooth continuous Global Field alignment (0° across all tiles)
      return {
        wavePattern: 'diagonal',
        angleDirection: 0,
      };
  }
}

export function buildWaveCells(
  cols: number,
  rows: number,
  activePalette: string[],
  colorMode: GridConfig['colorAssignmentMode'] = 'manual',
  defaultColor: string = WAVE_DEFAULT_COLOR,
  existingCells?: CellData[]
): CellData[] {
  const existingMap = new Map<string, CellData>();
  existingCells?.forEach((c) => existingMap.set(`${c.col}-${c.row}`, c));

  const cells: CellData[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const prev = existingMap.get(`${c}-${r}`);
      const seeded = buildWavePresetCell(c, r, cols, rows, 'gallery');
      const wavePattern = prev?.wavePattern ?? seeded.wavePattern;
      const angleDirection = prev?.angleDirection ?? seeded.angleDirection;
      const color =
        prev?.color ??
        (colorMode === 'by-angle'
          ? activePalette[angleDirection % activePalette.length]
          : defaultColor);

      cells.push({
        id: `wave-${c}-${r}`,
        col: c,
        row: r,
        heightTier: 0,
        angleDirection,
        wavePattern,
        color,
        active: true,
      });
    }
  }
  return cells;
}

export function getWaveDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 3;
  const rows = 3;
  const tileSize = 150;
  const cells = buildWaveCells(
    cols,
    rows,
    [WAVE_DEFAULT_COLOR],
    'manual',
    WAVE_DEFAULT_COLOR
  );

  return {
    config: {
      panelSystem: 'wave',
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
      waveCols: cols,
      waveRows: rows,
      waveTileSize: tileSize,
      waveGap: 0.4,
      waveContinuityMode: 'global',
      waveType: 'sine',
      waveReliefStyle: 'raised',
      waveAmplitude: 4.0,
      waveFrequency: 3.0,
      waveDirection: 30,
      wavePhase: 45,
      waveSmoothness: 0.80,
      waveRandomness: 0.20,
      waveSeed: 101,
      waveBaseThickness: 7.5,
      waveSplitMode: 'unified',
      waveBaseColor: WAVE_DEFAULT_BASE_COLOR,
      waveActivePattern: 'diagonal',
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: WAVE_DEFAULT_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 6,
      showDimensions: true,
      showWireframe: false,
    },
    cells,
  };
}

export function handleWaveConfigUpdate(
  prevConfig: GridConfig,
  updates: Partial<GridConfig>,
  currentCells: CellData[],
  activePalette: string[]
): CellData[] | null {
  const nextCols = updates.waveCols ?? prevConfig.waveCols ?? 3;
  const nextRows = updates.waveRows ?? prevConfig.waveRows ?? 3;
  if (
    (updates.waveCols !== undefined && updates.waveCols !== prevConfig.waveCols) ||
    (updates.waveRows !== undefined && updates.waveRows !== prevConfig.waveRows)
  ) {
    return buildWaveCells(
      nextCols,
      nextRows,
      activePalette,
      updates.colorAssignmentMode ?? prevConfig.colorAssignmentMode,
      WAVE_DEFAULT_COLOR,
      currentCells
    );
  }
  return null;
}

export function handleWaveCellClick(
  cell: CellData,
  config: GridConfig,
  activePalette: string[]
): CellData {
  if (config.toolMode === 'pattern') {
    return {
      ...cell,
      wavePattern: config.waveActivePattern ?? 'diagonal',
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

export function applyWavePattern(
  preset: AnglePatternType,
  cells: CellData[],
  config: GridConfig,
  activePalette: string[]
): CellData[] {
  const cols = Math.max(1, Math.min(6, Math.round(config.waveCols ?? 3)));
  const rows = Math.max(1, Math.min(4, Math.round(config.waveRows ?? 3)));

  return cells.map((cell) => {
    const seeded = buildWavePresetCell(cell.col, cell.row, cols, rows, preset, cell);
    const color =
      config.colorAssignmentMode === 'by-angle'
        ? activePalette[seeded.angleDirection % activePalette.length]
        : cell.color;
    return {
      ...cell,
      wavePattern: seeded.wavePattern,
      angleDirection: seeded.angleDirection,
      color,
    };
  });
}
