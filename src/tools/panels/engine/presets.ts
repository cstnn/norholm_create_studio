/**
 * engine/presets.ts
 * Built-in reusable architectural design presets & custom user preset management (P1).
 * Works cleanly across all 25 tile systems, enforcing printable invariants on apply.
 */

import { CellData, GridConfig, PanelSystem } from '../types/grid';
import { applySeamlessTransitions } from './seamlessTransitions';
import { sanitizePrintableConfig } from './parameterValidator';

export interface DesignPresetDefinition {
  id: string;
  name: string;
  description: string;
  tag: string;
  accent: 'cyan' | 'emerald' | 'amber' | 'slate';
  isCustom?: boolean;
  /** Applied universally across any system */
  mode?: 'standard' | 'modular';
  seamlessPanels?: boolean;
  amsSplit?: 'unified' | 'elevation';
  activeColor?: string;
  baseColor?: string;
  colorAssignmentMode?: 'by-height' | 'by-angle' | 'random' | 'manual';
  colorCount?: number;
  /** Optional scale hints adapted cleanly to active system */
  targetTileSize?: number;
  reliefScale?: number; // multiplier around 1.0
  /** Optional full saved config overrides for user-saved custom presets */
  customConfigPatch?: Partial<GridConfig>;
}

const CUSTOM_PRESETS_STORAGE_KEY = 'norholm_custom_presets_v1';

const SYSTEM_SPLIT_KEYS: Partial<Record<PanelSystem, keyof GridConfig>> = {
  bauhaus: 'amsSplitMode',
  wave: 'waveSplitMode',
  topo: 'topoSplitMode',
  voronoi: 'voronoiSplitMode',
  perforated: 'perforatedSplitMode',
  discfield: 'discSplitMode',
  angledcyl: 'acSplitMode',
  hilbert: 'hilbertSplitMode',
  scallop: 'scallopSplitMode',
  microhex: 'microhexSplitMode',
  ashlar: 'ashlarSplitMode',
  louver: 'louverSplitMode',
  weave: 'weaveSplitMode',
  herringbone: 'herringboneSplitMode',
  voxel: 'voxelSplitMode',
  elevation: 'amsSplitMode',
  angled: 'amsSplitMode',
  triangle: 'amsSplitMode',
  hexagon: 'amsSplitMode',
  origami: 'amsSplitMode',
  fluted: 'amsSplitMode',
  hexslat: 'amsSplitMode',
  lattice: 'amsSplitMode',
  arcrelief: 'amsSplitMode',
  ribbon: 'amsSplitMode',
};

const SYSTEM_BASE_COLOR_KEYS: Partial<Record<PanelSystem, keyof GridConfig>> = {
  bauhaus: 'bauhausBaseColor',
  wave: 'waveBaseColor',
  topo: 'topoBaseColor',
  voronoi: 'voronoiBaseColor',
  perforated: 'perforatedBaseColor',
  discfield: 'discBaseColor',
  angledcyl: 'acBaseColor',
  hilbert: 'hilbertBaseColor',
  scallop: 'scallopBaseColor',
  microhex: 'microhexBaseColor',
  ashlar: 'ashlarBaseColor',
  louver: 'louverBaseColor',
  weave: 'weaveBaseColor',
  herringbone: 'herringboneBaseColor',
  voxel: 'voxelBaseColor',
  elevation: 'amsBaseColor',
  angled: 'amsBaseColor',
  triangle: 'amsBaseColor',
  hexagon: 'amsBaseColor',
  origami: 'amsBaseColor',
  fluted: 'amsBaseColor',
  hexslat: 'amsBaseColor',
  lattice: 'amsBaseColor',
  arcrelief: 'amsBaseColor',
  ribbon: 'amsBaseColor',
};

