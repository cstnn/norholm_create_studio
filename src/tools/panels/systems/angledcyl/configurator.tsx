/**
 * systems/angledcyl/configurator.tsx
 * Cleaned-up Configurator Frontend UI sections for the Angled Cylinder Array system.
 * Strictly exposes aligned lattice spacing, cylinder height, cut angle, rotation/azimuth,
 * diameter, edge bevel, +90° sibling motifs, and AMS split controls.
 */

import React from 'react';
import {
  CircleDot,
  Compass,
  Dices,
  Download,
  Grid,
  Layers,
  Paintbrush,
  Palette,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  AngledCylContinuityMode,
  AngledCylSiblingPattern,
  AngledCylSplitMode,
} from '../../types/grid';
import { ALL_FILAMENT_COLORS } from '../../utils/cadPrimitives';
import { ConfiguratorSectionProps } from '../types';
import { getAngledCylParams } from './generator';

const SIBLING_MOTIFS: Array<{
  id: AngledCylSiblingPattern;
  label: string;
  desc: string;
}> = [
  { id: 'uniform', label: 'Uniform Slope', desc: 'Aligned parallel slant' },
  { id: 'chevron', label: 'Chevron', desc: 'Alternating row pitch' },
  { id: 'spiral', label: 'Pinwheel Spiral', desc: '4-quadrant vortex' },
  { id: 'radial', label: 'Radial Outward', desc: 'Outward center flare' },
];

const SiblingMotifGlyph: React.FC<{ motif: AngledCylSiblingPattern }> = ({ motif }) => (
  <svg viewBox="0 0 36 36" className="w-8 h-8 stroke-current fill-none shrink-0" strokeWidth="1.2">
    <rect x="2" y="2" width="32" height="32" rx="2" strokeOpacity="0.4" />
    {[0, 1, 2].map((r) =>
      [0, 1, 2].map((c) => {
        const cx = 9 + c * 9;
        const cy = 9 + r * 9;
        let angle = -45;
        if (motif === 'chevron') {
          angle = r % 2 === 0 ? -45 : 45;
        } else if (motif === 'spiral') {
          const right = c >= 1.5;
          const bottom = r >= 1.5;
          angle = !right && !bottom ? 0 : right && !bottom ? 90 : right && bottom ? 180 : 270;
        } else if (motif === 'radial') {
          angle = (Math.atan2(r - 1, c - 1) * 180) / Math.PI;
        }
        const rad = (angle * Math.PI) / 180;
        const dx = Math.cos(rad) * 2.2;
        const dy = Math.sin(rad) * 2.2;
        return (
          <g key={`ac-${r}-${c}`}>
            <circle cx={cx} cy={cy} r="3.1" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.0" />
            <line x1={cx} y1={cy} x2={cx + dx} y2={cy + dy} stroke="#f59e0b" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        );
      })
    )}
  </svg>
);

