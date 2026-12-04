/**
 * systems/elevation/configurator.tsx
 * Configurator Frontend UI sections for Square Plate & Multi-Height Cubes.
 */

import React from 'react';
import { Dices, Sparkles } from 'lucide-react';
import { ConfiguratorSectionProps } from '../types';
import {
  SquarePlateDimensionsControls,
  SquarePlusConnectorControls,
} from '../../components/shared/SquareGridControls';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';

export const ElevationDimensionsSection: React.FC<ConfiguratorSectionProps> = (props) => (
  <SquarePlateDimensionsControls {...props} />
);

export const ElevationModularSection: React.FC<ConfiguratorSectionProps> = (props) => (
  <SquarePlusConnectorControls {...props} />
);

export const ElevationReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onHeightTierChange,
}) => {
  return (
    <>
      {/* Active Heights Tiers Count Selector */}
      <div className="flex items-center justify-between p-1 bg-slate-950 rounded-lg border border-slate-800">
        <span className="text-[11px] text-slate-400 px-2 font-medium">Heights:</span>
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
              {config.enableTier2 === false ? 'Cube Height (Uniform)' : 'Tier 1'}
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
    </>
  );
};

export const ElevationPresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onRandomizeHeights,
  onApplyHeightPreset,
}) => {
  return (
    <>
      <div className="space-y-1.5">
        <button
          onClick={onRandomizeHeights}
          className="w-full px-3 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 cursor-pointer"
        >
          <Dices className="w-4 h-4 text-slate-950" />
          <span>Balanced Randomizer (Deterministic)</span>
        </button>
        <p className="text-[10px] text-slate-400 leading-tight">
          Strict deterministic count per height tier with randomized physical locations.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          onClick={() => onApplyHeightPreset('flat')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Flat</div>
          <div className="text-[10px] text-slate-400">All uniform Tier 1</div>
        </button>

        <button
          onClick={() => onApplyHeightPreset('stepped')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Stepped</div>
          <div className="text-[10px] text-slate-400">Diagonal stair levels</div>
        </button>

        <button
          onClick={() => onApplyHeightPreset('pyramid')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Pyramid</div>
          <div className="text-[10px] text-slate-400">Centered apex peak</div>
        </button>

        <button
          onClick={() => onApplyHeightPreset('checker')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Checker</div>
          <div className="text-[10px] text-slate-400">Alternating high/low</div>
        </button>

        <button
          onClick={() => onApplyHeightPreset('wave')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Ripple Wave</div>
          <div className="text-[10px] text-slate-400">Concentric sine waves</div>
        </button>

        <button
          onClick={() => onApplyHeightPreset('valley')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Valley Arena</div>
          <div className="text-[10px] text-slate-400">High rim, low center</div>
        </button>

        <button
          onClick={() => onApplyHeightPreset('ridge')}
          className="col-span-2 p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors flex items-center justify-between cursor-pointer"
        >
          <div>
            <div className="font-semibold text-white">Diagonal Ridge</div>
            <div className="text-[10px] text-slate-400">Central ridge sloping to corners</div>
          </div>
          <Sparkles className="w-4 h-4 text-cyan-400" />
        </button>
      </div>
    </>
  );
};