const TILE_SIZE_KEYS: Partial<Record<PanelSystem, keyof GridConfig>> = {
  origami: 'origamiTileSize',
  fluted: 'flutedTileSize',
  lattice: 'latticeTileSize',
  arcrelief: 'arcTileSize',
  ribbon: 'ribbonTileSize',
  bauhaus: 'bauhausTileSize',
  wave: 'waveTileSize',
  topo: 'topoTileSize',
  voronoi: 'voronoiTileSize',
  perforated: 'perforatedTileSize',
  discfield: 'discTileSize',
  angledcyl: 'acTileSize',
  hilbert: 'hilbertTileSize',
  scallop: 'scallopTileSize',
  microhex: 'microhexTileSize',
  ashlar: 'ashlarTileSize',
  louver: 'louverTileSize',
  weave: 'weaveTileSize',
  herringbone: 'herringboneTileSize',
  voxel: 'voxelTileSize',
};

export const ARCHITECTURAL_DESIGN_PRESETS: DesignPresetDefinition[] = [
  {
    id: 'nordic-minimalist',
    name: 'Nordic Minimalist',
    description: 'Clean light-gray (#e2e8f0) monolithic matte gallery wall with unified finish.',
    tag: 'GALLERY',
    accent: 'slate',
    mode: 'modular',
    seamlessPanels: false,
    amsSplit: 'unified',
    activeColor: '#e2e8f0',
    baseColor: '#cbd5e1',
    colorAssignmentMode: 'manual',
    targetTileSize: 150,
  },
  {
    id: 'high-contrast-ams',
    name: 'High-Contrast 2-Tone AMS',
    description: 'Deep obsidian slate base slab paired with crisp chalk-gray upper relief cap.',
    tag: '2-TONE AMS',
    accent: 'amber',
    mode: 'modular',
    amsSplit: 'elevation',
    activeColor: '#e2e8f0',
    baseColor: '#1e293b',
    colorAssignmentMode: 'manual',
  },
  {
    id: 'seamless-gallery-flow',
    name: 'Seamless Wall Flow',
    description: 'Zero-gap flush joints and continuous cross-panel field flow across adjacent tiles.',
    tag: 'SEAMLESS',
    accent: 'emerald',
    mode: 'modular',
    seamlessPanels: true,
    amsSplit: 'unified',
    activeColor: '#e2e8f0',
    baseColor: '#334155',
    colorAssignmentMode: 'manual',
  },
  {
    id: 'compact-250-plate',
    name: 'Compact 250mm Bed Fit',
    description: 'Resizes tiles cleanly to 120mm / 200mm plates to fit standard 256×256mm printers.',
    tag: 'PRINTER FIT',
    accent: 'cyan',
    mode: 'modular',
    targetTileSize: 120,
    activeColor: '#e2e8f0',
  },
  {
    id: 'studio-terracotta-ams',
    name: 'Nordic Charcoal & Ochre',
    description: 'Warm amber-gold relief contrast layered onto dark charcoal architectural backing.',
    tag: 'ACCENT AMS',
    accent: 'amber',
    mode: 'modular',
    amsSplit: 'elevation',
    activeColor: '#eab308',
    baseColor: '#1e293b',
    colorAssignmentMode: 'manual',
  },
];

