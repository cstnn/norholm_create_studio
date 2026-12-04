/**
 * utils/squareGridSystem.ts
 * Shared layout, cell generation, and Dual Ducktail key emission utilities
 * for modular square-grid architectural tile systems.
 */

import * as THREE from 'three';
import { CellData, GridConfig } from '../types/grid';
import {
  appendSquareGridBowtieDebugMeshes,
  createDualDucktailKeyGeometry,
  DEFAULT_LIGHT_GRAY,
} from './cadPrimitives';
import {
  ExportPartSpec,
  ExportTargetKind,
  PreviewMeshSpec,
  SystemExportBundle,
} from '../systems/types';

export interface BowtieParams {
  isModular: boolean;
  hasConnector: boolean;
  cDepth: number;
  cNeck: number;
  cWidth: number;
  cHeight: number;
  cTol: number;
  baseThickness: number;
}

export function resolveBowtieParams(
  config: GridConfig,
  tileSize: number,
  rawBase: number
): BowtieParams {
  const isModular = config.mode === 'modular';
  const hasConnector = isModular && (config.showHexConnector ?? true);
  const cDepth = Math.min(tileSize * 0.16, Math.max(4.0, config.hexConnectorDepth ?? 8.0));
  const cNeck = Math.min(tileSize * 0.14, Math.max(3.0, config.hexConnectorNeck ?? 6.0));
  const cWidth = Math.min(
    tileSize * 0.30,
    (tileSize / 2 - cDepth - 3.0) * 1.6,
    Math.max(cNeck + 2.0, config.hexConnectorWidth ?? 14.0)
  );
  const rawCHeight = Math.max(3.0, Math.min(12.0, config.hexConnectorHeight ?? 5.5));
  const cTol = Math.max(0.05, Math.min(0.30, config.hexConnectorTolerance ?? 0.15));
  const hSlot = hasConnector ? Math.min(rawCHeight, Math.max(3.0, rawBase - 1.5)) : 0;
  const baseThickness = hasConnector ? Math.max(rawBase, hSlot + 1.5) : rawBase;

  return {
    isModular,
    hasConnector,
    cDepth,
    cNeck,
    cWidth,
    cHeight: hasConnector ? hSlot : rawCHeight,
    cTol,
    baseThickness,
  };
}

export function buildSquareTileCells(
  prefix: string,
  cols: number,
  rows: number,
  options?: {
    color?: string;
    defaultDir?: (col: number, row: number) => number;
    extraPatch?: (col: number, row: number) => Partial<CellData>;
  }
): CellData[] {
  const cells: CellData[] = [];
  const color = options?.color ?? DEFAULT_LIGHT_GRAY;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      cells.push({
        id: `${prefix}-${c}-${r}`,
        col: c,
        row: r,
        heightTier: 0,
        angleDirection: options?.defaultDir ? options.defaultDir(c, r) : 0,
        color,
        active: true,
        ...(options?.extraPatch ? options.extraPatch(c, r) : {}),
      });
    }
  }
  return cells;
}

export function resizeSquareTileCells(
  prefix: string,
  cols: number,
  rows: number,
  currentCells: CellData[],
  defaultColor: string = DEFAULT_LIGHT_GRAY
): CellData[] {
  const map = new Map<string, CellData>();
  currentCells.forEach((c) => map.set(`${c.col}-${c.row}`, c));
  const updated: CellData[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const existing = map.get(`${c}-${r}`);
      if (existing) {
        updated.push(existing);
      } else {
        updated.push({
          id: `${prefix}-${c}-${r}`,
          col: c,
          row: r,
          heightTier: 0,
          angleDirection: 0,
          color: defaultColor,
          active: true,
        });
      }
    }
  }
  return updated;
}

export function computeSquareGridPositions(
  prefix: string,
  cols: number,
  rows: number,
  tileSize: number,
  gap: number
): {
  positions: Map<string, { x: number; z: number }>;
  step: number;
  totalW: number;
  totalD: number;
} {
  const step = tileSize + gap;
  const totalW = cols * tileSize + (cols - 1) * gap;
  const totalD = rows * tileSize + (rows - 1) * gap;
  const positions = new Map<string, { x: number; z: number }>();

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = -totalW / 2 + tileSize / 2 + c * step;
      const z = -totalD / 2 + tileSize / 2 + r * step;
      positions.set(`${prefix}-${c}-${r}`, { x, z });
    }
  }

  return { positions, step, totalW, totalD };
}

export function appendBowtieKeysAndDebugToScene(
  meshes: PreviewMeshSpec[],
  prefix: string,
  cols: number,
  rows: number,
  tileSize: number,
  gap: number,
  bowtie: BowtieParams,
  positions: Map<string, { x: number; z: number }>,
  dirByCellId: Map<string, number>,
  showConnectorDebug: boolean
): void {
  if (!bowtie.hasConnector) return;

  const seamKeyGeom = createDualDucktailKeyGeometry(
    bowtie.cDepth,
    bowtie.cNeck,
    bowtie.cWidth,
    bowtie.cHeight,
    bowtie.cTol,
    gap
  );

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const posA = positions.get(`${prefix}-${c}-${r}`);
      if (!posA) continue;
      if (c + 1 < cols) {
        const posB = positions.get(`${prefix}-${c + 1}-${r}`);
        if (posB) {
          meshes.push({
            id: `${prefix}-key-h-${c}-${r}`,
            geometry: seamKeyGeom.clone(),
            material: { kind: 'color', color: '#475569', roughness: 0.45, metalness: 0.1 },
            position: [(posA.x + posB.x) * 0.5, 0, (posA.z + posB.z) * 0.5],
            rotation: [0, 0, 0],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'fixed',
          });
        }
      }
      if (r + 1 < rows) {
        const posB = positions.get(`${prefix}-${c}-${r + 1}`);
        if (posB) {
          meshes.push({
            id: `${prefix}-key-v-${c}-${r}`,
            geometry: seamKeyGeom.clone(),
            material: { kind: 'color', color: '#475569', roughness: 0.45, metalness: 0.1 },
            position: [(posA.x + posB.x) * 0.5, 0, (posA.z + posB.z) * 0.5],
            rotation: [0, Math.PI / 2, 0],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'fixed',
          });
        }
      }
    }
  }
  seamKeyGeom.dispose();

  if (showConnectorDebug) {
    appendSquareGridBowtieDebugMeshes(
      meshes,
      prefix,
      tileSize,
      bowtie.cDepth,
      bowtie.cNeck,
      bowtie.cWidth,
      bowtie.cHeight,
      bowtie.cTol,
      gap,
      cols,
      rows,
      positions,
      (col, row) => `${prefix}-${col}-${row}`,
      dirByCellId
    );
  }
}

