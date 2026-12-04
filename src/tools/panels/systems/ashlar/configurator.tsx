/**
 * systems/ashlar/configurator.tsx
 */

import React from 'react';
import { Dices, LayoutGrid, Sparkles } from 'lucide-react';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';
import {
  BowtieModularControl,
  SquareGridMatrixControl,
} from '../../components/shared/TileGridMatrixControls';
import { ConfiguratorSectionProps } from '../types';
import { getAshlarParams } from './generator';

export const AshlarDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getAshlarParams(config);
  return (
    <SquareGridMatrixControl
      cols={p.cols}
      rows={p.rows}
      tileSize={p.tileSize}
      gap={p.gap}
      baseThickness={p.baseThickness}
      onUpdateGrid={(cols, rows, tileSize, gap) =>
        onConfigChange({
          ashlarCols: cols,
          ashlarRows: rows,
          ashlarTileSize: tileSize,
          ashlarGap: gap,
          dimensions: { ...config.dimensions, width: tileSize, depth: tileSize, pitch: tileSize },
        })
      }
      onUpdateBaseThickness={(val) => onConfigChange({ ashlarBaseThickness: val })}
    />
  );
};

export const AshlarModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getAshlarParams(config);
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

export const AshlarReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getAshlarParams(config);
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium flex items-center gap-1.5">
            <LayoutGrid className="w-3.5 h-3.5 text-cyan-400" />
            <span>Horizontal Courses</span>
          </span>
          <span className="font-mono text-cyan-400 font-bold">{p.courseCount} Rows</span>
        </div>
        <input
          type="range"
          min={3}
          max={8}
          step={1}
          value={p.courseCount}
          onChange={(e) => onConfigChange({ ashlarCourseCount: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Max Stone Protrusion</span>
          <span className="font-mono text-cyan-400 font-bold">{p.maxProtrusion.toFixed(1)} mm</span>
        </div>
        <input
          type="range"
          min={3.0}
          max={16.0}
          step={0.5}
          value={p.maxProtrusion}
          onChange={(e) => onConfigChange({ ashlarMaxProtrusion: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Depth Variation</span>
          <span className="font-mono text-cyan-400 font-bold">{Math.round(p.depthVariance * 100)}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={1.0}
          step={0.05}
          value={p.depthVariance}
          onChange={(e) => onConfigChange({ ashlarDepthVariance: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Stone Micro-Tilt Angle</span>
          <span className="font-mono text-cyan-400 font-bold">±{p.tiltAngle}°</span>
        </div>
        <input
          type="range"
          min={0}
          max={18}
          step={1}
          value={p.tiltAngle}
          onChange={(e) => onConfigChange({ ashlarTiltAngle: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Recessed Mortar Grout Gap</span>
          <span className="font-mono text-cyan-400 font-bold">{p.groutGap.toFixed(1)} mm</span>
        </div>
        <input
          type="range"
          min={0.8}
          max={3.5}
          step={0.2}
          value={p.groutGap}
          onChange={(e) => onConfigChange({ ashlarGroutGap: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Running Bond Stagger</span>
          <span className="font-mono text-cyan-400 font-bold">{Math.round(p.bondOffset * 100)}%</span>
        </div>
        <input
          type="range"
          min={0.20}
          max={0.50}
          step={0.05}
          value={p.bondOffset}
          onChange={(e) => onConfigChange({ ashlarBondOffset: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <button
        type="button"
        onClick={() => onConfigChange({ ashlarSeed: Math.floor(Math.random() * 9000) + 100 })}
        className="w-full py-1.5 px-3 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg text-xs font-medium text-slate-200 flex items-center justify-center gap-2 cursor-pointer"
      >
        <Dices className="w-3.5 h-3.5 text-amber-400" />
        <span>Randomize Masonry Bond (#{p.seed})</span>
      </button>

      <AmsSplitControl
        splitMode={p.splitMode}
        baseColor={p.baseColor}
        reliefLabel="Mortar + Stone Split"
        onChangeSplitMode={(m) => onConfigChange({ ashlarSplitMode: m })}
        onChangeBaseColor={(hex) => onConfigChange({ ashlarBaseColor: hex })}
      />
    </div>
  );
};

export const AshlarPresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onConfigChange,
}) => (
  <div className="space-y-2">
    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
      <span>Masonry Presets</span>
    </div>
    <div className="grid grid-cols-2 gap-1.5">
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            ashlarCourseCount: 5,
            ashlarMaxProtrusion: 11.0,
            ashlarTiltAngle: 8,
            ashlarDepthVariance: 0.75,
            ashlarGroutGap: 2.0,
            ashlarSplitMode: 'elevation',
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Split-Face Ashlar</div>
        <div className="text-[10px] text-slate-400">5 Courses · ±8° Tilt</div>
      </button>
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            ashlarCourseCount: 7,
            ashlarMaxProtrusion: 8.0,
            ashlarTiltAngle: 0,
            ashlarDepthVariance: 0.85,
            ashlarGroutGap: 1.4,
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Linear Stacked Slate</div>
        <div className="text-[10px] text-slate-400">7 Fine Courses · Flat</div>
      </button>
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            ashlarCourseCount: 4,
            ashlarMaxProtrusion: 15.0,
            ashlarTiltAngle: 14,
            ashlarDepthVariance: 0.90,
            ashlarGroutGap: 2.6,
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Dramatic Quarry</div>
        <div className="text-[10px] text-slate-400">Bold 15mm · ±14°</div>
      </button>
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            ashlarCourseCount: 6,
            ashlarMaxProtrusion: 6.5,
            ashlarTiltAngle: 4,
            ashlarDepthVariance: 0.35,
            ashlarGroutGap: 1.6,
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Crisp Roman Brick</div>
        <div className="text-[10px] text-slate-400">Low Relief · Tight Grout</div>
      </button>
    </div>
  </div>
);
