/**
 * systems/hexagon/configurator.tsx
 * Configurator Frontend UI sections for Prismatic Hexagon Cluster (Flat & Amorfic).
 */

import React from 'react';
import { Box, Dices, Download, Hexagon, RotateCcw, Sparkles } from 'lucide-react';
import { ConfiguratorSectionProps } from '../types';
import { getHexagonParams } from './generator';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';

const LAYOUT_OPTIONS = [
  { value: 1, label: '1 Tile', sub: 'Single' },
  { value: 3, label: '3 Triad', sub: 'Cluster' },
  { value: 7, label: '7 Rosette★', sub: 'Default' },
  { value: 10, label: '10 Wall', sub: 'Staggered' },
];

export const HexagonDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getHexagonParams(config);

  const updateHexMetrics = (layout: number, diameter: number, gap: number) => {
    onConfigChange({
      hexagonLayout: layout,
      hexagonDiameter: diameter,
      hexagonGap: gap,
      dimensions: {
        ...config.dimensions,
        width: diameter,
        depth: Math.round((diameter * Math.sqrt(3)) / 2),
      },
    });
  };

  return (
    <>
      {/* Honeycomb Cluster Layout Selector (1, 3, 7, 10) */}
      <div className="space-y-2 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium flex items-center gap-1.5">
            <Hexagon className="w-3.5 h-3.5 text-cyan-400" />
            <span>Honeycomb Layout</span>
          </span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {p.layout} {p.layout === 1 ? 'Tile' : 'Tiles'}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {LAYOUT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => updateHexMetrics(opt.value, p.diameter, p.gap)}
              className={`py-1.5 px-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer text-center ${
                p.layout === opt.value
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              <div>{opt.label}</div>
              <div className="text-[9px] opacity-75 font-sans font-normal">{opt.sub}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Hexagon Outer Diameter / Max Width (up to 350mm) */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Hexagon Size / Max Width</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {p.diameter} mm
          </span>
        </div>
        <input
          type="range"
          min={80}
          max={350}
          step={5}
          value={p.diameter}
          onChange={(e) => updateHexMetrics(p.layout, Number(e.target.value), p.gap)}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-5 gap-1 pt-1">
          {[150, 200, 250, 300, 350].map((dia) => (
            <button
              key={dia}
              type="button"
              onClick={() => updateHexMetrics(p.layout, dia, p.gap)}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                p.diameter === dia
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {dia}mm{dia === 200 ? '★' : dia === 350 ? ' (Max)' : ''}
            </button>
          ))}
        </div>
        <div className="flex justify-between text-[10px] text-slate-500 font-mono pt-0.5">
          <span>Side: {(p.diameter / 2).toFixed(1)}mm</span>
          <span>Flats: {((p.diameter * Math.sqrt(3)) / 2).toFixed(1)}mm</span>
          <span className="text-cyan-400">Max: 350mm</span>
        </div>
      </div>

      {/* Seam Reveal Gap */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Honeycomb Seam Reveal Gap</span>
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
          onChange={(e) => updateHexMetrics(p.layout, p.diameter, Number(e.target.value))}
          className="w-full cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-500 font-mono">
          <span>0.0 mm (Flush)</span>
          <span className="text-cyan-400 font-semibold">0.5 mm (Default)</span>
          <span>2.0 mm</span>
        </div>
      </div>

      {/* Panel Profile Type Selector: Flat vs Amorfic */}
      <div className="space-y-2 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Panel Profile Type</span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 uppercase font-bold">
            {config.hexagonStyle === 'flat' ? 'Flat Beveled' : 'Amorfic Sculptural'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onConfigChange({ hexagonStyle: 'amorfic' })}
            className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
              (config.hexagonStyle ?? 'amorfic') === 'amorfic'
                ? 'bg-amber-400/15 border-amber-400 text-white shadow-md shadow-amber-500/10'
                : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold text-xs">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Amorfic</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-1 leading-tight">
              Sculptural creased origami valley dipping to central apex, with dual elevated ridge peaks.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onConfigChange({ hexagonStyle: 'flat' })}
            className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
              config.hexagonStyle === 'flat'
                ? 'bg-cyan-500/15 border-cyan-400 text-white shadow-md shadow-cyan-500/10'
                : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold text-xs">
              <Box className="w-3.5 h-3.5 text-cyan-400" />
              <span>Flat</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-1 leading-tight">
              Clean architectural beveled perimeter leading to a smooth flat horizontal / sloped plateau.
            </p>
          </button>
        </div>
      </div>
    </>
  );
};

export const HexagonModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  if (config.mode === 'standard') {
    return (
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800 text-[11px] text-slate-400 space-y-1.5">
        <div className="flex items-center gap-2 text-white font-semibold">
          <span className="font-mono text-amber-400 text-xs">|&gt;&lt;|</span>
          <span>Dovetail Connectors Disabled</span>
        </div>
        <p className="leading-snug">
          <strong className="text-slate-300">Standard (1-Piece) Monolithic Mode</strong> is active. Dovetail connectors and socket slots are disabled in Standard mode.
        </p>
        <p className="text-[10px] text-cyan-400">
          Switch to <strong className="underline">Modular Mode</strong> in the top bar to enable female connector slots on each of the 6 sides and 1 separate dovetail connector key.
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
              <div className="font-semibold text-white">6× Female Slots &amp; 1× Dovetail Key</div>
              <div className="text-[10px] text-cyan-300 font-mono">Modular Interlock Active</div>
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
          Recessed female dovetail slot centered on each of the 6 sides of the hexagon + 1 separate standalone interlocking bowtie key (&gt;&lt;) with clearance tolerances for seamless snap-fitting.
        </p>

        {(config.showHexConnector ?? true) && (
          <div className="space-y-2.5 pt-1 border-t border-slate-800/80">
            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Pocket Depth Into Side</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {config.hexConnectorDepth ?? 8} mm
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
                <span className="text-slate-300">Neck Width at Seam (w_neck)</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {config.hexConnectorNeck ?? 6} mm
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
                <span className="text-slate-300">Dovetail Base Width (w_base)</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {config.hexConnectorWidth ?? 14} mm
                </span>
              </div>
              <input
                type="range"
                min={8}
                max={25}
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
                  {config.hexConnectorHeight ?? 6} mm
                </span>
              </div>
              <input
                type="range"
                min={3}
                max={12}
                step={0.5}
                value={config.hexConnectorHeight ?? 6}
                onChange={(e) => onConfigChange({ hexConnectorHeight: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Key Fit Clearance Tolerance</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  ±{(config.hexConnectorTolerance ?? 0.15).toFixed(2)} mm
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.30}
                step={0.01}
                value={config.hexConnectorTolerance ?? 0.15}
                onChange={(e) => onConfigChange({ hexConnectorTolerance: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                <span>0.05 mm (Tight)</span>
                <span className="text-cyan-400 font-bold">0.15 mm (Standard)</span>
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
                <span>Export Standalone Key (|&gt;&lt;|) STL</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const HexagonReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  return (
    <div className="space-y-3.5">
      {/* Callout */}
      <div className="p-3 bg-gradient-to-br from-amber-950/40 to-slate-950/70 rounded-xl border border-amber-500/30 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Hexagon Height &amp; Angled-Cut</span>
          </span>
          <span className="text-[10px] font-mono text-amber-300 font-bold bg-amber-500/15 px-2 py-0.5 rounded border border-amber-500/30">
            {config.hexagonAngledCut ?? 10}% Slope
          </span>
        </div>
        <p className="text-[11px] text-slate-300 leading-snug">
          Parametric vertical extrusion and planar top shear gradient (0–25%, 10% default) applied across every hexagonal tile in the honeycomb cluster.
        </p>
      </div>

      {/* Nominal Panel Height */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Nominal Panel Height</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {config.hexagonHeight ?? 25} mm
          </span>
        </div>
        <input
          type="range"
          min={15}
          max={60}
          step={1}
          value={config.hexagonHeight ?? 25}
          onChange={(e) => onConfigChange({ hexagonHeight: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-4 gap-1 pt-1">
          {[20, 25, 30, 40].map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => onConfigChange({ hexagonHeight: h })}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                (config.hexagonHeight ?? 25) === h
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {h}mm{h === 25 ? '★' : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Angled-Cut Selector (0% to 25%, 10% default) */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Angled-Cut (0% – 25%)</span>
          <span className="font-mono text-amber-400 font-bold tabular-nums text-sm">
            {config.hexagonAngledCut ?? 10}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={25}
          step={1}
          value={config.hexagonAngledCut ?? 10}
          onChange={(e) => onConfigChange({ hexagonAngledCut: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-6 gap-1 pt-1">
          {[0, 5, 10, 15, 20, 25].map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => onConfigChange({ hexagonAngledCut: pct })}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                (config.hexagonAngledCut ?? 10) === pct
                  ? 'bg-amber-500/25 text-amber-300 border-amber-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {pct}%{pct === 10 ? '★' : ''}
            </button>
          ))}
        </div>
        <div className="text-[10px] text-slate-400 leading-tight pt-1 flex justify-between border-t border-slate-800/80">
          <span>Min: 0% (Level face)</span>
          <span className="text-amber-400 font-bold">10% (Default Standard)</span>
          <span>Max: 25%</span>
        </div>
      </div>

      {/* Cut Slope Direction Selector */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Base Slope Direction</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">
            {config.hexagonCutAngleDir ?? 0}°
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { dir: 0, label: '0° East' },
            { dir: 60, label: '60° NE' },
            { dir: 120, label: '120° NW' },
            { dir: 180, label: '180° West' },
            { dir: 240, label: '240° SW' },
            { dir: 300, label: '300° SE' },
          ].map((d) => (
            <button
              key={d.dir}
              type="button"
              onClick={() => onConfigChange({ hexagonCutAngleDir: d.dir })}
              className={`py-1.5 px-2 text-[11px] font-mono rounded border transition-colors cursor-pointer text-center ${
                (config.hexagonCutAngleDir ?? 0) === d.dir
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() =>
            onConfigChange({
              hexagonCutAngleDir: ((config.hexagonCutAngleDir ?? 0) + 60) % 360,
            })
          }
          className="w-full mt-1 py-1.5 px-2 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3 text-cyan-400" />
          <span>Cycle Slope Direction (+60°)</span>
        </button>
      </div>

      <AmsSplitControl
        splitMode={config.amsSplitMode ?? 'unified'}
        baseColor={config.amsBaseColor ?? '#cbd5e1'}
        reliefLabel="Base + Slope Cap"
        onChangeSplitMode={(amsSplitMode) => onConfigChange({ amsSplitMode })}
        onChangeBaseColor={(amsBaseColor) => onConfigChange({ amsBaseColor })}
      />
    </div>
  );
};

