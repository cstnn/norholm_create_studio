/**
 * systems/hilbert/configurator.tsx
 * Configurator Frontend UI sections for the Hilbert Curve Relief system.
 */

import React from 'react';
import { Compass, Layers, Sparkles } from 'lucide-react';
import {
  HilbertContinuityMode,
  HilbertProfile,
  HilbertSculptMode,
  HilbertSiblingPattern,
} from '../../types/grid';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';
import {
  BowtieModularControl,
  SquareGridMatrixControl,
} from '../../components/shared/TileGridMatrixControls';
import { ConfiguratorSectionProps } from '../types';
import { getHilbertParams } from './generator';

export const HilbertDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getHilbertParams(config);
  return (
    <SquareGridMatrixControl
      cols={p.cols}
      rows={p.rows}
      tileSize={p.tileSize}
      gap={p.gap}
      baseThickness={p.baseThickness}
      onUpdateGrid={(cols, rows, tileSize, gap) =>
        onConfigChange({
          hilbertCols: cols,
          hilbertRows: rows,
          hilbertTileSize: tileSize,
          hilbertGap: gap,
          dimensions: { ...config.dimensions, width: tileSize, depth: tileSize, pitch: tileSize },
        })
      }
      onUpdateBaseThickness={(val) => onConfigChange({ hilbertBaseThickness: val })}
    />
  );
};

export const HilbertModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getHilbertParams(config);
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

