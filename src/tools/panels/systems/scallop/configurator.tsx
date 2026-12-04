/**
 * systems/scallop/configurator.tsx
 */

import React from 'react';
import { Sparkles, Waves } from 'lucide-react';
import { ScallopDirection } from '../../types/grid';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';
import {
  BowtieModularControl,
  SquareGridMatrixControl,
} from '../../components/shared/TileGridMatrixControls';
import { ConfiguratorSectionProps } from '../types';
import { getScallopParams } from './generator';

export const ScallopDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getScallopParams(config);
  return (
    <SquareGridMatrixControl
      cols={p.cols}
      rows={p.rows}
      tileSize={p.tileSize}
      gap={p.gap}
      baseThickness={p.baseThickness}
      onUpdateGrid={(cols, rows, tileSize, gap) =>
        onConfigChange({
          scallopCols: cols,
          scallopRows: rows,
          scallopTileSize: tileSize,
          scallopGap: gap,
          dimensions: { ...config.dimensions, width: tileSize, depth: tileSize, pitch: tileSize },
        })
      }
      onUpdateBaseThickness={(val) => onConfigChange({ scallopBaseThickness: val })}
    />
  );
};

export const ScallopModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getScallopParams(config);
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

export const ScallopReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getScallopParams(config);
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-slate-300 flex items-center gap-1.5">
          <Waves className="w-3.5 h-3.5 text-cyan-400" />
          <span>Flute Orientation</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'vertical', label: 'Vertical Cove' },
              { id: 'horizontal', label: 'Horizontal' },
              { id: 'diagonal', label: 'Diagonal 45°' },
              { id: 'chevron', label: 'Miter Chevron' },
            ] as Array<{ id: ScallopDirection; label: string }>
          ).map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => onConfigChange({ scallopDirection: d.id })}
              className={`py-1.5 px-2 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                p.direction === d.id
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50 font-semibold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Concave Flutes per Tile</span>
          <span className="font-mono text-cyan-400 font-bold">{p.count}</span>
        </div>
        <input
          type="range"
          min={4}
          max={14}
          step={1}
          value={p.count}
          onChange={(e) => onConfigChange({ scallopCount: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Scallop Carve Depth</span>
          <span className="font-mono text-cyan-400 font-bold">{p.depth.toFixed(1)} mm</span>
        </div>
        <input
          type="range"
          min={2.0}
          max={12.0}
          step={0.5}
          value={p.depth}
          onChange={(e) => onConfigChange({ scallopDepth: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Bead Land Width Ratio</span>
          <span className="font-mono text-cyan-400 font-bold">{Math.round(p.beadRatio * 100)}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={0.45}
          step={0.03}
          value={p.beadRatio}
          onChange={(e) => onConfigChange({ scallopBeadRatio: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <label className="flex items-center justify-between p-2 bg-slate-950/50 rounded-lg border border-slate-800 cursor-pointer">
        <div>
          <div className="text-xs font-medium text-slate-200">Arched Pill End Taper</div>
          <div className="text-[10px] text-slate-400">Closed classical Roman pill cove ends</div>
        </div>
        <input
          type="checkbox"
          checked={p.endTaper}
          onChange={(e) => onConfigChange({ scallopEndTaper: e.target.checked })}
          className="rounded border-slate-700 text-cyan-500 w-4 h-4 cursor-pointer"
        />
      </label>

      <AmsSplitControl
        splitMode={p.splitMode}
        baseColor={p.baseColor}
        reliefLabel="Base + Scallop Split"
        onChangeSplitMode={(m) => onConfigChange({ scallopSplitMode: m })}
        onChangeBaseColor={(hex) => onConfigChange({ scallopBaseColor: hex })}
      />
    </div>
  );
};

export const ScallopPresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onConfigChange,
  onUpdateAllCells,
}) => (
  <div className="space-y-2">
    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
      <span>Architectural Fluting Presets</span>
    </div>
    <div className="grid grid-cols-2 gap-1.5">
      <button
        type="button"
        onClick={() => {
          onConfigChange({
            scallopCount: 8,
            scallopDepth: 5.5,
            scallopBeadRatio: 0.18,
            scallopDirection: 'vertical',
            scallopEndTaper: false,
          });
          onUpdateAllCells?.({ angleDirection: 0 });
        }}
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Doric Stone Cove</div>
        <div className="text-[10px] text-slate-400">8 Flutes · Crisp Bead</div>
      </button>
      <button
        type="button"
        onClick={() => {
          onConfigChange({
            scallopCount: 6,
            scallopDepth: 7.0,
            scallopBeadRatio: 0.24,
            scallopDirection: 'vertical',
            scallopEndTaper: true,
            scallopSplitMode: 'elevation',
          });
          onUpdateAllCells?.({ angleDirection: 0 });
        }}
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Arched Pill Niche</div>
        <div className="text-[10px] text-slate-400">Tapered Ends · AMS</div>
      </button>
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            scallopCount: 10,
            scallopDepth: 4.5,
            scallopBeadRatio: 0.06,
            scallopDirection: 'chevron',
            scallopEndTaper: false,
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Knife-Edge Chevron</div>
        <div className="text-[10px] text-slate-400">10 Tight Scallops</div>
      </button>
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            scallopCount: 7,
            scallopDepth: 6.0,
            scallopBeadRatio: 0.15,
            scallopDirection: 'diagonal',
            scallopEndTaper: false,
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Diagonal Gallery</div>
        <div className="text-[10px] text-slate-400">45° Seamless Flow</div>
      </button>
    </div>
  </div>
);
