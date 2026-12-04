/**
 * systems/topo/defaults.ts
 * Default configuration, grid synchronization, and curated terrain state helpers
 * for the Continuous Procedural Topographic Contours tile system.
 */

import { CellData, GridConfig } from '../../types/grid';

export const TOPO_DEFAULT_COLOR = '#b5bab2';
export const TOPO_DEFAULT_BASE_COLOR = '#cbd5e1';

export function buildTopoCells(
  cols: number,
  rows: number,
  activePalette: string[],
  colorMode: GridConfig['colorAssignmentMode'] = 'manual',
  defaultColor: string = TOPO_DEFAULT_COLOR,
  existingCells?: CellData[]
): CellData[] {
  const existingMap = new Map<string, CellData>();
  existingCells?.forEach((c) => existingMap.set(`${c.col}-${c.row}`, c));

  const cells: CellData[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const prev = existingMap.get(`${c}-${r}`);
      const fallbackTier = (c + r) % 4;
      const color =
        prev?.color ??
        (colorMode === 'by-height'
          ? activePalette[fallbackTier % activePalette.length]
          : defaultColor);

      cells.push({
        id: `topo-${c}-${r}`,
        col: c,
        row: r,
        heightTier: prev?.heightTier ?? fallbackTier,
        angleDirection: 0,
        color,
        active: true,
      });
    }
  }
  return cells;
}

/**
 * Default Preset: Detailed / Organic (3×3 connected continuous terrain, 150mm tiles,
 * 8 discrete terraces, 6.0mm total relief, flowing multi-peak contours).
 */
export function getTopoDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 3;
  const rows = 3;
  const tileSize = 150;
  const cells = buildTopoCells(
    cols,
    rows,
    [TOPO_DEFAULT_COLOR],
    'manual',
    TOPO_DEFAULT_COLOR
  );

  return {
    config: {
      panelSystem: 'topo',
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
      topoCols: cols,
      topoRows: rows,
      topoTileSize: tileSize,
      topoGap: 0.4,
      topoBoundaryMode: 'clipped',
      topoPeakLayout: 'multiple',
      topoSymmetry: 'none',
      topoBasin: false,
      topoPeakCount: 5,
      topoPeakRadius: 85,
      topoPeakStrength: 1.0,
      topoSmoothness: 0.70,
      topoRandomness: 0.42,
      topoSeed: 4237,
      topoTerraceCount: 8,
      topoTotalRelief: 6.0,
      topoFalloff: 'smooth',
      topoEdgeProfile: 'vertical',
      topoChamferAmount: 0.45,
      topoBaseThickness: 7.5,
      topoSplitMode: 'unified',
      topoSplitTerrace: 4,
      topoBaseColor: TOPO_DEFAULT_BASE_COLOR,
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: TOPO_DEFAULT_COLOR,
      toolMode: 'paint',
      colorAssignmentMode: 'manual',
      colorCount: 6,
      showDimensions: true,
      showWireframe: false,
    },
    cells,
  };
}

export function handleTopoConfigUpdate(
  prevConfig: GridConfig,
  updates: Partial<GridConfig>,
  currentCells: CellData[],
  activePalette: string[]
): CellData[] | null {
  const nextCols = updates.topoCols ?? prevConfig.topoCols ?? 3;
  const nextRows = updates.topoRows ?? prevConfig.topoRows ?? 3;

  if (
    (updates.topoCols !== undefined && updates.topoCols !== prevConfig.topoCols) ||
    (updates.topoRows !== undefined && updates.topoRows !== prevConfig.topoRows)
  ) {
    return buildTopoCells(
      nextCols,
      nextRows,
      activePalette,
      updates.colorAssignmentMode ?? prevConfig.colorAssignmentMode,
      TOPO_DEFAULT_COLOR,
      currentCells
    );
  }
  return null;
}

export function handleTopoCellClick(
  cell: CellData,
  config: GridConfig,
  activePalette: string[]
): CellData {
  if (config.toolMode === 'paint') {
    return {
      ...cell,
      color: config.activeColor || TOPO_DEFAULT_COLOR,
    };
  }
  const nextTier = (cell.heightTier + 1) % 4;
  return {
    ...cell,
    heightTier: nextTier,
    color:
      config.colorAssignmentMode === 'by-height'
        ? activePalette[nextTier % activePalette.length]
        : cell.color,
  };
}
