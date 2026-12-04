/**
 * systems/hexslat/defaults.ts
 * Default configuration and 60° rotational presets for Hexagonal Slatted Acoustic tiles.
 */

import { CellData, GridConfig } from '../../types/grid';
import { AnglePatternType } from '../types';
import { getHexSlatClusterCoords } from './generator';

// Rich rotational mix mirroring the multi-angle cluster from the wall reference photo
const PHOTO_ROTATION_SEQUENCE = [0, 3, 2, 0, 5, 3, 1, 2, 4, 0];

export function buildHexSlatCells(
  layout: number,
  activePalette: string[],
  colorMode: GridConfig['colorAssignmentMode'] = 'manual',
  defaultColor: string = '#bfc4bd',
  existingCells?: CellData[]
): CellData[] {
  const existingMap = new Map<string, CellData>();
  existingCells?.forEach((c) => existingMap.set(c.id, c));

  const coords = getHexSlatClusterCoords(layout);
  return coords.map((coord, idx) => {
    const prev = existingMap.get(coord.id);
    const dir =
      prev?.angleDirection ?? PHOTO_ROTATION_SEQUENCE[idx % PHOTO_ROTATION_SEQUENCE.length];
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

export function getHexSlatDefaults(): { config: GridConfig; cells: CellData[] } {
  const layout = 7;
  const diameter = 180;
  const defaultColor = '#bfc4bd';

  const cells = buildHexSlatCells(layout, [defaultColor], 'manual', defaultColor);

  return {
    config: {
      panelSystem: 'hexslat',
      mode: 'modular',
      dimensions: {
        width: diameter * 2,
        depth: Math.round(diameter * Math.sqrt(3)),
        pitch: diameter,
        outerRim: 1.0,
        dividerWidth: 2.0,
        wallHeight: 3.0,
        floorHeight: 2.5,
      },
      hexSlatLayout: layout,
      hexSlatDiameter: diameter,
      hexSlatCount: 6,
      hexSlatDepth: 6,
      hexSlatBaseThickness: 9,
      hexSlatGap: 0.5,
      tolerance: 0.10,
      connectorTolerance: 0.10,
      showConnectorCross: false,
      showHexConnector: true,
      hexConnectorDepth: 8.0,
      hexConnectorNeck: 6.0,
      hexConnectorWidth: 14.0,
      hexConnectorHeight: 6.0,
      hexConnectorTolerance: 0.15,
      heightTiers: [10, 20, 30, 40],
      enableTier2: false,
      enableTier3: false,
      enableTier4: false,
      cutAngle: 25,
      cubeBaseHeight: 15,
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: '#bfc4bd',
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 4,
      showDimensions: true,
      showWireframe: false,
    },
    cells,
  };
}

export function handleHexSlatConfigUpdate(
  prevConfig: GridConfig,
  updates: Partial<GridConfig>,
  currentCells: CellData[],
  activePalette: string[]
): CellData[] | null {
  if (updates.hexSlatLayout !== undefined && updates.hexSlatLayout !== prevConfig.hexSlatLayout) {
    return buildHexSlatCells(
      updates.hexSlatLayout,
      activePalette,
      updates.colorAssignmentMode ?? prevConfig.colorAssignmentMode,
      updates.activeColor ?? prevConfig.activeColor ?? '#bfc4bd',
      currentCells
    );
  }
  return null;
}

export function handleHexSlatCellClick(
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

export function applyHexSlatPattern(
  preset: AnglePatternType,
  cells: CellData[],
  config: GridConfig,
  activePalette: string[]
): CellData[] {
  return cells.map((cell, idx) => {
    let dir = 0;
    switch (preset) {
      case 'gallery':
        dir = PHOTO_ROTATION_SEQUENCE[idx % PHOTO_ROTATION_SEQUENCE.length];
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
