/**
 * systems/bauhaus/configurator.tsx
 * Configurator Frontend UI sections for Geometric Relief Blocks
 * featuring 6 normalized [0..1] building-block primitives, live X/Y/Size/Rotation/Relief
 * tile editing, two-tone AMS base filament selection, and 4-sided bowtie joinery.
 */

import React from 'react';
import {
  Dices,
  Download,
  Grid,
  Layers,
  Paintbrush,
  RotateCcw,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { BauhausShapeType } from '../../types/grid';
import { ALL_FILAMENT_COLORS } from '../../utils/cadPrimitives';
import { ConfiguratorSectionProps } from '../types';
import { BAUHAUS_DEFAULT_BASE_COLOR } from './defaults';
import { getBauhausParams } from './generator';

const SHAPE_OPTIONS: Array<{
  id: BauhausShapeType;
  label: string;
  desc: string;
}> = [
  { id: 'circle', label: 'Circle', desc: 'Normalized radius 0.25' },
  { id: 'semicircle', label: 'Semicircle', desc: 'Half-disc dome wedge' },
  { id: 'quarter', label: 'Quarter-Circle', desc: '90° corner arc wedge' },
  { id: 'triangle', label: 'Triangle', desc: 'Diagonal right wedge' },
  { id: 'rectangle', label: 'Rectangle', desc: 'Crisp monolith block' },
  { id: 'bars', label: 'Parallel Bars', desc: 'Repeated linear slats' },
];

const ShapeGlyph: React.FC<{ shape: BauhausShapeType }> = ({ shape }) => (
  <svg viewBox="0 0 36 36" className="w-8 h-8 stroke-current fill-none shrink-0" strokeWidth="1.6">
    <rect x="2" y="2" width="32" height="32" rx="2" strokeOpacity="0.35" />
    {shape === 'circle' && (
      <circle cx="18" cy="18" r="9" fill="currentColor" fillOpacity="0.22" />
    )}
    {shape === 'semicircle' && (
      <path
        d="M6,24 A12,12 0 0,1 30,24 Z"
        fill="currentColor"
        fillOpacity="0.22"
      />
    )}
    {shape === 'quarter' && (
      <path
        d="M6,30 L6,8 A22,22 0 0,1 28,30 Z"
        fill="currentColor"
        fillOpacity="0.22"
      />
    )}
    {shape === 'triangle' && (
      <polygon
        points="6,30 30,30 30,6"
        fill="currentColor"
        fillOpacity="0.22"
      />
    )}
    {shape === 'rectangle' && (
      <rect
        x="9"
        y="6"
        width="18"
        height="24"
        rx="1"
        fill="currentColor"
        fillOpacity="0.22"
      />
    )}
    {shape === 'bars' && (
      <>
        <rect x="7" y="6" width="3.5" height="24" fill="currentColor" fillOpacity="0.28" />
        <rect x="13" y="6" width="3.5" height="24" fill="currentColor" fillOpacity="0.28" />
        <rect x="19" y="6" width="3.5" height="24" fill="currentColor" fillOpacity="0.28" />
        <rect x="25" y="6" width="3.5" height="24" fill="currentColor" fillOpacity="0.28" />
      </>
    )}
  </svg>
);

export const BauhausDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getBauhausParams(config);

  const updateMetrics = (cols: number, rows: number, tileSize: number, gap: number) => {
    onConfigChange({
      bauhausCols: cols,
      bauhausRows: rows,
      bauhausTileSize: tileSize,
      bauhausGap: gap,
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
      {/* Wall Grid Matrix */}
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
                  key={`bh-c-${c}`}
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
                  key={`bh-r-${r}`}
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
          <span className="text-cyan-400">4×4 ★ Default</span>
        </div>
      </div>

      {/* Tile Footprint Size (scales normalized 0..1 shapes proportionally) */}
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
          {[100, 120, 150, 180, 220].map((s) => (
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
              {s}{s === 150 ? '★' : ''}
            </button>
          ))}
        </div>
        <div className="text-[10px] text-slate-400 leading-snug">
          Normalized <span className="font-mono text-cyan-300">[0..1]</span> shapes scale automatically (e.g. Circle r=0.25 → {(0.25 * p.tileSize).toFixed(1)}mm).
        </div>
      </div>

      {/* Grout Seam Reveal Gap */}
      <div className="space-y-1.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
        <div className="flex justify-between items-center">
          <span className="text-slate-300 font-medium">Grout Seam Reveal Gap</span>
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
          <span className="text-cyan-400 font-semibold">0.4 mm (Architectural)</span>
          <span>2.0 mm</span>
        </div>
      </div>
    </>
  );
};

export const BauhausModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getBauhausParams(config);
  const totalSeamKeys = Math.max(0, (p.cols - 1) * p.rows + p.cols * (p.rows - 1));

  if (config.mode === 'standard') {
    return (
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800 text-[11px] text-slate-400 space-y-1.5">
        <div className="flex items-center gap-2 text-white font-semibold">
          <span className="font-mono text-amber-400 text-xs">|&gt;&lt;|</span>
          <span>Dovetail Connectors Disabled</span>
        </div>
        <p className="leading-snug">
          <strong className="text-slate-300">Standard Smooth-Edge Mode</strong> is active. Tiles have clean straight perimeter walls for direct wall mounting with zero edge slots.
        </p>
        <p className="text-[10px] text-cyan-400">
          Switch to <strong className="underline">Modular Mode</strong> in the top bar to enable 4-sided edge dovetail slots and the standalone bowtie key.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-mono text-cyan-400 font-bold text-sm tracking-wider">|&gt;&lt;|</span>
            <div>
              <div className="font-semibold text-white">4-Sided Edge Slots &amp; Bowtie Key</div>
              <div className="text-[10px] text-cyan-300 font-mono">
                Required Keys for {p.cols}×{p.rows}: {totalSeamKeys}×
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
          Centered female dovetail pocket on all 4 vertical edges lets rotated sibling tiles (0°/90°/180°/270°) lock flush with invisible rear joinery.
        </p>

        {(config.showHexConnector ?? true) && (
          <div className="space-y-2.5 pt-1 border-t border-slate-800/80">
            <div className="space-y-1 p-2 bg-slate-900/70 rounded border border-cyan-500/25">
              <div className="flex justify-between text-xs items-center">
                <span className="text-cyan-300 font-semibold flex items-center gap-1">
                  <Layers className="w-3 h-3" />
                  <span>Inspect Seams &amp; 2-Tone Split</span>
                </span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {((config.explodedLift ?? 0) * 0.25).toFixed(1)} mm
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={48}
                step={2}
                value={config.explodedLift ?? 0}
                onChange={(e) => onConfigChange({ explodedLift: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Pocket Depth Into Side</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {p.cDepth.toFixed(1)} mm
                </span>
              </div>
              <input
                type="range"
                min={4}
                max={15}
                step={0.5}
                value={config.hexConnectorDepth ?? 8}
                onChange={(e) => onConfigChange({ hexConnectorDepth: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Neck Width at Seam</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {p.cNeck.toFixed(1)} mm
                </span>
              </div>
              <input
                type="range"
                min={3}
                max={10}
                step={0.5}
                value={config.hexConnectorNeck ?? 6}
                onChange={(e) => onConfigChange({ hexConnectorNeck: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Dovetail Base Width</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {p.cWidth.toFixed(1)} mm
                </span>
              </div>
              <input
                type="range"
                min={8}
                max={24}
                step={0.5}
                value={config.hexConnectorWidth ?? 14}
                onChange={(e) => onConfigChange({ hexConnectorWidth: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Slot Height from Bottom</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {p.cHeight.toFixed(1)} mm
                </span>
              </div>
              <input
                type="range"
                min={3}
                max={12}
                step={0.5}
                value={config.hexConnectorHeight ?? 5.5}
                onChange={(e) => onConfigChange({ hexConnectorHeight: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-300">Key Fit Clearance Tolerance</span>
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
                onChange={(e) => onConfigChange({ hexConnectorTolerance: Number(e.target.value) })}
                className="w-full cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                <span>0.05 mm (Tight)</span>
                <span className="text-cyan-400 font-bold">0.15 mm (Std)</span>
                <span>0.30 mm (Loose)</span>
              </div>
            </div>

            {onExportDucktailKey && (
              <button
                type="button"
                onClick={onExportDucktailKey}
                className="w-full mt-2 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-cyan-400 hover:text-cyan-300 border border-cyan-500/30 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Bowtie Key (|&gt;&lt;|) STL</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const BauhausReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  cells,
  onConfigChange,
  onUpdateCell,
  onUpdateAllCells,
}) => {
  const p = getBauhausParams(config);
  const selectedCell =
    cells?.find((c) => c.id === p.selectedCellId) ?? cells?.[0];
  const selShape: BauhausShapeType = selectedCell?.bauhausShape ?? 'quarter';
  const selNx = selectedCell?.bauhausNx ?? 0.5;
  const selNy = selectedCell?.bauhausNy ?? 0.5;
  const selSize = selectedCell?.bauhausSize ?? 1.0;
  const selDir = ((selectedCell?.angleDirection ?? 0) % 4 + 4) % 4;
  const selRelief = selectedCell?.bauhausRelief ?? p.relief;
  const selBars = selectedCell?.bauhausBarCount ?? 4;

  const baseColorSwatches = [
    { name: 'Cool Slate', hex: BAUHAUS_DEFAULT_BASE_COLOR },
    { name: 'Light Gray', hex: '#e2e8f0' },
    { name: 'Warm Limestone', hex: '#e7e5e4' },
    { name: 'Architectural Slate', hex: '#334155' },
    { name: 'Obsidian Matte', hex: '#0f172a' },
    ...ALL_FILAMENT_COLORS.slice(0, 4).map((c) => ({ name: c.name, hex: c.hex })),
  ];

  return (
    <div className="space-y-3.5">
      {/* 6 Building Block Brush Selector */}
      <div className="p-3 bg-gradient-to-br from-amber-950/35 to-slate-950/70 rounded-xl border border-amber-500/30 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Paintbrush className="w-3.5 h-3.5 text-amber-400" />
            <span>Building-Block Brush</span>
          </span>
          <span className="text-[10px] font-mono text-amber-300 font-bold uppercase bg-amber-500/15 px-2 py-0.5 rounded border border-amber-500/30">
            {p.activeShape}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {SHAPE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() =>
                onConfigChange({
                  bauhausActiveShape: opt.id,
                  toolMode: 'pattern',
                })
              }
              className={`p-2 rounded-lg border text-left transition-all flex items-center gap-2 cursor-pointer ${
                p.activeShape === opt.id
                  ? 'bg-amber-500/20 border-amber-400 text-white shadow-sm'
                  : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
              }`}
            >
              <ShapeGlyph shape={opt.id} />
              <div className="min-w-0">
                <div className="text-xs font-bold leading-tight">{opt.label}</div>
                <div className="text-[9px] text-slate-400 leading-tight truncate">{opt.desc}</div>
              </div>
            </button>
          ))}
        </div>

        <p className="text-[10px] text-slate-400 leading-snug">
          Clicking a building block activates <strong className="text-amber-300">Assign Shape</strong> mode — click any 3D tile to stamp it and inspect its normalized parameters below.
        </p>
      </div>

      {/* Selected Tile Normalized Primitive Editor (0..1 Space) */}
      {selectedCell && onUpdateCell && (
        <div className="p-3 bg-slate-950/75 rounded-xl border border-cyan-500/30 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white text-xs flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-cyan-400" />
              <span>
                Selected Tile [{selectedCell.col + 1}, {selectedCell.row + 1}]
              </span>
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateCell(selectedCell.id, {
                  bauhausNx: 0.5,
                  bauhausNy: 0.5,
                  bauhausSize: 1.0,
                  bauhausRelief: undefined,
                  bauhausBarCount: 4,
                  angleDirection: 0,
                })
              }
              className="px-2 py-0.5 text-[10px] font-mono bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700 rounded cursor-pointer"
            >
              Reset Tile
            </button>
          </div>

          {/* Per-Tile Primitive Switcher */}
          <div className="grid grid-cols-3 gap-1">
            {SHAPE_OPTIONS.map((opt) => (
              <button
                key={`sel-${opt.id}`}
                type="button"
                onClick={() => onUpdateCell(selectedCell.id, { bauhausShape: opt.id })}
                className={`py-1 px-1.5 text-[10px] font-semibold rounded border transition-colors cursor-pointer truncate ${
                  selShape === opt.id
                    ? 'bg-cyan-500/25 text-cyan-300 border-cyan-400 font-bold'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Normalized X & Y Sliders */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300">Norm X</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {selNx.toFixed(2)} ({Math.round(selNx * p.tileSize)}mm)
                </span>
              </div>
              <input
                type="range"
                min={0.15}
                max={0.85}
                step={0.01}
                value={selNx}
                onChange={(e) =>
                  onUpdateCell(selectedCell.id, { bauhausNx: Number(e.target.value) })
                }
                className="w-full cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300">Norm Y</span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {selNy.toFixed(2)} ({Math.round(selNy * p.tileSize)}mm)
                </span>
              </div>
              <input
                type="range"
                min={0.15}
                max={0.85}
                step={0.01}
                value={selNy}
                onChange={(e) =>
                  onUpdateCell(selectedCell.id, { bauhausNy: Number(e.target.value) })
                }
                className="w-full cursor-pointer"
              />
            </div>
          </div>

          {/* Normalized Size */}
          <div className="space-y-1">
            <div className="flex justify-between text-xs items-center">
              <span className="text-slate-300">Normalized Size Scale</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">
                {selSize.toFixed(2)}×{' '}
                {selShape === 'circle'
                  ? `(r=${(0.25 * selSize).toFixed(2)} / ${(0.25 * selSize * p.tileSize).toFixed(1)}mm)`
                  : `(${Math.round(0.86 * selSize * p.tileSize)}mm)`}
              </span>
            </div>
            <input
              type="range"
              min={0.40}
              max={1.40}
              step={0.02}
              value={selSize}
              onChange={(e) =>
                onUpdateCell(selectedCell.id, { bauhausSize: Number(e.target.value) })
              }
              className="w-full cursor-pointer"
            />
          </div>

          {/* Discrete 90° Rotation */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-300">
              <span>Tile Rotation</span>
              <span className="font-mono text-cyan-400 font-bold">{selDir * 90}°</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[0, 1, 2, 3].map((d) => (
                <button
                  key={`rot-${d}`}
                  type="button"
                  onClick={() => onUpdateCell(selectedCell.id, { angleDirection: d })}
                  className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                    selDir === d
                      ? 'bg-cyan-500/25 text-cyan-300 border-cyan-400 font-bold'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  {d * 90}°
                </button>
              ))}
            </div>
          </div>

          {/* Selected Tile Relief Override */}
          <div className="space-y-1">
            <div className="flex justify-between text-xs items-center">
              <span className="text-slate-300">Tile Relief Height</span>
              <span className="font-mono text-amber-400 font-bold tabular-nums">
                {selRelief.toFixed(1)} mm
              </span>
            </div>
            <input
              type="range"
              min={2.0}
              max={16.0}
              step={0.5}
              value={selRelief}
              onChange={(e) =>
                onUpdateCell(selectedCell.id, { bauhausRelief: Number(e.target.value) })
              }
              className="w-full cursor-pointer"
            />
          </div>

          {/* Bar Count when 'bars' is selected */}
          {selShape === 'bars' && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Parallel Bar Count</span>
                <span className="font-mono text-cyan-400 font-bold">{selBars} bars</span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {[2, 3, 4, 5, 6].map((cnt) => (
                  <button
                    key={`bar-${cnt}`}
                    type="button"
                    onClick={() => onUpdateCell(selectedCell.id, { bauhausBarCount: cnt })}
                    className={`py-1 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                      selBars === cnt
                        ? 'bg-cyan-500/25 text-cyan-300 border-cyan-400 font-bold'
                        : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Two-Tone AMS Base Backing Filament Color */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">AMS Base Slab Filament</span>
          <span className="text-[10px] font-mono text-slate-400 uppercase">{p.baseColor}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {baseColorSwatches.map((sw) => (
            <button
              key={`base-${sw.hex}`}
              type="button"
              onClick={() => onConfigChange({ bauhausBaseColor: sw.hex })}
              title={`Base Slab: ${sw.name}`}
              className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                p.baseColor.toLowerCase() === sw.hex.toLowerCase()
                  ? 'scale-110 border-white ring-2 ring-cyan-400'
                  : 'border-slate-700 hover:scale-105'
              }`}
              style={{ backgroundColor: sw.hex }}
            />
          ))}
        </div>
        <div className="text-[10px] text-slate-400 leading-snug">
          Base slab uses its own AMS material body separate from each tile&apos;s raised primitive color.
        </div>
      </div>

      {/* Global Wall Default Relief & Top Edge Bevel */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2.5">
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-white">Default Wall Relief Height</span>
            <span className="font-mono text-amber-400 font-bold tabular-nums text-sm">
              {p.relief.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={2.0}
            max={16.0}
            step={0.5}
            value={p.relief}
            onChange={(e) => {
              const v = Number(e.target.value);
              onConfigChange({ bauhausRelief: v });
              if (onUpdateAllCells) {
                onUpdateAllCells({ bauhausRelief: undefined });
              }
            }}
            className="w-full cursor-pointer"
          />
        </div>

        <div className="space-y-1 pt-1 border-t border-slate-800/80">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-white">Top Edge Bevel Chamfer</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
              {p.bevel.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={0.0}
            max={2.0}
            step={0.1}
            value={p.bevel}
            onChange={(e) => onConfigChange({ bauhausBevel: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        <div className="space-y-1 pt-1 border-t border-slate-800/80">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-white">Base Backing Thickness</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums text-sm">
              {p.baseThickness.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={5.0}
            max={18.0}
            step={0.5}
            value={config.bauhausBaseThickness ?? 8.0}
            onChange={(e) => onConfigChange({ bauhausBaseThickness: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-mono">
            <span>Max Height: {p.totalHeight.toFixed(1)} mm</span>
            {p.hasConnector && (
              <span className="text-cyan-400">Min {(p.cHeight + 1.5).toFixed(1)}mm for clips</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const BauhausPresetsSection: React.FC<ConfiguratorSectionProps> = ({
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
        <span>Shuffle Blocks &amp; 90° Rotations</span>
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
          <div className="font-semibold text-white">Gallery Wall ★</div>
          <div className="text-[10px] text-slate-400">Curated 6-shape relief</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('spiral')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Quarter Medallions</div>
          <div className="text-[10px] text-slate-400">2×2 full disc clusters</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('chevron')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Twin Semicircles</div>
          <div className="text-[10px] text-slate-400">Alternating dome waves</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('checker')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Triangle &amp; Bars</div>
          <div className="text-[10px] text-slate-400">Diagonal + slat rhythm</div>
        </button>

        <button
          type="button"
          onClick={() => onApplyAnglePattern && onApplyAnglePattern('pyramid')}
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Circle &amp; Bar Frame</div>
          <div className="text-[10px] text-slate-400">Bar border + disc core</div>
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
