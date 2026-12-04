/**
 * systems/lattice/configurator.tsx
 * Configurator Frontend UI sections for the Truchet Fin Lattice Wall Tile System.
 */

import React from 'react';
import * as THREE from 'three';
import { Box, Dices, Download, Grid, Layers, Paintbrush, RotateCcw, Sparkles } from 'lucide-react';
import { LatticePatternType } from '../../types/grid';
import { validateAndRepairMeshes } from '../../utils/meshRepair';
import { exportToStlBinary } from '../../utils/stlExporter';
import { ConfiguratorSectionProps } from '../types';
import {
  createLatticeCrossConnectorGeometry,
  createLatticeEdgeConnectorGeometry,
  getLatticeParams,
} from './generator';
import { AmsSplitControl } from '../../components/shared/AmsSplitControl';

const PATTERN_OPTIONS: Array<{
  id: LatticePatternType;
  label: string;
  desc: string;
}> = [
  { id: 'diagonal', label: 'Diagonal', desc: '45° corner-to-corner fins' },
  { id: 'chevron', label: 'Chevron', desc: '90° mitred L-bend fins' },
  { id: 'arc', label: 'Quarter-Arc', desc: 'Concentric 90° curved rings' },
  { id: 'straight', label: 'Straight', desc: 'Parallel louvre slats' },
];

const PatternPreviewGlyph: React.FC<{ pattern: LatticePatternType }> = ({ pattern }) => {
  return (
    <svg viewBox="0 0 36 36" className="w-8 h-8 stroke-current fill-none shrink-0" strokeWidth="1.8">
      <rect x="2" y="2" width="32" height="32" rx="2" strokeOpacity="0.4" />
      {pattern === 'diagonal' && (
        <>
          <line x1="10" y1="2" x2="2" y2="10" />
          <line x1="20" y1="2" x2="2" y2="20" />
          <line x1="30" y1="2" x2="2" y2="30" />
          <line x1="34" y1="8" x2="8" y2="34" />
          <line x1="34" y1="18" x2="18" y2="34" />
          <line x1="34" y1="28" x2="28" y2="34" />
        </>
      )}
      {pattern === 'chevron' && (
        <>
          <polyline points="8,34 8,8 34,8" />
          <polyline points="15,34 15,15 34,15" />
          <polyline points="22,34 22,22 34,22" />
          <polyline points="29,34 29,29 34,29" />
        </>
      )}
      {pattern === 'arc' && (
        <>
          <path d="M8,34 A26,26 0 0,1 34,8" />
          <path d="M15,34 A19,19 0 0,1 34,15" />
          <path d="M22,34 A12,12 0 0,1 34,22" />
          <path d="M29,34 A5,5 0 0,1 34,29" />
        </>
      )}
      {pattern === 'straight' && (
        <>
          <line x1="2" y1="8" x2="34" y2="8" />
          <line x1="2" y1="14.5" x2="34" y2="14.5" />
          <line x1="2" y1="21.5" x2="34" y2="21.5" />
          <line x1="2" y1="28" x2="34" y2="28" />
        </>
      )}
    </svg>
  );
};

