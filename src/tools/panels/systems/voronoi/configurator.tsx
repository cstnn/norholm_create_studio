/**
 * systems/voronoi/configurator.tsx
 * Configurator Frontend UI sections for the Voronoi Terrain Modular Wall System.
 */

import React from 'react';
import {
  Dices,
  Download,
  Grid,
  Hexagon,
  Layers,
  Paintbrush,
  Palette,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  VoronoiCellStyle,
  VoronoiContinuityMode,
  VoronoiEdgeMode,
  VoronoiHeightDist,
  VoronoiSiblingPattern,
  VoronoiSplitMode,
} from '../../types/grid';
import { ALL_FILAMENT_COLORS } from '../../utils/cadPrimitives';
import { ConfiguratorSectionProps } from '../types';
import { getVoronoiParams } from './generator';

const SIBLING_MOTIFS: Array<{
  id: VoronoiSiblingPattern;
  label: string;
  desc: string;
}> = [
  { id: 'shard', label: 'Crystalline Shard', desc: 'Angular diagonal facets' },
  { id: 'canyon', label: 'Ridged Canyon', desc: 'Diagonal valley trough' },
  { id: 'basalt', label: 'Basalt Cluster', desc: 'Crisp polygonal columns' },
  { id: 'organic', label: 'Organic Pebble', desc: 'Flowing natural cluster' },
];

const SiblingMotifGlyph: React.FC<{ pattern: VoronoiSiblingPattern }> = ({ pattern }) => (
  <svg viewBox="0 0 36 36" className="w-8 h-8 stroke-current fill-none shrink-0" strokeWidth="1.4">
    <rect x="2" y="2" width="32" height="32" rx="2" strokeOpacity="0.4" />
    {pattern === 'shard' && (
      <>
        <polygon points="2,2 20,2 14,16 2,12" />
        <polygon points="20,2 34,2 34,18 14,16" />
        <polygon points="2,12 14,16 18,34 2,34" />
        <polygon points="14,16 34,18 34,34 18,34" />
        <line x1="2" y1="2" x2="34" y2="34" strokeOpacity="0.45" strokeDasharray="2 2" />
      </>
    )}
    {pattern === 'canyon' && (
      <>
        <polyline points="2,24 12,18 18,12 24,8 34,4" />
        <polyline points="4,34 16,26 22,20 28,14 34,10" />
        <line x1="12" y1="18" x2="16" y2="26" />
        <line x1="18" y1="12" x2="22" y2="20" />
        <line x1="24" y1="8" x2="28" y2="14" />
      </>
    )}
    {pattern === 'basalt' && (
      <>
        <polygon points="11,6 20,6 24,13 20,20 11,20 7,13" />
        <polygon points="24,13 33,13 33,24 25,27 20,20" />
        <polygon points="7,13 11,20 9,30 2,28 2,16" />
        <polygon points="11,20 20,20 25,27 20,34 9,30" />
      </>
    )}
    {pattern === 'organic' && (
      <>
        <circle cx="13" cy="13" r="6.5" strokeOpacity="0.7" />
        <circle cx="24" cy="14" r="5" strokeOpacity="0.55" />
        <circle cx="15" cy="25" r="5.5" strokeOpacity="0.6" />
        <circle cx="26" cy="26" r="4" strokeOpacity="0.45" />
      </>
    )}
  </svg>
);

const CellStyleGlyph: React.FC<{ styleId: VoronoiCellStyle }> = ({ styleId }) => (
  <svg viewBox="0 0 36 22" className="w-8 h-5 stroke-current fill-none mx-auto" strokeWidth="1.5">
    {styleId === 'planar' && (
      <>
        <polygon points="6,16 10,6 22,4 30,11 26,18 14,19" />
        <line x1="10" y1="6" x2="18" y2="12" strokeOpacity="0.6" />
        <line x1="22" y1="4" x2="18" y2="12" strokeOpacity="0.6" />
        <line x1="30" y1="11" x2="18" y2="12" strokeOpacity="0.6" />
        <line x1="14" y1="19" x2="18" y2="12" strokeOpacity="0.6" />
      </>
    )}
    {styleId === 'stepped' && (
      <>
        <polygon points="4,17 9,12 27,12 32,17" />
        <polygon points="8,12 12,8 24,8 28,12" />
        <polygon points="12,8 15,4 21,4 24,8" />
      </>
    )}
    {styleId === 'smooth' && (
      <>
        <path d="M4,18 Q18,1 32,18" strokeWidth="1.7" />
        <path d="M8,18 Q18,8 28,18" strokeOpacity="0.45" />
      </>
    )}
  </svg>
);

