import React, { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import type {
  BackPlateGeometryData,
  BandGeometryData,
  ExportValidationReport,
  FrameGeometryData,
  MaterialEstimate,
  PictureTileData,
  PrintSettings,
  StandPartGeometryData,
} from '../types/studio';
import { formatPrintDuration } from '../utils/materialEstimator';

interface SwapGuideModalProps {
  open: boolean;
  onClose: () => void;
  bandGeometries: BandGeometryData[];
  tiles?: PictureTileData[];
  frameGeometry: FrameGeometryData | null;
  backPlateGeometry: BackPlateGeometryData | null;
  standParts?: StandPartGeometryData[];
  materialEstimate?: MaterialEstimate | null;
  validationReport?: ExportValidationReport | null;
  settings: PrintSettings;
  artworkTitle: string;
}

export const SwapGuideModal: React.FC<SwapGuideModalProps> = ({
  open,
  onClose,
  bandGeometries,
  tiles = [],
  frameGeometry,
  backPlateGeometry,
  standParts = [],
  materialEstimate = null,
  validationReport = null,
  settings,
  artworkTitle,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const swapCount = Math.max(0, bandGeometries.length - 1);
  const hasMultiTiles = tiles.length > 1;
  const artworkPlateCount = Math.max(1, tiles.length || 1);
  const backPlateCount = backPlateGeometry ? artworkPlateCount : 0;
  const framePlateCount = frameGeometry ? 1 : 0;
  const standPlateCount = standParts.length;
  const plateCount =
    artworkPlateCount + framePlateCount + backPlateCount + standPlateCount;

  const plateLines: string[] = [];
  let plateNum = 1;
  if (hasMultiTiles) {
    for (const tile of tiles) {
      plateLines.push(
        `Plate ${plateNum++}: Artwork ${tile.label} (${tile.widthMm.toFixed(1)} x ${tile.heightMm.toFixed(1)} mm, ${bandGeometries.length} stacked colors)`
      );
    }
  } else {
    plateLines.push(
      `Plate ${plateNum++}: Artwork Panel (${settings.pictureWidthMm} x ${settings.pictureHeightMm} mm, ${bandGeometries.length} stacked colors)`
    );
  }
  if (frameGeometry) {
    plateLines.push(
      `Plate ${plateNum++}: ${frameGeometry.name} [${frameGeometry.hex}] (${frameGeometry.outerWidthMm.toFixed(1)} x ${frameGeometry.outerHeightMm.toFixed(1)} mm, ${
        frameGeometry.style === 'front-tray'
          ? 'back-down zero-support 1-piece tray, front insert'
          : 'face-down zero-support'
      })`
    );
  }
  if (backPlateGeometry) {
    if (hasMultiTiles) {
      for (const tile of tiles) {
        plateLines.push(
          `Plate ${plateNum++}: Back Plate ${tile.label} [${backPlateGeometry.hex}] (${tile.widthMm.toFixed(1)} x ${tile.heightMm.toFixed(1)} mm, ${backPlateGeometry.thicknessMm.toFixed(1)} mm thick)`
        );
      }
    } else {
      plateLines.push(
        `Plate ${plateNum++}: Back Plate [${backPlateGeometry.hex}] (${backPlateGeometry.widthMm} x ${backPlateGeometry.heightMm} mm, ${backPlateGeometry.thicknessMm.toFixed(1)} mm thick${backPlateGeometry.hasIntegratedBoss ? ', integrated snap boss' : ''})`
      );
    }
  }
  for (const sp of standParts) {
    plateLines.push(
      `Plate ${plateNum++}: ${sp.name} [${sp.hex}] (${sp.widthMm.toFixed(1)} x ${sp.heightMm.toFixed(1)} x ${sp.thicknessMm.toFixed(1)} mm, 1 object)`
    );
  }

  const summaryText = [
    `ChromaLayer 3D — Multi-Plate & Filament Swap Schedule (${artworkTitle})`,
    `Dimensions: ${settings.pictureWidthMm} x ${settings.pictureHeightMm} mm | Layer Height: ${settings.layerHeightMm.toFixed(2)} mm | Nozzle: ${settings.nozzleSizeMm.toFixed(1)} mm`,
    hasMultiTiles
      ? `Bed Split: ${tiles[0].cols}x${tiles[0].rows} (${tiles.length} parts, bed ${settings.bedSplit.bedWidthMm}x${settings.bedSplit.bedHeightMm} mm minus ${settings.bedSplit.purgeReserveMm} mm/side purge tower)`
      : `Single Panel: ${settings.pictureWidthMm} x ${settings.pictureHeightMm} mm`,
    `Color Changes per Artwork Plate: ${swapCount} swaps (strictly 1 color per layer)`,
    `Base Backing: ${settings.baseLayers} layers (${(settings.baseLayers * settings.layerHeightMm).toFixed(2)} mm)`,
    materialEstimate
      ? `Estimated Filament (${materialEstimate.materialType}): ${materialEstimate.totalGrams.toFixed(1)} g (${materialEstimate.totalMeters.toFixed(2)} m) · Est. Time: ~${formatPrintDuration(materialEstimate.estimatedPrintMinutes)}`
      : null,
    validationReport
      ? `Mesh Validation: ${validationReport.valid ? 'PASS (watertight, 0 open edges)' : `FAIL (${validationReport.errors.join('; ')})`}`
      : null,
    '',
    'Plates in Exported .3MF:',
    ...plateLines,
    '',
    'Artwork Layer Swaps (identical Z heights across every artwork plate):',
    ...bandGeometries.map((b, i) => {
      const startL = i === 0 ? 1 : b.layerStart + 1;
      const usage = materialEstimate?.bands[i];
      const usageNote = usage ? ` (~${usage.grams.toFixed(1)}g / ${usage.meters.toFixed(2)}m)` : '';
      const action =
        i === 0
          ? 'Start print with Back / Base color'
          : `Swap to ${b.name} (${b.hex}) at Layer ${startL} (Z = ${b.zStartMm.toFixed(2)} mm)`;
      return `${i + 1}. ${b.name} [${b.hex}] — Layers ${startL}–${b.layerEnd} (${b.zStartMm.toFixed(2)}–${b.zEndMm.toFixed(2)} mm)${usageNote} — ${action}`;
    }),
  ]
    .filter((line): line is string => line !== null)
    .join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  let uiPlateNum = artworkPlateCount + 1;

  const isPictureOnlyCutMode =
    settings.bedSplit.enabled &&
    (settings.pictureWidthMm > 350 || settings.pictureHeightMm > 350);

  return (
    <div
      className="studio-swap-guide fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="studio-swap-panel w-full max-w-xl rounded-xl bg-[#13161C] border border-white/15 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Multi-Plate 3MF & Swap Guide
            </h2>
            <p className="text-xs text-zinc-600 tabular-nums">
              {artworkTitle} · {settings.pictureWidthMm} ×{' '}
              {settings.pictureHeightMm} mm · {plateCount}{' '}
              {plateCount === 1 ? 'plate' : 'plates'} · {swapCount} panel swaps
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-zinc-600 hover:text-zinc-900 hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="studio-swap-body p-5 space-y-4 overflow-y-auto">
          <p className="text-xs leading-relaxed text-zinc-700">
            The exported <span className="font-mono text-zinc-900">.3mf</span>{' '}
            assigns exact filament colors to every object across{' '}
            <span className="text-zinc-900 font-medium">{plateCount} plates</span>.
            {hasMultiTiles && (
              <>
                {' '}
                Your {settings.pictureWidthMm} × {settings.pictureHeightMm} mm
                picture is split into{' '}
                <span className="text-emerald-800 font-medium">
                  {tiles.length} printable parts ({tiles[0].cols}×
                  {tiles[0].rows})
                </span>{' '}
                respecting the 50 mm/side purge tower margin.
              </>
            )}{' '}
            {isPictureOnlyCutMode
              ? 'Because the cut picture exceeds 350 mm, frame and back plate components are excluded (artwork plates only).'
              : frameGeometry?.style === 'front-tray'
                ? `Main painting colors (${bandGeometries.length}) are independent from the 1-Piece Frame + Back color.`
                : `Main painting colors (${bandGeometries.length}) are independent from the Front Frame and Back Plate colors.`}
          </p>

          {hasMultiTiles && (
            <div className="divide-y divide-white/10 rounded-lg border border-sky-500/20 bg-[#0B0D11]">
              {tiles.map((tile) => (
                <div
                  key={tile.label}
                  className="flex items-center justify-between gap-4 px-3.5 py-2 text-xs"
                >
                  <span className="font-medium text-emerald-800">
                    Plate {tile.tileIndex + 1} · Artwork {tile.label}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-700 tabular-nums">
                    {tile.widthMm.toFixed(1)} × {tile.heightMm.toFixed(1)} mm
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="divide-y divide-white/10 rounded-lg border border-white/10 bg-[#0B0D11]">
            {bandGeometries.map((b, idx) => {
              const startLayer = idx === 0 ? 1 : b.layerStart + 1;
              const usage = materialEstimate?.bands[idx];
              return (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-4 h-4 rounded border border-white/20 shrink-0"
                      style={{ backgroundColor: b.hex }}
                    />
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-900 truncate">
                        {hasMultiTiles ? 'Panel Plates' : 'Plate 1'} · {idx + 1}.{' '}
                        {b.name}
                      </div>
                      <div className="text-[11px] text-zinc-600">
                        {idx === 0
                          ? 'Baseplate + Back Layer'
                          : `Pause / Extruder ${idx + 1} at Layer ${startLayer}`}
                        {usage
                          ? ` · ${usage.grams.toFixed(1)} g (${usage.meters.toFixed(2)} m)`
                          : ''}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono text-[11px] text-zinc-700 shrink-0 tabular-nums">
                    <div>
                      L{startLayer}–L{b.layerEnd}
                    </div>
                    <div className="text-zinc-600">
                      {b.zStartMm.toFixed(2)}–{b.zEndMm.toFixed(2)} mm
                    </div>
                  </div>
                </div>
              );
            })}

            {frameGeometry && (
              <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-4 h-4 rounded border border-white/20 shrink-0"
                    style={{ backgroundColor: frameGeometry.hex }}
                  />
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-900 truncate">
                      Plate {uiPlateNum++} ·{' '}
                      {frameGeometry.style === 'front-tray'
                        ? frameGeometry.name
                        : `Front Frame (${frameGeometry.name})`}
                    </div>
                    <div className="text-[11px] text-zinc-600">
                      {frameGeometry.style === 'front-tray'
                        ? `Back-down zero-support 1-piece tray (front insert) · ${frameGeometry.hex}`
                        : `Face-down zero-support print · ${frameGeometry.hex}`}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono text-[11px] text-zinc-700 shrink-0 tabular-nums">
                  <div>
                    {frameGeometry.outerWidthMm.toFixed(1)} ×{' '}
                    {frameGeometry.outerHeightMm.toFixed(1)} mm
                  </div>
                  <div className="text-zinc-600">
                    H {frameGeometry.totalHeightMm.toFixed(1)} mm
                  </div>
                </div>
              </div>
            )}

            {backPlateGeometry && (
              <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-4 h-4 rounded border border-white/20 shrink-0"
                    style={{ backgroundColor: backPlateGeometry.hex }}
                  />
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-900 truncate">
                      {hasMultiTiles
                        ? `Plates ${uiPlateNum}–${uiPlateNum + tiles.length - 1} · Back Plate (${tiles.length} parts)`
                        : `Plate ${uiPlateNum} · Back Plate`}
                    </div>
                    <div className="text-[11px] text-zinc-600">
                      {backPlateGeometry.hasIntegratedBoss
                        ? `Thin retention plate with integrated snap boss · ${backPlateGeometry.hex}`
                        : `Thin rear retention plate · ${backPlateGeometry.hex}`}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono text-[11px] text-zinc-700 shrink-0 tabular-nums">
                  <div>
                    {backPlateGeometry.widthMm} × {backPlateGeometry.heightMm}{' '}
                    mm
                  </div>
                  <div className="text-zinc-600">
                    {backPlateGeometry.thicknessMm.toFixed(1)} mm thick
                  </div>
                </div>
              </div>
            )}

            {standParts.map((sp, spIdx) => (
              <div
                key={sp.id}
                className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-4 h-4 rounded border border-white/20 shrink-0"
                    style={{ backgroundColor: sp.hex }}
                  />
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-900 truncate">
                      Plate{' '}
                      {uiPlateNum +
                        (backPlateGeometry ? tiles.length || 1 : 0) +
                        spIdx}{' '}
                      · {sp.name}
                    </div>
                    <div className="text-[11px] text-zinc-600">
                      1 object/plate · Zero-support snap hardware · {sp.hex}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono text-[11px] text-zinc-700 shrink-0 tabular-nums">
                  <div>
                    {sp.widthMm.toFixed(1)} × {sp.heightMm.toFixed(1)} mm
                  </div>
                  <div className="text-zinc-600">
                    H {sp.thicknessMm.toFixed(1)} mm
                  </div>
                </div>
              </div>
            ))}
          </div>

          {materialEstimate && (
            <div className="rounded-lg border border-white/10 bg-[#0B0D11] px-3.5 py-2.5 flex items-center justify-between text-xs tabular-nums">
              <div className="text-zinc-700">
                Total Filament ({materialEstimate.materialType}):{' '}
                <span className="font-mono text-emerald-800 font-medium">
                  {materialEstimate.totalGrams.toFixed(1)} g ·{' '}
                  {materialEstimate.totalMeters.toFixed(2)} m
                </span>
              </div>
              <div className="font-mono text-zinc-600">
                ~{formatPrintDuration(materialEstimate.estimatedPrintMinutes)}
                {validationReport?.valid ? ' · Watertight' : ''}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-white/10 bg-[#0F1217]">
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 rounded-lg bg-[#1A1E26] hover:bg-[#242A35] border border-white/10 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Swap Notes
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#2f6f4e] hover:bg-[#25583d] px-4 py-2 text-xs font-medium text-white transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
