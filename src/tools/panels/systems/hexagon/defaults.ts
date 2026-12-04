/**
 * systems/hexagon/defaults.ts
 * Default configuration, honeycomb cell generator, and +60° rotation presets
 * for the Prismatic Hexagon (Flat & Amorfic) tile system.
 */

import { CellData, GridConfig } from '../../types/grid';
import { DEFAULT_LIGHT_GRAY } from '../../utils/cadPrimitives';
import { AnglePatternType } from '../types';

export interface HexAxialCoord {
  id: string;
  col: number;
  q: number;
  r: number;
}

/**
 * Computes pointy-top axial honeycomb coordinates for 1, 3, 7, or 10 hexagons.
 */
export function getHexagonClusterCoords(layout: number): HexAxialCoord[] {
  const safeLayout = layout === 1 || layout === 3 || layout === 10 ? layout : 7;

  const axialList: Array<[number, number]> =
    safeLayout === 1
      ? [[0, 0]]
      : safeLayout === 3
      ? [
          [0, 0],
          [1, 0],
          [0, 1],
        ]
      : safeLayout === 7
      ? [
          [0, 0],
          [1, 0],
          [0, 1],
          [-1, 1],
          [-1, 0],
          [0, -1],
          [1, -1],
        ]
      : [
          [-1, 0],
          [0, 0],
          [1, 0],
          [-1, 1],
          [0, 1],
          [1, 1],
          [0, -1],
          [1, -1],
          [-1, 2],
          [0, 2],
        ];

  return axialList.map(([q, r], idx) => ({
    id: `hex-${q}-${r}`,
    col: idx,
    q,
    r,
  }));
}

const CLUSTER_ROTATION_SEQUENCE = [0, 1, 2, 3, 4, 5, 0, 2, 4, 1];

export function buildHexagonCells(
  layout: number,
  activePalette: string[],
  colorMode: GridConfig['colorAssignmentMode'] = 'manual',
  defaultColor: string = DEFAULT_LIGHT_GRAY,
  existingCells?: CellData[]
): CellData[] {
  const existingMap = new Map<string, CellData>();
  existingCells?.forEach((c) => existingMap.set(c.id, c));

  const coords = getHexagonClusterCoords(layout);
  return coords.map((coord, idx) => {
    const prev = existingMap.get(coord.id);
    const dir =
      prev?.angleDirection ?? CLUSTER_ROTATION_SEQUENCE[idx % CLUSTER_ROTATION_SEQUENCE.length];
    const color =
      prev?.color ??
      (colorMode === 'by-angle'
        ? activePalette[dir % activePalette.length]
        : defaultColor);

    return {
      id: coord.id,
      col: idx,
      row: 0,
      heightTier: 0,
      angleDirection: dir,
      color,
      active: true,
    };
  });
}

export function getHexagonDefaults(): { config: GridConfig; cells: CellData[] } {
  const layout = 7;
  const diameter = 200;
  const defaultColor = DEFAULT_LIGHT_GRAY;
  const cells = buildHexagonCells(layout, [defaultColor], 'manual', defaultColor);

  return {
    config: {
      panelSystem: 'hexagon',
      dimensions: {
        width: diameter,
        depth: Math.round((diameter * Math.sqrt(3)) / 2),
        pitch: 50,
        outerRim: 1.0,
        dividerWidth: 2.0,
        wallHeight: 3.0,
        floorHeight: 2.5,
      },
      mode: 'modular',
      tolerance: 0.10,
      connectorTolerance: 0.10,
      showConnectorCross: true,
      heightTiers: [10, 20, 30, 40],
      enableTier2: false,
      enableTier3: false,
      enableTier4: false,
      triangleTipRatio: 1.0,
      cutAngle: 25.0,
      cubeBaseHeight: 18.0,
      hexagonLayout: layout,
      hexagonGap: 0.5,
      hexagonDiameter: diameter,
      hexagonStyle: 'amorfic',
      hexagonHeight: 25,
      hexagonAngledCut: 10,
      hexagonCutAngleDir: 0,
      showHexConnector: true,
      hexConnectorDepth: 8,
      hexConnectorWidth: 14,
      hexConnectorNeck: 6,
      hexConnectorHeight: 6,
      hexConnectorTolerance: 0.15,
      showScrewHoles: true,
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

export function handleHexagonConfigUpdate(
  prevConfig: GridConfig,
  updates: Partial<GridConfig>,
  currentCells: CellData[],
  activePalette: string[]
): CellData[] | null {
  if (updates.hexagonLayout !== undefined && updates.hexagonLayout !== prevConfig.hexagonLayout) {
    return buildHexagonCells(
      updates.hexagonLayout,
      activePalette,
      updates.colorAssignmentMode ?? prevConfig.colorAssignmentMode,
      updates.activeColor ?? prevConfig.activeColor ?? DEFAULT_LIGHT_GRAY,
      currentCells
    );
  }
  return null;
}

export function handleHexagonCellClick(
  cell: CellData,
  config: GridConfig,
  activePalette: string[]
): CellData {
  const currentDir = cell.angleDirection ?? 0;
  const nextDir = (currentDir + 1) % 6;
  const newColor =
    config.colorAssignmentMode === 'by-angle'
      ? activePalette[nextDir % activePalette.length]
      : cell.color;
  return { ...cell, angleDirection: nextDir, color: newColor };
}

export function applyHexagonPattern(
  preset: AnglePatternType,
  cells: CellData[],
  config: GridConfig,
  activePalette: string[]
): CellData[] {
  return cells.map((cell, idx) => {
    let dir = 0;
    switch (preset) {
      case 'gallery':
        dir = CLUSTER_ROTATION_SEQUENCE[idx % CLUSTER_ROTATION_SEQUENCE.length];
        break;
      case 'checker':
        dir = idx % 2 === 0 ? 0 : 1;
        break;
      case 'chevron':
        dir = idx % 2 === 0 ? 0 : 3;
        break;
      case 'spiral':
        dir = idx === 0 ? 0 : idx % 6;
        break;
      case 'uniform':
        dir = 0;
        break;
      case 'rotate-cw':
        dir = ((cell.angleDirection ?? 0) + 1) % 6;
        break;
      case 'invert':
        dir = ((cell.angleDirection ?? 0) + 3) % 6;
        break;
      case 'pyramid':
        dir = (idx * 2) % 6;
        break;
      case 'random':
      default:
        dir = Math.floor(Math.random() * 6);
        break;
    }

    const color =
      config.colorAssignmentMode === 'by-angle'
        ? activePalette[dir % activePalette.length]
        : cell.color;
    return { ...cell, angleDirection: dir, color };
  });
}
