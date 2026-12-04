/**
 * systems/perforated/configurator.tsx
 * Configurator Frontend UI sections for the Perforated Gradient Modular Wall System.
 */

import React from 'react';
import {
  Dices,
  Download,
  Grid,
  Layers,
  Paintbrush,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  PerforatedConstruction,
  PerforatedContinuityMode,
  PerforatedGradientType,
  PerforatedShape,
  PerforatedSiblingPattern,
  PerforatedSplitMode,
} from '../../types/grid';
import { ALL_FILAMENT_COLORS } from '../../utils/cadPrimitives';
import { ConfiguratorSectionProps } from '../types';
import { getPerforatedParams } from './generator';

const SIBLING_MOTIFS: Array<{
  id: PerforatedSiblingPattern;
  label: string;
  desc: string;
}> = [
  { id: 'diagonal', label: 'Diagonal Sweep', desc: 'Corner-to-corner ramp' },
  { id: 'corner', label: 'Corner Flare', desc: '4-tile medallion arc' },
  { id: 'radial', label: 'Center Halo', desc: 'Symmetric eye burst' },
  { id: 'split', label: 'Twin Band Wave', desc: 'Symmetric crest band' },
];

const SiblingMotifGlyph: React.FC<{ pattern: PerforatedSiblingPattern }> = ({ pattern }) => (
  <svg viewBox="0 0 36 36" className="w-8 h-8 stroke-current fill-none shrink-0" strokeWidth="1.2">
    <rect x="2" y="2" width="32" height="32" rx="2" strokeOpacity="0.4" />
    {[0, 1, 2, 3].map((r) =>
      [0, 1, 2, 3].map((c) => {
        const cx = 7.5 + c * 7;
        const cy = 7.5 + r * 7;
        let t = 0.5;
        if (pattern === 'diagonal') {
          t = (c + (3 - r)) / 6;
        } else if (pattern === 'corner') {
          t = Math.max(0, 1 - Math.hypot(3 - c, r) / 4.2);
        } else if (pattern === 'radial') {
          t = Math.max(0, 1 - Math.hypot(c - 1.5, r - 1.5) / 2.2);
        } else {
          t = 1 - Math.abs((c + (3 - r)) / 3 - 1);
        }
        const rad = 0.7 + t * 2.1;
        return (
          <circle
            key={`pm-${r}-${c}`}
            cx={cx}
            cy={cy}
            r={rad}
            fill="currentColor"
            fillOpacity={0.35 + t * 0.55}
            stroke="none"
          />
        );
      })
    )}
  </svg>
);

const ShapeGlyph: React.FC<{ shapeId: PerforatedShape }> = ({ shapeId }) => (
  <svg viewBox="0 0 28 20" className="w-6 h-4 stroke-current fill-current mx-auto" strokeWidth="1.4">
    {shapeId === 'circle' && <circle cx="14" cy="10" r="6.5" fillOpacity="0.22" />}
    {shapeId === 'square' && <rect x="7.5" y="3.5" width="13" height="13" rx="1" fillOpacity="0.22" />}
    {shapeId === 'triangle' && <polygon points="14,3 21,16.5 7,16.5" fillOpacity="0.22" />}
  </svg>
);