const EdgeModeGlyph: React.FC<{ edgeId: VoronoiEdgeMode }> = ({ edgeId }) => (
  <svg viewBox="0 0 32 14" className="w-7 h-3.5 stroke-current fill-none mx-auto" strokeWidth="1.7">
    {edgeId === 'sharp' && <polyline points="4,11 4,3 28,3" />}
    {edgeId === 'chamfer' && <polyline points="4,11 4,7 11,3 28,3" />}
    {edgeId === 'rounded' && <path d="M4,11 L4,7 Q4,3 10,3 L28,3" />}
  </svg>
);

export const VoronoiDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getVoronoiParams(config);

  const updateMetrics = (cols: number, rows: number, tileSize: number, gap: number) => {
    onConfigChange({
      voronoiCols: cols,
      voronoiRows: rows,
      voronoiTileSize: tileSize,
      voronoiGap: gap,
      dimensions: {
        ...config.dimensions,
        width: tileSize,
        depth: tileSize,
        pitch: tileSize,
      },
    });
  };

  return (
    <>
      {/* Wall Grid Matrix */}
      <div className="space-y-2 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium flex items-center gap-1.5">
            <Grid className="w-3.5 h-3.5 text-amber-400" />
            <span>Wall Grid Matrix</span>
          </span>
          <span className="font-mono text-amber-400 font-bold tabular-nums text-sm">
            {p.cols}×{p.rows} ({p.cols * p.rows} Tiles)
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Columns</span>
              <span className="font-mono text-white font-bold tabular-nums">{p.cols}</span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {[1, 2, 3, 4, 5].map((c) => (
                <button
                  key={`vr-c-${c}`}
                  type="button"
                  onClick={() => updateMetrics(c, p.rows, p.tileSize, p.gap)}
                  className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                    p.cols === c
                      ? 'bg-amber-500/25 text-amber-300 border-amber-500/50 font-bold'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Rows</span>
              <span className="font-mono text-white font-bold tabular-nums">{p.rows}</span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {[1, 2, 3, 4, 5].map((r) => (
                <button
                  key={`vr-r-${r}`}
                  type="button"
                  onClick={() => updateMetrics(p.cols, r, p.tileSize, p.gap)}
                  className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                    p.rows === r
                      ? 'bg-amber-500/25 text-amber-300 border-amber-500/50 font-bold'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Spec Sheet Quick Matrix Compositions */}
        <div className="grid grid-cols-4 gap-1 pt-1">
          {[
            { label: '3×3 ★', c: 3, r: 3 },
            { label: '4×2', c: 4, r: 2 },
            { label: '3×2', c: 3, r: 2 },
            { label: '2×2', c: 2, r: 2 },
          ].map((m) => (
            <button
              key={m.label}
              type="button"
              onClick={() => updateMetrics(m.c, m.r, p.tileSize, p.gap)}
              className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                p.cols === m.c && p.rows === m.r
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 font-bold'
                  : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex justify-between text-[10px] text-slate-500 font-mono tabular-nums pt-1 border-t border-slate-800/70">
          <span>
            Wall: {(p.cols * p.tileSize + (p.cols - 1) * p.gap).toFixed(0)} ×{' '}
            {(p.rows * p.tileSize + (p.rows - 1) * p.gap).toFixed(0)} mm
          </span>
          <span className="text-amber-400">
            {p.continuityMode === 'rotatable' ? 'Rotatable Siblings' : 'Global Terrain'}
          </span>
        </div>
      </div>

      {/* Tile Footprint Size */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Tile Footprint Size</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {p.tileSize} × {p.tileSize} mm
          </span>
        </div>
        <input
          type="range"
          min={100}
          max={220}
          step={5}
          value={p.tileSize}
          onChange={(e) => updateMetrics(p.cols, p.rows, Number(e.target.value), p.gap)}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-5 gap-1 pt-1">
          {[100, 120, 150, 180, 220].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => updateMetrics(p.cols, p.rows, s, p.gap)}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                p.tileSize === s
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {s}
              {s === 150 ? '★' : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Tile Seam Reveal Gap */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Tile Seam Reveal Gap</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">
            {p.gap.toFixed(2)} mm
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={2.0}
          step={0.1}
          value={p.gap}
          onChange={(e) => updateMetrics(p.cols, p.rows, p.tileSize, Number(e.target.value))}
          className="w-full cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-500 font-mono tabular-nums">
          <span>0.0 mm (Flush)</span>
          <span className="text-cyan-400 font-semibold">0.4 mm (Architectural)</span>
          <span>2.0 mm</span>
        </div>
      </div>
    </>
  );
};

export const VoronoiModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getVoronoiParams(config);
  const totalSeamKeys = Math.max(0, (p.cols - 1) * p.rows + p.cols * (p.rows - 1));

  if (config.mode === 'standard') {
    return (
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800 text-[11px] text-slate-400 space-y-1.5">
        <div className="flex items-center gap-2 text-white font-semibold">
          <span className="font-mono text-amber-400 text-xs">|&gt;&lt;|</span>
          <span>Dovetail Connectors Disabled</span>
        </div>
        <p className="leading-snug">
          <strong className="text-slate-300">Standard Smooth-Edge Mode</strong> is active. Tiles have clean flat perimeter walls for direct wall mounting with zero edge pockets.
        </p>
        <p className="text-[10px] text-cyan-400">
          Switch to <strong className="underline">Modular Mode</strong> in the top bar to enable 4-sided edge dovetail slots and the standalone bowtie key.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-mono text-cyan-400 font-bold text-sm tracking-wider">|&gt;&lt;|</span>
            <div>
              <div className="font-semibold text-white">4-Sided Edge Slots &amp; Bowtie Key</div>
              <div className="text-[10px] text-cyan-300 font-mono tabular-nums">
                Required Keys for {p.cols}×{p.rows}: {totalSeamKeys}×
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={config.showHexConnector ?? true}
            onChange={(e) => onConfigChange({ showHexConnector: e.target.checked })}
            className="rounded border-slate-700 text-cyan-500"
          />
        </div>

        <p className="text-[11px] text-slate-400 leading-snug">
          Centered female dovetail slots on all 4 tile edges let you rotate sibling Voronoi tiles +90° or join seamless global fields flush on the wall.
        </p>

        {(config.showHexConnector ?? true) && (
          <div className="space-y-2.5 pt-1 border-t border-slate-800/80">
            <div className="space-y-1 p-2 bg-slate-900/70 rounded border border-cyan-500/25">
              <div className="flex justify-between text-xs items-center">
                <span className="text-cyan-300 font-semibold flex items-center gap-1">
                  <Layers className="w-3 h-3" />
                  <span>Exploded / Seam Inspect</span>
                </span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {((config.explodedLift ?? 0) * 0.25).toFixed(1)} mm gap
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={48}
                step={2}
                value={config.explodedLift ?? 0}
                onChange={(e) => onConfigChange({ explodedLift: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Pocket Depth Into Side</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {p.cDepth.toFixed(1)} mm
                </span>
              </div>
              <input
                type="range"
                min={4}
                max={15}
                step={0.5}
                value={config.hexConnectorDepth ?? 8}
                onChange={(e) => onConfigChange({ hexConnectorDepth: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Neck Width at Seam</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {p.cNeck.toFixed(1)} mm
                </span>
              </div>
              <input
                type="range"
                min={3}
                max={10}
                step={0.5}
                value={config.hexConnectorNeck ?? 6}
                onChange={(e) => onConfigChange({ hexConnectorNeck: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Dovetail Base Width</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {p.cWidth.toFixed(1)} mm
                </span>
              </div>
              <input
                type="range"
                min={8}
                max={24}
                step={0.5}
                value={config.hexConnectorWidth ?? 14}
                onChange={(e) => onConfigChange({ hexConnectorWidth: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Slot Height from Bottom</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {p.cHeight.toFixed(1)} mm
                </span>
              </div>
              <input
                type="range"
                min={3}
                max={10}
                step={0.5}
                value={config.hexConnectorHeight ?? 5.5}
                onChange={(e) => onConfigChange({ hexConnectorHeight: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Key Fit Clearance Tolerance</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  ±{p.cTol.toFixed(2)} mm
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.30}
                step={0.01}
                value={p.cTol}
                onChange={(e) => onConfigChange({ hexConnectorTolerance: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>

            {onExportDucktailKey && (
              <button
                type="button"
                onClick={onExportDucktailKey}
                className="w-full mt-2 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-cyan-400 hover:text-cyan-300 border border-cyan-500/30 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Bowtie Key (|&gt;&lt;|) STL</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const VoronoiReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getVoronoiParams(config);

  const cellStyles: Array<{ id: VoronoiCellStyle; label: string }> = [
    { id: 'planar', label: 'Planar (Faceted)' },
    { id: 'stepped', label: 'Stepped (Terraces)' },
    { id: 'smooth', label: 'Smooth (Curved)' },
  ];

  const edgeModes: Array<{ id: VoronoiEdgeMode; label: string }> = [
    { id: 'sharp', label: 'Sharp' },
    { id: 'chamfer', label: 'Chamfer' },
    { id: 'rounded', label: 'Rounded' },
  ];

  const heightDists: Array<{ id: VoronoiHeightDist; label: string }> = [
    { id: 'linear', label: 'Linear' },
    { id: 'ease-in', label: 'Ease In' },
    { id: 'ease-out', label: 'Ease Out' },
    { id: 'custom', label: 'Custom' },
  ];

  const baseSwatches = [
    { name: 'Cool Slate', hex: '#cbd5e1' },
    { name: 'Light Gray', hex: '#e2e8f0' },
    { name: 'Warm Stone', hex: '#d6d3d1' },
    { name: 'Graphite Slate', hex: '#334155' },
    { name: 'Obsidian', hex: '#1e293b' },
    ...ALL_FILAMENT_COLORS.slice(0, 3),
  ];

  return (
    <div className="space-y-3.5">
      {/* 1. Tile Connection Mode & Rotatable Sibling Motifs */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Hexagon className="w-3.5 h-3.5 text-amber-400" />
            <span>Tile Connection Mode</span>
          </span>
          <span className="text-[10px] font-mono text-amber-300 font-semibold uppercase">
            {p.continuityMode}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-800">
          {(
            [
              { id: 'rotatable', label: 'Rotatable Siblings' },
              { id: 'global', label: 'Global Terrain Grid' },
            ] as Array<{ id: VoronoiContinuityMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onConfigChange({ voronoiContinuityMode: m.id })}
              className={`py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                p.continuityMode === m.id
                  ? 'bg-amber-400 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {p.continuityMode === 'rotatable' ? (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-amber-300 font-semibold flex items-center gap-1">
                <Paintbrush className="w-3 h-3" />
                <span>Sibling Pattern Brush</span>
              </span>
              <span className="text-[10px] text-slate-400">
                Click tiles to rotate +90° or paint
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SIBLING_MOTIFS.map((m) => {
                const isSelected = p.activePattern === m.id && config.toolMode === 'pattern';
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      onConfigChange({
                        voronoiActivePattern: m.id,
                        voronoiContinuityMode: 'rotatable',
                        toolMode: 'pattern',
                      })
                    }
                    className={`p-2 rounded-lg border text-left transition-all cursor-pointer flex items-center gap-2 ${
                      isSelected
                        ? 'bg-amber-400/20 border-amber-400 text-white shadow-sm'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <SiblingMotifGlyph pattern={m.id} />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold truncate">{m.label}</div>
                      <div className="text-[9px] text-slate-400 truncate">{m.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-[10px] text-slate-400 leading-snug">
            Seamless continuous Voronoi diagram computed across the full {p.cols}×{p.rows} wall matrix and split cleanly across every tile edge.
          </p>
        )}
      </div>

      {/* 2. Seed Density, Regularity & Seed */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs">Voronoi Cell Distribution</span>
          <button
            type="button"
            onClick={() => onConfigChange({ voronoiSeed: Math.floor(Math.random() * 8900) + 1000 })}
            className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 text-[10px] font-mono flex items-center gap-1 cursor-pointer"
            title="Re-roll Voronoi seed points"
          >
            <RefreshCw className="w-2.5 h-2.5 text-amber-400" />
            <span>Seed #{p.seed}</span>
          </button>
        </div>

        {/* Cell Count (4..60) */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Cell Count (Density)</span>
            <span className="font-mono text-amber-400 font-bold tabular-nums">
              {p.cellCount} / tile
            </span>
          </div>
          <input
            type="range"
            min={4}
            max={60}
            step={1}
            value={p.cellCount}
            onChange={(e) => onConfigChange({ voronoiCellCount: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-500 font-mono">
            <span>4 (Bold)</span>
            <span className="text-amber-300">16★</span>
            <span>60 (Micro)</span>
          </div>
        </div>

        {/* Regularity (0..100%) */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Regularity</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.regularity.toFixed(2)} ({Math.round(p.regularity * 100)}%)
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1.0}
            step={0.05}
            value={p.regularity}
            onChange={(e) => onConfigChange({ voronoiRegularity: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-500 font-mono">
            <span>0.00 Organic</span>
            <span className="text-cyan-400">0.30★</span>
            <span>1.00 Lattice</span>
          </div>
        </div>
      </div>

      {/* 3. Cell Style, Elevation & Directional Gradient */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs">3D Relief &amp; Surface Style</span>
          <span className="text-[10px] font-mono text-amber-300 font-bold tabular-nums">
            {p.invert ? '-' : ''}
            {p.heightRange.toFixed(1)} mm
          </span>
        </div>

        {/* Cell Style Cards */}
        <div className="grid grid-cols-3 gap-1.5">
          {cellStyles.map((cs) => (
            <button
              key={cs.id}
              type="button"
              onClick={() => onConfigChange({ voronoiCellStyle: cs.id })}
              className={`py-2 px-1 rounded-lg border text-[10px] font-semibold transition-colors cursor-pointer flex flex-col items-center gap-1 ${
                p.cellStyle === cs.id
                  ? 'bg-amber-500/20 text-amber-300 border-amber-400 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              <CellStyleGlyph styleId={cs.id} />
              <span className="text-center leading-tight">{cs.label}</span>
            </button>
          ))}
        </div>

        {/* Height Range (1..12mm) */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-white">Height Range (Relief)</span>
            <span className="font-mono text-amber-400 font-bold tabular-nums">
              {p.heightRange.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={1.0}
            max={12.0}
            step={0.5}
            value={p.heightRange}
            onChange={(e) => onConfigChange({ voronoiHeightRange: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Terrace Levels when Stepped */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">
              Terrace Levels {p.cellStyle !== 'stepped' ? '(Stepped Mode)' : ''}
            </span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.terraceLevels} Levels
            </span>
          </div>
          <input
            type="range"
            min={2}
            max={12}
            step={1}
            value={p.terraceLevels}
            onChange={(e) => onConfigChange({ voronoiTerraceLevels: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Height Variation */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Height Variation</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {Math.round(p.heightVariation * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1.0}
            step={0.05}
            value={p.heightVariation}
            onChange={(e) => onConfigChange({ voronoiHeightVariation: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Height Distribution Curve */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-[11px] text-slate-300">
            <span>Height Distribution</span>
            <span className="font-mono text-cyan-400 uppercase font-bold">{p.heightDist}</span>
          </div>
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
            {heightDists.map((hd) => (
              <button
                key={hd.id}
                type="button"
                onClick={() => onConfigChange({ voronoiHeightDist: hd.id })}
                className={`py-1 text-[10px] font-semibold rounded transition-colors cursor-pointer ${
                  p.heightDist === hd.id
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {hd.label}
              </button>
            ))}
          </div>
        </div>

        {/* Directional Gradient & Invert */}
        <div className="pt-2 border-t border-slate-800/70 space-y-2">
          <div className="space-y-1">
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-200 font-medium">Height Gradient Strength</span>
              <span className="font-mono text-amber-300 font-bold tabular-nums">
                {Math.round(p.gradientStrength * 100)}% @ {p.gradientAngle}°
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.0}
              step={0.05}
              value={p.gradientStrength}
              onChange={(e) => onConfigChange({ voronoiGradientStrength: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>

          {p.gradientStrength > 0.01 && (
            <div className="space-y-1">
              <div className="flex justify-between items-center text-[11px]">
                <span className="text-slate-400">Gradient Direction Angle</span>
                <span className="font-mono text-cyan-300 font-bold tabular-nums">
                  {p.gradientAngle}°
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={345}
                step={15}
                value={p.gradientAngle}
                onChange={(e) => onConfigChange({ voronoiGradientAngle: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>
          )}

          <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer p-2 rounded-lg bg-slate-900/70 border border-slate-800">
            <div>
              <div className="font-semibold">Inverted Mode (Peaks → Valleys)</div>
              <div className="text-[10px] text-slate-400">Flips crystalline crests into sunken basins</div>
            </div>
            <input
              type="checkbox"
              checked={p.invert}
              onChange={(e) => onConfigChange({ voronoiInvert: e.target.checked })}
              className="rounded border-slate-700 text-amber-500"
            />
          </label>
        </div>
      </div>

      {/* 4. Edge Treatment, Bevel & Inter-Cell Channel Gap */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs">Edges, Bevel &amp; Cell Channels</span>
          <span className="text-[10px] font-mono text-cyan-400 uppercase font-bold">
            {p.edgeMode}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {edgeModes.map((em) => (
            <button
              key={em.id}
              type="button"
              onClick={() => onConfigChange({ voronoiEdgeMode: em.id })}
              className={`py-1.5 px-1 rounded-lg border text-[10px] font-semibold transition-colors cursor-pointer flex flex-col items-center gap-1 ${
                p.edgeMode === em.id
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              <EdgeModeGlyph edgeId={em.id} />
              <span>{em.label}</span>
            </button>
          ))}
        </div>

        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Edge Bevel</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.edgeBevel.toFixed(2)} mm
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={2.0}
            step={0.1}
            value={p.edgeBevel}
            onChange={(e) => onConfigChange({ voronoiEdgeBevel: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Inter-Cell Channel Gap</span>
            <span className="font-mono text-amber-300 font-bold tabular-nums">
              {p.cellGap.toFixed(2)} mm
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={2.0}
            step={0.1}
            value={p.cellGap}
            onChange={(e) => onConfigChange({ voronoiCellGap: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-500 font-mono">
            <span>0.0 mm (Fused Ridges)</span>
            <span>2.0 mm (Wide Channels)</span>
          </div>
        </div>
      </div>

      {/* 5. Base Thickness & Two-Tone AMS Coloring */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-2.5">
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-white">Base Backing Thickness</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.baseThickness.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={4.0}
            max={15.0}
            step={0.5}
            value={config.voronoiBaseThickness ?? 7.5}
            onChange={(e) => onConfigChange({ voronoiBaseThickness: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-mono tabular-nums">
            <span>Max Peak: {p.totalHeight.toFixed(1)} mm</span>
            {p.hasConnector && (
              <span className="text-emerald-400">Min {(p.cHeight + 1.5).toFixed(1)}mm for clips</span>
            )}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-800/80 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white flex items-center gap-1.5 text-xs">
              <Palette className="w-3.5 h-3.5 text-amber-400" />
              <span>AMS Filament Coloring</span>
            </span>
            <span className="text-[10px] font-mono text-amber-300 font-semibold">
              {p.splitMode === 'elevation' ? 'Base + Upper Relief' : 'Per-Tile Solid'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-800">
            {(
              [
                { id: 'unified', label: 'Unified Solid' },
                { id: 'elevation', label: 'Base + Crest Split' },
              ] as Array<{ id: VoronoiSplitMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onConfigChange({ voronoiSplitMode: m.id })}
                className={`py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                  p.splitMode === m.id
                    ? 'bg-amber-400 text-slate-950 font-bold shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {p.splitMode === 'elevation' && (
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Base Slab Filament Color</span>
                <span className="font-mono text-slate-400">{p.baseColor}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {baseSwatches.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    onClick={() => onConfigChange({ voronoiBaseColor: sw.hex })}
                    className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                      p.baseColor === sw.hex
                        ? 'scale-110 border-white ring-2 ring-cyan-400'
                        : 'border-slate-700 hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                    title={sw.name}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const VoronoiPresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onApplyAnglePattern,
  onConfigChange,
}) => {
  return (
    <div className="space-y-3">
      {/* Rotatable Sibling Arrangement Tools */}
      {onApplyAnglePattern && (
        <div className="space-y-2 p-2.5 bg-slate-950/50 rounded-xl border border-slate-800/80">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-white flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Sibling Tile Arrangements (+90°)</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              onConfigChange({ voronoiContinuityMode: 'rotatable' });
              onApplyAnglePattern('random');
            }}
            className="w-full px-3 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 cursor-pointer"
          >
            <Dices className="w-4 h-4 text-slate-950" />
            <span>Shuffle Sibling Motifs &amp; Angles</span>
          </button>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => {
                onConfigChange({ voronoiContinuityMode: 'rotatable' });
                onApplyAnglePattern('rotate-cw');
              }}
              className="py-1.5 px-2 bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-slate-700 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>+90° All</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onConfigChange({ voronoiContinuityMode: 'rotatable' });
                onApplyAnglePattern('spiral');
              }}
              className="py-1.5 px-2 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg text-[10px] font-semibold cursor-pointer"
            >
              Pinwheel
            </button>
            <button
              type="button"
              onClick={() => {
                onConfigChange({ voronoiContinuityMode: 'rotatable' });
                onApplyAnglePattern('checker');
              }}
              className="py-1.5 px-2 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg text-[10px] font-semibold cursor-pointer"
            >
              Alternating
            </button>
          </div>
        </div>
      )}

      {/* 7 Parameter Variations Matching Spec Sheet */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-bold text-slate-300 px-0.5">
          Voronoi Terrain Parameter Presets
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              onConfigChange({
                voronoiCellCount: 16,
                voronoiRegularity: 0.30,
                voronoiHeightRange: 6.0,
                voronoiTerraceLevels: 5,
                voronoiCellStyle: 'planar',
                voronoiEdgeMode: 'sharp',
                voronoiEdgeBevel: 0.3,
                voronoiCellGap: 0.0,
                voronoiInvert: false,
                voronoiGradientStrength: 0.25,
                voronoiSeed: 4827,
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-amber-500/40 rounded-lg text-left transition-colors cursor-pointer col-span-2"
          >
            <div className="font-semibold text-amber-300">Crystalline Faceted ★ (Spec Default)</div>
            <div className="text-[10px] text-slate-400">
              C = 16 · R = 0.30 · H = 6.0 mm · Seed #4827
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                voronoiCellCount: 8,
                voronoiRegularity: 0.25,
                voronoiHeightRange: 7.0,
                voronoiCellStyle: 'planar',
                voronoiEdgeMode: 'chamfer',
                voronoiEdgeBevel: 0.5,
                voronoiCellGap: 0.0,
                voronoiInvert: false,
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Low Density Bold</div>
            <div className="text-[10px] text-slate-400">C = 8 · H = 7 mm · big shards</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                voronoiCellCount: 32,
                voronoiRegularity: 0.40,
                voronoiHeightRange: 5.5,
                voronoiCellStyle: 'planar',
                voronoiEdgeMode: 'sharp',
                voronoiEdgeBevel: 0.2,
                voronoiCellGap: 0.0,
                voronoiInvert: false,
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">High Density Pebble</div>
            <div className="text-[10px] text-slate-400">C = 32 · fine faceted stone</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                voronoiCellCount: 16,
                voronoiRegularity: 0.35,
                voronoiHeightRange: 6.5,
                voronoiTerraceLevels: 6,
                voronoiCellStyle: 'stepped',
                voronoiEdgeMode: 'sharp',
                voronoiEdgeBevel: 0.25,
                voronoiCellGap: 0.6,
                voronoiInvert: false,
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Stepped Terrain</div>
            <div className="text-[10px] text-slate-400">N = 6 basalt terraces + gaps</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                voronoiCellCount: 14,
                voronoiRegularity: 0.60,
                voronoiHeightRange: 6.0,
                voronoiCellStyle: 'smooth',
                voronoiEdgeMode: 'rounded',
                voronoiEdgeBevel: 0.9,
                voronoiCellGap: 0.0,
                voronoiInvert: false,
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Organic Smooth</div>
            <div className="text-[10px] text-slate-400">R = 0.60 · soft curved domes</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                voronoiCellCount: 16,
                voronoiRegularity: 0.35,
                voronoiHeightRange: 6.0,
                voronoiCellStyle: 'smooth',
                voronoiEdgeMode: 'chamfer',
                voronoiEdgeBevel: 0.6,
                voronoiCellGap: 0.0,
                voronoiInvert: true,
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Inverted Valleys</div>
            <div className="text-[10px] text-slate-400">H = -6 mm sculpted basins</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                voronoiContinuityMode: 'global',
                voronoiCols: 4,
                voronoiRows: 2,
                voronoiCellCount: 16,
                voronoiRegularity: 0.35,
                voronoiHeightRange: 7.5,
                voronoiCellStyle: 'planar',
                voronoiEdgeMode: 'chamfer',
                voronoiGradientAngle: 35,
                voronoiGradientStrength: 0.80,
                voronoiInvert: false,
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Directional Ridge</div>
            <div className="text-[10px] text-slate-400">4×2 global · D = 0.80 ridge sweep</div>
          </button>
        </div>
      </div>
    </div>
  );
};
