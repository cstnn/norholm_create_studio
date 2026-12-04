/**
 * systems/hexslat/configurator.tsx
 * Configurator Frontend UI sections for the 2-Half Mirrored Hexagonal Slatted Tile System.
 */

import React from 'react';
import { Dices, Download, Hexagon, RotateCcw, Sparkles } from 'lucide-react';
import { ConfiguratorSectionProps } from '../types';
import { getHexSlatParams } from './generator';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';

const LAYOUT_OPTIONS = [
  { value: 1, label: '1 Tile', sub: 'Single' },
  { value: 3, label: '3 Triad', sub: 'Cluster' },
  { value: 7, label: '7 Rosette★', sub: 'Default' },
  { value: 10, label: '10 Wall', sub: 'Staggered' },
];

export const HexSlatDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getHexSlatParams(config);

  const updateHexMetrics = (layout: number, diameter: number, gap: number) => {
    onConfigChange({
      hexSlatLayout: layout,
      hexSlatDiameter: diameter,
      hexSlatGap: gap,
      dimensions: {
        ...config.dimensions,
        width: diameter,
        depth: Math.round((diameter * Math.sqrt(3)) / 2),
        pitch: diameter,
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

      {/* Hexagon Diameter (Single Tile) */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Hexagon Diameter (Point-to-Point)</span>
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
          {[120, 150, 180, 220, 280].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => updateHexMetrics(p.layout, d, p.gap)}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                p.diameter === d
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {d}{d === 180 ? '★' : ''}
            </button>
          ))}
        </div>
        <div className="flex justify-between text-[10px] text-slate-500 font-mono pt-1 border-t border-slate-800/70">
          <span>Side: {(p.diameter / 2).toFixed(1)}mm</span>
          <span>Flat-to-Flat: {(p.H * 2).toFixed(1)}mm</span>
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
    </>
  );
};

