/**
 * systems/microhex/configurator.tsx
 */

import React from 'react';
import { Dices, Hexagon, Sparkles } from 'lucide-react';
import { MicroHexTopStyle } from '../../types/grid';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';
import {
  BowtieModularControl,
  SquareGridMatrixControl,
} from '../../components/shared/TileGridMatrixControls';
import { ConfiguratorSectionProps } from '../types';
import { getMicroHexParams } from './generator';

export const MicroHexDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getMicroHexParams(config);
  return (
    <SquareGridMatrixControl
      cols={p.cols}
      rows={p.rows}
      tileSize={p.tileSize}
      gap={p.gap}
      baseThickness={p.baseThickness}
      onUpdateGrid={(cols, rows, tileSize, gap) =>
        onConfigChange({
          microhexCols: cols,
          microhexRows: rows,
          microhexTileSize: tileSize,
          microhexGap: gap,
          dimensions: { ...config.dimensions, width: tileSize, depth: tileSize, pitch: tileSize },
        })
      }
      onUpdateBaseThickness={(val) => onConfigChange({ microhexBaseThickness: val })}
    />
  );
};

export const MicroHexModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getMicroHexParams(config);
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

export const MicroHexReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getMicroHexParams(config);
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-slate-300 flex items-center gap-1.5">
          <Hexagon className="w-3.5 h-3.5 text-cyan-400" />
          <span>Column Crown Style</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'flat', label: 'Flat Step' },
              { id: 'angled', label: 'Angled Cut' },
              { id: 'cup', label: 'Dished Cup' },
            ] as Array<{ id: MicroHexTopStyle; label: string }>
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => onConfigChange({ microhexTopStyle: st.id })}
              className={`py-1.5 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                p.topStyle === st.id
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50 font-semibold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Hex Column Radius</span>
          <span className="font-mono text-cyan-400 font-bold">{p.radius.toFixed(1)} mm</span>
        </div>
        <input
          type="range"
          min={6.5}
          max={20.0}
          step={0.5}
          value={p.radius}
          onChange={(e) => onConfigChange({ microhexRadius: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Max Column Height</span>
          <span className="font-mono text-cyan-400 font-bold">{p.maxHeight.toFixed(1)} mm</span>
        </div>
        <input
          type="range"
          min={4.0}
          max={24.0}
          step={0.5}
          value={p.maxHeight}
          onChange={(e) => onConfigChange({ microhexMaxHeight: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Height Variance</span>
          <span className="font-mono text-cyan-400 font-bold">{Math.round(p.variance * 100)}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={1.0}
          step={0.05}
          value={p.variance}
          onChange={(e) => onConfigChange({ microhexVariance: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      {p.topStyle === 'angled' && (
        <div className="space-y-1.5">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-300 font-medium">Crystal Slope Angle</span>
            <span className="font-mono text-cyan-400 font-bold">{p.slopeAngle}°</span>
          </div>
          <input
            type="range"
            min={0}
            max={40}
            step={2}
            value={p.slopeAngle}
            onChange={(e) => onConfigChange({ microhexSlopeAngle: Number(e.target.value) })}
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Perimeter Margin</span>
          <span className="font-mono text-cyan-400 font-bold">{p.margin.toFixed(1)} mm</span>
        </div>
        <input
          type="range"
          min={0}
          max={12.0}
          step={0.5}
          value={p.margin}
          onChange={(e) => onConfigChange({ microhexMargin: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <button
        type="button"
        onClick={() => onConfigChange({ microhexSeed: Math.floor(Math.random() * 9000) + 100 })}
        className="w-full py-1.5 px-3 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg text-xs font-medium text-slate-200 flex items-center justify-center gap-2 cursor-pointer"
      >
        <Dices className="w-3.5 h-3.5 text-amber-400" />
        <span>Randomize Cluster Seed (#{p.seed})</span>
      </button>

      <AmsSplitControl
        splitMode={p.splitMode}
        baseColor={p.baseColor}
        reliefLabel="Base + Hex Split"
        onChangeSplitMode={(m) => onConfigChange({ microhexSplitMode: m })}
        onChangeBaseColor={(hex) => onConfigChange({ microhexBaseColor: hex })}
      />
    </div>
  );
};

export const MicroHexPresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onConfigChange,
}) => (
  <div className="space-y-2">
    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
      <span>Basalt Presets</span>
    </div>
    <div className="grid grid-cols-2 gap-1.5">
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            microhexRadius: 11.5,
            microhexMaxHeight: 14.0,
            microhexVariance: 0.72,
            microhexTopStyle: 'angled',
            microhexSlopeAngle: 24,
            microhexSplitMode: 'elevation',
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Giant's Causeway</div>
        <div className="text-[10px] text-slate-400">Angled Cut · AMS</div>
      </button>
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            microhexRadius: 9.0,
            microhexMaxHeight: 18.0,
            microhexVariance: 0.85,
            microhexTopStyle: 'flat',
            microhexSplitMode: 'unified',
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Dense Stepped Pin</div>
        <div className="text-[10px] text-slate-400">R9 · Flat Step</div>
      </button>
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            microhexRadius: 13.5,
            microhexMaxHeight: 10.0,
            microhexVariance: 0.45,
            microhexTopStyle: 'cup',
            microhexSplitMode: 'elevation',
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Hollowed Basalt Cups</div>
        <div className="text-[10px] text-slate-400">R13.5 · Cratered</div>
      </button>
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            microhexRadius: 12.0,
            microhexMaxHeight: 12.0,
            microhexVariance: 0.0,
            microhexTopStyle: 'angled',
            microhexSlopeAngle: 32,
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Uniform Crystal Field</div>
        <div className="text-[10px] text-slate-400">Equal Height · 32°</div>
      </button>
    </div>
  </div>
);
