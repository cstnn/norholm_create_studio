/**
 * systems/wave/configurator.tsx
 * Configurator Frontend UI sections for the Parametric Wave Field Modular Wall System.
 */

import React from 'react';
import {
  Dices,
  Download,
  Grid,
  Layers,
  Paintbrush,
  Palette,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Waves,
} from 'lucide-react';
import {
  WaveContinuityMode,
  WaveReliefStyle,
  WaveSiblingPattern,
  WaveSplitMode,
  WaveType,
} from '../../types/grid';
import { ALL_FILAMENT_COLORS } from '../../utils/cadPrimitives';
import { ConfiguratorSectionProps } from '../types';
import { getWaveParams } from './generator';

const SIBLING_MOTIFS: Array<{
  id: WaveSiblingPattern;
  label: string;
  desc: string;
}> = [
  { id: 'diagonal', label: 'Diagonal', desc: '4-tile pinwheel wave' },
  { id: 'ripple', label: 'Corner Ripple', desc: 'Radial quadrant arcs' },
  { id: 'cross', label: 'Cross-Wave', desc: 'Woven interference grid' },
  { id: 'flow', label: 'S-Curve Flow', desc: 'Sweeping organic bend' },
];

const SiblingMotifGlyph: React.FC<{ pattern: WaveSiblingPattern }> = ({ pattern }) => (
  <svg viewBox="0 0 36 36" className="w-8 h-8 stroke-current fill-none shrink-0" strokeWidth="1.5">
    <rect x="2" y="2" width="32" height="32" rx="2" strokeOpacity="0.4" />
    {pattern === 'diagonal' && (
      <>
        <line x1="2" y1="12" x2="12" y2="2" />
        <line x1="2" y1="23" x2="23" y2="2" />
        <line x1="2" y1="34" x2="34" y2="2" />
        <line x1="13" y1="34" x2="34" y2="13" />
        <line x1="24" y1="34" x2="34" y2="24" />
      </>
    )}
    {pattern === 'ripple' && (
      <>
        <path d="M26,34 A8,8 0 0,1 34,26" />
        <path d="M19,34 A15,15 0 0,1 34,19" />
        <path d="M12,34 A22,22 0 0,1 34,12" />
        <path d="M5,34 A29,29 0 0,1 34,5" />
      </>
    )}
    {pattern === 'cross' && (
      <>
        <path d="M2,10 Q10,6 18,10 T34,10" />
        <path d="M2,20 Q10,16 18,20 T34,20" />
        <path d="M2,30 Q10,26 18,30 T34,30" />
        <path d="M10,2 Q14,10 10,18 T10,34" strokeOpacity="0.55" />
        <path d="M24,2 Q28,10 24,18 T24,34" strokeOpacity="0.55" />
      </>
    )}
    {pattern === 'flow' && (
      <>
        <path d="M2,10 C12,4 22,18 34,8" />
        <path d="M2,19 C12,13 22,27 34,17" />
        <path d="M2,28 C12,22 22,36 34,26" />
      </>
    )}
  </svg>
);

const ReliefStyleGlyph: React.FC<{ styleId: WaveReliefStyle }> = ({ styleId }) => (
  <svg viewBox="0 0 36 16" className="w-8 h-4 stroke-current fill-none mx-auto" strokeWidth="1.8">
    {styleId === 'raised' && <path d="M3,13 Q18,1 33,13" />}
    {styleId === 'recessed' && <path d="M3,3 Q18,15 33,3" />}
    {styleId === 'symmetric' && <path d="M3,9 Q10,2 18,8 T33,8" />}
    {styleId === 'layered' && (
      <>
        <path d="M4,13 L11,13 L11,9 L25,9 L25,5 L32,5" />
      </>
    )}
  </svg>
);

