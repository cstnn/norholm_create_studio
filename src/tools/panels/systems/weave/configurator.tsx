/**
 * systems/weave/configurator.tsx
 * Configurator UI sections for Interlocking Over-Under Basketweave.
 */

import React from 'react';
import { Compass, ShieldCheck, Sparkles } from 'lucide-react';
import {
  WeaveContinuityMode,
  WeaveProfile,
  WeaveSiblingPattern,
} from '../../types/grid';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';
import {
  BowtieModularControl,
  SquareGridMatrixControl,
} from '../../components/shared/TileGridMatrixControls';
import { ConfiguratorSectionProps } from '../types';
import { getWeaveParams } from './generator';

export const WeaveDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getWeaveParams(config);
  return (
    <SquareGridMatrixControl
      cols={p.cols}
      rows={p.rows}
      tileSize={p.tileSize}
      gap={p.gap}
      baseThickness={p.baseThickness}
      onUpdateGrid={(cols, rows, tileSize, gap) =>
        onConfigChange({
          weaveCols: cols,
          weaveRows: rows,
          weaveTileSize: tileSize,
          weaveGap: gap,
          dimensions: { ...config.dimensions, width: tileSize, depth: tileSize, pitch: tileSize },
        })
      }
      onUpdateBaseThickness={(val) => onConfigChange({ weaveBaseThickness: val })}
    />
  );
};

export const WeaveModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getWeaveParams(config);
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

export const WeaveReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getWeaveParams(config);
  return (
    <div className="space-y-3">
      {/* Self-supporting notice */}
      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span>Overhangs & strap flanks clamped ≤ 45°</span>
      </div>

      {/* Strap Band Count */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Straps Per Tile Axis</span>
          <span className="font-mono text-cyan-400 font-bold">
            {p.bandCount} × {p.bandCount}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[2, 3, 4, 5].map((cnt) => (
            <button
              key={cnt}
              type="button"
              onClick={() => onConfigChange({ weaveBandCount: cnt })}
              className={`py-1.5 text-xs font-mono rounded-lg border transition-colors cursor-pointer ${
                p.bandCount === cnt
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {cnt}
            </button>
          ))}
        </div>
      </div>

      {/* Strap Profile */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-slate-300">Strap Cross-Section</div>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'crowned', label: 'Crowned Woven' },
              { id: 'beveled', label: 'Crisp Bevel' },
            ] as Array<{ id: WeaveProfile; label: string }>
          ).map((prof) => (
            <button
              key={prof.id}
              type="button"
              onClick={() => onConfigChange({ weaveProfile: prof.id })}
              className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                p.profile === prof.id
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50 font-semibold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {prof.label}
            </button>
          ))}
        </div>
      </div>

      {/* Strap Width Ratio */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Strap Fill Ratio</span>
          <span className="font-mono text-cyan-400 font-bold">
            {Math.round(p.strapWidth * 100)}%
          </span>
        </div>
        <input
          type="range"
          min={0.35}
          max={0.78}
          step={0.02}
          value={p.strapWidth}
          onChange={(e) => onConfigChange({ weaveStrapWidth: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      {/* Bridge Crest Height */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Weave Crest Height</span>
          <span className="font-mono text-cyan-400 font-bold">
            {p.crestHeight.toFixed(1)} mm
          </span>
        </div>
        <input
          type="range"
          min={3.0}
          max={12.0}
          step={0.5}
          value={p.requestedCrest}
          onChange={(e) => onConfigChange({ weaveCrestHeight: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      {/* 2-Tone AMS Split */}
      <AmsSplitControl
        splitMode={p.splitMode}
        baseColor={p.baseColor}
        reliefLabel="Recessed Shadow Base + Weave"
        onChangeSplitMode={(m) => onConfigChange({ weaveSplitMode: m })}
        onChangeBaseColor={(hex) => onConfigChange({ weaveBaseColor: hex })}
      />
    </div>
  );
};

export const WeavePresetsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onUpdateAllCells,
}) => {
  const p = getWeaveParams(config);
  const motifs: Array<{ id: WeaveSiblingPattern; label: string }> = [
    { id: 'basket', label: 'Classic Basket' },
    { id: 'corner', label: 'Corner Medallion' },
    { id: 'crossing', label: 'Double Braid' },
    { id: 'diagonal', label: 'Diagonal Twill' },
  ];

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
          <Compass className="w-3.5 h-3.5 text-amber-400" />
          <span>Tiling Continuity Mode</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'rotatable', label: 'Rotatable (+90°)' },
              { id: 'global', label: 'Global Weave' },
            ] as Array<{ id: WeaveContinuityMode; label: string }>
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onConfigChange({ weaveContinuityMode: mode.id })}
              className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                p.continuityMode === mode.id
                  ? 'bg-amber-400/20 text-amber-200 border-amber-400/50 font-semibold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {p.continuityMode === 'rotatable' && (
        <div className="space-y-1.5">
          <div className="text-[11px] text-slate-400">Sibling Motif Brush</div>
          <div className="grid grid-cols-2 gap-1.5">
            {motifs.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onConfigChange({ weaveActivePattern: m.id });
                  onUpdateAllCells?.({ weavePattern: m.id });
                }}
                className={`py-1.5 px-2 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                  p.activePattern === m.id
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50 font-semibold'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>Architectural Presets</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              onConfigChange({
                weaveContinuityMode: 'global',
                weaveBandCount: 3,
                weaveStrapWidth: 0.62,
                weaveCrestHeight: 7.5,
                weaveProfile: 'crowned',
                weaveSplitMode: 'elevation',
              })
            }
            className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
          >
            <div className="text-[11px] font-bold text-white">Continuous Cane</div>
            <div className="text-[10px] text-slate-400">Global · 3×3 Crowned</div>
          </button>
          <button
            type="button"
            onClick={() => {
              onConfigChange({
                weaveContinuityMode: 'rotatable',
                weaveActivePattern: 'diagonal',
                weaveBandCount: 4,
                weaveStrapWidth: 0.56,
                weaveCrestHeight: 6.5,
                weaveProfile: 'beveled',
                weaveSplitMode: 'elevation',
              });
              onUpdateAllCells?.({ weavePattern: 'diagonal' });
            }}
            className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
          >
            <div className="text-[11px] font-bold text-white">Parquet Twill</div>
            <div className="text-[10px] text-slate-400">4-Band Diagonal Bevel</div>
          </button>
        </div>
      </div>
    </div>
  );
};