export function buildSquareGridExportBundle(args: {
  prefix: string;
  fileSlug: string;
  target: ExportTargetKind;
  cols: number;
  rows: number;
  tileSize: number;
  gap: number;
  bowtie: BowtieParams;
  splitMode: 'unified' | 'elevation';
  baseColor: string;
  positions: Map<string, { x: number; z: number }>;
  cellsByKey: Map<string, CellData>;
  buildTileParts: (
    col: number,
    row: number,
    cell: CellData | undefined,
    rotY: number
  ) => {
    unified?: THREE.BufferGeometry;
    base?: THREE.BufferGeometry;
    relief?: THREE.BufferGeometry;
    color: string;
  };
}): SystemExportBundle {
  const {
    prefix,
    fileSlug,
    target,
    cols,
    rows,
    gap,
    bowtie,
    splitMode,
    baseColor,
    positions,
    cellsByKey,
    buildTileParts,
  } = args;

  const parts: ExportPartSpec[] = [];

  if (target === 'key-stl') {
    const geom = createDualDucktailKeyGeometry(
      bowtie.cDepth,
      bowtie.cNeck,
      bowtie.cWidth,
      bowtie.cHeight,
      bowtie.cTol,
      gap
    );
    parts.push({
      name: `${fileSlug}_bowtie_key`,
      geometry: geom,
      hexColor: '#475569',
    });
    return {
      parts,
      filename: `norholm_${fileSlug}_bowtie_key_${bowtie.cTol.toFixed(2)}mm.stl`,
    };
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const id = `${prefix}-${c}-${r}`;
      const pos = positions.get(id);
      const cell = cellsByKey.get(id);
      if (!pos) continue;
      const dir = cell?.angleDirection ?? 0;
      const rotY = (-dir * Math.PI) / 2;

      const built = buildTileParts(c, r, cell, rotY);

      if (splitMode === 'elevation' && built.base && built.relief) {
        if (target !== 'blocks-stl') {
          parts.push({
            name: `Tile_C${c + 1}R${r + 1}_Base`,
            geometry: built.base,
            position: [pos.x, 0, pos.z],
            rotation: [0, rotY, 0],
            hexColor: baseColor,
          });
        } else {
          built.base.dispose();
        }
        if (target !== 'base-stl') {
          parts.push({
            name: `Tile_C${c + 1}R${r + 1}_Relief`,
            geometry: built.relief,
            position: [pos.x, 0, pos.z],
            rotation: [0, rotY, 0],
            hexColor: built.color,
          });
        } else {
          built.relief.dispose();
        }
      } else if (built.unified) {
        parts.push({
          name: `Tile_C${c + 1}R${r + 1}`,
          geometry: built.unified,
          position: [pos.x, 0, pos.z],
          rotation: [0, rotY, 0],
          hexColor: built.color,
        });
      }
    }
  }

  // Include bowtie keys in 3MF & all-stl exports when Modular joinery is active
  if ((target === '3mf' || target === 'all-stl') && bowtie.hasConnector) {
    const keyGeom = createDualDucktailKeyGeometry(
      bowtie.cDepth,
      bowtie.cNeck,
      bowtie.cWidth,
      bowtie.cHeight,
      bowtie.cTol,
      gap
    );
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const posA = positions.get(`${prefix}-${c}-${r}`);
        if (!posA) continue;
        if (c + 1 < cols) {
          const posB = positions.get(`${prefix}-${c + 1}-${r}`);
          if (posB) {
            parts.push({
              name: `Bowtie_Key_H_C${c + 1}R${r + 1}`,
              geometry: keyGeom.clone(),
              position: [(posA.x + posB.x) * 0.5, 0, (posA.z + posB.z) * 0.5],
              rotation: [0, 0, 0],
              hexColor: '#475569',
            });
          }
        }
        if (r + 1 < rows) {
          const posB = positions.get(`${prefix}-${c}-${r + 1}`);
          if (posB) {
            parts.push({
              name: `Bowtie_Key_V_C${c + 1}R${r + 1}`,
              geometry: keyGeom.clone(),
              position: [(posA.x + posB.x) * 0.5, 0, (posA.z + posB.z) * 0.5],
              rotation: [0, Math.PI / 2, 0],
              hexColor: '#475569',
            });
          }
        }
      }
    }
    keyGeom.dispose();
  }

  const ext = target === '3mf' ? '3mf' : 'stl';
  const suffix =
    target === '3mf'
      ? splitMode === 'elevation'
        ? 'ams_2tone'
        : 'colored'
      : target.replace('-stl', '');

  return {
    parts,
    filename: `norholm_${fileSlug}_${cols}x${rows}_${suffix}.${ext}`,
  };
}
