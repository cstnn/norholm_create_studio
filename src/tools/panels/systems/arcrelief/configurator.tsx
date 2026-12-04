/**
 * systems/arcrelief/configurator.tsx
 * Configurator Frontend UI sections for the Concentric Arc Relief Modular Wall System.
 */

import React from 'react';
import { Dices, Download, Grid, Layers, Paintbrush, RotateCcw, Sparkles } from 'lucide-react';
import { ArcReliefPatternType, ArcRibProfile } from '../../types/grid';
import { ConfiguratorSectionProps } from '../types';
import { getArcReliefParams } from './generator';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';

const MOTIF_OPTIONS: Array<{
  id: ArcReliefPatternType;
  label: string;
  desc: string;
}> = [
  { id: 'quarter', label: 'Quarter-Arc', desc: '90° corner concentric ripples' },
  { id: 'twin', label: 'Twin-Arc', desc: 'Opposing Truchet S-curves' },
  { id: 'arch', label: 'Edge Arch', desc: '180° semi-circular dome' },
  { id: 'straight', label: 'Parallel Rib', desc: 'Port-matched linear flutes' },
];

const MotifGlyph: React.FC<{ pattern: ArcReliefPatternType }> = ({ pattern }) => (
  <svg viewBox="0 0 36 36" className="w-8 h-8 stroke-current fill-none shrink-0" strokeWidth="1.7">
    <rect x="2" y="2" width="32" height="32" rx="2" strokeOpacity="0.4" />
    {pattern === 'quarter' && (
      <>
        <path d="M26,34 A8,8 0 0,1 34,26" />
        <path d="M18,34 A16,16 0 0,1 34,18" />
        <path d="M10,34 A24,24 0 0,1 34,10" />
        <path d="M2,34 A32,32 0 0,1 34,2" />
      </>
    )}
    {pattern === 'twin' && (
      <>
        <path d="M26,34 A8,8 0 0,1 34,26" />
        <path d="M18,34 A16,16 0 0,1 34,18" />
        <path d="M2,10 A8,8 0 0,0 10,2" />
        <path d="M2,18 A16,16 0 0,0 18,2" />
        <path d="M10,34 A24,24 0 0,1 34,10" strokeOpacity="0.6" />
        <path d="M2,26 A24,24 0 0,0 26,2" strokeOpacity="0.6" />
      </>
    )}
    {pattern === 'arch' && (
      <>
        <path d="M13,34 A5,5 0 0,1 23,34" />
        <path d="M8,34 A10,10 0 0,1 28,34" />
        <path d="M3,34 A15,15 0 0,1 33,34" />
        <path d="M2,22 A20,20 0 0,1 34,22" strokeOpacity="0.6" />
      </>
    )}
    {pattern === 'straight' && (
      <>
        <line x1="2" y1="8" x2="34" y2="8" />
        <line x1="2" y1="14.5" x2="34" y2="14.5" />
        <line x1="2" y1="21.5" x2="34" y2="21.5" />
        <line x1="2" y1="28" x2="34" y2="28" />
      </>
    )}
  </svg>
);

