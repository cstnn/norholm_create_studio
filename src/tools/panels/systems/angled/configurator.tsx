/**
 * systems/angled/configurator.tsx
 * Configurator Frontend UI sections for Square Plate & Angled-Cut Tiles.
 */

import React from 'react';
import { Dices, RotateCcw, Sparkles } from 'lucide-react';
import { ConfiguratorSectionProps } from '../types';
import {
  SquarePlateDimensionsControls,
  SquarePlusConnectorControls,
} from '../../components/shared/SquareGridControls';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';

export const AngledDimensionsSection: React.FC<ConfiguratorSectionProps> = (props) => (
  <SquarePlateDimensionsControls {...props} />
);

export const AngledModularSection: React.FC<ConfiguratorSectionProps> = (props) => (
  <SquarePlusConnectorControls {...props} />
);

export const AngledReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  metrics,
  onConfigChange,
}) => {
  return (
    <div className="space-y-3.5">
      <div className="p-3 bg-gradient-to-br from-cyan-950/40 to-slate-950/70 rounded-xl border border-cyan-500/30 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            <span>Angled-Cut Tile Configuration</span>
          </span>
          <span className="text-[10px] font-mono text-cyan-300 font-bold bg-cyan-500/15 px-2 py-0.5 rounded border border-cyan-500/30">
            {config.cutAngle ?? 25}° Slope
          </span>
        </div>
        <p className="text-[11px] text-slate-300 leading-snug">
          Uniform footprint cubes cut horizontally across top face at a customizable slope angle, with 4-way rotation and solid female interlock ceiling.
        </p>
      </div>

      {/* Top Cut Angle Slider & Quick Preset Chips */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Top Cut Angle (0° to 55°)</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {config.cutAngle ?? 25}°
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={55}
          step={1}
          value={config.cutAngle ?? 25}
          onChange={(e) => onConfigChange({ cutAngle: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-6 gap-1 pt-1">
          {[0, 15, 25, 35, 45, 55].map((ang) => (
            <button
              key={ang}
              onClick={() => onConfigChange({ cutAngle: ang })}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                (config.cutAngle ?? 25) === ang
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {ang}°{ang === 25 ? '★' : ''}
            </button>
          ))}
        </div>
        <div className="flex justify-between text-[10px] text-slate-500 font-mono pt-0.5">
          <span>0° (Flat)</span>
          <span className="text-cyan-400 font-semibold">25° (Default)</span>
          <span>55° (Max)</span>
        </div>
      </div>

      {/* Base Cube Height Slider & Quick Chips */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Nominal Cube Height</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">
            {config.cubeBaseHeight ?? 18} mm
          </span>
        </div>
        <input
          type="range"
          min={10}
          max={40}
          step={1}
          value={config.cubeBaseHeight ?? 18}
          onChange={(e) => onConfigChange({ cubeBaseHeight: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-5 gap-1 pt-1">
          {[12, 15, 18, 24, 30].map((h) => (
            <button
              key={h}
              onClick={() => onConfigChange({ cubeBaseHeight: h })}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                (config.cubeBaseHeight ?? 18) === h
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {h}mm{h === 18 ? '★' : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Geometric Slope Telemetry */}
      <div className="p-2.5 bg-slate-900/80 rounded border border-cyan-500/30 text-[10px] font-mono text-slate-300 space-y-1">
        <div className="flex justify-between">
          <span>Block Footprint:</span>
          <span className="text-white font-bold">{metrics.blockWidth.toFixed(1)} mm</span>
        </div>
        <div className="flex justify-between">
          <span>Slope Drop:</span>
          <span className="text-cyan-300 font-bold">
            {(metrics.blockWidth * Math.tan(((config.cutAngle ?? 25) * Math.PI) / 180)).toFixed(1)} mm
          </span>
        </div>
        <div className="flex justify-between">
          <span>Lowest Face Edge:</span>
          <span className="text-slate-300">
            {Math.max(
              5.5,
              (config.cubeBaseHeight ?? 18) +
                3 -
                (metrics.blockWidth * Math.tan(((config.cutAngle ?? 25) * Math.PI) / 180)) / 2
            ).toFixed(1)}{' '}
            mm
          </span>
        </div>
        <div className="flex justify-between">
          <span>Highest Face Edge:</span>
          <span className="text-cyan-400 font-bold">
            {(
              Math.max(
                5.5,
                (config.cubeBaseHeight ?? 18) +
                  3 -
                  (metrics.blockWidth * Math.tan(((config.cutAngle ?? 25) * Math.PI) / 180)) / 2
              ) +
              metrics.blockWidth * Math.tan(((config.cutAngle ?? 25) * Math.PI) / 180)
            ).toFixed(1)}{' '}
            mm
          </span>
        </div>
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

export const AngledPresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onApplyAnglePattern,
}) => {
  return (
    <div className="space-y-2.5">
      <button
        onClick={() => onApplyAnglePattern && onApplyAnglePattern('random')}
        className="w-full px-3 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 cursor-pointer"
      >
        <Dices className="w-4 h-4 text-slate-950" />
        <span>Randomize Slope Directions</span>
      </button>

      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('rotate-cw')}
          className="py-1.5 px-2 bg-slate-950 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-800 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          title="Rotate all tiles +90° clockwise"
        >
          <RotateCcw className="w-3 h-3 text-cyan-400" />
          <span>Rotate All +90°</span>
        </button>

        <button
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('invert')}
          className="py-1.5 px-2 bg-slate-950 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-800 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          title="Invert all slope directions (180° flip)"
        >
          <Sparkles className="w-3 h-3 text-amber-400" />
          <span>Invert Slopes (180°)</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('checker')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Diamond Facets</div>
          <div className="text-[10px] text-slate-400">Alternating slopes</div>
        </button>

        <button
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('chevron')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Chevron Waves</div>
          <div className="text-[10px] text-slate-400">Horizontal wave ridges</div>
        </button>

        <button
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('spiral')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Radial Spiral</div>
          <div className="text-[10px] text-slate-400">Pinwheel vortex (0-90-180-270)</div>
        </button>

        <button
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('pyramid')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Pyramid Peaks</div>
          <div className="text-[10px] text-slate-400">2x2 converging peaks</div>
        </button>

        <button
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('uniform')}
          className="col-span-2 p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors flex items-center justify-between cursor-pointer"
        >
          <div>
            <div className="font-semibold text-white">Uniform Louver</div>
            <div className="text-[10px] text-slate-400">All tiles slope in the same direction</div>
          </div>
          <Sparkles className="w-4 h-4 text-cyan-400" />
        </button>
      </div>

      <div className="p-2.5 bg-cyan-950/40 border border-cyan-800/40 rounded-lg text-[11px] text-cyan-300 flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
        <span>Click any cube in the 3D viewport to cycle its slope angle by 90°!</span>
      </div>
    </div>
  );
};
