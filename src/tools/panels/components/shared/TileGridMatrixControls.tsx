/**
 * components/shared/TileGridMatrixControls.tsx
 * Reusable parametric Wall Grid Matrix, Backing Thickness, and 4-Sided Bowtie Joinery UI
 * shared across square-tile modular architectural systems.
 */

import React from 'react';
import { Box, Download, Grid, Layers } from 'lucide-react';
import { GridConfig } from '../../types/grid';

interface SquareGridMatrixProps {
  cols: number;
  rows: number;
  tileSize: number;
  gap: number;
  baseThickness: number;
  minBase?: number;
  maxBase?: number;
  maxCols?: number;
  maxRows?: number;
  onUpdateGrid: (cols: number, rows: number, tileSize: number, gap: number) => void;
  onUpdateBaseThickness: (val: number) => void;
}

export const SquareGridMatrixControl: React.FC<SquareGridMatrixProps> = ({
  cols,
  rows,
  tileSize,
  gap,
  baseThickness,
  minBase = 4.0,
  maxBase = 16.0,
  maxCols = 5,
  maxRows = 5,
  onUpdateGrid,
  onUpdateBaseThickness,
}) => {
  return (
    <>
      <div className="space-y-2 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium flex items-center gap-1.5">
            <Grid className="w-3.5 h-3.5 text-cyan-400" />
            <span>Wall Grid Matrix</span>
          </span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {cols}×{rows} ({cols * rows} Tiles)
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Columns</span>
              <span className="font-mono text-white font-bold tabular-nums">{cols}</span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {Array.from({ length: maxCols }, (_, i) => i + 1).map((c) => (
                <button
                  key={`c-${c}`}
                  type="button"
                  onClick={() => onUpdateGrid(c, rows, tileSize, gap)}
                  className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                    cols === c
                      ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Rows</span>
              <span className="font-mono text-white font-bold tabular-nums">{rows}</span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {Array.from({ length: maxRows }, (_, i) => i + 1).map((r) => (
                <button
                  key={`r-${r}`}
                  type="button"
                  onClick={() => onUpdateGrid(cols, r, tileSize, gap)}
                  className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                    rows === r
                      ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Tile Footprint Size</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">{tileSize} × {tileSize} mm</span>
        </div>
        <input
          type="range"
          min={100}
          max={220}
          step={10}
          value={tileSize}
          onChange={(e) => onUpdateGrid(cols, rows, Number(e.target.value), gap)}
          className="w-full accent-cyan-400 cursor-pointer"
        />
        <div className="flex justify-between text-[10px] font-mono text-slate-500">
          <span>100mm</span>
          <span>Wall: {Math.round(cols * tileSize + (cols - 1) * gap)}×{Math.round(rows * tileSize + (rows - 1) * gap)}mm</span>
          <span>220mm</span>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Tile Seam Reveal Gap</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">{gap.toFixed(1)} mm</span>
        </div>
        <input
          type="range"
          min={0}
          max={2.0}
          step={0.1}
          value={gap}
          onChange={(e) => onUpdateGrid(cols, rows, tileSize, Number(e.target.value))}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Base Slab Thickness</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">{baseThickness.toFixed(1)} mm</span>
        </div>
        <input
          type="range"
          min={minBase}
          max={maxBase}
          step={0.5}
          value={baseThickness}
          onChange={(e) => onUpdateBaseThickness(Number(e.target.value))}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>
    </>
  );
};

interface BowtieModularControlProps {
  config: GridConfig;
  cDepth: number;
  cNeck: number;
  cWidth: number;
  cHeight: number;
  cTol: number;
  supportsSplitExplode?: boolean;
  onConfigChange: (updates: Partial<GridConfig>) => void;
  onExportDucktailKey?: () => void;
}

export const BowtieModularControl: React.FC<BowtieModularControlProps> = ({
  config,
  cDepth,
  cNeck,
  cWidth,
  cHeight,
  cTol,
  supportsSplitExplode = false,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const isModular = config.mode === 'modular';
  const showConnector = config.showHexConnector ?? true;

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-slate-300 flex items-center gap-1.5">
          <Box className="w-3.5 h-3.5 text-cyan-400" />
          <span>Assembly Build Mode</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'modular', label: 'Modular Joinery' },
              { id: 'standard', label: 'Standard Flush' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onConfigChange({ mode: m.id })}
              className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                config.mode === m.id
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50 font-semibold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {isModular && (
        <>
          <label className="flex items-center justify-between p-2.5 bg-slate-950/50 rounded-lg border border-slate-800 cursor-pointer">
            <div>
              <div className="text-xs font-medium text-slate-200">4-Sided Dual Ducktail Slots</div>
              <div className="text-[10px] text-slate-400">Centered |&gt;&lt;| bowtie sockets &amp; printable key</div>
            </div>
            <input
              type="checkbox"
              checked={showConnector}
              onChange={(e) => onConfigChange({ showHexConnector: e.target.checked })}
              className="rounded border-slate-700 text-cyan-500 w-4 h-4 cursor-pointer"
            />
          </label>

          {showConnector && (
            <div className="space-y-2.5 p-2.5 bg-slate-950/40 rounded-lg border border-slate-800/80">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Pocket Depth</span>
                  <span className="font-mono text-cyan-300">{cDepth.toFixed(1)} mm</span>
                </div>
                <input
                  type="range"
                  min={4.5}
                  max={14.0}
                  step={0.5}
                  value={cDepth}
                  onChange={(e) => onConfigChange({ hexConnectorDepth: Number(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Neck / Flare Width</span>
                  <span className="font-mono text-cyan-300">{cNeck.toFixed(1)} / {cWidth.toFixed(1)} mm</span>
                </div>
                <input
                  type="range"
                  min={3.0}
                  max={10.0}
                  step={0.5}
                  value={cNeck}
                  onChange={(e) => onConfigChange({ hexConnectorNeck: Number(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Fit Clearance Tolerance</span>
                  <span className="font-mono text-cyan-300">{cTol.toFixed(2)} mm</span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.30}
                  step={0.05}
                  value={cTol}
                  onChange={(e) => onConfigChange({ hexConnectorTolerance: Number(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>

              {onExportDucktailKey && (
                <button
                  type="button"
                  onClick={onExportDucktailKey}
                  className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 border border-cyan-500/40 rounded-lg text-xs font-semibold text-cyan-300 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Standalone Bowtie Key (.STL)</span>
                </button>
              )}
            </div>
          )}

          {supportsSplitExplode && (
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between items-center text-[11px]">
                <span className="text-slate-300 font-medium flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-amber-400" />
                  <span>AMS Exploded Lift</span>
                </span>
                <span className="font-mono text-amber-300 font-bold">{config.explodedLift} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={45}
                step={1}
                value={config.explodedLift}
                onChange={(e) => onConfigChange({ explodedLift: Number(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>
          )}
        </>
      )}
    </div>
  );
};