export const AngledCylDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getAngledCylParams(config);

  const updateMetrics = (cols: number, rows: number, tileSize: number, gap: number) => {
    onConfigChange({
      acCols: cols,
      acRows: rows,
      acTileSize: tileSize,
      acGap: gap,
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
                  key={`ac-c-${c}`}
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
                  key={`ac-r-${r}`}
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
            value={config.acBaseThickness ?? 7.5}
            onChange={(e) => onConfigChange({ acBaseThickness: Number(e.target.value) })}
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
            onChange={(e) => onConfigChange({ acBorderMargin: Number(e.target.value) })}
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
            onChange={(e) => onConfigChange({ acCornerRadius: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>
      </div>
    </>
  );
};

export const AngledCylModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getAngledCylParams(config);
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
          Centered female dovetail slots on all 4 tile edges let you rotate sibling tiles +90° or lock global cylinder arrays flush together.
        </p>

        {(config.showHexConnector ?? true) && (
          <div className="space-y-2.5 pt-1 border-t border-slate-800/80">
            <div className="space-y-1 p-2 bg-slate-900/70 rounded border border-cyan-500/25">
              <div className="flex justify-between text-xs items-center">
                <span className="text-cyan-300 font-semibold flex items-center gap-1">
                  <Layers className="w-3 h-3" />
                  <span>Exploded / Cylinder Lift Inspect</span>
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

export const AngledCylReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getAngledCylParams(config);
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
              { id: 'global', label: 'Global Cylinder Field' },
            ] as Array<{ id: AngledCylContinuityMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onConfigChange({ acContinuityMode: m.id })}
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
                onClick={() => onConfigChange({ toolMode: 'pattern', acContinuityMode: 'rotatable' })}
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
                        acActivePattern: m.id,
                        acContinuityMode: 'rotatable',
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
            One aligned equal-spaced cylinder grid flows seamlessly across all {p.cols}×{p.rows} tiles with uniform cut direction.
          </p>
        )}
      </div>

      {/* 2. Aligned Lattice (Strict Equal Rows & Columns) */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Grid className="w-3.5 h-3.5 text-cyan-400" />
            <span>Aligned Cylinder Lattice</span>
          </span>
          <span className="text-[10px] font-mono text-cyan-300 font-semibold">
            {p.cellCols}×{p.cellRows} Equal
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Columns</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">{p.cellCols}</span>
            </div>
            <input
              type="range"
              min={2}
              max={10}
              step={1}
              value={p.cellCols}
              onChange={(e) => onConfigChange({ acCellCols: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Rows</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">{p.cellRows}</span>
            </div>
            <input
              type="range"
              min={2}
              max={10}
              step={1}
              value={p.cellRows}
              onChange={(e) => onConfigChange({ acCellRows: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>
        </div>

        <label className="flex items-center justify-between gap-2 p-2 bg-slate-900/70 rounded-lg border border-slate-800 text-[11px] text-slate-200 cursor-pointer">
          <div>
            <div className="font-semibold">Strict Equal Pitch (X = Y)</div>
            <div className="text-[10px] text-slate-400">
              Locks row and column spacing identically
            </div>
          </div>
          <input
            type="checkbox"
            checked={p.equalSpacing}
            onChange={(e) => onConfigChange({ acEqualSpacing: e.target.checked })}
            className="rounded border-slate-700 text-cyan-400"
          />
        </label>
      </div>

      {/* 3. Angled Cylinder Geometry (Height, Cut Angle, Rotation, Diameter, Bevel) */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <CircleDot className="w-3.5 h-3.5 text-amber-400" />
            <span>Angled Cylinder Geometry</span>
          </span>
          <span className="text-[10px] font-mono text-amber-300 font-semibold">
            {p.cutAngle.toFixed(0)}° @ {p.rotation.toFixed(0)}°
          </span>
        </div>

        {/* Cylinder Height */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Cylinder Height</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.cylinderHeight.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={3.0}
            max={28.0}
            step={0.5}
            value={p.cylinderHeight}
            onChange={(e) => onConfigChange({ acCylinderHeight: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Cut Angle */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Cut Angle (Slant)</span>
            <span className="font-mono text-amber-300 font-bold tabular-nums">
              {p.cutAngle.toFixed(0)}°
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={55}
            step={1}
            value={p.cutAngle}
            onChange={(e) => onConfigChange({ acCutAngle: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Cut Rotation / Azimuth */}
        <div className="space-y-1.5">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Cut Rotation (Azimuth)</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.rotation.toFixed(0)}°
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={360}
            step={15}
            value={p.rotation}
            onChange={(e) => onConfigChange({ acRotation: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
          <div className="grid grid-cols-6 gap-1">
            {[0, 45, 90, 135, 180, 270].map((deg) => (
              <button
                key={`rot-${deg}`}
                type="button"
                onClick={() => onConfigChange({ acRotation: deg })}
                className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                  Math.round(p.rotation) === deg
                    ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {deg}°
              </button>
            ))}
          </div>
        </div>

        {/* Cylinder Diameter & Edge Bevel */}
        <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-slate-800/70">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Diameter</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">
                {p.diameter.toFixed(0)} mm
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={50}
              step={1}
              value={p.diameter}
              onChange={(e) => onConfigChange({ acDiameter: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] items-center">
              <span className="text-slate-300">Edge Bevel</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">
                {p.bevel.toFixed(1)} mm
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={2.0}
              step={0.1}
              value={p.bevel}
              onChange={(e) => onConfigChange({ acBevel: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* 4. AMS Multi-Color Split Mode */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-white flex items-center gap-1.5 text-xs">
            <Palette className="w-3.5 h-3.5 text-amber-400" />
            <span>AMS Multi-Color Structure</span>
          </span>
          <span className="text-[10px] font-mono text-amber-300 font-semibold">
            {p.splitMode === 'elevation' ? 'Base + Cylinders Split' : 'Unified Solid'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-800">
          {(
            [
              { id: 'unified', label: 'Unified Solid' },
              { id: 'elevation', label: 'Base + Cylinders Split' },
            ] as Array<{ id: AngledCylSplitMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onConfigChange({ acSplitMode: m.id })}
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
              <span>Base Slab Filament</span>
              <span className="font-mono text-slate-400">{p.baseColor}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {baseSwatches.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  onClick={() => onConfigChange({ acBaseColor: sw.hex })}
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
  );
};

export const AngledCylPresetsSection: React.FC<ConfiguratorSectionProps> = ({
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
              onConfigChange({ acContinuityMode: 'rotatable' });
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
                onConfigChange({ acContinuityMode: 'rotatable' });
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
                onConfigChange({ acContinuityMode: 'rotatable' });
                onApplyAnglePattern('spiral');
              }}
              className="py-1.5 px-2 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg text-[10px] font-semibold cursor-pointer"
            >
              Spiral
            </button>
            <button
              type="button"
              onClick={() => {
                onConfigChange({ acContinuityMode: 'rotatable' });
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
          Angled Cylinder Style Presets
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              onConfigChange({
                acCols: 3,
                acRows: 3,
                acTileSize: 150,
                acBorderMargin: 0,
                acCornerRadius: 0,
                acContinuityMode: 'rotatable',
                acActivePattern: 'uniform',
                acCellCols: 5,
                acCellRows: 5,
                acEqualSpacing: true,
                acDiameter: 22,
                acCylinderHeight: 12,
                acCutAngle: 30,
                acRotation: 45,
                acBevel: 0.6,
                acSplitMode: 'unified',
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-cyan-500/40 rounded-lg text-left transition-colors cursor-pointer col-span-2"
          >
            <div className="font-semibold text-cyan-300">Architectural Slant ★ (Default)</div>
            <div className="text-[10px] text-slate-400">
              5×5 Aligned · Ø22mm · 12mm H · 30° cut @ 45° · 0.6mm bevel
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onConfigChange({
                acContinuityMode: 'rotatable',
                acActivePattern: 'chevron',
                acCellCols: 6,
                acCellRows: 6,
                acEqualSpacing: true,
                acDiameter: 18,
                acCylinderHeight: 14,
                acCutAngle: 35,
                acRotation: 0,
                acBevel: 0.5,
              });
              onApplyAnglePattern?.('chevron');
            }}
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Chevron Ridge Wall</div>
            <div className="text-[10px] text-slate-400">6×6 alternating ±45° rows</div>
          </button>

          <button
            type="button"
            onClick={() => {
              onConfigChange({
                acCols: 2,
                acRows: 2,
                acContinuityMode: 'rotatable',
                acActivePattern: 'spiral',
                acCellCols: 4,
                acCellRows: 4,
                acEqualSpacing: true,
                acDiameter: 26,
                acCylinderHeight: 15,
                acCutAngle: 40,
                acRotation: 45,
                acBevel: 0.8,
              });
              onApplyAnglePattern?.('spiral');
            }}
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Pinwheel Medallion</div>
            <div className="text-[10px] text-slate-400">2×2 swirling 4-quadrant spiral</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                acContinuityMode: 'rotatable',
                acActivePattern: 'uniform',
                acCellCols: 4,
                acCellRows: 4,
                acEqualSpacing: true,
                acDiameter: 28,
                acCylinderHeight: 20,
                acCutAngle: 45,
                acRotation: 90,
                acBevel: 1.0,
                acSplitMode: 'elevation',
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Steep Columns (45°)</div>
            <div className="text-[10px] text-slate-400">20mm H · 45° cut · AMS split</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                acCols: 4,
                acRows: 2,
                acBorderMargin: 0,
                acContinuityMode: 'global',
                acCellCols: 5,
                acCellRows: 5,
                acEqualSpacing: true,
                acDiameter: 22,
                acCylinderHeight: 12,
                acCutAngle: 28,
                acRotation: 30,
                acBevel: 0.6,
                acSplitMode: 'unified',
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Global Horizon</div>
            <div className="text-[10px] text-slate-400">4×2 seamless parallel array</div>
          </button>
        </div>
      </div>
    </div>
  );
};