export const HexSlatModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const splitLift = config.explodedLift ?? 0;

  return (
    <div className="space-y-3">
      {/* Middle 2-Half Joinery Card (Always Active in Standard & Modular Modes) */}
      <div className="p-3 bg-gradient-to-br from-emerald-950/30 to-slate-950/70 rounded-lg border border-emerald-500/30 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-mono text-emerald-400 font-bold text-sm tracking-wider">|&gt;&lt;|</span>
            <div>
              <div className="font-semibold text-white">Middle 2-Half Split Connector</div>
              <div className="text-[10px] text-emerald-300 font-mono">Always Active · TopHalf + BottomHalf</div>
            </div>
          </div>
        </div>
        <p className="text-[11px] text-slate-300 leading-snug">
          Every hexagon is generated as <strong>2 separate mirrored halves</strong> joined at the center horizontal seam via recessed dual-ducktail slots and a central bowtie key.
        </p>

        {/* Inspect 2-Half Split & Middle Key Slider */}
        <div className="space-y-1 pt-1 border-t border-slate-800/80">
          <div className="flex justify-between text-xs items-center">
            <span className="text-slate-300">Inspect 2-Half Split Gap</span>
            <span className="font-mono text-emerald-400 font-bold tabular-nums">
              {splitLift.toFixed(0)} mm
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={35}
            step={1}
            value={splitLift}
            onChange={(e) => onConfigChange({ explodedLift: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-500 font-mono">
            <span>0 mm (Joined)</span>
            <span className="text-emerald-400">Slide to view middle key</span>
            <span>35 mm</span>
          </div>
        </div>
      </div>

      {/* Outer Perimeter Joinery (Modular Mode) vs Smooth Outer Sides (Standard Mode) */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-3">
        {config.mode === 'standard' ? (
          <div className="space-y-1.5 text-[11px] text-slate-400">
            <div className="flex items-center justify-between text-white font-semibold">
              <span>Outer Perimeter Slots (6 Sides)</span>
              <span className="text-[10px] font-mono text-amber-400">Smooth in Standard</span>
            </div>
            <p className="leading-snug">
              Outer hexagon perimeter edges are flat and smooth in <strong>Standard Mode</strong> (only the 2-half middle connector is active). Switch to <strong className="text-cyan-400 underline">Modular Mode</strong> above to add 6 perimeter dovetail slots for sibling hexagon lock-in.
            </p>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-mono text-cyan-400 font-bold text-sm tracking-wider">|&gt;&lt;|</span>
              <div>
                <div className="font-semibold text-white">6× Outer Perimeter Slots</div>
                <div className="text-[10px] text-cyan-300 font-mono">60° Sibling Interlock Active</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={config.showHexConnector ?? true}
              onChange={(e) => onConfigChange({ showHexConnector: e.target.checked })}
              className="rounded border-slate-700 text-cyan-500"
            />
          </div>
        )}

        {/* Shared Connector Geometry & Tolerance Sliders (Middle Key + Modular Outer Slots) */}
        <div className="space-y-2.5 pt-1 border-t border-slate-800/80">
          <div className="space-y-1">
            <div className="flex justify-between text-xs items-center">
              <span className="text-slate-300">Pocket Depth Into Edge</span>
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
              <span className="text-slate-300">Neck Width at Seam</span>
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
              <span className="text-slate-300">Dovetail Base Width</span>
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
              <span>Export Connector Key (|&gt;&lt;|) STL</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const HexSlatReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getHexSlatParams(config);

  return (
    <div className="space-y-3.5">
      <div className="p-3 bg-gradient-to-br from-amber-950/40 to-slate-950/70 rounded-xl border border-amber-500/30 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>2-Half Mirrored Slat Pattern</span>
          </span>
          <span className="text-[10px] font-mono text-amber-300 font-bold bg-amber-500/15 px-2 py-0.5 rounded border border-amber-500/30">
            {p.slatCount} Slats / Half
          </span>
        </div>
        <p className="text-[11px] text-slate-300 leading-snug">
          Symmetrical mirrored halves pairing a horizontal-slat wing and a perpendicular end-triangle wing along sharp 60° mitre seams.
        </p>
      </div>

      {/* Slat Count Per Half (3 to 12) */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Slat Count Per Half</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {p.slatCount} slats (~{p.horizPitch.toFixed(1)}mm pitch)
          </span>
        </div>
        <input
          type="range"
          min={3}
          max={12}
          step={1}
          value={p.slatCount}
          onChange={(e) => onConfigChange({ hexSlatCount: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-4 gap-1 pt-1">
          {[4, 6, 8, 10].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onConfigChange({ hexSlatCount: c })}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                p.slatCount === c
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {c}{c === 6 ? '★' : ''} Slats
            </button>
          ))}
        </div>
      </div>

      {/* Rib Depth (2 to 18mm) */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Slat Rib Depth</span>
          <span className="font-mono text-amber-400 font-bold tabular-nums text-sm">
            {p.ribDepth} mm
          </span>
        </div>
        <input
          type="range"
          min={2}
          max={18}
          step={0.5}
          value={p.ribDepth}
          onChange={(e) => onConfigChange({ hexSlatDepth: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-4 gap-1 pt-1">
          {[4, 6, 10, 14].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onConfigChange({ hexSlatDepth: d })}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                p.ribDepth === d
                  ? 'bg-amber-500/25 text-amber-300 border-amber-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {d}mm{d === 6 ? '★' : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Solid Base Thickness (5 to 25mm) */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Solid Base Thickness</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {p.baseThickness.toFixed(1)} mm
          </span>
        </div>
        <input
          type="range"
          min={5}
          max={25}
          step={0.5}
          value={config.hexSlatBaseThickness ?? 9}
          onChange={(e) => onConfigChange({ hexSlatBaseThickness: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
      </div>

      {/* Acoustic Height Envelope Readout */}
      <div className="p-2.5 bg-slate-900/80 rounded border border-cyan-500/30 text-[10px] font-mono text-slate-300 space-y-1">
        <div className="flex justify-between">
          <span>Valley Groove Floor:</span>
          <span className="text-emerald-400 font-bold">{p.baseThickness.toFixed(1)} mm</span>
        </div>
        <div className="flex justify-between">
          <span>Slat Peak Crest Height:</span>
          <span className="text-cyan-400 font-bold">{p.totalHeight.toFixed(1)} mm</span>
        </div>
      </div>

      <AmsSplitControl
        splitMode={config.amsSplitMode ?? 'unified'}
        baseColor={config.amsBaseColor ?? '#cbd5e1'}
        reliefLabel="Base + Slat Relief"
        onChangeSplitMode={(amsSplitMode) => onConfigChange({ amsSplitMode })}
        onChangeBaseColor={(amsBaseColor) => onConfigChange({ amsBaseColor })}
      />
    </div>
  );
};

export const HexSlatPresetsSection: React.FC<ConfiguratorSectionProps> = ({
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

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('gallery')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Photo Cluster ★</div>
          <div className="text-[10px] text-slate-400">Reference wall mix</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('checker')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Stepped 0° / 60°</div>
          <div className="text-[10px] text-slate-400">Alternating hex weave</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('chevron')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Opposing 0° / 180°</div>
          <div className="text-[10px] text-slate-400">Mirrored wing pairing</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('spiral')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Rosette Spin</div>
          <div className="text-[10px] text-slate-400">60° radial progression</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('uniform')}
          className="col-span-2 p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors flex items-center justify-between cursor-pointer"
        >
          <div>
            <div className="font-semibold text-white">Uniform Aligned (0°)</div>
            <div className="text-[10px] text-slate-400">All mirrored wings pointing East</div>
          </div>
          <Sparkles className="w-4 h-4 text-cyan-400" />
        </button>
      </div>

      <div className="p-2.5 bg-cyan-950/40 border border-cyan-800/40 rounded-lg text-[11px] text-cyan-300 flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
        <span>Click any hexagon in the 3D viewport to rotate it +60° clockwise!</span>
      </div>
    </div>
  );
};
