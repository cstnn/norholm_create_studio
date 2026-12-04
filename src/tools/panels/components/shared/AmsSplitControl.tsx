/**
 * components/shared/AmsSplitControl.tsx
 * Reusable UI control card for Two-Tone AMS Base + Relief multi-color printing splits.
 * Shared across all architectural tile systems to ensure consistent 2-tone filament workflow.
 */

import React from 'react';
import { Palette } from 'lucide-react';
import { LegacyAmsSplitMode } from '../../types/grid';
import { DEFAULT_LIGHT_GRAY } from '../../utils/cadPrimitives';

export const AMS_BASE_SWATCHES = [
  { name: 'Cool Slate', hex: '#cbd5e1' },
  { name: 'Stealth Gray', hex: '#475569' },
  { name: 'Obsidian', hex: '#1e293b' },
  { name: 'Light Gray', hex: '#e2e8f0' },
  { name: 'Cobalt', hex: '#2563eb' },
  { name: 'Safety Orange', hex: '#f97316' },
  { name: 'Teal Cyan', hex: '#06b6d4' },
];

interface AmsSplitControlProps {
  splitMode: LegacyAmsSplitMode;
  baseColor: string;
  reliefLabel?: string;
  onChangeSplitMode: (mode: LegacyAmsSplitMode) => void;
  onChangeBaseColor: (hex: string) => void;
}

export const AmsSplitControl: React.FC<AmsSplitControlProps> = ({
  splitMode,
  baseColor,
  reliefLabel = 'Base + Relief Split',
  onChangeSplitMode,
  onChangeBaseColor,
}) => {
  const safeBaseColor = baseColor || '#cbd5e1';

  return (
    <div className="space-y-2.5 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80">
      <div className="flex justify-between items-center">
        <span className="text-slate-300 font-medium flex items-center gap-1.5">
          <Palette className="w-3.5 h-3.5 text-cyan-400" />
          <span>2-Tone AMS Split</span>
        </span>
        <span className="text-[10px] font-mono text-cyan-300 font-semibold">
          {splitMode === 'elevation' ? reliefLabel : 'Unified Solid'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {(
          [
            { id: 'unified', label: 'Unified Solid' },
            { id: 'elevation', label: reliefLabel },
          ] as Array<{ id: LegacyAmsSplitMode; label: string }>
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onChangeSplitMode(m.id)}
            className={`py-1.5 px-2 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
              splitMode === m.id
                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50 font-semibold'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {splitMode === 'elevation' && (
        <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Base Slab Filament:</span>
            <span className="font-mono text-slate-300 uppercase">{safeBaseColor}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {AMS_BASE_SWATCHES.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                onClick={() => onChangeBaseColor(sw.hex)}
                className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                  safeBaseColor.toLowerCase() === sw.hex.toLowerCase()
                    ? 'scale-110 border-white ring-2 ring-cyan-400'
                    : 'border-slate-700 hover:scale-105'
                }`}
                style={{ backgroundColor: sw.hex }}
                title={sw.name}
              />
            ))}
          </div>
          <p className="text-[10px] text-slate-400 leading-snug">
            Exports separate Base ({safeBaseColor}) &amp; Relief ({DEFAULT_LIGHT_GRAY} / active color) watertight solids into 3MF &amp; STL.
          </p>
        </div>
      )}
    </div>
  );
};