export const HexagonPresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onConfigChange,
  onApplyAnglePattern,
}) => {
  return (
    <div className="space-y-3">
      {/* Honeycomb Cluster +60° Rotation Presets */}
      <div className="space-y-2">
        <div className="text-[11px] text-slate-400 leading-snug">
          Honeycomb Cluster Rotations (+60° Steps):
        </div>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('random')}
          className="w-full px-3 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 cursor-pointer"
        >
          <Dices className="w-4 h-4 text-slate-950" />
          <span>Shuffle 60° Rotations</span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onApplyAnglePattern && onApplyAnglePattern('rotate-cw')}
            className="py-1.5 px-2 bg-slate-950 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-800 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3 text-cyan-400" />
            <span>Rotate All +60°</span>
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

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onApplyAnglePattern && onApplyAnglePattern('gallery')}
            className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white text-xs">Cluster Mix ★</div>
            <div className="text-[10px] text-slate-400">Dynamic spiral scatter</div>
          </button>

          <button
            type="button"
            onClick={() => onApplyAnglePattern && onApplyAnglePattern('checker')}
            className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white text-xs">Stepped 0° / 60°</div>
            <div className="text-[10px] text-slate-400">Alternating hex weave</div>
          </button>

          <button
            type="button"
            onClick={() => onApplyAnglePattern && onApplyAnglePattern('chevron')}
            className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white text-xs">Opposing 0° / 180°</div>
            <div className="text-[10px] text-slate-400">Mirrored slope pairing</div>
          </button>

          <button
            type="button"
            onClick={() => onApplyAnglePattern && onApplyAnglePattern('spiral')}
            className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white text-xs">Rosette Spin</div>
            <div className="text-[10px] text-slate-400">60° radial progression</div>
          </button>

          <button
            type="button"
            onClick={() => onApplyAnglePattern && onApplyAnglePattern('uniform')}
            className="col-span-2 p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors flex items-center justify-between cursor-pointer"
          >
            <div>
              <div className="font-semibold text-white text-xs">Uniform Aligned (0°)</div>
              <div className="text-[10px] text-slate-400">All hexagon tiles aligned to 0°</div>
            </div>
            <Sparkles className="w-4 h-4 text-cyan-400" />
          </button>
        </div>
      </div>

      {/* Architectural Relief & Slope Style Presets */}
      <div className="space-y-2 pt-2 border-t border-slate-800/80">
        <div className="text-[11px] text-slate-400 leading-snug">
          Tile Profile &amp; Slope Presets:
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              onConfigChange({
                hexagonStyle: 'amorfic',
                hexagonHeight: 25,
                hexagonAngledCut: 10,
                hexagonCutAngleDir: 0,
              })
            }
            className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white text-xs flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span>Amorfic 10% ★</span>
            </div>
            <div className="text-[10px] text-slate-400">Sculptural valley</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                hexagonStyle: 'flat',
                hexagonHeight: 25,
                hexagonAngledCut: 10,
                hexagonCutAngleDir: 0,
              })
            }
            className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white text-xs flex items-center gap-1">
              <Box className="w-3 h-3 text-cyan-400" />
              <span>Flat 10% Slope</span>
            </div>
            <div className="text-[10px] text-slate-400">Beveled plateau</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                hexagonStyle: 'amorfic',
                hexagonHeight: 25,
                hexagonAngledCut: 0,
                hexagonCutAngleDir: 0,
              })
            }
            className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white text-xs">Amorfic Level</div>
            <div className="text-[10px] text-slate-400">0% Symmetric valley</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                hexagonStyle: 'flat',
                hexagonHeight: 20,
                hexagonAngledCut: 0,
                hexagonCutAngleDir: 0,
              })
            }
            className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
          >
            <div className="font-semibold text-white text-xs">Flat Classic</div>
            <div className="text-[10px] text-slate-400">0% Level plateau</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onConfigChange({
                hexagonStyle: 'amorfic',
                hexagonHeight: 35,
                hexagonAngledCut: 25,
                hexagonCutAngleDir: 60,
              })
            }
            className="col-span-2 p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors flex items-center justify-between cursor-pointer"
          >
            <div>
              <div className="font-semibold text-white text-xs">Dramatic Amorfic Dynamic</div>
              <div className="text-[10px] text-slate-400">35mm height, 25% cut, 60° slope</div>
            </div>
            <Sparkles className="w-4 h-4 text-amber-400" />
          </button>
        </div>
      </div>

      <div className="p-2.5 bg-cyan-950/40 border border-cyan-800/40 rounded-lg text-[11px] text-cyan-300 flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
        <span>Click any hexagon in the 3D viewport to rotate it +60° clockwise or paint filament colors!</span>
      </div>
    </div>
  );
};
