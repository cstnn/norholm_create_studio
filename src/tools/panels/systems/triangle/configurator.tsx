/**
 * systems/triangle/configurator.tsx
 * Configurator Frontend UI sections for Equilateral Tri-Grid Tessellation.
 */

import React from 'react';
import { Dices, Plus, Sparkles } from 'lucide-react';
import { ConfiguratorSectionProps } from '../types';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';

export const TriangleDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onDimensionChange,
}) => {
  return (
    <>
      {/* Equilateral Triangle Side Length */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between">
          <span className="text-slate-300 font-medium">Triangle Side Length (L)</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">
            {config.triangleSideLength ?? 200} mm
          </span>
        </div>
        <input
          type="range"
          min={120}
          max={350}
          step={10}
          value={config.triangleSideLength ?? 200}
          onChange={(e) => {
            const side = Number(e.target.value);
            onConfigChange({
              triangleSideLength: side,
              dimensions: {
                ...config.dimensions,
                width: side,
                depth: Math.round((side * Math.sqrt(3)) / 2),
              },
            });
          }}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-4 gap-1 pt-1">
          {[150, 200, 250, 300].map((len) => (
            <button
              key={len}
              onClick={() =>
                onConfigChange({
                  triangleSideLength: len,
                  dimensions: {
                    ...config.dimensions,
                    width: len,
                    depth: Math.round((len * Math.sqrt(3)) / 2),
                  },
                })
              }
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                (config.triangleSideLength ?? 200) === len
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {len}mm{len === 200 ? '★' : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Subdivisions per Side (N) */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between">
          <span className="text-slate-300 font-medium">Subdivisions per Side (N)</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">
            N = {config.triangleSubdivisions ?? 3} ({(config.triangleSubdivisions ?? 3) ** 2} Triangles)
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1 p-1 bg-slate-900 rounded border border-slate-800">
          {[2, 3, 4, 5].map((nVal) => (
            <button
              key={nVal}
              onClick={() => onConfigChange({ triangleSubdivisions: nVal })}
              className={`py-1.5 text-xs font-mono rounded transition-colors cursor-pointer ${
                (config.triangleSubdivisions ?? 3) === nVal
                  ? 'bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              N={nVal} ({nVal ** 2})
            </button>
          ))}
        </div>
        <div className="text-[10px] text-slate-500 flex justify-between pt-0.5">
          <span>
            Side: {((config.triangleSideLength ?? 200) / (config.triangleSubdivisions ?? 3)).toFixed(1)}mm
          </span>
          <span>Full Tessellation (Up + Down)</span>
        </div>
      </div>

      {/* Divider Spacing */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between">
          <span className="text-slate-300 font-medium">Divider Rib Width</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">
            {config.dimensions.dividerWidth.toFixed(1)} mm
          </span>
        </div>
        <input
          type="range"
          min={2.0}
          max={4.0}
          step={0.5}
          value={config.dimensions.dividerWidth}
          onChange={(e) => onDimensionChange('dividerWidth', Number(e.target.value))}
          className="w-full cursor-pointer"
        />
        <div className="text-[10px] text-slate-500">
          Perimeter rim is {(config.dimensions.dividerWidth / 2).toFixed(1)}mm for seamless multi-panel tiling.
        </div>
      </div>

      {/* Corner Mounting Hardware */}
      <div className="space-y-2 pt-1">
        <label className="flex items-start gap-2.5 p-2.5 bg-slate-950/60 rounded-lg border border-slate-800/80 cursor-pointer hover:border-slate-700 transition-colors">
          <input
            type="checkbox"
            checked={config.showScrewHoles}
            onChange={(e) => onConfigChange({ showScrewHoles: e.target.checked })}
            className="mt-0.5 rounded border-slate-700 text-cyan-500 focus:ring-cyan-500"
          />
          <div>
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              <span>3× Corner Screw Holes (M3)</span>
              <span className="text-[9px] font-mono text-emerald-400 bg-emerald-500/10 px-1.5 py-0.2 rounded border border-emerald-500/20">
                Clearance Verified
              </span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Sunken stepped M3 countersunk holes at all 3 plate vertices (12mm inward). Connector arms auto-trim around mounting pockets — zero collision.
            </div>
          </div>
        </label>
      </div>
    </>
  );
};

export const TriangleModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  if (config.mode === 'standard') {
    return (
      <div className="p-2.5 bg-slate-950/60 rounded-lg border border-slate-800 text-[11px] text-slate-400">
        <span className="text-white font-medium">Standard (1-Piece) Monolithic Mode</span> is active. Switch to{' '}
        <span className="text-cyan-400 font-medium">Modular</span> in the top bar to configure separate triangular tiles and 3-way snap-in connectors.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* 3-Way Connector Toggle & Specs */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-white flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-cyan-400" />
            <span>3-Way Tri-Star Connectors</span>
          </span>
          <input
            type="checkbox"
            checked={config.showConnectorCross}
            onChange={(e) => onConfigChange({ showConnectorCross: e.target.checked })}
            className="rounded border-slate-700 text-cyan-500"
          />
        </div>

        <div className="space-y-1.5 p-2.5 bg-slate-900/60 rounded border border-slate-800/80">
          <div className="flex justify-between text-xs items-center">
            <span className="text-slate-200 font-semibold">Connector Arm Length</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {(config.triangleConnectorLength ?? 10.0).toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={6.0}
            max={14.0}
            step={0.5}
            value={config.triangleConnectorLength ?? 10.0}
            onChange={(e) => onConfigChange({ triangleConnectorLength: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
          <div className="text-[10px] text-slate-400 leading-tight">
            Arms near corner M3 screw holes automatically shorten to preserve wall clearance.
          </div>
        </div>

        {/* Connector Hole Tolerance */}
        <div className="space-y-1.5 p-2.5 bg-slate-900/60 rounded border border-slate-800/80">
          <div className="flex justify-between text-xs items-center">
            <span className="text-slate-200 font-semibold">3-Way Pocket Tolerance</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              ±{config.connectorTolerance.toFixed(2)} mm
            </span>
          </div>
          <input
            type="range"
            min={0.05}
            max={0.25}
            step={0.01}
            value={config.connectorTolerance}
            onChange={(e) => onConfigChange({ connectorTolerance: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-500 font-mono">
            <span>0.05 mm</span>
            <span className="text-cyan-400 font-bold">0.10 mm (Default)</span>
            <span>0.25 mm</span>
          </div>
        </div>
      </div>

      {/* Socket Edge Tolerance */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-1.5">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Tile Edge Tolerance</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">
            ±{config.tolerance.toFixed(2)} mm
          </span>
        </div>
        <input
          type="range"
          min={0.05}
          max={0.25}
          step={0.01}
          value={config.tolerance}
          onChange={(e) => onConfigChange({ tolerance: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-500 font-mono">
          <span>0.05</span>
          <span className="text-cyan-400 font-bold">0.10 (Default)</span>
          <span>0.25 mm</span>
        </div>
      </div>

      {/* Exploded View Lift */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-1.5">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Exploded View Lift</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">
            +{config.explodedLift} mm
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={60}
          step={1}
          value={config.explodedLift}
          onChange={(e) => onConfigChange({ explodedLift: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="text-[10px] text-slate-500">
          Lift triangular tiles to inspect 3-way connector fit and corner screw clearance.
        </div>
      </div>
    </div>
  );
};

export const TriangleReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onHeightTierChange,
}) => {
  return (
    <div className="space-y-3.5">
      {/* System Profile Callout */}
      <div className="p-3 bg-gradient-to-br from-cyan-950/40 to-slate-950/70 rounded-xl border border-cyan-500/30 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            <span>Equilateral Triangular Tiles</span>
          </span>
          <span className="text-[10px] font-mono text-cyan-300 font-bold bg-cyan-500/15 px-2 py-0.5 rounded border border-cyan-500/30">
            {(config.triangleTipRatio ?? 1.0) >= 0.98
              ? 'Full Triangles (100%)'
              : `${((config.triangleTipRatio ?? 1.0) * 100).toFixed(0)}% Cut Tip`}
          </span>
        </div>
        <p className="text-[11px] text-slate-300 leading-snug">
          Equilateral triangular base with full top or cut flat tip frustum. Interlocking up &amp; down triangles cover the entire plate surface.
        </p>
      </div>

      {/* Tip Cut Plateau Ratio Slider & Chips */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Tile Geometry Profile</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {(config.triangleTipRatio ?? 1.0) >= 0.98
              ? '100% (Full Triangle)'
              : `${((config.triangleTipRatio ?? 1.0) * 100).toFixed(0)}%`}
          </span>
        </div>
        <input
          type="range"
          min={0.05}
          max={1.0}
          step={0.05}
          value={config.triangleTipRatio ?? 1.0}
          onChange={(e) => onConfigChange({ triangleTipRatio: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-3 gap-1 pt-1">
          {[
            { ratio: 1.0, label: 'Full Triangle (100%)★' },
            { ratio: 0.4, label: 'Frustum (40%)' },
            { ratio: 0.05, label: 'Apex (5%)' },
          ].map((chip) => (
            <button
              key={chip.ratio}
              onClick={() => onConfigChange({ triangleTipRatio: chip.ratio })}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                Math.abs((config.triangleTipRatio ?? 1.0) - chip.ratio) < 0.02
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
        <div className="flex justify-between text-[10px] text-slate-500 font-mono pt-0.5">
          <span>5% (Apex)</span>
          <span className="text-cyan-400 font-semibold">100% Full (Default)</span>
          <span>100% (Prism)</span>
        </div>
      </div>

      {/* 3-Way Male Connector Specifications Callout */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-white flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5 text-cyan-400" />
            <span>3-Way Tri-Star Connector</span>
          </span>
          <span className="text-[10px] font-mono text-cyan-300 font-bold bg-cyan-500/15 px-2 py-0.5 rounded border border-cyan-500/30">
            {(config.triangleConnectorLength ?? 10.0).toFixed(1)}mm Arms
          </span>
        </div>
        <p className="text-[10px] text-slate-400 leading-relaxed">
          Extends outward from each triangle centroid along 3 axes towards the vertices. 3.8mm arm width, 3.0mm height with 0.8mm chamfer. Matching female socket in modular tiles with +{config.connectorTolerance.toFixed(2)}mm tolerance.
        </p>
        <div className="grid grid-cols-3 gap-1.5 pt-1 text-center font-mono text-[9px]">
          <div className="p-1.5 bg-slate-900 rounded border border-slate-800">
            <div className="text-slate-400">Arm Length</div>
            <div className="text-white font-bold text-[11px]">
              {(config.triangleConnectorLength ?? 10.0).toFixed(1)} mm
            </div>
          </div>
          <div className="p-1.5 bg-slate-900 rounded border border-slate-800">
            <div className="text-slate-400">Arm Width</div>
            <div className="text-white font-bold text-[11px]">3.8 mm</div>
          </div>
          <div className="p-1.5 bg-slate-900 rounded border border-slate-800">
            <div className="text-slate-400">Chamfer</div>
            <div className="text-white font-bold text-[11px]">0.8 mm (45°)</div>
          </div>
        </div>
      </div>

      {/* Active Heights Tiers Count Selector */}
      <div className="flex items-center justify-between p-1 bg-slate-950 rounded-lg border border-slate-800">
        <span className="text-[11px] text-slate-400 px-2 font-medium">Height Tiers:</span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onConfigChange({ enableTier2: false, enableTier3: false, enableTier4: false })}
            className={`px-2 py-1 text-xs rounded transition-colors ${
              config.enableTier2 === false
                ? 'bg-cyan-500/25 text-cyan-300 font-bold border border-cyan-500/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            1 Height ★
          </button>
          <button
            onClick={() => onConfigChange({ enableTier2: true, enableTier3: false, enableTier4: false })}
            className={`px-2 py-1 text-xs rounded transition-colors ${
              config.enableTier2 !== false && !config.enableTier3 && !config.enableTier4
                ? 'bg-cyan-500/25 text-cyan-300 font-bold border border-cyan-500/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            2 Heights
          </button>
          <button
            onClick={() => onConfigChange({ enableTier2: true, enableTier3: true, enableTier4: false })}
            className={`px-2 py-1 text-xs rounded transition-colors ${
              config.enableTier2 !== false && config.enableTier3 && !config.enableTier4
                ? 'bg-cyan-500/25 text-cyan-300 font-bold border border-cyan-500/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            3 Heights
          </button>
          <button
            onClick={() => onConfigChange({ enableTier2: true, enableTier3: true, enableTier4: true })}
            className={`px-2 py-1 text-xs rounded transition-colors ${
              config.enableTier2 !== false && config.enableTier3 && config.enableTier4
                ? 'bg-cyan-500/25 text-cyan-300 font-bold border border-cyan-500/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            4 Heights
          </button>
        </div>
      </div>

      {/* Height Sliders */}
      <div className="grid grid-cols-2 gap-2.5">
        <div
          className={`p-2.5 bg-slate-950/60 rounded-lg border border-slate-800 space-y-1.5 ${
            config.enableTier2 === false ? 'col-span-2' : ''
          }`}
        >
          <div className="flex justify-between items-center">
            <span className="text-slate-300 font-medium">
              {config.enableTier2 === false ? 'Tile Height (Uniform)' : 'Tier 1'}
            </span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {config.heightTiers[0]} mm
            </span>
          </div>
          <input
            type="range"
            min={5}
            max={70}
            step={1}
            value={config.heightTiers[0]}
            onChange={(e) => onHeightTierChange(0, Number(e.target.value))}
            className="w-full cursor-pointer"
          />
        </div>

        {config.enableTier2 !== false && (
          <div className="p-2.5 bg-slate-950/60 rounded-lg border border-slate-800 space-y-1.5">
            <div className="flex justify-between items-center">
              <span className="text-slate-300 font-medium">Tier 2</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">
                {config.heightTiers[1]} mm
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={70}
              step={1}
              value={config.heightTiers[1]}
              onChange={(e) => onHeightTierChange(1, Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>
        )}

        {config.enableTier2 !== false && (
          <div
            className={`p-2.5 rounded-lg border space-y-1.5 transition-all ${
              config.enableTier3
                ? 'bg-slate-950/60 border-slate-800'
                : 'bg-slate-950/25 border-slate-900 opacity-50'
            }`}
          >
            <div className="flex justify-between items-center">
              <span className="text-slate-300 font-medium">Tier 3</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">
                {config.heightTiers[2]} mm
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={70}
              step={1}
              disabled={!config.enableTier3}
              value={config.heightTiers[2]}
              onChange={(e) => onHeightTierChange(2, Number(e.target.value))}
              className="w-full cursor-pointer disabled:opacity-30"
            />
          </div>
        )}

        {config.enableTier2 !== false && (
          <div
            className={`p-2.5 rounded-lg border space-y-1.5 transition-all ${
              config.enableTier4
                ? 'bg-slate-950/60 border-slate-800'
                : 'bg-slate-950/25 border-slate-900 opacity-50'
            }`}
          >
            <div className="flex justify-between items-center">
              <span className="text-slate-300 font-medium">Tier 4</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">
                {config.heightTiers[3]} mm
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={70}
              step={1}
              disabled={!config.enableTier4}
              value={config.heightTiers[3]}
              onChange={(e) => onHeightTierChange(3, Number(e.target.value))}
              className="w-full cursor-pointer disabled:opacity-30"
            />
          </div>
        )}
      </div>

      <AmsSplitControl
        splitMode={config.amsSplitMode ?? 'unified'}
        baseColor={config.amsBaseColor ?? '#cbd5e1'}
        reliefLabel="Base Tray + Tiles"
        onChangeSplitMode={(m) => onConfigChange({ amsSplitMode: m })}
        onChangeBaseColor={(hex) => onConfigChange({ amsBaseColor: hex })}
      />
    </div>
  );
};

export const TrianglePresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onRandomizeHeights,
  onApplyHeightPreset,
}) => {
  return (
    <div className="space-y-3">
      {/* Balanced Randomizer */}
      <div className="space-y-1.5">
        <button
          onClick={onRandomizeHeights}
          className="w-full px-3 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 cursor-pointer"
        >
          <Dices className="w-4 h-4 text-slate-950" />
          <span>Balanced Randomizer (Deterministic)</span>
        </button>
        <p className="text-[10px] text-slate-400 leading-tight">
          Strict deterministic count across active height tiers with randomized triangle locations.
        </p>
      </div>

      {/* Triangle Preset Pattern Cards */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          onClick={() => onApplyHeightPreset('checker')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Up vs Down (Δ / ∇)</div>
          <div className="text-[10px] text-slate-400">Alternates by orientation</div>
        </button>

        <button
          onClick={() => onApplyHeightPreset('pyramid')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Apex Peak</div>
          <div className="text-[10px] text-slate-400">Top apex highest tier</div>
        </button>

        <button
          onClick={() => onApplyHeightPreset('stepped')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Stepped Rows</div>
          <div className="text-[10px] text-slate-400">Tiers step by row index</div>
        </button>

        <button
          onClick={() => onApplyHeightPreset('flat')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Uniform Flat</div>
          <div className="text-[10px] text-slate-400">All uniform Tier 1</div>
        </button>

        <button
          onClick={() => onApplyHeightPreset('wave')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Sine Wave</div>
          <div className="text-[10px] text-slate-400">Harmonic row oscillation</div>
        </button>

        <button
          onClick={() => onApplyHeightPreset('valley')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Inverted Apex</div>
          <div className="text-[10px] text-slate-400">Base high, apex low</div>
        </button>
      </div>

      {/* Interactive Canvas Tip */}
      <div className="p-2.5 bg-cyan-950/40 border border-cyan-800/40 rounded-lg text-[11px] text-cyan-300 flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
        <span>Click any triangle pyramid in 3D to cycle its height tier!</span>
      </div>
    </div>
  );
};