export function applyDesignPresetToConfig(
  preset: DesignPresetDefinition,
  currentConfig: GridConfig,
  currentCells: CellData[]
): { config: GridConfig; cells: CellData[]; adjustments: string[] } {
  const sys: PanelSystem = currentConfig.panelSystem ?? 'elevation';
  let next: GridConfig = {
    ...currentConfig,
    dimensions: { ...currentConfig.dimensions },
    heightTiers: [...currentConfig.heightTiers] as [number, number, number, number],
    ...(preset.customConfigPatch ?? {}),
  };

  if (preset.mode) next.mode = preset.mode;
  if (preset.activeColor) next.activeColor = preset.activeColor;
  if (preset.colorAssignmentMode) next.colorAssignmentMode = preset.colorAssignmentMode;
  if (preset.colorCount) next.colorCount = preset.colorCount;

  if (preset.amsSplit) {
    const splitKey = SYSTEM_SPLIT_KEYS[sys];
    if (splitKey) {
      (next as unknown as Record<string, unknown>)[splitKey] = preset.amsSplit;
    }
    next.amsSplitMode = preset.amsSplit;
  }

  if (preset.baseColor) {
    const baseKey = SYSTEM_BASE_COLOR_KEYS[sys];
    if (baseKey) {
      (next as unknown as Record<string, unknown>)[baseKey] = preset.baseColor;
    }
    next.amsBaseColor = preset.baseColor;
  }

  if (preset.targetTileSize) {
    const sizeKey = TILE_SIZE_KEYS[sys];
    if (sizeKey) {
      (next as unknown as Record<string, unknown>)[sizeKey] = preset.targetTileSize;
    } else if (sys === 'elevation' || sys === 'angled') {
      next.dimensions.width = Math.min(250, Math.max(150, preset.targetTileSize * 2));
      next.dimensions.depth = Math.min(250, Math.max(150, preset.targetTileSize * 2));
    } else if (sys === 'hexagon') {
      next.hexagonDiameter = Math.min(220, Math.max(100, preset.targetTileSize));
    } else if (sys === 'hexslat') {
      next.hexSlatDiameter = Math.min(220, Math.max(100, preset.targetTileSize));
    } else if (sys === 'triangle') {
      next.triangleSideLength = Math.min(220, Math.max(140, preset.targetTileSize * 1.5));
    }
  }

  if (preset.seamlessPanels !== undefined) {
    next = applySeamlessTransitions(next, preset.seamlessPanels);
  }

  const sanitized = sanitizePrintableConfig(next);
  next = sanitized.config;

  const updatedCells =
    preset.activeColor && (!preset.colorAssignmentMode || preset.colorAssignmentMode === 'manual')
      ? currentCells.map((c) => ({ ...c, color: preset.activeColor! }))
      : currentCells;

  return {
    config: next,
    cells: updatedCells,
    adjustments: sanitized.adjustments,
  };
}

export function loadCustomPresets(): DesignPresetDefinition[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomPreset(
  name: string,
  config: GridConfig
): DesignPresetDefinition[] {
  const sys = config.panelSystem ?? 'elevation';
  const splitKey = SYSTEM_SPLIT_KEYS[sys];
  const baseKey = SYSTEM_BASE_COLOR_KEYS[sys];
  const splitVal = splitKey ? (config[splitKey] as 'unified' | 'elevation' | undefined) : undefined;
  const baseVal = baseKey ? (config[baseKey] as string | undefined) : undefined;

  const newPreset: DesignPresetDefinition = {
    id: `custom-${Date.now()}`,
    name: name.trim() || `Custom ${sys.toUpperCase()} Style`,
    description: `Saved ${sys.toUpperCase()} parameters (${config.mode} · ${config.seamlessPanels ? 'Seamless' : 'Standard seam'})`,
    tag: 'CUSTOM',
    accent: 'cyan',
    isCustom: true,
    mode: config.mode,
    seamlessPanels: config.seamlessPanels,
    amsSplit: splitVal,
    activeColor: config.activeColor,
    baseColor: baseVal,
    colorAssignmentMode: config.colorAssignmentMode,
    colorCount: config.colorCount,
    customConfigPatch: {
      ...config,
      panelSystem: undefined, // Reusable across systems, while retaining matching keys
    },
  };

  const existing = loadCustomPresets();
  const updated = [newPreset, ...existing].slice(0, 20);
  try {
    window.localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors gracefully
  }
  return updated;
}

export function deleteCustomPreset(id: string): DesignPresetDefinition[] {
  const existing = loadCustomPresets().filter((p) => p.id !== id);
  try {
    window.localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore
  }
  return existing;
}