export const ArcReliefDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getArcReliefParams(config);

  const updateMetrics = (cols: number, rows: number, tileSize: number, gap: number) => {
    onConfigChange({
      arcCols: cols,
      arcRows: rows,
      arcTileSize: tileSize,
      arcGap: gap,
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
      {/* Wall Grid Matrix (Cols x Rows) */}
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
              <span className="font-mono text-white font-bold">{p.cols}</span>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {[1, 2, 3, 4, 5, 6].map((c) => (
                <button
                  key={`arc-c-${c}`}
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
              <span className="font-mono text-white font-bold">{p.rows}</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((r) => (
                <button
                  key={`arc-r-${r}`}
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

        <div className="flex justify-between text-[10px] text-slate-500 font-mono pt-1 border-t border-slate-800/70">
          <span>
            Wall: {(p.cols * p.tileSize + (p.cols - 1) * p.gap).toFixed(0)} ×{' '}
            {(p.rows * p.tileSize + (p.rows - 1) * p.gap).toFixed(0)} mm
          </span>
          <span className="text-cyan-400">4×3 ★ Default</span>
        </div>
      </div>

      {/* Single Square Tile Size */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Tile Footprint Size</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {p.tileSize} × {p.tileSize} mm
          </span>
        </div>
        <input
          type="range"
          min={80}
          max={250}
          step={5}
          value={p.tileSize}
          onChange={(e) => updateMetrics(p.cols, p.rows, Number(e.target.value), p.gap)}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-5 gap-1 pt-1">
          {[100, 120, 140, 180, 220].map((s) => (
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
              {s}{s === 140 ? '★' : ''}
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
        <div className="flex justify-between text-[10px] text-slate-500 font-mono">
          <span>0.0 mm (Flush)</span>
          <span className="text-cyan-400 font-semibold">0.4 mm (Architectural)</span>
          <span>2.0 mm</span>
        </div>
      </div>
    </>
  );
};

export const ArcReliefModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getArcReliefParams(config);
  const totalSeamKeys = Math.max(0, (p.cols - 1) * p.rows + p.cols * (p.rows - 1));

  if (config.mode === 'standard') {
    return (
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800 text-[11px] text-slate-400 space-y-1.5">
        <div className="flex items-center gap-2 text-white font-semibold">
          <span className="font-mono text-amber-400 text-xs">|&gt;&lt;|</span>
          <span>Dovetail Connectors Disabled</span>
        </div>
        <p className="leading-snug">
          <strong className="text-slate-300">Standard Smooth-Edge Mode</strong> is active. Tiles have clean straight perimeter walls for direct wall mounting with zero edge slots.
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
              <div className="text-[10px] text-cyan-300 font-mono">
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
          Centered female dovetail pocket on all 4 vertical edges lets rotated sibling tiles (0°/90°/180°/270°) lock flush with invisible rear joinery.
        </p>

        {(config.showHexConnector ?? true) && (
          <div className="space-y-2.5 pt-1 border-t border-slate-800/80">
            {/* Inspect Seam Spread */}
            <div className="space-y-1 p-2 bg-slate-900/70 rounded border border-cyan-500/25">
              <div className="flex justify-between text-xs items-center">
                <span className="text-cyan-300 font-semibold flex items-center gap-1">
                  <Layers className="w-3 h-3" />
                  <span>Inspect Seam Spread</span>
                </span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {((config.explodedLift ?? 0) * 0.25).toFixed(1)} mm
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
                max={12}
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
              <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                <span>0.05 mm (Tight)</span>
                <span className="text-cyan-400 font-bold">0.15 mm (Std)</span>
                <span>0.30 mm (Loose)</span>
              </div>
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

export const ArcReliefReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getArcReliefParams(config);

  const profiles: Array<{ id: ArcRibProfile; label: string }> = [
    { id: 'rounded', label: 'Rounded ★' },
    { id: 'beveled', label: 'Beveled' },
    { id: 'fluted', label: 'Fluted V' },
  ];

  return (
    <div className="space-y-3.5">
      {/* Active Motif Brush Selector */}
      <div className="p-3 bg-gradient-to-br from-cyan-950/35 to-slate-950/70 rounded-xl border border-cyan-500/30 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Paintbrush className="w-3.5 h-3.5 text-cyan-400" />
            <span>Active Tile Motif</span>
          </span>
          <span className="text-[10px] font-mono text-cyan-300 font-bold uppercase bg-cyan-500/15 px-2 py-0.5 rounded border border-cyan-500/30">
            {p.activePattern}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {MOTIF_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() =>
                onConfigChange({
                  arcActivePattern: opt.id,
                  toolMode: 'pattern',
                })
              }
              className={`p-2 rounded-lg border text-left transition-all flex items-center gap-2 cursor-pointer ${
                p.activePattern === opt.id
                  ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-sm'
                  : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
              }`}
            >
              <MotifGlyph pattern={opt.id} />
              <div className="min-w-0">
                <div className="text-xs font-bold leading-tight">{opt.label}</div>
                <div className="text-[9px] text-slate-400 leading-tight truncate">{opt.desc}</div>
              </div>
            </button>
          ))}
        </div>

        <p className="text-[10px] text-slate-400 leading-snug">
          Selecting a motif activates <strong className="text-cyan-300">Paint Pattern</strong> mode — click any 3D tile to stamp it, or switch back to <strong className="text-white">Rotate (+90°)</strong> above the canvas.
        </p>
      </div>

      {/* Concentric Rib Count (3 to 7) */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Concentric Ribs Per Edge</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {p.ribCount} ribs ({(p.tileSize / p.ribCount).toFixed(1)}mm pitch)
          </span>
        </div>
        <input
          type="range"
          min={3}
          max={7}
          step={1}
          value={p.ribCount}
          onChange={(e) => onConfigChange({ arcRibCount: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-5 gap-1 pt-1">
          {[3, 4, 5, 6, 7].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onConfigChange({ arcRibCount: c })}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                p.ribCount === c
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {c}{c === 4 ? '★' : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Rib Cross-Section Profile */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Rib Profile Geometry</span>
          <span className="text-[10px] font-mono text-amber-300 uppercase font-bold">
            {p.ribProfile}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {profiles.map((prof) => (
            <button
              key={prof.id}
              type="button"
              onClick={() => onConfigChange({ arcRibProfile: prof.id })}
              className={`py-1.5 px-2 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer ${
                p.ribProfile === prof.id
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {prof.label}
            </button>
          ))}
        </div>
      </div>

      {/* Relief Depth (2 to 10mm) */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Embossed Relief Depth</span>
          <span className="font-mono text-amber-400 font-bold tabular-nums text-sm">
            {p.ribDepth.toFixed(1)} mm
          </span>
        </div>
        <input
          type="range"
          min={2.0}
          max={10.0}
          step={0.5}
          value={p.ribDepth}
          onChange={(e) => onConfigChange({ arcRibDepth: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
      </div>

      {/* Groove Channel Width Ratio */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Recessed Groove Width</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {Math.round(p.grooveRatio * 100)}%
          </span>
        </div>
        <input
          type="range"
          min={0.15}
          max={0.50}
          step={0.02}
          value={p.grooveRatio}
          onChange={(e) => onConfigChange({ arcGrooveRatio: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
      </div>

      {/* Solid Backing Thickness */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Solid Base Thickness</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {p.baseThickness.toFixed(1)} mm
          </span>
        </div>
        <input
          type="range"
          min={5.0}
          max={18.0}
          step={0.5}
          value={config.arcBaseThickness ?? 8.0}
          onChange={(e) => onConfigChange({ arcBaseThickness: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-400 font-mono">
          <span>Total Tile Depth: {p.totalHeight.toFixed(1)} mm</span>
          {p.hasConnector && (
            <span className="text-cyan-400">Min {(p.cHeight + 1.5).toFixed(1)}mm for clips</span>
          )}
        </div>
      </div>

      <AmsSplitControl
        splitMode={config.amsSplitMode ?? 'unified'}
        baseColor={config.amsBaseColor ?? '#cbd5e1'}
        reliefLabel="Base + Arc Relief"
        onChangeSplitMode={(amsSplitMode) => onConfigChange({ amsSplitMode })}
        onChangeBaseColor={(amsBaseColor) => onConfigChange({ amsBaseColor })}
      />
    </div>
  );
};

export const ArcReliefPresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onApplyAnglePattern,
}) => {
  return (
    <div className="space-y-2.5">
      <button
        type="button"
        onClick={() => onApplyAnglePattern && onApplyAnglePattern('random')}
        className="w-full px-3 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 cursor-pointer"
      >
        <Dices className="w-4 h-4 text-slate-950" />
        <span>Shuffle Motifs &amp; 90° Rotations</span>
      </button>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('rotate-cw')}
          className="py-1.5 px-2 bg-slate-950 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-800 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3 text-cyan-400" />
          <span>Rotate All +90°</span>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('invert')}
          className="py-1.5 px-2 bg-slate-950 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-800 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3 h-3 text-amber-400" />
          <span>Flip All 180°</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('gallery')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Architectural Flow ★</div>
          <div className="text-[10px] text-slate-400">Reference wall arc weave</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('spiral')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Concentric Ripples</div>
          <div className="text-[10px] text-slate-400">2×2 full rosette rings</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('chevron')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Truchet Labyrinth</div>
          <div className="text-[10px] text-slate-400">Flowing twin-arc S-curves</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('checker')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Arch Cascade</div>
          <div className="text-[10px] text-slate-400">Edge bullseyes across seams</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('pyramid')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Framed Rib &amp; Arc</div>
          <div className="text-[10px] text-slate-400">Linear border + arc core</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('uniform')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Align All 0°</div>
          <div className="text-[10px] text-slate-400">Reset tile orientations</div>
        </button>
      </div>
    </div>
  );
};
