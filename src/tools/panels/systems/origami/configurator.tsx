/**
 * systems/origami/configurator.tsx
 * Configurator Frontend UI sections for the Rotatable Origami Tessellation Tile System.
 */

import React from 'react';
import { Dices, Download, Grid, RotateCcw, Sparkles } from 'lucide-react';
import { ConfiguratorSectionProps } from '../types';
import { getOrigamiParams } from './generator';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';

export const OrigamiDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getOrigamiParams(config);

  const updateTileMetrics = (gridSize: number, tileSize: number, gap: number) => {
    const span = Math.round(gridSize * tileSize + (gridSize - 1) * gap);
    onConfigChange({
      origamiGridSize: gridSize,
      origamiTileSize: tileSize,
      origamiGap: gap,
      dimensions: {
        ...config.dimensions,
        width: span,
        depth: span,
        pitch: tileSize,
      },
    });
  };

  return (
    <>
      {/* Array Matrix Size (1x1 to 4x4) */}
      <div className="space-y-2 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium flex items-center gap-1.5">
            <Grid className="w-3.5 h-3.5 text-cyan-400" />
            <span>Grid Layout Matrix</span>
          </span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {p.gridSize}×{p.gridSize} ({p.gridSize * p.gridSize} {p.gridSize === 1 ? 'Tile' : 'Tiles'})
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => updateTileMetrics(n, p.tileSize, p.gap)}
              className={`py-1.5 text-[11px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                p.gridSize === n
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {n}×{n}{n === 3 ? '★' : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Individual Square Tile Size (mm) */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Tile Width (Single Unit)</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {p.tileSize} mm
          </span>
        </div>
        <input
          type="range"
          min={80}
          max={250}
          step={5}
          value={p.tileSize}
          onChange={(e) => updateTileMetrics(p.gridSize, Number(e.target.value), p.gap)}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-5 gap-1 pt-1">
          {[100, 120, 150, 200, 250].map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => updateTileMetrics(p.gridSize, sz, p.gap)}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                p.tileSize === sz
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {sz}{sz === 150 ? '★' : ''}
            </button>
          ))}
        </div>
        <div className="flex justify-between text-[10px] text-slate-500 font-mono pt-1 border-t border-slate-800/70">
          <span>Full Wall Span:</span>
          <span className="text-slate-200 font-semibold">
            {p.totalSpan.toFixed(1)} × {p.totalSpan.toFixed(1)} mm
          </span>
        </div>
      </div>

      {/* Seam Reveal Gap */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Sibling Seam Reveal Gap</span>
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
          onChange={(e) => updateTileMetrics(p.gridSize, p.tileSize, Number(e.target.value))}
          className="w-full cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-500 font-mono">
          <span>0.0 mm (Flush)</span>
          <span className="text-cyan-400 font-semibold">0.4 mm (Crisp Shadow)</span>
          <span>2.0 mm</span>
        </div>
      </div>
    </>
  );
};

export const OrigamiModularSection: React.FC<ConfiguratorSectionProps> = ({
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
          <strong className="text-slate-300">Standard Smooth-Edge Mode</strong> is active. Tiles have solid flat sides with zero dovetail slots or standalone keys.
        </p>
        <p className="text-[10px] text-cyan-400">
          Switch to <strong className="underline">Modular Mode</strong> in the top bar to enable 4-sided edge dovetail slots and the standalone interlocking key.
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
              <div className="font-semibold text-white">4-Sided Edge Slots &amp; 1× Key</div>
              <div className="text-[10px] text-cyan-300 font-mono">Universal Rotation Joinery</div>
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
          Centered female dovetail slot on all 4 vertical edges lets rotated sibling tiles (0°/90°/180°/270°) snap together cleanly using the standalone bowtie key.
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
                <span>Export Standalone Key (|&gt;&lt;|) STL</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const OrigamiReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getOrigamiParams(config);
  const hSlot = Math.min(Math.max(3.0, p.cHeight), p.totalHeight * 0.40);
  const minFloor = p.hasConnector ? hSlot + 1.5 : 3.0;
  const maxSafeValley = Math.max(2, p.totalHeight - minFloor);
  const effectiveValley = Math.min(p.valleyDepth, maxSafeValley);
  const edgeMidH = Math.max(minFloor + 1.5, p.totalHeight - effectiveValley * 0.14);
  const edgeCornerH = Math.max(minFloor + 0.5, p.totalHeight - effectiveValley * 0.58);
  const valleyFloorH = Math.max(minFloor, p.totalHeight - effectiveValley);

  return (
    <div className="space-y-3.5">
      <div className="p-3 bg-gradient-to-br from-cyan-950/40 to-slate-950/70 rounded-xl border border-cyan-500/30 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            <span>Symmetric-Edge Origami Relief</span>
          </span>
          <span className="text-[10px] font-mono text-cyan-300 font-bold bg-cyan-500/15 px-2 py-0.5 rounded border border-cyan-500/30">
            {p.totalHeight}mm Peak
          </span>
        </div>
        <p className="text-[11px] text-slate-300 leading-snug">
          All four perimeter edges share identical corner and midpoint elevations so rotated sibling tiles always meet cleanly along every seam.
        </p>
      </div>

      {/* Total Height Slider */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Total Tile Height</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {p.totalHeight} mm
          </span>
        </div>
        <input
          type="range"
          min={10}
          max={60}
          step={1}
          value={p.totalHeight}
          onChange={(e) => onConfigChange({ origamiHeight: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-4 gap-1 pt-1">
          {[10, 20, 28, 50].map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => onConfigChange({ origamiHeight: h })}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                p.totalHeight === h
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {h}mm{h === 28 ? '★' : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Interior Valley Depth Slider */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Cleft Valley Depth</span>
          <span className="font-mono text-amber-400 font-bold tabular-nums text-sm">
            {p.valleyDepth} mm
          </span>
        </div>
        <input
          type="range"
          min={2}
          max={50}
          step={1}
          value={p.valleyDepth}
          onChange={(e) => onConfigChange({ origamiValleyDepth: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-4 gap-1 pt-1">
          {[6, 14, 28, 50].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => onConfigChange({ origamiValleyDepth: v })}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                p.valleyDepth === v
                  ? 'bg-amber-500/25 text-amber-300 border-amber-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {v}mm{v === 14 ? '★' : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Perimeter Continuity & Print Floor Readout */}
      <div className="p-2.5 bg-slate-900/80 rounded border border-cyan-500/30 text-[10px] font-mono text-slate-300 space-y-1">
        <div className="flex justify-between">
          <span>Corner Rim Height (4×):</span>
          <span className="text-white font-bold">{edgeCornerH.toFixed(1)} mm</span>
        </div>
        <div className="flex justify-between">
          <span>Edge Midpoint Crest (4×):</span>
          <span className="text-cyan-300 font-bold">{edgeMidH.toFixed(1)} mm</span>
        </div>
        <div className="flex justify-between">
          <span>Deepest Cleft Floor:</span>
          <span className="text-emerald-400 font-bold">{valleyFloorH.toFixed(1)} mm solid</span>
        </div>
      </div>

      <AmsSplitControl
        splitMode={config.amsSplitMode ?? 'unified'}
        baseColor={config.amsBaseColor ?? '#cbd5e1'}
        reliefLabel="Base + Folded Canopy"
        onChangeSplitMode={(amsSplitMode) => onConfigChange({ amsSplitMode })}
        onChangeBaseColor={(amsBaseColor) => onConfigChange({ amsBaseColor })}
      />
    </div>
  );
};

export const OrigamiPresetsSection: React.FC<ConfiguratorSectionProps> = ({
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
        <span>Shuffle Tile Rotations</span>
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
          <div className="font-semibold text-white">Gallery Scatter ★</div>
          <div className="text-[10px] text-slate-400">Photo-inspired rhythm</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('spiral')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Radial Pinwheel</div>
          <div className="text-[10px] text-slate-400">0-90-180-270 vortex</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('chevron')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Flowing Chevron</div>
          <div className="text-[10px] text-slate-400">Alternating 0° / 90°</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('checker')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Checker Mirror</div>
          <div className="text-[10px] text-slate-400">Alternating 0° / 180°</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('uniform')}
          className="col-span-2 p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors flex items-center justify-between cursor-pointer"
        >
          <div>
            <div className="font-semibold text-white">Uniform Repeat</div>
            <div className="text-[10px] text-slate-400">All tiles aligned to 0°</div>
          </div>
          <Sparkles className="w-4 h-4 text-cyan-400" />
        </button>
      </div>

      <div className="p-2.5 bg-cyan-950/40 border border-cyan-800/40 rounded-lg text-[11px] text-cyan-300 flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
        <span>Click any tile in the 3D viewport to rotate it +90° clockwise!</span>
      </div>
    </div>
  );
};
