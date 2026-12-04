/**
 * systems/louver/configurator.tsx
 */

import React from 'react';
import { ShieldCheck, Sparkles, Wind } from 'lucide-react';
import { LouverEnvelope } from '../../types/grid';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';
import {
  BowtieModularControl,
  SquareGridMatrixControl,
} from '../../components/shared/TileGridMatrixControls';
import { ConfiguratorSectionProps } from '../types';
import { getLouverParams } from './generator';

export const LouverDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getLouverParams(config);
  return (
    <SquareGridMatrixControl
      cols={p.cols}
      rows={p.rows}
      tileSize={p.tileSize}
      gap={p.gap}
      baseThickness={p.baseThickness}
      onUpdateGrid={(cols, rows, tileSize, gap) =>
        onConfigChange({
          louverCols: cols,
          louverRows: rows,
          louverTileSize: tileSize,
          louverGap: gap,
          dimensions: { ...config.dimensions, width: tileSize, depth: tileSize, pitch: tileSize },
        })
      }
      onUpdateBaseThickness={(val) => onConfigChange({ louverBaseThickness: val })}
    />
  );
};

export const LouverModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getLouverParams(config);
  return (
    <BowtieModularControl
      config={config}
      cDepth={p.cDepth}
      cNeck={p.cNeck}
      cWidth={p.cWidth}
      cHeight={p.cHeight}
      cTol={p.cTol}
      supportsSplitExplode={p.splitMode === 'elevation'}
      onConfigChange={onConfigChange}
      onExportDucktailKey={onExportDucktailKey}
    />
  );
};

export const LouverReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getLouverParams(config);
  return (
    <div className="space-y-3">
      <div className="p-2 bg-emerald-950/30 border border-emerald-500/30 rounded-lg flex items-center gap-2 text-[10px] text-emerald-300">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>FDM Support-Free Lock: Twist &amp; overhang clamped ≤ 45° from vertical.</span>
      </div>

      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-slate-300 flex items-center gap-1.5">
          <Wind className="w-3.5 h-3.5 text-cyan-400" />
          <span>Height &amp; Twist Envelope</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'wave', label: 'Ripple Wave' },
              { id: 'dome', label: 'Center Dome' },
              { id: 'linear', label: 'Linear Flow' },
            ] as Array<{ id: LouverEnvelope; label: string }>
          ).map((env) => (
            <button
              key={env.id}
              type="button"
              onClick={() => onConfigChange({ louverEnvelope: env.id })}
              className={`py-1.5 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                p.envelope === env.id
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50 font-semibold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {env.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Louver Blade Count</span>
          <span className="font-mono text-cyan-400 font-bold">{p.bladeCount} Fins</span>
        </div>
        <input
          type="range"
          min={5}
          max={14}
          step={1}
          value={p.bladeCount}
          onChange={(e) => onConfigChange({ louverBladeCount: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Max Blade Height</span>
          <span className="font-mono text-cyan-400 font-bold">{p.maxHeight.toFixed(1)} mm</span>
        </div>
        <input
          type="range"
          min={6.0}
          max={24.0}
          step={0.5}
          value={p.maxHeight}
          onChange={(e) => onConfigChange({ louverMaxHeight: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Twist Span (Clamped ≤45°)</span>
          <span className="font-mono text-cyan-400 font-bold">±{p.twistDeg}°</span>
        </div>
        <input
          type="range"
          min={0}
          max={45}
          step={1}
          value={p.twistDeg}
          onChange={(e) => onConfigChange({ louverTwistDeg: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Base Bias Tilt (Clamped ≤45°)</span>
          <span className="font-mono text-cyan-400 font-bold">{p.tiltDeg}°</span>
        </div>
        <input
          type="range"
          min={0}
          max={45}
          step={1}
          value={p.tiltDeg}
          onChange={(e) => onConfigChange({ louverTiltDeg: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Fin Root Thickness</span>
          <span className="font-mono text-cyan-400 font-bold">{p.finThickness.toFixed(1)} mm</span>
        </div>
        <input
          type="range"
          min={2.2}
          max={6.0}
          step={0.2}
          value={p.finThickness}
          onChange={(e) => onConfigChange({ louverFinThickness: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <AmsSplitControl
        splitMode={p.splitMode}
        baseColor={p.baseColor}
        reliefLabel="Base + Blades Split"
        onChangeSplitMode={(m) => onConfigChange({ louverSplitMode: m })}
        onChangeBaseColor={(hex) => onConfigChange({ louverBaseColor: hex })}
      />
    </div>
  );
};

export const LouverPresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onConfigChange,
  onUpdateAllCells,
}) => (
  <div className="space-y-2">
    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
      <span>Kinetic Fin Presets</span>
    </div>
    <div className="grid grid-cols-2 gap-1.5">
      <button
        type="button"
        onClick={() => {
          onConfigChange({
            louverBladeCount: 8,
            louverMaxHeight: 15.0,
            louverTwistDeg: 34,
            louverTiltDeg: 18,
            louverEnvelope: 'wave',
          });
          onUpdateAllCells?.({ angleDirection: 0 });
        }}
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Moiré Ripple Wave</div>
        <div className="text-[10px] text-slate-400">8 Fins · 34° Twist</div>
      </button>
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            louverBladeCount: 11,
            louverMaxHeight: 18.0,
            louverTwistDeg: 40,
            louverTiltDeg: 0,
            louverEnvelope: 'dome',
            louverSplitMode: 'elevation',
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Acoustic Dome Swell</div>
        <div className="text-[10px] text-slate-400">11 Fins · 2-Tone AMS</div>
      </button>
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            louverBladeCount: 6,
            louverMaxHeight: 12.0,
            louverTwistDeg: 0,
            louverTiltDeg: 38,
            louverEnvelope: 'linear',
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Canted Architectural</div>
        <div className="text-[10px] text-slate-400">38° Uniform Lean</div>
      </button>
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            louverBladeCount: 9,
            louverMaxHeight: 14.0,
            louverTwistDeg: 45,
            louverTiltDeg: 10,
            louverEnvelope: 'wave',
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Max 45° Helix Fin</div>
        <div className="text-[10px] text-slate-400">Full Clamped Twist</div>
      </button>
    </div>
  </div>
);
