/**
 * systems/discfield/configurator.tsx
 * Configurator Frontend UI sections for the Parametric Disc Field Modular Wall System.
 */

import React from 'react';
import {
  CircleDot,
  Compass,
  Dices,
  Download,
  Grid,
  Layers,
  Move,
  Paintbrush,
  Palette,
  RotateCcw,
  Sliders,
  Sparkles,
} from 'lucide-react';
import {
  DiscFieldContinuityMode,
  DiscFieldGridType,
  DiscFieldSiblingPattern,
  DiscFieldSplitMode,
  DiscFieldTopProfile,
} from '../../types/grid';
import { ALL_FILAMENT_COLORS } from '../../utils/cadPrimitives';
import { ConfiguratorSectionProps } from '../types';
import { getDiscFieldParams } from './generator';

const SIBLING_MOTIFS: Array<{
  id: DiscFieldSiblingPattern;
  label: string;
  desc: string;
}> = [
  { id: 'composed', label: 'Composed Drift', desc: 'Gentle gallery jitter' },
  { id: 'accent', label: 'Diagonal Accent', desc: 'Corner-to-corner scale' },
  { id: 'clustered', label: 'Clustered Pocket', desc: 'Grouped + open pocket' },
  { id: 'cadence', label: 'Ordered Cadence', desc: 'Crisp rhythmic align' },
];

const SiblingMotifGlyph: React.FC<{ motif: DiscFieldSiblingPattern }> = ({ motif }) => (
  <svg viewBox="0 0 36 36" className="w-8 h-8 stroke-current fill-none shrink-0" strokeWidth="1.2">
    <rect x="2" y="2" width="32" height="32" rx="2" strokeOpacity="0.4" />
    {[0, 1, 2].map((r) =>
      [0, 1, 2].map((c) => {
        const cxBase = 9 + c * 9;
        const cyBase = 9 + r * 9;
        let cx = cxBase;
        let cy = cyBase;
        let rad = 2.7;
        let show = true;

        if (motif === 'composed') {
          cx += ((c * 3 + r * 5) % 3 - 1) * 1.0;
          cy += ((r * 7 + c * 2) % 3 - 1) * 1.0;
          rad = (c + r) % 3 === 0 ? 3.2 : 2.6;
        } else if (motif === 'accent') {
          const diag = 1 - Math.abs(c - r) / 2;
          rad = 2.1 + diag * 1.5;
        } else if (motif === 'clustered') {
          if (c === 2 && r === 0) show = false;
          cx += c > 0 ? -0.9 : 0.7;
          cy += r < 2 ? 0.9 : -0.7;
          rad = c === 0 && r === 2 ? 3.4 : 2.5;
        } else {
          rad = 2.6;
          cx += r * 0.4 - 0.4;
        }

        if (!show) return null;
        return (
          <circle
            key={`dm-${r}-${c}`}
            cx={cx}
            cy={cy}
            r={rad}
            fill="currentColor"
            fillOpacity={0.35 + (rad - 2.0) * 0.35}
            stroke="none"
          />
        );
      })
    )}
  </svg>
);

const TopProfileGlyph: React.FC<{ profile: DiscFieldTopProfile }> = ({ profile }) => (
  <svg viewBox="0 0 40 20" className="w-9 h-4.5 stroke-current fill-current mx-auto" strokeWidth="1.5">
    {profile === 'flat' && (
      <path d="M6,17 L6,7 Q6,5 8,5 L32,5 Q34,5 34,7 L34,17 Z" fillOpacity="0.24" />
    )}
    {profile === 'chamfered' && (
      <polygon points="6,17 6,9 11,5 29,5 34,9 34,17" fillOpacity="0.24" />
    )}
    {profile === 'domed' && (
      <path d="M6,17 L6,10 C6,4 34,4 34,10 L34,17 Z" fillOpacity="0.24" />
    )}
  </svg>
);

