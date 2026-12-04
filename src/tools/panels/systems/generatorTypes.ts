/**
 * systems/generatorTypes.ts
 * Pure TypeScript contracts for CAD Geometry Backends (ZERO React / DOM dependencies).
 * Shared safely across Web Workers, headless geometry validation, and exporters.
 */

import * as THREE from 'three';
import { CellData, GridConfig } from '../types/grid';

export type PresetType = 'flat' | 'stepped' | 'pyramid' | 'checker' | 'wave' | 'valley' | 'ridge';

export type AnglePatternType =
  | 'checker'
  | 'chevron'
  | 'spiral'
  | 'pyramid'
  | 'gallery'
  | 'uniform'
  | 'random'
  | 'rotate-cw'
  | 'invert';

export interface TelemetryChip {
  label: string;
  value: string;
  accent?: 'cyan' | 'emerald' | 'amber' | 'default';
}

export interface PreviewMeshSpec {
  id: string;
  geometry: THREE.BufferGeometry;
  material: {
    kind: 'base' | 'color' | 'hitbox' | 'debug-male' | 'debug-female';
    color?: string;
    metalness?: number;
    roughness?: number;
    doubleSide?: boolean;
  };
  position: [number, number, number];
  rotation?: [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
  userData?: Record<string, unknown>;
  /**
   * Controls how the exploded view slider affects this mesh:
   * - 'vertical': lifts along +Y relative to baseY (e.g. modular blocks)
   * - 'fixed': stays anchored regardless of explodedLift (e.g. monolithic, base plate, or radially offset key)
   */
  explodedBehavior?: 'vertical' | 'fixed';
  baseY?: number;
}

export interface SystemPreviewScene {
  meshes: PreviewMeshSpec[];
  boundsWidth: number;
  boundsDepth: number;
}

export interface ExportPartSpec {
  name: string;
  geometry: THREE.BufferGeometry;
  position?: [number, number, number];
  rotation?: [number, number, number];
  hexColor: string;
}

export type ExportTargetKind = '3mf' | 'base-stl' | 'blocks-stl' | 'all-stl' | 'key-stl';

export interface SystemExportBundle {
  parts: ExportPartSpec[];
  filename: string;
}

export interface SystemTelemetry {
  items: TelemetryChip[];
  dimensionsSummary: string;
  heightsSummary: string;
  presetsSummary: string;
  heightsSectionTitle: string;
  presetsSectionTitle: string;
  supportsRandomizer?: boolean;
  supportsInteractiveClick?: boolean;
  supportsExplodedView?: boolean;
  supportsColorPalette?: boolean;
  customExportLabels?: {
    baseTitle: string;
    baseSubtitle: string;
    blocksTitle: string;
    blocksSubtitle: string;
    allTitle: string;
    allSubtitle: string;
  };
}

/**
 * Pure CAD Generator Backend interface (No React / DOM dependencies).
 */
export interface TileSystemGeneratorBackend {
  buildPreviewScene: (config: GridConfig, cells: CellData[]) => SystemPreviewScene;
  buildExportParts: (
    config: GridConfig,
    cells: CellData[],
    target: ExportTargetKind
  ) => SystemExportBundle;
  computeTelemetry: (config: GridConfig, cells: CellData[]) => SystemTelemetry;
}
