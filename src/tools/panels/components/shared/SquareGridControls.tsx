/**
 * SquareGridControls.tsx
 * Reusable configurator sections for square-grid panel systems (Multi-Height Cubes & Angled-Cut Tiles).
 */

import React from 'react';
import { Plus } from 'lucide-react';
import { ConfiguratorSectionProps } from '../../systems/types';
import {
  getPlusConnectorHeight,
  getPlusConnectorMaxHeight,
  getPlusConnectorSpan,
} from '../../utils/cadPrimitives';

export const SquarePlateDimensionsControls: React.FC<ConfiguratorSectionProps> = ({
  config,
  metrics,
  onConfigChange,
  onDimensionChange,
}) => {
  return (
    <>
      {/* Plate Width */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between">
          <span className="text-slate-300 font-medium">Plate Width (50mm steps)</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">
            {config.dimensions.width} mm
          </span>
        </div>
        <input
          type="range"
          min={100}
          max={350}
          step={50}
          value={config.dimensions.width}
          onChange={(e) => onDimensionChange('width', Number(e.target.value))}
          className="w-full cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-500 font-mono">
          <span>100</span>
          <span>150</span>
          <span>200</span>
          <span>250</span>
          <span>300</span>
          <span>350 mm</span>
        </div>
      </div>

      {/* Plate Depth */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between">
          <span className="text-slate-300 font-medium">Plate Depth (50mm steps)</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">
            {config.dimensions.depth} mm
          </span>
        </div>
        <input
          type="range"
          min={100}
          max={350}
          step={50}
          value={config.dimensions.depth}
          onChange={(e) => onDimensionChange('depth', Number(e.target.value))}
          className="w-full cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-500 font-mono">
          <span>100</span>
          <span>150</span>
          <span>200</span>
          <span>250</span>
          <span>300</span>
          <span>350 mm</span>
        </div>
      </div>

      {/* Block Pitch */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between">
          <span className="text-slate-300 font-medium">Block Pitch (Nominal Size)</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">
            {config.dimensions.pitch} mm
          </span>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-900 rounded border border-slate-800">
          {[30, 40, 50, 60, 70].map((pitchVal) => (
            <button
              key={pitchVal}
              onClick={() => onDimensionChange('pitch', pitchVal)}
              className={`flex-1 py-1 text-xs font-mono rounded transition-colors ${
                config.dimensions.pitch === pitchVal
                  ? 'bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {pitchVal}
            </button>
          ))}
        </div>
        <div className="text-[10px] text-slate-500">
          Grid: {metrics.cols}×{metrics.rows} ({metrics.totalBlocks} total sockets)
        </div>
      </div>

      {/* Divider Spacing */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between">
          <span className="text-slate-300 font-medium">Divider Spacing (Default 2mm)</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">
            {config.dimensions.dividerWidth.toFixed(1)} mm
          </span>
        </div>
        <input
          type="range"
          min={2.0}
          max={4.0}
          step={0.5}
          value={config.dimensions.dividerWidth}
          onChange={(e) => onDimensionChange('dividerWidth', Number(e.target.value))}
          className="w-full cursor-pointer"
        />
        <div className="text-[10px] text-slate-500">
          Outer rim is {(config.dimensions.dividerWidth / 2).toFixed(1)}mm so adjacent panels tile with a seamless {config.dimensions.dividerWidth.toFixed(1)}mm joint.
        </div>
      </div>

      {/* Corner Mounting Hardware */}
      <div className="space-y-2 pt-1">
        <label className="flex items-start gap-2.5 p-2.5 bg-slate-950/60 rounded-lg border border-slate-800/80 cursor-pointer hover:border-slate-700 transition-colors">
          <input
            type="checkbox"
            checked={config.showScrewHoles}
            onChange={(e) => onConfigChange({ showScrewHoles: e.target.checked })}
            className="mt-0.5 rounded border-slate-700 text-cyan-500 focus:ring-cyan-500"
          />
          <div>
            <div className="text-xs font-semibold text-white">Corner Countersunk Screw Holes (M3)</div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Sunken 45° chamfered mounting holes placed outside the central plus male connectors for rock-solid wall mounting.
            </div>
          </div>
        </label>
      </div>
    </>
  );
};

export const SquarePlusConnectorControls: React.FC<ConfiguratorSectionProps> = ({
  config,
  metrics,
  onConfigChange,
}) => {
  if (config.mode === 'standard') {
    return (
      <div className="p-2.5 bg-slate-950/60 rounded-lg border border-slate-800 text-[11px] text-slate-400">
        <span className="text-white font-medium">Standard (1-Piece) Monolithic Mode</span> is active. Switch to{' '}
        <span className="text-cyan-400 font-medium">Modular</span> in the top bar to configure separate tiles and snap-in connectors.
      </div>
    );
  }

  const plusConnectorMaxHeight = getPlusConnectorMaxHeight(config);
  const plusConnectorHeight = getPlusConnectorHeight(config);

  return (
    <div className="space-y-3">
      {/* Plus (+) Cross Connector Settings */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-white flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-cyan-400" />
            <span>(+) Cross Connectors</span>
          </span>
          <input
            type="checkbox"
            checked={config.showConnectorCross}
            onChange={(e) => onConfigChange({ showConnectorCross: e.target.checked })}
            className="rounded border-slate-700 text-cyan-500"
          />
        </div>

        {/* Plus Connector Height Slider */}
        <div className="space-y-1.5 p-2.5 bg-slate-900/90 rounded border border-cyan-500/30">
          <div className="flex justify-between items-center text-xs">
            <span className="text-slate-200 font-semibold">Connector Post Height</span>
            <span className="font-mono text-cyan-300 font-bold tabular-nums text-sm">
              {plusConnectorHeight.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={1.0}
            max={plusConnectorMaxHeight}
            step={0.5}
            value={plusConnectorHeight}
            onChange={(e) => onConfigChange({ connectorHeight: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-mono">
            <span>Min: 1.0 mm</span>
            <span className="text-cyan-400 font-bold">
              Max (70%): {plusConnectorMaxHeight.toFixed(1)} mm
            </span>
          </div>
          <div className="text-[10px] text-slate-400 leading-tight space-y-0.5 pt-0.5 border-t border-slate-800">
            <div>
              • <strong className="text-slate-300">High Lead-in Chamfer:</strong> 1.4mm tall inward taper (~55°) down to 1.30mm top tip for instant alignment.
            </div>
            <div>
              • <strong className="text-slate-300">Pocket Depth:</strong> {(plusConnectorHeight + 1.0).toFixed(1)}mm (+1.0mm axial clearance for flush seating).
            </div>
          </div>
        </div>

        {/* Connector Hole Tolerance */}
        <div className="space-y-1.5 p-2.5 bg-slate-900/60 rounded border border-slate-800/80">
          <div className="flex justify-between text-xs items-center">
            <span className="text-slate-200 font-semibold">Hole Tolerance (All Directions)</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              ±{config.connectorTolerance.toFixed(2)} mm
            </span>
          </div>
          <input
            type="range"
            min={0.05}
            max={0.25}
            step={0.01}
            value={config.connectorTolerance}
            onChange={(e) => onConfigChange({ connectorTolerance: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-500 font-mono">
            <span>0.05 mm</span>
            <span className="text-cyan-400 font-bold">0.10 mm (Default)</span>
            <span>0.25 mm</span>
          </div>
          <div className="text-[10px] text-slate-400 leading-tight pt-1 border-t border-slate-800/80 space-y-0.5">
            <div className="text-slate-300">
              Clearance of <span className="font-mono text-cyan-300 font-bold">+{config.connectorTolerance.toFixed(2)}mm</span> applied on:
            </div>
            <div className="pl-2 font-mono text-[9px] text-slate-400">
              • Arm thickness: {(3.0 + 2 * config.connectorTolerance).toFixed(2)}mm (male: 3.00mm)
            </div>
            <div className="pl-2 font-mono text-[9px] text-slate-400">
              • Arm span:{' '}
              {(getPlusConnectorSpan(metrics, config.connectorTolerance) + 2 * config.connectorTolerance).toFixed(2)}mm
              {' '}(male: {getPlusConnectorSpan(metrics, config.connectorTolerance).toFixed(1)}mm)
            </div>
            <div className="pl-2 font-mono text-[9px] text-slate-400">
              • Initial engagement gap: {(0.85 + config.connectorTolerance).toFixed(2)}mm per side!
            </div>
          </div>
        </div>
      </div>

      {/* Socket Edge Tolerance */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-1.5">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Socket Edge Tolerance</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">
            ±{config.tolerance.toFixed(2)} mm
          </span>
        </div>
        <input
          type="range"
          min={0.05}
          max={0.25}
          step={0.01}
          value={config.tolerance}
          onChange={(e) => onConfigChange({ tolerance: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-500 font-mono">
          <span>0.05</span>
          <span className="text-cyan-400 font-bold">0.10 (Default)</span>
          <span>0.25 mm</span>
        </div>
      </div>

      {/* Exploded View Lift */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-1.5">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Exploded View Lift</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">
            +{config.explodedLift} mm
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={60}
          step={1}
          value={config.explodedLift}
          onChange={(e) => onConfigChange({ explodedLift: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="text-[10px] text-slate-500">
          Lift blocks to inspect socket fit and connector geometry.
        </div>
      </div>
    </div>
  );
};
