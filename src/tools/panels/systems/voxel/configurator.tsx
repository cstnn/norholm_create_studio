/**
 * systems/voxel/configurator.tsx
 * Configurator UI sections for Stepped Micro-Voxel Canyon (QRD Diffuser).
 */

import React from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import { VoxelAlgoMode } from '../../types/grid';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';
import {
  BowtieModularControl,
  SquareGridMatrixControl,
} from '../../components/shared/TileGridMatrixControls';
import { ConfiguratorSectionProps } from '../types';
import { getVoxelParams } from './generator';

export const VoxelDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getVoxelParams(config);
  return (
    <SquareGridMatrixControl
      cols={p.cols}
      rows={p.rows}
      tileSize={p.tileSize}
      gap={p.gap}
      baseThickness={p.baseThickness}
      onUpdateGrid={(cols, rows, tileSize, gap) =>
        onConfigChange({
          voxelCols: cols,
          voxelRows: rows,
          voxelTileSize: tileSize,
          voxelGap: gap,
          dimensions: { ...config.dimensions, width: tileSize, depth: tileSize, pitch: tileSize },
        })
      }
      onUpdateBaseThickness={(val) => onConfigChange({ voxelBaseThickness: val })}
    />
  );
};

export const VoxelModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getVoxelParams(config);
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

export const VoxelReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getVoxelParams(config);
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-slate-300">Height Field Algorithm</div>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'qrd', label: 'Acoustic QRD' },
              { id: 'skyline', label: 'Skyline Random' },
              { id: 'canyon', label: 'Canyon Trench' },
              { id: 'spiral', label: 'Spiral Vortex' },
            ] as Array<{ id: VoxelAlgoMode; label: string }>
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onConfigChange({ voxelAlgoMode: mode.id })}
              className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                p.algoMode === mode.id
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50 font-semibold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Tower Grid Density</span>
          <span className="font-mono text-cyan-400 font-bold">
            {p.density}×{p.density} ({p.density * p.density})
          </span>
        </div>
        <input
          type="range"
          min={6}
          max={12}
          step={1}
          value={p.density}
          onChange={(e) => onConfigChange({ voxelDensity: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Max Diffuser Depth</span>
          <span className="font-mono text-cyan-400 font-bold">{p.maxHeight.toFixed(1)} mm</span>
        </div>
        <input
          type="range"
          min={5.0}
          max={28.0}
          step={0.5}
          value={p.maxHeight}
          onChange={(e) => onConfigChange({ voxelMaxHeight: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Quantized Height Steps</span>
          <span className="font-mono text-cyan-400 font-bold">{p.stepQuant} tiers</span>
        </div>
        <input
          type="range"
          min={3}
          max={12}
          step={1}
          value={p.stepQuant}
          onChange={(e) => onConfigChange({ voxelStepQuant: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Micro-Channel Gap</span>
          <span className="font-mono text-cyan-400 font-bold">{p.towerGap.toFixed(1)} mm</span>
        </div>
        <input
          type="range"
          min={0.4}
          max={2.2}
          step={0.1}
          value={p.towerGap}
          onChange={(e) => onConfigChange({ voxelTowerGap: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      {p.algoMode === 'skyline' && (
        <button
          type="button"
          onClick={() => onConfigChange({ voxelSeed: Math.floor(Math.random() * 8999) + 1000 })}
          className="w-full py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
          <span>Reshuffle Skyline Seed (#{p.seed})</span>
        </button>
      )}

      <AmsSplitControl
        splitMode={p.splitMode}
        baseColor={p.baseColor}
        reliefLabel="Base Matrix + Voxel Towers"
        onChangeSplitMode={(m) => onConfigChange({ voxelSplitMode: m })}
        onChangeBaseColor={(hex) => onConfigChange({ voxelBaseColor: hex })}
      />
    </div>
  );
};

export const VoxelPresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onConfigChange,
  onApplyAnglePattern,
}) => (
  <div className="space-y-3">
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
        <span>Tile Orientation Patterns</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onApplyAnglePattern?.('spiral')}
          className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
        >
          <div className="text-[11px] font-bold text-white">4-Way Spiral</div>
          <div className="text-[10px] text-slate-400">2×2 Quadrants rotated</div>
        </button>
        <button
          type="button"
          onClick={() => onApplyAnglePattern?.('checker')}
          className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
        >
          <div className="text-[11px] font-bold text-white">Mirrored Pair</div>
          <div className="text-[10px] text-slate-400">Alternating 180° check</div>
        </button>
      </div>
    </div>

    <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-800/80">
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            voxelAlgoMode: 'qrd',
            voxelDensity: 8,
            voxelMaxHeight: 16.0,
            voxelStepQuant: 7,
            voxelTowerGap: 0.8,
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Studio QRD-11</div>
        <div className="text-[10px] text-slate-400">Acoustic dispersion</div>
      </button>
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            voxelAlgoMode: 'canyon',
            voxelDensity: 10,
            voxelMaxHeight: 20.0,
            voxelStepQuant: 10,
            voxelTowerGap: 0.6,
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Deep Step Canyon</div>
        <div className="text-[10px] text-slate-400">10×10 Micro-terrace</div>
      </button>
    </div>
  </div>
);