export const PerforatedDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getPerforatedParams(config);

  const updateMetrics = (cols: number, rows: number, tileSize: number, gap: number) => {
    onConfigChange({
      perforatedCols: cols,
      perforatedRows: rows,
      perforatedTileSize: tileSize,
      perforatedGap: gap,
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
                  key={`pf-c-${c}`}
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
                  key={`pf-r-${r}`}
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
            {p.continuityMode === 'rotatable' ? 'Rotatable Siblings' : 'Global Sweep'}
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

export const PerforatedModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getPerforatedParams(config);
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
          Centered female dovetail slots on all 4 tile edges let you rotate sibling tiles +90° or lock global perforated walls flush together.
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

export const PerforatedReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getPerforatedParams(config);

  const shapes: Array<{ id: PerforatedShape; label: string }> = [
    { id: 'circle', label: 'Circle' },
    { id: 'square', label: 'Square' },
    { id: 'triangle', label: 'Triangle' },
  ];

  const constructions: Array<{ id: PerforatedConstruction; label: string; desc: string }> = [
    { id: 'blind', label: 'Blind Recesses', desc: 'Solid backing' },
    { id: 'through', label: 'Through-Holes', desc: 'Backlit / Acoustic' },
    { id: 'variable', label: 'Variable Depth', desc: 'Uniform dia · sculpted' },
  ];

  const gradients: Array<{ id: PerforatedGradientType; label: string }> = [
    { id: 'linear', label: 'Linear' },
    { id: 'radial', label: 'Radial' },
    { id: 'corner', label: 'Corner-based' },
  ];

  const baseSwatches = [
    { name: 'Obsidian Slate', hex: '#1e293b' },
    { name: 'Light Gray', hex: '#e2e8f0' },
    { name: 'Cool Slate', hex: '#cbd5e1' },
    { name: 'Sky Cyan', hex: '#38bdf8' },
    { name: 'Warm Amber', hex: '#f59e0b' },
    ...ALL_FILAMENT_COLORS.slice(0, 3),
  ];

  return (
    <div className="space-y-3.5">
      {/* 1. Tile Connection Mode & Rotatable Siblings */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs">Composition &amp; Siblings</span>
          <span className="text-[10px] font-mono text-cyan-400 font-semibold uppercase">
            {p.continuityMode}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-800">
          {(
            [
              { id: 'rotatable', label: 'Rotatable Siblings' },
              { id: 'global', label: 'Global Wall Sweep' },
            ] as Array<{ id: PerforatedContinuityMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onConfigChange({ perforatedContinuityMode: m.id })}
              className={`py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                p.continuityMode === m.id
                  ? 'bg-cyan-400 text-slate-950 font-bold shadow-sm'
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
              <span className="text-[10px] text-slate-400">Click tiles to rotate +90°</span>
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
                        perforatedActivePattern: m.id,
                        perforatedContinuityMode: 'rotatable',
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
            Continuous {p.gradientType} gradient evaluated in global coordinates across the full {p.cols}×{p.rows} installation.
          </p>
        )}
      </div>

      {/* 2. Opening Shape & Physical Construction */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white text-xs">Opening Shape</span>
            <span className="text-[10px] font-mono text-cyan-400 uppercase font-bold">{p.shape}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {shapes.map((sh) => (
              <button
                key={sh.id}
                type="button"
                onClick={() => onConfigChange({ perforatedShape: sh.id })}
                className={`py-2 px-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer flex flex-col items-center gap-1 ${
                  p.shape === sh.id
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400 font-bold'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                <ShapeGlyph shapeId={sh.id} />
                <span>{sh.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 pt-1 border-t border-slate-800/70">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white text-xs">Physical Construction</span>
            <span className="text-[10px] font-mono text-amber-300 uppercase font-bold">
              {p.construction}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {constructions.map((ct) => (
              <button
                key={ct.id}
                type="button"
                onClick={() => onConfigChange({ perforatedConstruction: ct.id })}
                className={`p-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  p.construction === ct.id
                    ? 'bg-amber-400/20 text-amber-200 border-amber-400 font-bold'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                <div className="text-[10px] leading-tight">{ct.label}</div>
                <div className="text-[9px] text-slate-400 font-normal truncate">{ct.desc}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Gradient Type, Divisions, Aperture Sizes, Direction & Randomness */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white text-xs">Gradient Type</span>
            <span className="text-[10px] font-mono text-cyan-400 uppercase font-bold">
              {p.gradientType}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
            {gradients.map((gt) => (
              <button
                key={gt.id}
                type="button"
                onClick={() => onConfigChange({ perforatedGradientType: gt.id })}
                className={`py-1.5 text-[10px] font-semibold rounded transition-colors cursor-pointer ${
                  p.gradientType === gt.id
                    ? 'bg-cyan-400 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {gt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Grid Divisions (4..18) */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Grid Divisions</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.divisions} × {p.divisions}
            </span>
          </div>
          <input
            type="range"
            min={4}
            max={18}
            step={1}
            value={p.divisions}
            onChange={(e) => onConfigChange({ perforatedDivisions: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-500 font-mono">
            <span>4 (Bold)</span>
            <span className="text-cyan-400">10★</span>
            <span>18 (Fine)</span>
          </div>
        </div>

        {/* Minimum Opening */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Minimum Opening</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.clampedMinOpening.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={1.5}
            max={16.0}
            step={0.5}
            value={config.perforatedMinOpening ?? 2.0}
            onChange={(e) => onConfigChange({ perforatedMinOpening: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Maximum Opening */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Maximum Opening</span>
            <span className="font-mono text-amber-300 font-bold tabular-nums">
              {p.clampedMaxOpening.toFixed(1)} mm
              {p.isWebClamped ? ` (clamped)` : ''}
            </span>
          </div>
          <input
            type="range"
            min={4.0}
            max={28.0}
            step={0.5}
            value={config.perforatedMaxOpening ?? 17.0}
            onChange={(e) => onConfigChange({ perforatedMaxOpening: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Direction Angle */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Direction</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.direction}°
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={345}
            step={15}
            value={p.direction}
            onChange={(e) => onConfigChange({ perforatedDirection: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Randomness & Seed Regenerate */}
        <div className="space-y-1.5">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Randomness</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onConfigChange({ perforatedSeed: Math.floor(Math.random() * 8900) + 1000 })
                }
                className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                title="Regenerate randomness seed"
              >
                <RefreshCw className="w-2.5 h-2.5 text-cyan-400" />
                <span>#{p.seed}</span>
              </button>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">
                {Math.round(p.randomness * 100)}%
              </span>
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={1.0}
            step={0.05}
            value={p.randomness}
            onChange={(e) => onConfigChange({ perforatedRandomness: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer p-2 rounded-lg bg-slate-900/70 border border-slate-800">
          <div>
            <div className="font-semibold">Invert Gradient Polarity</div>
            <div className="text-[10px] text-slate-400">Swaps small &amp; large / shallow &amp; deep</div>
          </div>
          <input
            type="checkbox"
            checked={p.invert}
            onChange={(e) => onConfigChange({ perforatedInvert: e.target.checked })}
            className="rounded border-slate-700 text-cyan-500"
          />
        </label>
      </div>

      {/* 4. FDM Printability Safety, Depth & Rim Chamfer */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>FDM Printability &amp; Relief</span>
          </span>
          <span className="text-[10px] font-mono text-emerald-400 font-semibold tabular-nums">
            Pitch {p.cellPitch.toFixed(1)}mm · Max {p.maxSafeOpening.toFixed(1)}mm
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Minimum Web Wall (FDM)</span>
            <span className="font-mono text-emerald-400 font-bold tabular-nums">
              {p.minWeb.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={0.8}
            max={4.0}
            step={0.2}
            value={p.minWeb}
            onChange={(e) => onConfigChange({ perforatedMinWeb: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Panel Thickness</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.panelThickness.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={6.0}
            max={18.0}
            step={0.5}
            value={config.perforatedPanelThickness ?? 10.0}
            onChange={(e) => onConfigChange({ perforatedPanelThickness: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {p.construction !== 'through' && (
          <div className="space-y-1">
            <div className="flex justify-between items-center">
              <span className="text-slate-200 font-medium">Recess Pocket Depth</span>
              <span className="font-mono text-amber-300 font-bold tabular-nums">
                {p.effPocketDepth.toFixed(1)} mm
              </span>
            </div>
            <input
              type="range"
              min={1.5}
              max={12.0}
              step={0.5}
              value={config.perforatedPocketDepth ?? 4.5}
              onChange={(e) => onConfigChange({ perforatedPocketDepth: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>
        )}

        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-slate-200 font-medium">Opening Rim Chamfer Bevel</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.rimChamfer.toFixed(2)} mm
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1.5}
            step={0.05}
            value={p.rimChamfer}
            onChange={(e) => onConfigChange({ perforatedRimChamfer: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>
      </div>

      {/* 5. AMS Multi-Color Split Mode */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-white flex items-center gap-1.5 text-xs">
            <Palette className="w-3.5 h-3.5 text-amber-400" />
            <span>AMS Filament Coloring</span>
          </span>
          <span className="text-[10px] font-mono text-amber-300 font-semibold">
            {p.splitMode === 'elevation' ? 'Backing + Faceplate' : 'Per-Tile Solid'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-800">
          {(
            [
              { id: 'unified', label: 'Unified Solid' },
              { id: 'elevation', label: 'Backing Contrast Split' },
            ] as Array<{ id: PerforatedSplitMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onConfigChange({ perforatedSplitMode: m.id })}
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
              <span>Contrasting Backing Filament</span>
              <span className="font-mono text-slate-400">{p.baseColor}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {baseSwatches.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  onClick={() => onConfigChange({ perforatedBaseColor: sw.hex })}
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

export const PerforatedPresetsSection: React.FC<ConfiguratorSectionProps> = ({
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
              onConfigChange({ perforatedContinuityMode: 'rotatable' });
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
                onConfigChange({ perforatedContinuityMode: 'rotatable' });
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
                onConfigChange({ perforatedContinuityMode: 'rotatable' });
                onApplyAnglePattern('spiral');
              }}
              className="py-1.5 px-2 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg text-[10px] font-semibold cursor-pointer"
            >
              Medallion
            </button>
            <button
              type="button"
              onClick={() => {
                onConfigChange({ perforatedContinuityMode: 'rotatable' });
                onApplyAnglePattern('checker');
              }}
              className="py-1.5 px-2 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg text-[10px] font-semibold cursor-pointer"
            >
              Checker
            </button>
          </div>
        </div>
      )}

      {/* Curated Perforated Gradient Presets */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-bold text-slate-300 px-0.5">
          Perforated Gradient Presets
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              onConfigChange({
                perforatedContinuityMode: 'rotatable',
                perforatedShape: 'circle',
                perforatedGradientType: 'linear',
                perforatedConstruction: 'blind',
                perforatedDivisions: 10,
                perforatedMinOpening: 2.0,
                perforatedMaxOpening: 17.0,
                perforatedDirection: 45,
                perforatedRandomness: 0.0,
                perforatedInvert: false,
                perforatedSplitMode: 'unified',
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-cyan-500/40 rounded-lg text-left transition-colors cursor-pointer col-span-2"
          >
            <div className="font-semibold text-cyan-300">Diagonal Circle Sweep ★ (Default)</div>
            <div className="text-[10px] text-slate-400">
              10×10 Circle · Blind Recesses · 2.0–17.0mm @ 45°
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onConfigChange({
                perforatedCols: 2,
                perforatedRows: 2,
                perforatedContinuityMode: 'rotatable',
                perforatedShape: 'circle',
                perforatedGradientType: 'corner',
                perforatedConstruction: 'blind',
                perforatedDivisions: 9,
                perforatedMinOpening: 2.0,
                perforatedMaxOpening: 14.0,
                perforatedSplitMode: 'elevation',
              });
              onApplyAnglePattern?.('spiral');
            }}
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">4-Tile Medallion</div>
            <div className="text-[10px] text-slate-400">Corner Flare + AMS Contrast</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                perforatedShape: 'circle',
                perforatedConstruction: 'through',
                perforatedDivisions: 10,
                perforatedMinOpening: 2.5,
                perforatedMaxOpening: 11.5,
                perforatedSplitMode: 'unified',
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Backlit Acoustic</div>
            <div className="text-[10px] text-slate-400">Full through-perforations</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                perforatedShape: 'circle',
                perforatedConstruction: 'variable',
                perforatedDivisions: 10,
                perforatedMinOpening: 8.5,
                perforatedMaxOpening: 9.5,
                perforatedPocketDepth: 6.5,
                perforatedPanelThickness: 12.0,
                perforatedSplitMode: 'unified',
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Variable-Depth Dots</div>
            <div className="text-[10px] text-slate-400">Uniform Ø · sculpted depth</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                perforatedShape: 'square',
                perforatedConstruction: 'blind',
                perforatedDivisions: 8,
                perforatedMinOpening: 3.0,
                perforatedMaxOpening: 14.5,
                perforatedRimChamfer: 0.4,
                perforatedSplitMode: 'elevation',
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Square Louver Grid</div>
            <div className="text-[10px] text-slate-400">Chamfered squares + AMS</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                perforatedShape: 'triangle',
                perforatedConstruction: 'blind',
                perforatedDivisions: 7,
                perforatedMinOpening: 3.5,
                perforatedMaxOpening: 16.0,
                perforatedDirection: 30,
                perforatedRandomness: 0.15,
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white">Triangular Mesh</div>
            <div className="text-[10px] text-slate-400">Rotated delta openings</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                perforatedContinuityMode: 'global',
                perforatedShape: 'circle',
                perforatedGradientType: 'radial',
                perforatedConstruction: 'blind',
                perforatedDivisions: 10,
                perforatedMinOpening: 2.0,
                perforatedMaxOpening: 14.0,
                perforatedSplitMode: 'unified',
              })
            }
            className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left transition-colors cursor-pointer col-span-2"
          >
            <div className="font-semibold text-white">Global Wall Radial Horizon</div>
            <div className="text-[10px] text-slate-400">
              Continuous center-to-edge sweep across full wall
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