export const LatticeDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getLatticeParams(config);

  const updateMetrics = (
    cols: number,
    rows: number,
    tileSize: number,
    gap: number
  ) => {
    onConfigChange({
      latticeCols: cols,
      latticeRows: rows,
      latticeTileSize: tileSize,
      latticeGap: gap,
      dimensions: {
        ...config.dimensions,
        width: tileSize,
        depth: tileSize,
        pitch: tileSize,
      },
    });
  };

  return (
    <>
      {/* Wall Grid Matrix (Cols x Rows) */}
      <div className="space-y-2 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium flex items-center gap-1.5">
            <Grid className="w-3.5 h-3.5 text-cyan-400" />
            <span>Wall Grid Matrix</span>
          </span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {p.cols}×{p.rows} ({p.cols * p.rows} Tiles)
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Columns</span>
              <span className="font-mono text-white font-bold">{p.cols}</span>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {[1, 2, 3, 4, 5, 6].map((c) => (
                <button
                  key={`c-${c}`}
                  type="button"
                  onClick={() => updateMetrics(c, p.rows, p.tileSize, p.gap)}
                  className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                    p.cols === c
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
              <span className="font-mono text-white font-bold">{p.rows}</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((r) => (
                <button
                  key={`r-${r}`}
                  type="button"
                  onClick={() => updateMetrics(p.cols, r, p.tileSize, p.gap)}
                  className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                    p.rows === r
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

        <div className="flex justify-between text-[10px] text-slate-500 font-mono pt-1 border-t border-slate-800/70">
          <span>
            Wall: {(p.cols * p.tileSize + (p.cols - 1) * p.gap).toFixed(0)} ×{' '}
            {(p.rows * p.tileSize + (p.rows - 1) * p.gap).toFixed(0)} mm
          </span>
          <span className="text-cyan-400">4×2 ★ Default</span>
        </div>
      </div>

      {/* Backing Support Architecture: Open Frame vs Solid Plate */}
      <div className="space-y-2 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Tile Backing Style</span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 uppercase font-bold">
            {p.backingMode === 'open' ? 'Hollow Grille' : 'Solid Plate'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onConfigChange({ latticeBackingMode: 'open' })}
            className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
              p.backingMode === 'open'
                ? 'bg-cyan-500/15 border-cyan-400 text-white shadow-md shadow-cyan-500/10'
                : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold text-xs">
              <Layers className="w-3.5 h-3.5 text-cyan-400" />
              <span>Open Frame</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-1 leading-tight">
              Hollow pass-through grille with outer frame border &amp; wall shadow reveal.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onConfigChange({ latticeBackingMode: 'solid' })}
            className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
              p.backingMode === 'solid'
                ? 'bg-amber-400/15 border-amber-400 text-white shadow-md shadow-amber-500/10'
                : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold text-xs">
              <Box className="w-3.5 h-3.5 text-amber-400" />
              <span>Solid Plate</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-1 leading-tight">
              Acoustic backing floor beneath raised fins for easy wall mounting.
            </p>
          </button>
        </div>
      </div>

      {/* Single Square Tile Size */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Tile Footprint Size</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {p.tileSize} × {p.tileSize} mm
          </span>
        </div>
        <input
          type="range"
          min={80}
          max={250}
          step={5}
          value={p.tileSize}
          onChange={(e) => updateMetrics(p.cols, p.rows, Number(e.target.value), p.gap)}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-5 gap-1 pt-1">
          {[100, 120, 140, 180, 220].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => updateMetrics(p.cols, p.rows, s, p.gap)}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                p.tileSize === s
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {s}{s === 140 ? '★' : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Seam Reveal Gap */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Seam Reveal Gap</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums">
            {p.gap.toFixed(2)} mm
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={2.0}
          step={0.1}
          value={p.gap}
          onChange={(e) => updateMetrics(p.cols, p.rows, p.tileSize, Number(e.target.value))}
          className="w-full cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-500 font-mono">
          <span>0.0 mm (Flush)</span>
          <span className="text-cyan-400 font-semibold">0.4 mm (Default)</span>
          <span>2.0 mm</span>
        </div>
      </div>
    </>
  );
};

export const LatticeModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getLatticeParams(config);
  const crossCount = Math.max(0, (p.cols - 1) * (p.rows - 1));
  const edgeCount = 2 * Math.max(0, p.cols - 1) + 2 * Math.max(0, p.rows - 1);

  const exportSingleClip = (kind: '4way' | '2way') => {
    const geom =
      kind === '4way'
        ? createLatticeCrossConnectorGeometry(p.gap, p.armLen, p.armWidth, p.hSlot, p.cTol)
        : createLatticeEdgeConnectorGeometry(p.gap, p.armLen, p.armWidth, p.hSlot, p.cTol);
    const mesh = new THREE.Mesh(geom);
    const { repairedMeshes } = validateAndRepairMeshes([mesh]);
    const filename =
      kind === '4way'
        ? `norholm_lattice_4way_cross_clip_tol_${p.cTol.toFixed(2)}mm.stl`
        : `norholm_lattice_2way_boundary_clip_tol_${p.cTol.toFixed(2)}mm.stl`;
    exportToStlBinary(repairedMeshes, filename);
    geom.dispose();
    repairedMeshes.forEach((m) => m.geometry.dispose());
  };

  if (config.mode === 'standard') {
    return (
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800 text-[11px] text-slate-400 space-y-1.5">
        <div className="flex items-center gap-2 text-white font-semibold">
          <span className="font-mono text-amber-400 text-xs">[+]</span>
          <span>Corner Connectors Disabled</span>
        </div>
        <p className="leading-snug">
          <strong className="text-slate-300">Standard Smooth-Corner Mode</strong> is active. Tiles have clean square corners without pocket sockets or joinery clips.
        </p>
        <p className="text-[10px] text-cyan-400">
          Switch to <strong className="underline">Modular Mode</strong> in the top bar to enable 4-Way Interior Cross (+) and 2-Way Exterior Boundary (T) corner connectors.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-mono text-cyan-400 font-bold text-sm">[+ / T]</span>
            <div>
              <div className="font-semibold text-white">4-Way Cross &amp; 2-Way Boundary Clips</div>
              <div className="text-[10px] text-cyan-300 font-mono">
                Required: {crossCount}× Cross (+) · {edgeCount}× Boundary (T)
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={config.showHexConnector ?? true}
            onChange={(e) => onConfigChange({ showHexConnector: e.target.checked })}
            className="rounded border-slate-700 text-cyan-500"
          />
        </div>

        <p className="text-[11px] text-slate-400 leading-snug">
          <strong className="text-sky-400">4-Way Cross (+)</strong> locks four interior tile corners together, while the flush{' '}
          <strong className="text-amber-400">2-Way Boundary (T)</strong> clip joins pairs along the outer perimeter with zero outside overhang.
        </p>

        {(config.showHexConnector ?? true) && (
          <div className="space-y-2.5 pt-1 border-t border-slate-800/80">
            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Arm Reach Into Tile</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {p.armLen.toFixed(1)} mm
                </span>
              </div>
              <input
                type="range"
                min={6}
                max={18}
                step={0.5}
                value={p.armLen}
                onChange={(e) => onConfigChange({ latticeConnectorArmLen: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Clip Arm Thickness</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {p.armWidth.toFixed(1)} mm
                </span>
              </div>
              <input
                type="range"
                min={3}
                max={8}
                step={0.2}
                value={p.armWidth}
                onChange={(e) => onConfigChange({ latticeConnectorArmWidth: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Socket Pocket Depth</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {p.hSlot.toFixed(1)} mm
                </span>
              </div>
              <input
                type="range"
                min={3}
                max={12}
                step={0.5}
                value={config.latticeConnectorHeight ?? 6}
                onChange={(e) => onConfigChange({ latticeConnectorHeight: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Clip Fit Tolerance</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  ±{p.cTol.toFixed(2)} mm
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.30}
                step={0.01}
                value={p.cTol}
                onChange={(e) => onConfigChange({ latticeConnectorTolerance: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                <span>0.05 mm (Tight)</span>
                <span className="text-cyan-400 font-bold">0.15 mm (Std)</span>
                <span>0.30 mm (Loose)</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => exportSingleClip('4way')}
                className="py-1.5 px-2 bg-slate-900 hover:bg-slate-800 text-sky-400 border border-sky-500/30 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>4-Way (+) STL</span>
              </button>

              <button
                type="button"
                onClick={() => exportSingleClip('2way')}
                className="py-1.5 px-2 bg-slate-900 hover:bg-slate-800 text-amber-400 border border-amber-500/30 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>2-Way (T) STL</span>
              </button>
            </div>

            {onExportDucktailKey && (
              <button
                type="button"
                onClick={onExportDucktailKey}
                className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-cyan-400 hover:text-cyan-300 border border-cyan-500/30 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Connector Kit (+ &amp; T) STL</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const LatticeReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getLatticeParams(config);

  return (
    <div className="space-y-3.5">
      {/* Active Pattern Selector & Brush Toggle */}
      <div className="p-3 bg-gradient-to-br from-cyan-950/35 to-slate-950/70 rounded-xl border border-cyan-500/30 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Paintbrush className="w-3.5 h-3.5 text-cyan-400" />
            <span>Active Tile Motif</span>
          </span>
          <span className="text-[10px] font-mono text-cyan-300 font-bold uppercase bg-cyan-500/15 px-2 py-0.5 rounded border border-cyan-500/30">
            {p.activePattern}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {PATTERN_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() =>
                onConfigChange({
                  latticeActivePattern: opt.id,
                  toolMode: 'pattern',
                })
              }
              className={`p-2 rounded-lg border text-left transition-all flex items-center gap-2 cursor-pointer ${
                p.activePattern === opt.id
                  ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-sm'
                  : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
              }`}
            >
              <PatternPreviewGlyph pattern={opt.id} />
              <div className="min-w-0">
                <div className="text-xs font-bold leading-tight">{opt.label}</div>
                <div className="text-[9px] text-slate-400 leading-tight truncate">{opt.desc}</div>
              </div>
            </button>
          ))}
        </div>

        <p className="text-[10px] text-slate-400 leading-snug">
          Selecting a motif activates <strong className="text-cyan-300">Paint Pattern</strong> mode — click any 3D tile to stamp this motif, or switch back to <strong className="text-white">Rotate (+90°)</strong> in the top toolbar.
        </p>
      </div>

      {/* Edge Fin Count (3 to 10) */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Fin Ports Per Edge</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {p.finCount} fins (~{(p.tileSize / p.finCount).toFixed(1)}mm pitch)
          </span>
        </div>
        <input
          type="range"
          min={3}
          max={10}
          step={1}
          value={p.finCount}
          onChange={(e) => onConfigChange({ latticeFinCount: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
        <div className="grid grid-cols-4 gap-1 pt-1">
          {[3, 5, 7, 9].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onConfigChange({ latticeFinCount: c })}
              className={`py-1 text-[10px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                p.finCount === c
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500/50 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {c}{c === 5 ? '★' : ''} Fins
            </button>
          ))}
        </div>
      </div>

      {/* Fin Wall Thickness (1.6 to 4.0mm) */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Fin Slat Thickness</span>
          <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
            {p.finThickness.toFixed(1)} mm
          </span>
        </div>
        <input
          type="range"
          min={1.6}
          max={4.0}
          step={0.2}
          value={p.finThickness}
          onChange={(e) => onConfigChange({ latticeFinThickness: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
      </div>

      {/* Fin Depth / Projection Height (10 to 35mm) */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Fin Relief Depth</span>
          <span className="font-mono text-amber-400 font-bold tabular-nums text-sm">
            {p.finHeight.toFixed(1)} mm
          </span>
        </div>
        <input
          type="range"
          min={10}
          max={35}
          step={1}
          value={p.finHeight}
          onChange={(e) => onConfigChange({ latticeFinHeight: Number(e.target.value) })}
          className="w-full cursor-pointer"
        />
      </div>

      {/* Solid Backing Plate Thickness (visible when Solid Plate mode active) */}
      {p.backingMode === 'solid' && (
        <div className="p-3 bg-slate-950/60 rounded-lg border border-amber-500/30 space-y-2">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-white">Backing Plate Thickness</span>
            <span className="font-mono text-amber-400 font-bold tabular-nums text-sm">
              {p.baseThickness.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={2}
            max={12}
            step={0.5}
            value={config.latticeBaseThickness ?? 4}
            onChange={(e) => onConfigChange({ latticeBaseThickness: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-mono">
            <span>Total Depth: {p.totalHeight.toFixed(1)} mm</span>
            {p.hasConnector && (
              <span className="text-cyan-400">Min {(p.hSlot + 1.5).toFixed(1)}mm for clips</span>
            )}
          </div>
        </div>
      )}

      <AmsSplitControl
        splitMode={config.amsSplitMode ?? 'unified'}
        baseColor={config.amsBaseColor ?? '#cbd5e1'}
        reliefLabel="Base + Fin Lattice"
        onChangeSplitMode={(amsSplitMode) => onConfigChange({ amsSplitMode })}
        onChangeBaseColor={(amsBaseColor) => onConfigChange({ amsBaseColor })}
      />
    </div>
  );
};

export const LatticePresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onApplyAnglePattern,
}) => {
  return (
    <div className="space-y-2.5">
      <button
        type="button"
        onClick={() => onApplyAnglePattern && onApplyAnglePattern('random')}
        className="w-full px-3 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 cursor-pointer"
      >
        <Dices className="w-4 h-4 text-slate-950" />
        <span>Shuffle Motifs &amp; 90° Rotations</span>
      </button>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('rotate-cw')}
          className="py-1.5 px-2 bg-slate-950 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-800 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3 text-cyan-400" />
          <span>Rotate All +90°</span>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('invert')}
          className="py-1.5 px-2 bg-slate-950 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-800 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3 h-3 text-amber-400" />
          <span>Flip All 180°</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('gallery')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Gallery Wave ★</div>
          <div className="text-[10px] text-slate-400">Framed diagonals + arc waves</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('spiral')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Concentric Rosettes</div>
          <div className="text-[10px] text-slate-400">Flowing 2×2 arc rings</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('chevron')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Chevron Horizon</div>
          <div className="text-[10px] text-slate-400">Zig-zag &amp; diamond bends</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('checker')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Woven Grille</div>
          <div className="text-[10px] text-slate-400">Diagonal + straight louvres</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('pyramid')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Diamond Echo</div>
          <div className="text-[10px] text-slate-400">Bordered radial chevron</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('uniform')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Align All 0°</div>
          <div className="text-[10px] text-slate-400">Reset tile orientations</div>
        </button>
      </div>
    </div>
  );
};