export const DiscFieldDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getDiscFieldParams(config);

  const updateMetrics = (cols: number, rows: number, tileSize: number, gap: number) => {
    onConfigChange({
      discCols: cols,
      discRows: rows,
      discTileSize: tileSize,
      discGap: gap,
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
            <Grid className="w-3.5 h-3.5 text-cyan-400" />
            <span>Wall Grid Matrix</span>
          </span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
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
                  key={`df-c-${c}`}
                  type="button"
                  onClick={() => updateMetrics(c, p.rows, p.tileSize, p.gap)}
                  className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                    p.cols === c
                      ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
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
                  key={`df-r-${r}`}
                  type="button"
                  onClick={() => updateMetrics(p.cols, r, p.tileSize, p.gap)}
                  className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                    p.rows === r
                      ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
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
            { label: '2×3', c: 2, r: 3 },
            { label: '4×2', c: 4, r: 2 },
            { label: '2×2', c: 2, r: 2 },
          ].map((m) => (
            <button
              key={m.label}
              type="button"
              onClick={() => updateMetrics(m.c, m.r, p.tileSize, p.gap)}
              className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                p.cols === m.c && p.rows === m.r
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-bold'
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
          <span className="text-cyan-400">
            {p.continuityMode === 'rotatable' ? 'Rotatable Siblings' : 'Global Field'}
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

      {/* Panel Backing, Border Margin & Corner Radius */}
      <div className="space-y-2.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="space-y-1">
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
        </div>

        <div className="space-y-1 pt-1 border-t border-slate-800/70">
          <div className="flex justify-between items-center">
            <span className="text-slate-300 font-medium">Base Backing Thickness</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.baseThickness.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={4.0}
            max={15.0}
            step={0.5}
            value={config.discBaseThickness ?? 7.5}
            onChange={(e) => onConfigChange({ discBaseThickness: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-300 font-medium">Border Margin</span>
            <span className="font-mono text-amber-300 font-bold tabular-nums">
              {p.borderMargin === 0 ? '0 mm (Seamless)' : `${p.borderMargin.toFixed(1)} mm`}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={25.0}
            step={1.0}
            value={p.borderMargin}
            onChange={(e) => onConfigChange({ discBorderMargin: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-300 font-medium">Corner Radius</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.cornerRadius.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={12.0}
            step={0.5}
            value={p.cornerRadius}
            onChange={(e) => onConfigChange({ discCornerRadius: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>
      </div>
    </>
  );
};

export const DiscFieldModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getDiscFieldParams(config);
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
          Centered female dovetail slots on all 4 tile edges let you rotate sibling tiles +90° or lock global disc fields flush together.
        </p>

        {(config.showHexConnector ?? true) && (
          <div className="space-y-2.5 pt-1 border-t border-slate-800/80">
            <div className="space-y-1 p-2 bg-slate-900/70 rounded border border-cyan-500/25">
              <div className="flex justify-between text-xs items-center">
                <span className="text-cyan-300 font-semibold flex items-center gap-1">
                  <Layers className="w-3 h-3" />
                  <span>Exploded / Disc Lift Inspect</span>
                </span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {(config.explodedLift ?? 0).toFixed(0)} mm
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

export const DiscFieldReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getDiscFieldParams(config);
  const baseSwatches = ALL_FILAMENT_COLORS.slice(0, 10);

  return (
    <div className="space-y-3">
      {/* 1. Continuity Mode & Repeatable Sibling Motifs */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-cyan-400" />
            <span>Continuity &amp; Sibling Motifs</span>
          </span>
          <span className="text-[10px] font-mono text-cyan-300 font-semibold">
            {p.continuityMode === 'rotatable' ? '+90° Siblings' : 'Global Field'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-800">
          {(
            [
              { id: 'rotatable', label: 'Rotatable Siblings' },
              { id: 'global', label: 'Global Disc Field' },
            ] as Array<{ id: DiscFieldContinuityMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onConfigChange({ discContinuityMode: m.id })}
              className={`py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                p.continuityMode === m.id
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-sm'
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
              <span className="text-slate-300 font-medium flex items-center gap-1">
                <Paintbrush className="w-3 h-3 text-amber-400" />
                <span>Sibling Motif Brush</span>
              </span>
              <button
                type="button"
                onClick={() => onConfigChange({ toolMode: 'pattern', discContinuityMode: 'rotatable' })}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                  config.toolMode === 'pattern'
                    ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                    : 'bg-slate-900 text-amber-300 border-amber-500/40 hover:bg-slate-800'
                }`}
              >
                {config.toolMode === 'pattern' ? 'Brush Active' : 'Enable Brush'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {SIBLING_MOTIFS.map((m) => {
                const isActive = p.activePattern === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      onConfigChange({
                        discActivePattern: m.id,
                        discContinuityMode: 'rotatable',
                        toolMode: 'pattern',
                      })
                    }
                    className={`p-2 rounded-lg border text-left transition-all flex items-center gap-2 cursor-pointer ${
                      isActive
                        ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-sm'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <SiblingMotifGlyph motif={m.id} />
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold truncate">{m.label}</div>
                      <div className="text-[9px] text-slate-400 truncate">{m.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-emerald-300/90 leading-snug pt-0.5">
            One continuous disc lattice flows seamlessly across all {p.cols}×{p.rows} tiles with optional outer perimeter border margin.
          </p>
        )}
      </div>

      {/* 2. B. Grid Parameters */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Grid className="w-3.5 h-3.5 text-cyan-400" />
            <span>B. Grid Structure</span>
          </span>
          <span className="text-[10px] font-mono text-cyan-300 font-semibold capitalize">
            {p.cellCols}×{p.cellRows} · {p.gridType}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
          {(
            [
              { id: 'orthogonal', label: 'Ortho ★' },
              { id: 'staggered', label: 'Stagger' },
              { id: 'brick', label: 'Brick' },
              { id: 'loose', label: 'Loose' },
            ] as Array<{ id: DiscFieldGridType; label: string }>
          ).map((gt) => (
            <button
              key={gt.id}
              type="button"
              onClick={() => onConfigChange({ discGridType: gt.id })}
              className={`py-1.5 px-1 text-[10px] font-semibold rounded-md transition-colors cursor-pointer ${
                p.gridType === gt.id
                  ? 'bg-cyan-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {gt.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Disc Columns</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">{p.cellCols}</span>
            </div>
            <input
              type="range"
              min={3}
              max={10}
              step={1}
              value={p.cellCols}
              onChange={(e) => onConfigChange({ discCellCols: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Disc Rows</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">{p.cellRows}</span>
            </div>
            <input
              type="range"
              min={3}
              max={10}
              step={1}
              value={p.cellRows}
              onChange={(e) => onConfigChange({ discCellRows: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Spacing X</span>
              <span className="font-mono text-slate-200 font-bold tabular-nums">
                {p.spacingX.toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.35}
              step={0.05}
              value={p.spacingX}
              onChange={(e) => onConfigChange({ discSpacingX: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Spacing Y</span>
              <span className="font-mono text-slate-200 font-bold tabular-nums">
                {p.spacingY.toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.35}
              step={0.05}
              value={p.spacingY}
              onChange={(e) => onConfigChange({ discSpacingY: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* 3. C. Disc Geometry & Top Profile */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <CircleDot className="w-3.5 h-3.5 text-amber-400" />
            <span>C. Disc Geometry &amp; Profile</span>
          </span>
          <span className="text-[10px] font-mono text-amber-300 font-semibold capitalize">
            {p.topProfile} · Ø{p.discDiameter.toFixed(0)}mm
          </span>
        </div>

        {/* Top Profile Selector */}
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'flat', label: 'Flat ★' },
              { id: 'chamfered', label: 'Chamfered' },
              { id: 'domed', label: 'Domed' },
            ] as Array<{ id: DiscFieldTopProfile; label: string }>
          ).map((prof) => {
            const active = p.topProfile === prof.id;
            return (
              <button
                key={prof.id}
                type="button"
                onClick={() => onConfigChange({ discTopProfile: prof.id })}
                className={`py-2 px-1 rounded-lg border text-center transition-all cursor-pointer space-y-1 ${
                  active
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-bold'
                    : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <TopProfileGlyph profile={prof.id} />
                <div className="text-[10px]">{prof.label}</div>
              </button>
            );
          })}
        </div>

        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Disc Diameter</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.discDiameter.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={10}
            max={48}
            step={1}
            value={p.discDiameter}
            onChange={(e) => onConfigChange({ discDiameter: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-[11px]">
            <span className="text-slate-300 font-medium">Size Classes &amp; Variation</span>
            <span className="font-mono text-amber-300 font-bold tabular-nums">
              {p.sizeClasses === 1 ? 'Uniform' : `${p.sizeClasses} Classes`} ·{' '}
              {Math.round(p.diameterVariation * 100)}%
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {[
              { count: 1, label: '1 Uniform' },
              { count: 2, label: '2 Duo ★' },
              { count: 3, label: '3 Triad' },
            ].map((sc) => (
              <button
                key={sc.count}
                type="button"
                onClick={() => onConfigChange({ discSizeClasses: sc.count })}
                className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                  p.sizeClasses === sc.count
                    ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>
          {p.sizeClasses > 1 && (
            <input
              type="range"
              min={0}
              max={1.0}
              step={0.05}
              value={p.diameterVariation}
              onChange={(e) => onConfigChange({ discDiameterVariation: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Disc Height</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">
                {p.discHeight.toFixed(1)} mm
              </span>
            </div>
            <input
              type="range"
              min={1.5}
              max={14.0}
              step={0.5}
              value={p.discHeight}
              onChange={(e) => onConfigChange({ discHeight: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Height Var</span>
              <span className="font-mono text-amber-300 font-bold tabular-nums">
                {Math.round(p.heightVariation * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.0}
              step={0.05}
              value={p.heightVariation}
              onChange={(e) => onConfigChange({ discHeightVariation: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Edge Fillet (Top Softness)</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.edgeFillet.toFixed(2)} mm
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={2.5}
            step={0.05}
            value={p.edgeFillet}
            onChange={(e) => onConfigChange({ discEdgeFillet: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>
      </div>

      {/* 4. D. Position Variation Parameters (Controlled Jitter) */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Move className="w-3.5 h-3.5 text-cyan-400" />
            <span>D. Controlled Jitter</span>
          </span>
          <button
            type="button"
            onClick={() => onConfigChange({ discSeed: ((p.seed * 73 + 193) % 9000) + 1000 })}
            className="px-2 py-0.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded text-[10px] font-mono text-cyan-300 flex items-center gap-1 cursor-pointer"
            title="Re-roll deterministic seed"
          >
            <Dices className="w-3 h-3" />
            <span>Seed {p.seed}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">X Jitter</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">
                ±{Math.round(p.jitterX * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.40}
              step={0.01}
              value={p.jitterX}
              onChange={(e) => onConfigChange({ discJitterX: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Y Jitter</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">
                ±{Math.round(p.jitterY * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.40}
              step={0.01}
              value={p.jitterY}
              onChange={(e) => onConfigChange({ discJitterY: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Jitter Falloff</span>
              <span className="font-mono text-slate-200 font-bold tabular-nums">
                {Math.round(p.jitterFalloff * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.0}
              step={0.05}
              value={p.jitterFalloff}
              onChange={(e) => onConfigChange({ discJitterFalloff: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Alignment Bias</span>
              <span className="font-mono text-amber-300 font-bold tabular-nums">
                {Math.round(p.alignmentBias * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.0}
              step={0.05}
              value={p.alignmentBias}
              onChange={(e) => onConfigChange({ discAlignmentBias: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* 5. E. Visual Composition & Art Direction */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-emerald-400" />
            <span>E. Visual Composition</span>
          </span>
          <span className="text-[10px] font-mono text-emerald-300 font-semibold">
            {Math.round(p.density * 100)}% fill
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] items-center">
            <span className="text-slate-300">Density / Open Pockets</span>
            <span className="font-mono text-emerald-400 font-bold tabular-nums">
              {Math.round(p.density * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.45}
            max={1.0}
            step={0.02}
            value={p.density}
            onChange={(e) => onConfigChange({ discDensity: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Cluster Strength</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">
                {Math.round(p.clusterStrength * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.0}
              step={0.05}
              value={p.clusterStrength}
              onChange={(e) => onConfigChange({ discClusterStrength: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Focal Scale Boost</span>
              <span className="font-mono text-amber-300 font-bold tabular-nums">
                {Math.round(p.focalPoints * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.0}
              step={0.05}
              value={p.focalPoints}
              onChange={(e) => onConfigChange({ discFocalPoints: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Directional Drift</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">
                {p.directionalDrift >= 0 ? '+' : ''}
                {Math.round(p.directionalDrift * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={-1.0}
              max={1.0}
              step={0.05}
              value={p.directionalDrift}
              onChange={(e) => onConfigChange({ discDirectionalDrift: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Drift Angle</span>
              <span className="font-mono text-slate-200 font-bold tabular-nums">
                {p.driftAngle}°
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              step={15}
              value={p.driftAngle}
              onChange={(e) => onConfigChange({ discDriftAngle: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* 6. AMS Multi-Color Split Mode */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-white flex items-center gap-1.5 text-xs">
            <Palette className="w-3.5 h-3.5 text-amber-400" />
            <span>AMS Multi-Color Structure</span>
          </span>
          <span className="text-[10px] font-mono text-amber-300 font-semibold">
            {p.splitMode === 'elevation' ? 'Base + Discs Split' : 'Unified Solid'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-800">
          {(
            [
              { id: 'unified', label: 'Unified Solid' },
              { id: 'elevation', label: 'Base + Discs Split' },
            ] as Array<{ id: DiscFieldSplitMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onConfigChange({ discSplitMode: m.id })}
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
            <label className="flex items-center justify-between gap-2 p-2 bg-slate-900/70 rounded-lg border border-slate-800 text-[11px] text-slate-200 cursor-pointer">
              <div>
                <div className="font-semibold">3-Tone Architectural Disc Shades</div>
                <div className="text-[10px] text-slate-400">
                  Groups discs into 3 subtle tonal filaments
                </div>
              </div>
              <input
                type="checkbox"
                checked={p.multiShade}
                onChange={(e) => onConfigChange({ discMultiShade: e.target.checked })}
                className="rounded border-slate-700 text-amber-400"
              />
            </label>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Base Slab Filament</span>
                <span className="font-mono text-slate-400">{p.baseColor}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {baseSwatches.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    onClick={() => onConfigChange({ discBaseColor: sw.hex })}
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
  );
};

export const DiscFieldPresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onApplyAnglePattern,
  onConfigChange,
}) => {
  return (
    <div className="space-y-3">
      {onApplyAnglePattern && (
        <div className="space-y-2 p-2.5 bg-slate-950/50 rounded-xl border border-slate-800/80">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-white flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>Sibling Tile Arrangements (+90°)</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              onConfigChange({ discContinuityMode: 'rotatable' });
              onApplyAnglePattern('random');
            }}
            className="w-full px-3 py-2 text-xs font-bold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-md shadow-cyan-500/20 cursor-pointer"
          >
            <Dices className="w-4 h-4 text-slate-950" />
            <span>Shuffle Sibling Motifs &amp; Angles</span>
          </button>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => {
                onConfigChange({ discContinuityMode: 'rotatable' });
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
                onConfigChange({ discContinuityMode: 'rotatable' });
                onApplyAnglePattern('spiral');
              }}
              className="py-1.5 px-2 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg text-[10px] font-semibold cursor-pointer"
            >
              Medallion
            </button>
            <button
              type="button"
              onClick={() => {
                onConfigChange({ discContinuityMode: 'rotatable' });
                onApplyAnglePattern('checker');
              }}
              className="py-1.5 px-2 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg text-[10px] font-semibold cursor-pointer"
            >
              Checker
            </button>
          </div>
        </div>
      )}

      {/* Curated Style Presets */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-bold text-slate-300 px-0.5">
          Disc Field Style Presets
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              onConfigChange({
                discCols: 3,
                discRows: 3,
                discTileSize: 150,
                discBorderMargin: 0,
                discCornerRadius: 0,
                discContinuityMode: 'rotatable',
                discGridType: 'orthogonal',
                discCellCols: 5,
                discCellRows: 5,
                discDiameter: 24,
                discDiameterVariation: 0.22,
                discSizeClasses: 2,
                discHeight: 4.5,
                discHeightVariation: 0.35,
                discTopProfile: 'flat',
                discEdgeFillet: 0.65,
                discJitterX: 0.15,
                discJitterY: 0.15,
                discAlignmentBias: 0.55,
                discDensity: 0.94,
                discClusterStrength: 0.25,
                discFocalPoints: 0.35,
                discDirectionalDrift: 0.18,
                discSplitMode: 'unified',
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-cyan-500/40 rounded-lg text-left transition-colors cursor-pointer col-span-2"
          >
            <div className="font-semibold text-cyan-300">Gallery Relief ★ (Default)</div>
            <div className="text-[10px] text-slate-400">
              5×5 Orthogonal · Flat + 0.65mm Fillet · ±15% controlled jitter
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                discCols: 2,
                discRows: 3,
                discTileSize: 140,
                discBorderMargin: 12,
                discCornerRadius: 6,
                discContinuityMode: 'global',
                discGridType: 'orthogonal',
                discCellCols: 3,
                discCellRows: 3,
                discDiameter: 34,
                discDiameterVariation: 0.12,
                discSizeClasses: 2,
                discHeight: 5.5,
                discHeightVariation: 0.45,
                discTopProfile: 'flat',
                discEdgeFillet: 0.85,
                discJitterX: 0.14,
                discJitterY: 0.14,
                discAlignmentBias: 0.60,
                discDensity: 1.0,
                discSplitMode: 'elevation',
                discMultiShade: true,
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Portrait Framed</div>
            <div className="text-[10px] text-slate-400">2×3 gallery border + 3-shade AMS</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                discContinuityMode: 'rotatable',
                discGridType: 'staggered',
                discCellCols: 5,
                discCellRows: 5,
                discDiameter: 22,
                discDiameterVariation: 0.25,
                discSizeClasses: 3,
                discHeight: 6.5,
                discHeightVariation: 0.4,
                discTopProfile: 'domed',
                discEdgeFillet: 1.1,
                discJitterX: 0.18,
                discJitterY: 0.18,
                discAlignmentBias: 0.45,
                discDensity: 0.86,
                discSplitMode: 'elevation',
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Domed Pebble</div>
            <div className="text-[10px] text-slate-400">Staggered domes + open pockets</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                discContinuityMode: 'rotatable',
                discGridType: 'brick',
                discCellCols: 4,
                discCellRows: 5,
                discDiameter: 25,
                discDiameterVariation: 0.32,
                discSizeClasses: 3,
                discHeight: 5.0,
                discHeightVariation: 0.28,
                discTopProfile: 'chamfered',
                discEdgeFillet: 0.6,
                discJitterX: 0.10,
                discJitterY: 0.08,
                discAlignmentBias: 0.72,
                discDensity: 0.96,
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Chamfered Triad</div>
            <div className="text-[10px] text-slate-400">Brick cadence · 3 disc sizes</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                discContinuityMode: 'rotatable',
                discGridType: 'loose',
                discCellCols: 6,
                discCellRows: 6,
                discDiameter: 18,
                discDiameterVariation: 0.35,
                discSizeClasses: 3,
                discHeight: 4.5,
                discHeightVariation: 0.55,
                discTopProfile: 'flat',
                discEdgeFillet: 0.5,
                discJitterX: 0.24,
                discJitterY: 0.24,
                discAlignmentBias: 0.22,
                discDensity: 0.72,
                discClusterStrength: 0.75,
                discFocalPoints: 0.65,
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Clustered Pockets</div>
            <div className="text-[10px] text-slate-400">72% density · organic clusters</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                discCols: 4,
                discRows: 2,
                discBorderMargin: 0,
                discContinuityMode: 'global',
                discGridType: 'orthogonal',
                discCellCols: 5,
                discCellRows: 5,
                discDiameter: 23,
                discDiameterVariation: 0.24,
                discSizeClasses: 2,
                discHeight: 5.0,
                discHeightVariation: 0.35,
                discTopProfile: 'flat',
                discEdgeFillet: 0.7,
                discJitterX: 0.16,
                discJitterY: 0.16,
                discDirectionalDrift: 0.55,
                discDriftAngle: 30,
                discSplitMode: 'unified',
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left transition-colors cursor-pointer col-span-2"
          >
            <div className="font-semibold text-white">Global Wall Architectural Drift</div>
            <div className="text-[10px] text-slate-400">
              4×2 seamless wall composition with directional flow
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
