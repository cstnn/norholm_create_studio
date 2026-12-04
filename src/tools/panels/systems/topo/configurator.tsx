/**
 * systems/topo/configurator.tsx
 * Configurator Frontend UI sections for the Topographic Contours Modular Wall System.
 */

import React from 'react';
import {
  Dices,
  Download,
  Grid,
  Layers,
  Mountain,
  Palette,
  RefreshCw,
} from 'lucide-react';
import {
  TopoBoundaryMode,
  TopoEdgeProfile,
  TopoFalloff,
  TopoPeakLayout,
  TopoSplitMode,
  TopoSymmetry,
} from '../../types/grid';
import { ALL_FILAMENT_COLORS } from '../../utils/cadPrimitives';
import { ConfiguratorSectionProps } from '../types';
import { getTopoParams } from './generator';

const PeakLayoutGlyph: React.FC<{ layout: TopoPeakLayout }> = ({ layout }) => (
  <svg viewBox="0 0 36 24" className="w-8 h-5 stroke-current fill-none mx-auto" strokeWidth="1.4">
    <rect x="2" y="2" width="32" height="20" rx="2" strokeOpacity="0.35" />
    {layout === 'single' && (
      <>
        <circle cx="18" cy="12" r="7" strokeOpacity="0.45" />
        <circle cx="18" cy="12" r="3.8" strokeOpacity="0.75" />
        <circle cx="18" cy="12" r="1.4" fill="currentColor" />
      </>
    )}
    {layout === 'multiple' && (
      <>
        <circle cx="11" cy="10" r="4.5" strokeOpacity="0.55" />
        <circle cx="11" cy="10" r="1.5" fill="currentColor" />
        <circle cx="24" cy="14" r="5" strokeOpacity="0.55" />
        <circle cx="24" cy="14" r="1.6" fill="currentColor" />
        <circle cx="23" cy="6.5" r="1.1" fill="currentColor" />
      </>
    )}
    {layout === 'ridge' && (
      <>
        <path d="M5,17 Q14,13 18,11 T31,6" strokeWidth="1.8" />
        <circle cx="9" cy="15.5" r="1.1" fill="currentColor" />
        <circle cx="18" cy="11" r="1.2" fill="currentColor" />
        <circle cx="27" cy="7.5" r="1.1" fill="currentColor" />
      </>
    )}
    {layout === 'radial' && (
      <>
        <circle cx="18" cy="12" r="7.5" strokeDasharray="2 2" strokeOpacity="0.7" />
        <circle cx="18" cy="12" r="2.0" fill="currentColor" />
        <circle cx="18" cy="4.5" r="1.1" fill="currentColor" />
        <circle cx="25.5" cy="12" r="1.1" fill="currentColor" />
        <circle cx="18" cy="19.5" r="1.1" fill="currentColor" />
        <circle cx="10.5" cy="12" r="1.1" fill="currentColor" />
      </>
    )}
  </svg>
);

const EdgeProfileGlyph: React.FC<{ profile: TopoEdgeProfile }> = ({ profile }) => (
  <svg viewBox="0 0 40 16" className="w-9 h-4 stroke-current fill-none mx-auto" strokeWidth="1.6">
    {profile === 'vertical' ? (
      <path d="M3,13 L12,13 L12,8 L25,8 L25,3 L37,3" />
    ) : (
      <path d="M3,13 L10,13 L14,8 L23,8 L27,3 L37,3" />
    )}
  </svg>
);

