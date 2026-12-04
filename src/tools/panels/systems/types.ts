/**
 * systems/types.ts
 * Clean modular plugin contracts separating the Configurator (UI + State)
 * from the Generator Backend (Pure CAD Mesh Assembly + Exports + Telemetry)
 * for every architectural tile system.
 */

import React from 'react';
import { CellData, GridConfig, GridDerivedMetrics, PanelSystem } from '../types/grid';
import type {
  AnglePatternType,
  ExportPartSpec,
  ExportTargetKind,
  PresetType,
  PreviewMeshSpec,
  SystemExportBundle,
  SystemPreviewScene,
  SystemTelemetry,
  TelemetryChip,
  TileSystemGeneratorBackend,
} from './generatorTypes';

export type {
  AnglePatternType,
  ExportPartSpec,
  ExportTargetKind,
  PresetType,
  PreviewMeshSpec,
  SystemExportBundle,
  SystemPreviewScene,
  SystemTelemetry,
  TelemetryChip,
  TileSystemGeneratorBackend,
};

export interface ConfiguratorSectionProps {
  config: GridConfig;
  cells?: CellData[];
  metrics: GridDerivedMetrics;
  onConfigChange: (updates: Partial<GridConfig>) => void;
  onUpdateCell?: (cellId: string, patch: Partial<CellData>) => void;
  onUpdateAllCells?: (patch: Partial<CellData>) => void;
  onDimensionChange: (key: 'width' | 'depth' | 'pitch' | 'dividerWidth', value: number) => void;
  onHeightTierChange: (index: number, value: number) => void;
  onRandomizeHeights: () => void;
  onApplyHeightPreset: (preset: PresetType) => void;
  onApplyAnglePattern?: (pattern: AnglePatternType) => void;
  onExportDucktailKey?: () => void;
}

/**
 * Configurator Frontend & State Controller interface.
 */
export interface TileSystemConfigurator {
  getDefaults: () => { config: GridConfig; cells: CellData[] };
  onConfigUpdate?: (
    prevConfig: GridConfig,
    updates: Partial<GridConfig>,
    currentCells: CellData[],
    activePalette: string[]
  ) => CellData[] | null;
  onCellClick?: (
    cell: CellData,
    config: GridConfig,
    activePalette: string[]
  ) => CellData;
  onApplyHeightPreset?: (
    preset: PresetType,
    config: GridConfig,
    cells: CellData[],
    metrics: GridDerivedMetrics,
    activePalette: string[]
  ) => CellData[];
  onApplyAnglePattern?: (
    pattern: AnglePatternType,
    cells: CellData[],
    config: GridConfig,
    activePalette: string[]
  ) => CellData[];
  colorStrategyMode: 'by-height' | 'by-angle';
  colorStrategyLabel: string;
  DimensionsSection: React.FC<ConfiguratorSectionProps>;
  ModularSection: React.FC<ConfiguratorSectionProps>;
  ReliefSection: React.FC<ConfiguratorSectionProps>;
  PresetsSection: React.FC<ConfiguratorSectionProps>;
}

export type SystemCategoryId =
  | 'all'
  | 'modular'
  | 'fluted'
  | 'tessellations'
  | 'terrains';

export interface TileSystemMetadata {
  id: PanelSystem;
  categoryTag: string;
  filterCategory?: Exclude<SystemCategoryId, 'all'>;
  categoryAccent: 'slate' | 'cyan' | 'emerald' | 'amber';
  hoverBorderClass: string;
  shortTitle: string;
  fullTitle: string;
  sidebarSubtitle: string;
  badgeLabel: string;
  cardDescription: string;
  tooltip: string;
  IconComponent: React.FC<{ className?: string }>;
}

export interface TileSystemModule {
  id: PanelSystem;
  meta: TileSystemMetadata;
  generator: TileSystemGeneratorBackend;
  configurator: TileSystemConfigurator;
}