export const HilbertReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getHilbertParams(config);
  return (
    <div className="space-y-3">
      {/* Raised Ridge vs Carved Groove */}
      <div className="space-y-1.5">
        <div className="flex justify-between items-center text-[11px]">
          <span className="text-slate-300 font-medium flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            <span>Sculpt Polarity</span>
          </span>
          <span className="font-mono text-cyan-300 font-semibold capitalize">{p.sculptMode}</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'raised', label: 'Raised Ridge' },
              { id: 'carved', label: 'Carved Groove' },
            ] as Array<{ id: HilbertSculptMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onConfigChange({ hilbertSculptMode: m.id })}
              className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                p.sculptMode === m.id
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50 font-semibold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Recursion Order 2-4 */}
      <div className="space-y-1.5">
        <div className="flex justify-between items-center text-[11px]">
          <span className="text-slate-300 font-medium">Hilbert Recursion Order</span>
          <span className="font-mono text-cyan-400 font-bold">
            Order {p.order} ({1 << p.order}×{1 << p.order})
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {[2, 3, 4].map((ord) => (
            <button
              key={ord}
              type="button"
              onClick={() => onConfigChange({ hilbertOrder: ord })}
              className={`py-1.5 text-xs font-mono rounded-lg border transition-colors cursor-pointer ${
                p.order === ord
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              Order {ord}
            </button>
          ))}
        </div>
      </div>

      {/* Ridge / Groove Cross-Section Profile */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-slate-300">Cross-Section Profile</div>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'rounded', label: 'Rounded' },
              { id: 'beveled', label: 'Beveled' },
              { id: 'flat', label: 'Flat' },
            ] as Array<{ id: HilbertProfile; label: string }>
          ).map((prof) => (
            <button
              key={prof.id}
              type="button"
              onClick={() => onConfigChange({ hilbertProfile: prof.id })}
              className={`py-1.5 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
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

      {/* Relief Depth & Path Width */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">
            {p.sculptMode === 'raised' ? 'Ridge Height' : 'Groove Depth'}
          </span>
          <span className="font-mono text-cyan-400 font-bold">{p.reliefDepth.toFixed(1)} mm</span>
        </div>
        <input
          type="range"
          min={1.5}
          max={10.0}
          step={0.5}
          value={p.reliefDepth}
          onChange={(e) => onConfigChange({ hilbertReliefDepth: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Path Width Ratio</span>
          <span className="font-mono text-cyan-400 font-bold">{Math.round(p.pathWidthFactor * 100)}%</span>
        </div>
        <input
          type="range"
          min={0.24}
          max={0.76}
          step={0.02}
          value={p.pathWidthFactor}
          onChange={(e) => onConfigChange({ hilbertPathWidth: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      {p.continuityMode === 'rotatable' && (
        <div className="space-y-1.5">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-300 font-medium">Tile Border Margin</span>
            <span className="font-mono text-cyan-400 font-bold">{p.margin.toFixed(1)} mm</span>
          </div>
          <input
            type="range"
            min={0}
            max={16.0}
            step={0.5}
            value={p.margin}
            onChange={(e) => onConfigChange({ hilbertMargin: Number(e.target.value) })}
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </div>
      )}

      {/* 2-Tone AMS Split */}
      <AmsSplitControl
        splitMode={p.splitMode}
        baseColor={p.baseColor}
        reliefLabel="Base + Curve Split"
        onChangeSplitMode={(m) => onConfigChange({ hilbertSplitMode: m })}
        onChangeBaseColor={(hex) => onConfigChange({ hilbertBaseColor: hex })}
      />
    </div>
  );
};

export const HilbertPresetsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onUpdateAllCells,
}) => {
  const p = getHilbertParams(config);
  const motifs: Array<{ id: HilbertSiblingPattern; label: string }> = [
    { id: 'hilbert', label: 'Classic Hilbert' },
    { id: 'corner-loop', label: 'Corner Loop' },
    { id: 'double-u', label: 'Double-U' },
    { id: 'straight-u', label: 'Meander Grid' },
  ];

  return (
    <div className="space-y-3">
      {/* Continuity Selector */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
          <Compass className="w-3.5 h-3.5 text-amber-400" />
          <span>Tiling Continuity Mode</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'global', label: 'Global Circuit' },
              { id: 'rotatable', label: 'Rotatable (+90°)' },
            ] as Array<{ id: HilbertContinuityMode; label: string }>
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onConfigChange({ hilbertContinuityMode: mode.id })}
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
                  onConfigChange({ hilbertActivePattern: m.id });
                  onUpdateAllCells?.({ hilbertPattern: m.id });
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

      {/* Quick Presets */}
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
                hilbertOrder: 3,
                hilbertSculptMode: 'raised',
                hilbertProfile: 'beveled',
                hilbertContinuityMode: 'global',
                hilbertReliefDepth: 4.5,
                hilbertPathWidth: 0.48,
                hilbertSplitMode: 'unified',
              })
            }
            className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
          >
            <div className="text-[11px] font-bold text-white">Continuous Labyrinth</div>
            <div className="text-[10px] text-slate-400">O3 · Raised Bevel</div>
          </button>
          <button
            type="button"
            onClick={() =>
              onConfigChange({
                hilbertOrder: 4,
                hilbertSculptMode: 'carved',
                hilbertProfile: 'rounded',
                hilbertContinuityMode: 'global',
                hilbertReliefDepth: 3.5,
                hilbertPathWidth: 0.44,
                hilbertSplitMode: 'elevation',
                hilbertBaseColor: '#475569',
              })
            }
            className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
          >
            <div className="text-[11px] font-bold text-white">Inlaid Stone Groove</div>
            <div className="text-[10px] text-slate-400">O4 · Carved AMS</div>
          </button>
          <button
            type="button"
            onClick={() =>
              onConfigChange({
                hilbertOrder: 2,
                hilbertSculptMode: 'raised',
                hilbertProfile: 'flat',
                hilbertContinuityMode: 'rotatable',
                hilbertMargin: 6.0,
                hilbertReliefDepth: 6.0,
                hilbertPathWidth: 0.54,
                hilbertSplitMode: 'elevation',
              })
            }
            className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
          >
            <div className="text-[11px] font-bold text-white">Bold Graphic Mesa</div>
            <div className="text-[10px] text-slate-400">O2 · Rotatable Flat</div>
          </button>
          <button
            type="button"
            onClick={() =>
              onConfigChange({
                hilbertOrder: 3,
                hilbertSculptMode: 'carved',
                hilbertProfile: 'beveled',
                hilbertContinuityMode: 'rotatable',
                hilbertMargin: 0,
                hilbertReliefDepth: 5.0,
                hilbertPathWidth: 0.50,
                hilbertSplitMode: 'unified',
              })
            }
            className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
          >
            <div className="text-[11px] font-bold text-white">Milled V-Channel</div>
            <div className="text-[10px] text-slate-400">O3 · Seamless Carved</div>
          </button>
        </div>
      </div>
    </div>
  );
};