export const TopoDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getTopoParams(config);

  const updateMetrics = (cols: number, rows: number, tileSize: number, gap: number) => {
    onConfigChange({
      topoCols: cols,
      topoRows: rows,
      topoTileSize: tileSize,
      topoGap: gap,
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
      {/* Wall Grid Matrix (Cols x Rows 1..5) */}
      <div className="space-y-2 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium flex items-center gap-1.5">
            <Grid className="w-3.5 h-3.5 text-emerald-400" />
            <span>Wall Grid Matrix</span>
          </span>
          <span className="font-mono text-emerald-400 font-bold tabular-nums text-sm">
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
                  key={`tp-c-${c}`}
                  type="button"
                  onClick={() => updateMetrics(c, p.rows, p.tileSize, p.gap)}
                  className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                    p.cols === c
                      ? 'bg-emerald-500/25 text-emerald-300 border-emerald-500/50 font-bold'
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
                  key={`tp-r-${r}`}
                  type="button"
                  onClick={() => updateMetrics(p.cols, r, p.tileSize, p.gap)}
                  className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                    p.rows === r
                      ? 'bg-emerald-500/25 text-emerald-300 border-emerald-500/50 font-bold'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1 pt-1">
          {[
            { label: '3×3 ★', c: 3, r: 3 },
            { label: '3×2', c: 3, r: 2 },
            { label: '4×2', c: 4, r: 2 },
            { label: '5×3', c: 5, r: 3 },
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
          <span className="text-emerald-400">Continuous Field</span>
        </div>
      </div>

      {/* Single Square Tile Footprint Size (100 - 220mm) */}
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

      {/* Grout Seam Reveal Gap */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Grout Seam Reveal Gap</span>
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

      {/* Boundary Handling */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Wall Perimeter Boundary</span>
          <span className="text-[10px] font-mono text-emerald-400 uppercase font-bold">
            {p.boundaryMode}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-800">
          {(
            [
              { id: 'clipped', label: 'Clipped (Flush)' },
              { id: 'fade', label: 'Margin Fade' },
            ] as Array<{ id: TopoBoundaryMode; label: string }>
          ).map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => onConfigChange({ topoBoundaryMode: b.id })}
              className={`py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                p.boundaryMode === b.id
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>
    </>
  );
};

export const TopoModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getTopoParams(config);
  const totalSeamKeys = Math.max(0, (p.cols - 1) * p.rows + p.cols * (p.rows - 1));

  if (config.mode === 'standard') {
    return (
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800 text-[11px] text-slate-400 space-y-1.5">
        <div className="flex items-center gap-2 text-white font-semibold">
          <span className="font-mono text-amber-400 text-xs">|&gt;&lt;|</span>
          <span>Dovetail Connectors Disabled</span>
        </div>
        <p className="leading-snug">
          <strong className="text-slate-300">Standard Smooth-Edge Mode</strong> is active. Tiles have clean straight perimeter walls for direct wall mounting with zero edge pockets.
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
          Centered female dovetail pockets on all 4 vertical seams lock adjacent topographic contour tiles flush in exact terrain alignment.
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

export const TopoReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getTopoParams(config);
  const stepRise = p.totalRelief / Math.max(1, p.terraceCount - 1);

  const peakLayouts: Array<{ id: TopoPeakLayout; label: string }> = [
    { id: 'single', label: 'Single' },
    { id: 'multiple', label: 'Multiple' },
    { id: 'ridge', label: 'Ridge' },
    { id: 'radial', label: 'Radial' },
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
      {/* 1. Terrain Heightfield Controls */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Mountain className="w-3.5 h-3.5 text-emerald-400" />
            <span>Procedural Terrain Field</span>
          </span>
          <button
            type="button"
            onClick={() => onConfigChange({ topoSeed: Math.floor(Math.random() * 8900) + 1000 })}
            className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 text-[10px] font-mono flex items-center gap-1 cursor-pointer"
            title="Re-roll deterministic heightfield seed"
          >
            <RefreshCw className="w-2.5 h-2.5 text-emerald-400" />
            <span>Seed #{p.seed}</span>
          </button>
        </div>

        {/* Peak Layout */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-[11px] text-slate-300">
            <span>Peak Layout</span>
            <span className="font-mono text-emerald-400 uppercase font-bold">{p.peakLayout}</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {peakLayouts.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => onConfigChange({ topoPeakLayout: pl.id })}
                className={`py-1.5 px-1 rounded-lg border text-[10px] font-semibold transition-colors cursor-pointer flex flex-col items-center gap-1 ${
                  p.peakLayout === pl.id
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400 font-bold'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                <PeakLayoutGlyph layout={pl.id} />
                <span>{pl.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Peak Count */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Peak Count (P)</span>
            <span className="font-mono text-emerald-400 font-bold tabular-nums">{p.peakCount}</span>
          </div>
          <input
            type="range"
            min={1}
            max={8}
            step={1}
            value={p.peakCount}
            onChange={(e) => onConfigChange({ topoPeakCount: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Peak Radius */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Peak Spread Radius (σ)</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">{p.peakRadius} mm</span>
          </div>
          <input
            type="range"
            min={20}
            max={150}
            step={5}
            value={p.peakRadius}
            onChange={(e) => onConfigChange({ topoPeakRadius: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Smoothness */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Smoothness (S)</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.smoothness.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1.0}
            step={0.05}
            value={p.smoothness}
            onChange={(e) => onConfigChange({ topoSmoothness: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Randomness */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Randomness (R)</span>
            <span className="font-mono text-amber-300 font-bold tabular-nums">
              {Math.round(p.randomness * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1.0}
            step={0.02}
            value={p.randomness}
            onChange={(e) => onConfigChange({ topoRandomness: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Symmetry & Basin Polarity */}
        <div className="pt-1.5 border-t border-slate-800/70 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300 font-medium">Symmetry</span>
            <div className="flex gap-1">
              {(['none', 'mirrored', 'radial'] as TopoSymmetry[]).map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => onConfigChange({ topoSymmetry: sym })}
                  className={`px-2 py-0.5 rounded text-[10px] capitalize border transition-colors cursor-pointer ${
                    p.symmetry === sym
                      ? 'bg-emerald-500/25 text-emerald-300 border-emerald-500/50 font-bold'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer p-2 rounded-lg bg-slate-900/70 border border-slate-800">
            <div>
              <div className="font-semibold">Basin Mode (Invert Hills → Valleys)</div>
              <div className="text-[10px] text-slate-400">Turns peaks into sculpted sunken craters</div>
            </div>
            <input
              type="checkbox"
              checked={p.basin}
              onChange={(e) => onConfigChange({ topoBasin: e.target.checked })}
              className="rounded border-slate-700 text-emerald-500"
            />
          </label>
        </div>
      </div>

      {/* 2. Stepped Terrace & Edge Profile Controls */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs">Stepped Terraces &amp; Edges</span>
          <span className="text-[10px] font-mono text-emerald-400 font-bold tabular-nums">
            Δ {stepRise.toFixed(2)} mm/step
          </span>
        </div>

        {/* Terrace Count (N: 2..12) */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-white">Terrace Count (N)</span>
            <span className="font-mono text-emerald-400 font-bold tabular-nums">
              {p.terraceCount} Steps
            </span>
          </div>
          <input
            type="range"
            min={2}
            max={12}
            step={1}
            value={p.terraceCount}
            onChange={(e) => {
              const nextN = Number(e.target.value);
              onConfigChange({
                topoTerraceCount: nextN,
                topoSplitTerrace: Math.min(nextN - 1, p.splitTerrace),
              });
            }}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Total Relief (A: 2.0..12.0mm) */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-white">Total Relief (A)</span>
            <span className="font-mono text-amber-400 font-bold tabular-nums">
              {p.totalRelief.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={2.0}
            max={12.0}
            step={0.5}
            value={p.totalRelief}
            onChange={(e) => onConfigChange({ topoTotalRelief: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Height Falloff */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-[11px] text-slate-300">
            <span>Height Falloff Curve</span>
            <span className="font-mono text-cyan-400 uppercase font-bold">{p.falloff}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-800">
            {(
              [
                { id: 'linear', label: 'Linear' },
                { id: 'smooth', label: 'Smooth' },
                { id: 'sharper', label: 'Sharper' },
              ] as Array<{ id: TopoFalloff; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onConfigChange({ topoFalloff: f.id })}
                className={`py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                  p.falloff === f.id
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Terrace Edge Profile: Crisp Vertical vs Subtle Chamfer */}
        <div className="space-y-1.5 pt-1 border-t border-slate-800/70">
          <div className="flex justify-between text-[11px] text-slate-300">
            <span>Terrace Edge Profile</span>
            <span className="font-mono text-amber-300 uppercase font-bold">{p.edgeProfile}</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'vertical', label: 'Crisp Vertical' },
                { id: 'chamfer', label: 'Subtle Chamfer' },
              ] as Array<{ id: TopoEdgeProfile; label: string }>
            ).map((ep) => (
              <button
                key={ep.id}
                type="button"
                onClick={() => onConfigChange({ topoEdgeProfile: ep.id })}
                className={`py-2 px-2 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer flex flex-col items-center gap-1 ${
                  p.edgeProfile === ep.id
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400 font-bold'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                <EdgeProfileGlyph profile={ep.id} />
                <span>{ep.label}</span>
              </button>
            ))}
          </div>

          {p.edgeProfile === 'chamfer' && (
            <div className="space-y-1 pt-1">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Chamfer Slope Width</span>
                <span className="font-mono text-cyan-300 font-bold">
                  {Math.round(p.chamferAmount * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1.0}
                step={0.05}
                value={p.chamferAmount}
                onChange={(e) => onConfigChange({ topoChamferAmount: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>
          )}
        </div>
      </div>

      {/* 3. Base Thickness & Two-Tone AMS Base + Crest Elevation Split */}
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
            min={3.5}
            max={15.0}
            step={0.5}
            value={config.topoBaseThickness ?? 7.5}
            onChange={(e) => onConfigChange({ topoBaseThickness: Number(e.target.value) })}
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
              {p.splitMode === 'elevation' ? `Base + Crest @ T${p.splitTerrace}` : 'Per-Tile Solid'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-800">
            {(
              [
                { id: 'unified', label: 'Unified Solid' },
                { id: 'elevation', label: 'Base + Crest Split' },
              ] as Array<{ id: TopoSplitMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onConfigChange({ topoSplitMode: m.id })}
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
            <div className="space-y-2.5 pt-1">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-300">
                  <span>Elevation Split Cutoff Terrace</span>
                  <span className="font-mono text-amber-300 font-bold">
                    Terrace {p.splitTerrace} / {p.terraceCount}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={Math.max(1, p.terraceCount - 1)}
                  step={1}
                  value={p.splitTerrace}
                  onChange={(e) => onConfigChange({ topoSplitTerrace: Number(e.target.value) })}
                  className="w-full cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] text-slate-300">
                  <span>Base Slab &amp; Lower Terrace Color</span>
                  <span className="font-mono text-slate-400">{p.baseColor}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {baseSwatches.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => onConfigChange({ topoBaseColor: sw.hex })}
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const TopoPresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onConfigChange,
}) => {
  return (
    <div className="space-y-2.5">
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            topoSeed: Math.floor(Math.random() * 8900) + 1000,
          })
        }
        className="w-full px-3 py-2 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-md shadow-emerald-500/20 cursor-pointer"
      >
        <Dices className="w-4 h-4 text-slate-950" />
        <span>Re-Roll Random Terrain Variation</span>
      </button>

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={() =>
            onConfigChange({
              topoPeakLayout: 'multiple',
              topoSymmetry: 'none',
              topoBasin: false,
              topoBoundaryMode: 'clipped',
              topoPeakCount: 5,
              topoPeakRadius: 85,
              topoSmoothness: 0.70,
              topoRandomness: 0.42,
              topoTerraceCount: 8,
              topoTotalRelief: 6.0,
              topoFalloff: 'smooth',
              topoEdgeProfile: 'vertical',
              topoSeed: 4237,
            })
          }
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/50 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Detailed / Organic ★</div>
          <div className="text-[10px] text-slate-400">N=8 · 6mm · flowing multi-peak</div>
        </button>

        <button
          type="button"
          onClick={() =>
            onConfigChange({
              topoPeakLayout: 'multiple',
              topoSymmetry: 'none',
              topoBasin: false,
              topoBoundaryMode: 'clipped',
              topoPeakCount: 3,
              topoPeakRadius: 115,
              topoSmoothness: 0.88,
              topoRandomness: 0.18,
              topoTerraceCount: 4,
              topoTotalRelief: 3.0,
              topoFalloff: 'linear',
              topoEdgeProfile: 'vertical',
              topoSeed: 1842,
            })
          }
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Calm / Minimalist</div>
          <div className="text-[10px] text-slate-400">N=4 · 3mm · broad serene steps</div>
        </button>

        <button
          type="button"
          onClick={() =>
            onConfigChange({
              topoPeakLayout: 'multiple',
              topoSymmetry: 'none',
              topoBasin: false,
              topoBoundaryMode: 'clipped',
              topoPeakCount: 4,
              topoPeakRadius: 80,
              topoSmoothness: 0.62,
              topoRandomness: 0.48,
              topoTerraceCount: 6,
              topoTotalRelief: 9.5,
              topoFalloff: 'sharper',
              topoEdgeProfile: 'chamfer',
              topoChamferAmount: 0.50,
              topoSeed: 6109,
            })
          }
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Sculptural / Dramatic</div>
          <div className="text-[10px] text-slate-400">N=6 · 9.5mm · chamfer shadow play</div>
        </button>

        <button
          type="button"
          onClick={() =>
            onConfigChange({
              topoPeakLayout: 'multiple',
              topoSymmetry: 'none',
              topoBasin: false,
              topoBoundaryMode: 'clipped',
              topoPeakCount: 7,
              topoPeakRadius: 60,
              topoSmoothness: 0.60,
              topoRandomness: 0.50,
              topoTerraceCount: 9,
              topoTotalRelief: 7.0,
              topoFalloff: 'smooth',
              topoEdgeProfile: 'vertical',
              topoSeed: 7315,
            })
          }
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Multi-Peak Density</div>
          <div className="text-[10px] text-slate-400">P=7 · 9 dense alpine peaks</div>
        </button>

        <button
          type="button"
          onClick={() =>
            onConfigChange({
              topoPeakLayout: 'ridge',
              topoSymmetry: 'none',
              topoBasin: false,
              topoBoundaryMode: 'clipped',
              topoPeakCount: 4,
              topoPeakRadius: 95,
              topoSmoothness: 0.82,
              topoRandomness: 0.30,
              topoTerraceCount: 7,
              topoTotalRelief: 5.5,
              topoFalloff: 'linear',
              topoEdgeProfile: 'vertical',
              topoSeed: 3094,
            })
          }
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Ridge / Flow</div>
          <div className="text-[10px] text-slate-400">Sweeping directional ridge spine</div>
        </button>

        <button
          type="button"
          onClick={() =>
            onConfigChange({
              topoPeakLayout: 'radial',
              topoSymmetry: 'mirrored',
              topoBasin: true,
              topoBoundaryMode: 'clipped',
              topoPeakCount: 3,
              topoPeakRadius: 95,
              topoSmoothness: 0.78,
              topoRandomness: 0.25,
              topoTerraceCount: 7,
              topoTotalRelief: 6.0,
              topoFalloff: 'smooth',
              topoEdgeProfile: 'vertical',
              topoSeed: 5512,
            })
          }
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Basin Crater</div>
          <div className="text-[10px] text-slate-400">Inverted terraced valley bowl</div>
        </button>
      </div>
    </div>
  );
};
