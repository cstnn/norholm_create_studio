/**
 * systems/herringbone/configurator.tsx
 * Configurator UI sections for Accordion Herringbone & Chevron Pleats.
 */

import React from 'react';
import { Sparkles } from 'lucide-react';
import { HerringbonePattern } from '../../types/grid';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';
import {
  BowtieModularControl,
  SquareGridMatrixControl,
} from '../../components/shared/TileGridMatrixControls';
import { ConfiguratorSectionProps } from '../types';
import { getHerringboneParams } from './generator';

export const HerringboneDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getHerringboneParams(config);
  return (
    <SquareGridMatrixControl
      cols={p.cols}
      rows={p.rows}
      tileSize={p.tileSize}
      gap={p.gap}
      baseThickness={p.baseThickness}
      onUpdateGrid={(cols, rows, tileSize, gap) =>
        onConfigChange({
          herringboneCols: cols,
          herringboneRows: rows,
          herringboneTileSize: tileSize,
          herringboneGap: gap,
          dimensions: { ...config.dimensions, width: tileSize, depth: tileSize, pitch: tileSize },
        })
      }
      onUpdateBaseThickness={(val) => onConfigChange({ herringboneBaseThickness: val })}
    />
  );
};

export const HerringboneModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getHerringboneParams(config);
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

export const HerringboneReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getHerringboneParams(config);
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-slate-300">Pleat Fold Topology</div>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'chevron', label: 'Chevron V' },
              { id: 'herringbone', label: 'Herringbone' },
              { id: 'diamond', label: 'Diamond Coffer' },
              { id: 'vertical', label: 'Diagonal Rib' },
            ] as Array<{ id: HerringbonePattern; label: string }>
          ).map((pat) => (
            <button
              key={pat.id}
              type="button"
              onClick={() => onConfigChange({ herringbonePattern: pat.id })}
              className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                p.pattern === pat.id
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50 font-semibold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {pat.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Pleat Fold Count</span>
          <span className="font-mono text-cyan-400 font-bold">{p.foldCount} folds</span>
        </div>
        <input
          type="range"
          min={4}
          max={12}
          step={1}
          value={p.foldCount}
          onChange={(e) => onConfigChange({ herringboneFoldCount: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Crest Relief Height</span>
          <span className="font-mono text-cyan-400 font-bold">{p.crestHeight.toFixed(1)} mm</span>
        </div>
        <input
          type="range"
          min={3.0}
          max={16.0}
          step={0.5}
          value={p.crestHeight}
          onChange={(e) => onConfigChange({ herringboneCrestHeight: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Miter Sweep Angle</span>
          <span className="font-mono text-cyan-400 font-bold">{p.pleatAngle}°</span>
        </div>
        <input
          type="range"
          min={20}
          max={60}
          step={2}
          value={p.pleatAngle}
          onChange={(e) => onConfigChange({ herringbonePleatAngle: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-300 font-medium">Ridge Peak Chamfer</span>
          <span className="font-mono text-cyan-400 font-bold">{p.chamfer.toFixed(1)} mm</span>
        </div>
        <input
          type="range"
          min={0.0}
          max={2.0}
          step={0.1}
          value={p.chamfer}
          onChange={(e) => onConfigChange({ herringboneChamfer: Number(e.target.value) })}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <AmsSplitControl
        splitMode={p.splitMode}
        baseColor={p.baseColor}
        reliefLabel="Base Slab + Accordion Fold"
        onChangeSplitMode={(m) => onConfigChange({ herringboneSplitMode: m })}
        onChangeBaseColor={(hex) => onConfigChange({ herringboneBaseColor: hex })}
      />
    </div>
  );
};

export const HerringbonePresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onConfigChange,
  onApplyAnglePattern,
}) => (
  <div className="space-y-3">
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
        <span>Tile Rotation Presets</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onApplyAnglePattern?.('checker')}
          className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
        >
          <div className="text-[11px] font-bold text-white">Parquet Check</div>
          <div className="text-[10px] text-slate-400">Alternating 90° folds</div>
        </button>
        <button
          type="button"
          onClick={() => onApplyAnglePattern?.('uniform')}
          className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
        >
          <div className="text-[11px] font-bold text-white">Aligned Chevron</div>
          <div className="text-[10px] text-slate-400">Uniform directional flow</div>
        </button>
      </div>
    </div>

    <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-800/80">
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            herringbonePattern: 'chevron',
            herringboneFoldCount: 7,
            herringbonePleatAngle: 42,
            herringboneCrestHeight: 9.0,
            herringboneChamfer: 0.6,
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Architectural Fold</div>
        <div className="text-[10px] text-slate-400">7-Fold · 42° Miter</div>
      </button>
      <button
        type="button"
        onClick={() =>
          onConfigChange({
            herringbonePattern: 'diamond',
            herringboneFoldCount: 5,
            herringbonePleatAngle: 45,
            herringboneCrestHeight: 11.5,
            herringboneChamfer: 0.8,
          })
        }
        className="p-2 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 rounded-lg text-left cursor-pointer"
      >
        <div className="text-[11px] font-bold text-white">Coffer Diamond</div>
        <div className="text-[10px] text-slate-400">5-Fold · 11.5mm Depth</div>
      </button>
    </div>
  </div>
);
