/**
 * systems/hilbert/defaults.ts
 * Defaults & presets for the Hilbert Curve Relief modular wall tile system.
 */

import { CellData, GridConfig, HilbertSiblingPattern } from '../../types/grid';
import { DEFAULT_LIGHT_GRAY } from '../../utils/cadPrimitives';
import { buildSquareTileCells } from '../../utils/squareGridSystem';

export const HILBERT_DEFAULT_COLOR = DEFAULT_LIGHT_GRAY;
export const HILBERT_DEFAULT_BASE_COLOR = '#475569';

export function buildHilbertCells(
  cols: number,
  rows: number,
  defaultColor: string = HILBERT_DEFAULT_COLOR
): CellData[] {
  const motifs: HilbertSiblingPattern[] = ['hilbert', 'corner-loop', 'hilbert', 'double-u'];
  return buildSquareTileCells('hilbert', cols, rows, {
    color: defaultColor,
    defaultDir: (c, r) => (c + r) % 4,
    extraPatch: (c, r) => ({
      hilbertPattern: motifs[(c + r) % motifs.length],
    }),
  });
}

export function getHilbertDefaults(): { config: GridConfig; cells: CellData[] } {
  const cols = 3;
  const rows = 3;
  const tileSize = 150;

  return {
    config: {
      panelSystem: 'hilbert',
      mode: 'modular',
      dimensions: {
        width: tileSize,
        depth: tileSize,
        pitch: tileSize,
        outerRim: 2,
        dividerWidth: 2,
        wallHeight: 3,
        floorHeight: 7.5,
      },
      tolerance: 0.15,
      connectorTolerance: 0.15,
      showConnectorCross: true,
      connectorHeight: 5.5,
      heightTiers: [12, 16, 20, 24],
      enableTier2: false,
      enableTier3: false,
      enableTier4: false,
      showHexConnector: true,
      hexConnectorDepth: 8.0,
      hexConnectorWidth: 14.0,
      hexConnectorNeck: 6.0,
      hexConnectorHeight: 5.5,
      hexConnectorTolerance: 0.15,
      hilbertCols: cols,
      hilbertRows: rows,
      hilbertTileSize: tileSize,
      hilbertGap: 0.4,
      hilbertBaseThickness: 7.5,
      hilbertContinuityMode: 'global',
      hilbertActivePattern: 'hilbert',
      hilbertOrder: 3,
      hilbertSculptMode: 'raised',
      hilbertProfile: 'beveled',
      hilbertPathWidth: 0.48,
      hilbertReliefDepth: 4.5,
      hilbertMargin: 4.0,
      hilbertSplitMode: 'unified',
      hilbertBaseColor: HILBERT_DEFAULT_BASE_COLOR,
      showScrewHoles: false,
      showCenterGusset: false,
      explodedLift: 0,
      activeColor: HILBERT_DEFAULT_COLOR,
      toolMode: 'height',
      colorAssignmentMode: 'manual',
      colorCount: 4,
      showDimensions: false,
      showWireframe: false,
      showConnectorDebug: false,
    },
    cells: buildHilbertCells(cols, rows, HILBERT_DEFAULT_COLOR),
  };
}