export const WaveDimensionsSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getWaveParams(config);

  const updateMetrics = (cols: number, rows: number, tileSize: number, gap: number) => {
    onConfigChange({
      waveCols: cols,
      waveRows: rows,
      waveTileSize: tileSize,
      waveGap: gap,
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
              <span className="font-mono text-white font-bold tabular-nums">{p.cols}</span>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {[1, 2, 3, 4, 5, 6].map((c) => (
                <button
                  key={`wv-c-${c}`}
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
              <span className="font-mono text-white font-bold tabular-nums">{p.rows}</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((r) => (
                <button
                  key={`wv-r-${r}`}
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

        <div className="flex justify-between text-[10px] text-slate-500 font-mono tabular-nums pt-1 border-t border-slate-800/70">
          <span>
            Wall: {(p.cols * p.tileSize + (p.cols - 1) * p.gap).toFixed(0)} ×{' '}
            {(p.rows * p.tileSize + (p.rows - 1) * p.gap).toFixed(0)} mm
          </span>
          <span className="text-cyan-400">3×3 ★ (450mm Default)</span>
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
        <div className="flex justify-between text-[10px] text-slate-500 font-mono tabular-nums">
          <span>0.0 mm (Flush)</span>
          <span className="text-cyan-400 font-semibold">0.4 mm (Architectural)</span>
          <span>2.0 mm</span>
        </div>
      </div>
    </>
  );
};

export const WaveModularSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
  onExportDucktailKey,
}) => {
  const p = getWaveParams(config);
  const totalSeamKeys = Math.max(0, (p.cols - 1) * p.rows + p.cols * (p.rows - 1));

  if (config.mode === 'standard') {
    return (
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800 text-[11px] text-slate-400 space-y-1.5">
        <div className="flex items-center gap-2 text-white font-semibold">
          <span className="font-mono text-amber-400 text-xs">|&gt;&lt;|</span>
          <span>Dovetail Connectors Disabled</span>
        </div>
        <p className="leading-snug">
          <strong className="text-slate-300">Standard Smooth-Edge Mode</strong> is active. Tiles have clean straight perimeter walls for direct wall mounting with zero edge pockets.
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
              <div className="text-[10px] text-cyan-300 font-mono tabular-nums">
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
          Centered female dovetail pocket on all 4 vertical edges lets adjacent tiles and rotated siblings (0°/90°/180°/270°) lock flush from behind.
        </p>

        {(config.showHexConnector ?? true) && (
          <div className="space-y-2.5 pt-1 border-t border-slate-800/80">
            {/* Inspect Seam Spread / Cap Lift */}
            <div className="space-y-1 p-2 bg-slate-900/70 rounded border border-cyan-500/25">
              <div className="flex justify-between text-xs items-center">
                <span className="text-cyan-300 font-semibold flex items-center gap-1">
                  <Layers className="w-3 h-3" />
                  <span>Exploded / Seam Inspect</span>
                </span>
                <span className="font-mono text-cyan-400 font-bold tabular-nums">
                  {((config.explodedLift ?? 0) * 0.25).toFixed(1)} mm gap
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
                max={10}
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

export const WaveReliefSection: React.FC<ConfiguratorSectionProps> = ({
  config,
  onConfigChange,
}) => {
  const p = getWaveParams(config);
  const waveTypes: Array<{ id: WaveType; label: string }> = [
    { id: 'sine', label: 'Sine' },
    { id: 'cosine', label: 'Cosine' },
    { id: 'multi', label: 'Multi-Wave' },
    { id: 'ripple', label: 'Ripple' },
    { id: 'cross', label: 'Cross-Wave' },
  ];
  const reliefStyles: Array<{ id: WaveReliefStyle; label: string }> = [
    { id: 'raised', label: 'Raised' },
    { id: 'recessed', label: 'Recessed' },
    { id: 'symmetric', label: 'Symmetric' },
    { id: 'layered', label: 'Layered' },
  ];
  const baseSwatches = [
    { name: 'Cool Slate', hex: '#cbd5e1' },
    { name: 'Light Gray', hex: '#e2e8f0' },
    { name: 'Warm Stone', hex: '#d6d3d1' },
    { name: 'Graphite Slate', hex: '#334155' },
    { name: 'Obsidian', hex: '#1e293b' },
    ...ALL_FILAMENT_COLORS.slice(0, 3),
  ];

  return (
    <div className="space-y-3.5">
      {/* 1. Continuity Engine Switcher: Global Wave Field vs Rotatable Siblings */}
      <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/90 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white text-xs flex items-center gap-1.5">
            <Waves className="w-3.5 h-3.5 text-cyan-400" />
            <span>Tile Continuity Mode</span>
          </span>
          <span className="text-[10px] font-mono text-cyan-400 uppercase font-bold">
            {p.continuityMode}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-800">
          {(
            [
              { id: 'global', label: 'Global Wave Field' },
              { id: 'rotatable', label: 'Rotatable Siblings' },
            ] as Array<{ id: WaveContinuityMode; label: string }>
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onConfigChange({ waveContinuityMode: opt.id })}
              className={`py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                p.continuityMode === opt.id
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <p className="text-[10px] text-slate-400 leading-snug">
          {p.continuityMode === 'global'
            ? 'All tiles sample one continuous mathematical wave surface across the wall so ridges connect seamlessly across printable seams.'
            : 'Tiles use 4 repeatable edge-matched wave motifs that can be stamped and rotated +90° per cell into symmetric sibling pinwheels.'}
        </p>
      </div>

      {/* 2. Wave Type (Global Field) OR 4 Sibling Motifs (Rotatable Mode) */}
      {p.continuityMode === 'global' ? (
        <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-white">Wave Equation Type</span>
            <span className="text-[10px] font-mono text-cyan-400 uppercase font-bold">
              {p.waveType}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {waveTypes.map((wt) => (
              <button
                key={wt.id}
                type="button"
                onClick={() => onConfigChange({ waveType: wt.id })}
                className={`py-1.5 px-2 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer ${
                  p.waveType === wt.id
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400 font-bold'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {wt.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="p-3 bg-gradient-to-br from-amber-950/30 to-slate-950/70 rounded-xl border border-amber-500/30 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white text-xs flex items-center gap-1.5">
              <Paintbrush className="w-3.5 h-3.5 text-amber-400" />
              <span>Sibling Wave Motifs</span>
            </span>
            <span className="text-[10px] font-mono text-amber-300 font-bold uppercase">
              {p.activePattern}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {SIBLING_MOTIFS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onConfigChange({
                    waveActivePattern: opt.id,
                    toolMode: 'pattern',
                  })
                }
                className={`p-2 rounded-lg border text-left transition-all flex items-center gap-2 cursor-pointer ${
                  p.activePattern === opt.id
                    ? 'bg-amber-500/20 border-amber-400 text-white shadow-sm'
                    : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                }`}
              >
                <SiblingMotifGlyph pattern={opt.id} />
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-tight">{opt.label}</div>
                  <div className="text-[9px] text-slate-400 leading-tight truncate">{opt.desc}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 3. Relief Style Selector */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-white">Relief Style</span>
          <span className="text-[10px] font-mono text-amber-300 uppercase font-bold">
            {p.reliefStyle}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {reliefStyles.map((rs) => (
            <button
              key={rs.id}
              type="button"
              onClick={() => onConfigChange({ waveReliefStyle: rs.id })}
              className={`py-2 px-1 text-[10px] font-semibold rounded-lg border transition-colors cursor-pointer flex flex-col items-center gap-1 ${
                p.reliefStyle === rs.id
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400 font-bold'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              <ReliefStyleGlyph styleId={rs.id} />
              <span>{rs.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 4. Main Wave Parametric Sliders (from reference control table) */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-3">
        {/* Amplitude */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-white">Amplitude (Relief Height)</span>
            <span className="font-mono text-amber-400 font-bold tabular-nums">
              {p.amplitude.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={8.0}
            step={0.1}
            value={p.amplitude}
            onChange={(e) => onConfigChange({ waveAmplitude: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Frequency */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-white">Frequency (Cycles / Tile)</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.continuityMode === 'rotatable'
                ? `${Math.max(1, Math.round(p.frequency))} cycles`
                : `${p.frequency.toFixed(1)} cycles`}
            </span>
          </div>
          <input
            type="range"
            min={1.0}
            max={10.0}
            step={p.continuityMode === 'rotatable' ? 1.0 : 0.5}
            value={p.frequency}
            onChange={(e) => onConfigChange({ waveFrequency: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Direction (only affects directional Global Wave modes) */}
        {p.continuityMode === 'global' && p.waveType !== 'ripple' && (
          <div className="space-y-1">
            <div className="flex justify-between items-center">
              <span className="font-semibold text-white">Direction Angle (θ)</span>
              <span className="font-mono text-cyan-400 font-bold tabular-nums">
                {p.direction.toFixed(0)}°
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={180}
              step={5}
              value={p.direction}
              onChange={(e) => onConfigChange({ waveDirection: Number(e.target.value) })}
              className="w-full cursor-pointer"
            />
          </div>
        )}

        {/* Phase */}
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-white">Phase Offset (φ)</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.phase.toFixed(0)}°
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={360}
            step={15}
            value={p.phase}
            onChange={(e) => onConfigChange({ wavePhase: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>

        {/* Smoothness: Crisp Bands <-> Rolling Waves */}
        <div className="space-y-1 pt-1 border-t border-slate-800/70">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-white">Smoothness (Bands ↔ Rolling)</span>
            <span className="font-mono text-emerald-400 font-bold tabular-nums">
              {Math.round(p.smoothness * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1.0}
            step={0.05}
            value={p.smoothness}
            onChange={(e) => onConfigChange({ waveSmoothness: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-500 font-mono">
            <span>0% Crisp Bands</span>
            <span>100% Rolling Waves</span>
          </div>
        </div>

        {/* Organic Randomness + Seed */}
        <div className="space-y-1.5 pt-1 border-t border-slate-800/70">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-white">Organic Randomness</span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-amber-300 font-bold tabular-nums">
                {Math.round(p.randomness * 100)}%
              </span>
              <button
                type="button"
                onClick={() => onConfigChange({ waveSeed: Math.floor(Math.random() * 900) + 100 })}
                className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                title="Generate new coherent field noise seed"
              >
                <RefreshCw className="w-2.5 h-2.5 text-cyan-400" />
                <span>Seed #{p.seed}</span>
              </button>
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={1.0}
            step={0.05}
            value={p.randomness}
            onChange={(e) => onConfigChange({ waveRandomness: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
        </div>
      </div>

      {/* 5. Base Thickness & Two-Tone AMS Elevation Split */}
      <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80 space-y-2.5">
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-white">Base Backing Thickness</span>
            <span className="font-mono text-cyan-400 font-bold tabular-nums">
              {p.baseThickness.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={3.0}
            max={15.0}
            step={0.5}
            value={config.waveBaseThickness ?? 7.5}
            onChange={(e) => onConfigChange({ waveBaseThickness: Number(e.target.value) })}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-mono tabular-nums">
            <span>Max Depth: {p.totalHeight.toFixed(1)} mm</span>
            {p.hasConnector && (
              <span className="text-cyan-400">Min {(p.cHeight + 1.5).toFixed(1)}mm for clips</span>
            )}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-800/80 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white flex items-center gap-1.5 text-xs">
              <Palette className="w-3.5 h-3.5 text-amber-400" />
              <span>AMS Filament Coloring</span>
            </span>
            <span className="text-[10px] font-mono text-amber-300 font-semibold">
              {p.splitMode === 'elevation' ? 'Base + Crest' : 'Unified'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-800">
            {(
              [
                { id: 'unified', label: 'Unified Solid' },
                { id: 'elevation', label: 'Base + Crest Split' },
              ] as Array<{ id: WaveSplitMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onConfigChange({ waveSplitMode: m.id })}
                className={`py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                  p.splitMode === m.id
                    ? 'bg-amber-400 text-slate-950 font-bold shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {p.splitMode === 'elevation' && (
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Shared Base Slab Color</span>
                <span className="font-mono text-slate-400">{p.baseColor}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {baseSwatches.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    onClick={() => onConfigChange({ waveBaseColor: sw.hex })}
                    className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                      p.baseColor === sw.hex
                        ? 'scale-110 border-white ring-2 ring-cyan-400'
                        : 'border-slate-700 hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                    title={sw.name}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const WavePresetsSection: React.FC<ConfiguratorSectionProps> = ({
  onConfigChange,
  onApplyAnglePattern,
}) => {
  const applyPreset = (
    anglePreset: Parameters<NonNullable<typeof onApplyAnglePattern>>[0],
    waveUpdates: Record<string, unknown>
  ) => {
    onConfigChange(waveUpdates);
    if (onApplyAnglePattern) {
      onApplyAnglePattern(anglePreset);
    }
  };

  return (
    <div className="space-y-2.5">
      <button
        type="button"
        onClick={() =>
          applyPreset('random', {
            waveContinuityMode: 'rotatable',
            waveSeed: Math.floor(Math.random() * 900) + 100,
          })
        }
        className="w-full px-3 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 cursor-pointer"
      >
        <Dices className="w-4 h-4 text-slate-950" />
        <span>Shuffle Sibling Motifs &amp; 90° Angles</span>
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
          onClick={() =>
            applyPreset('gallery', {
              waveContinuityMode: 'global',
              waveType: 'sine',
              waveReliefStyle: 'raised',
              waveAmplitude: 4.0,
              waveFrequency: 3.0,
              waveDirection: 30,
              wavePhase: 45,
              waveSmoothness: 0.82,
              waveRandomness: 0.20,
            })
          }
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Scandinavian Flow ★</div>
          <div className="text-[10px] text-slate-400">Continuous organic sine field</div>
        </button>

        <button
          type="button"
          onClick={() =>
            applyPreset('spiral', {
              waveContinuityMode: 'rotatable',
              waveReliefStyle: 'raised',
              waveAmplitude: 4.0,
              waveFrequency: 3.0,
              wavePhase: 0,
              waveSmoothness: 0.85,
              waveRandomness: 0.05,
            })
          }
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Rotating Pinwheel</div>
          <div className="text-[10px] text-slate-400">4-quadrant rotated sibling waves</div>
        </button>

        <button
          type="button"
          onClick={() =>
            applyPreset('gallery', {
              waveContinuityMode: 'global',
              waveType: 'multi',
              waveReliefStyle: 'symmetric',
              waveAmplitude: 4.5,
              waveFrequency: 3.5,
              waveDirection: 25,
              waveSmoothness: 0.85,
              waveRandomness: 0.45,
            })
          }
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Multi-Wave Organic</div>
          <div className="text-[10px] text-slate-400">Harmonic + domain warp</div>
        </button>

        <button
          type="button"
          onClick={() =>
            applyPreset('gallery', {
              waveContinuityMode: 'global',
              waveType: 'ripple',
              waveReliefStyle: 'raised',
              waveAmplitude: 4.0,
              waveFrequency: 4.0,
              waveSmoothness: 0.80,
              waveRandomness: 0.10,
            })
          }
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Concentric Ripple</div>
          <div className="text-[10px] text-slate-400">Wall-centered radial waves</div>
        </button>

        <button
          type="button"
          onClick={() =>
            applyPreset('gallery', {
              waveContinuityMode: 'global',
              waveType: 'sine',
              waveReliefStyle: 'raised',
              waveAmplitude: 4.2,
              waveFrequency: 3.5,
              waveDirection: 45,
              waveSmoothness: 0.12,
              waveRandomness: 0.15,
            })
          }
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Crisp Raised Bands</div>
          <div className="text-[10px] text-slate-400">Sharp ridges + flat valleys</div>
        </button>

        <button
          type="button"
          onClick={() =>
            applyPreset('gallery', {
              waveContinuityMode: 'global',
              waveType: 'multi',
              waveReliefStyle: 'layered',
              waveAmplitude: 5.0,
              waveFrequency: 2.5,
              waveDirection: 35,
              waveSmoothness: 0.75,
              waveRandomness: 0.40,
            })
          }
          className="p-2.5 bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-lg text-left transition-colors cursor-pointer"
        >
          <div className="font-semibold text-white">Layered Terraces</div>
          <div className="text-[10px] text-slate-400">5-step contour topo relief</div>
        </button>
      </div>
    </div>
  );
};
