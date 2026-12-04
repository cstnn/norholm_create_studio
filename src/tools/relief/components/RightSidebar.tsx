import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Box,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  GripVertical,
  Info,
  Link2,
  Link2Off,
  Maximize,
  PackageCheck,
} from 'lucide-react';
import type {
  BackPlateGeometryData,
  BandGeometryData,
  ColorBand,
  ExportValidationReport,
  FilamentProfileId,
  FrameGeometryData,
  FrameStyle,
  MaterialEstimate,
  PictureTileData,
  PrintSettings,
  RestFootMount,
  RestFootStyle,
  StandPartGeometryData,
} from '../types/studio';
import {
  FILAMENT_PROFILES,
  getFilamentProfile,
} from '../utils/filamentProfiles';
import { computeBedSplitPlan } from '../utils/imageQuantizer';
import { formatPrintDuration } from '../utils/materialEstimator';

interface RightSidebarProps {
  bands: ColorBand[];
  settings: PrintSettings;
  bandGeometries: BandGeometryData[];
  tiles?: PictureTileData[];
  frameGeometry: FrameGeometryData | null;
  backPlateGeometry: BackPlateGeometryData | null;
  standParts?: StandPartGeometryData[];
  activeImageEl: HTMLImageElement | null;
  isExporting: boolean;
  canExport: boolean;
  isolatedBandIndex?: number | null;
  onToggleIsolateBand?: (idx: number) => void;
  materialEstimate?: MaterialEstimate | null;
  validationReport?: ExportValidationReport | null;
  onSelectMaterialProfile?: (profileId: FilamentProfileId) => void;
  onSnapBandsToProfile?: () => void;
  onMoveBand: (fromIndex: number, toIndex: number) => void;
  onUpdateBand: (index: number, patch: Partial<ColorBand>) => void;
  onUpdateSettings: (patch: Partial<PrintSettings>) => void;
  onExport3MF: () => void;
  onExportFrame3MF: () => void;
  onOpenSwapGuide: () => void;
}

const LAYER_HEIGHT_OPTIONS = [0.08, 0.12, 0.16, 0.2, 0.24];
const NOZZLE_OPTIONS = [0.2, 0.4, 0.6, 0.8];

const SIZE_COMBINATIONS: Array<{ label: string; w: number; h: number }> = [
  { label: '100×100', w: 100, h: 100 },
  { label: '200×200', w: 200, h: 200 },
  { label: '250×250', w: 250, h: 250 },
  { label: '300×300', w: 300, h: 300 },
  { label: '400×400', w: 400, h: 400 },
  { label: '500×500', w: 500, h: 500 },
  { label: '300×400', w: 300, h: 400 },
  { label: '400×300', w: 400, h: 300 },
];

const BED_SIZE_PRESETS: Array<{ label: string; w: number; h: number }> = [
  { label: '180×180', w: 180, h: 180 },
  { label: '256×256', w: 256, h: 256 },
  { label: '300×300', w: 300, h: 300 },
  { label: '350×350', w: 350, h: 350 },
];

const INDEPENDENT_FRAME_COLORS: Array<{ name: string; hex: string }> = [
  { name: 'Matte Black PLA', hex: '#141519' },
  { name: 'Charcoal PLA', hex: '#1C1F26' },
  { name: 'Warm White PLA', hex: '#F4F4EF' },
  { name: 'Slate Grey PLA', hex: '#6B7280' },
  { name: 'Walnut Wood PLA', hex: '#5C3A21' },
  { name: 'Brushed Gold PLA', hex: '#C9A24D' },
  { name: 'Silk Silver PLA', hex: '#A3ABB8' },
  { name: 'Deep Navy PLA', hex: '#1E3A5F' },
];

const FRAME_STYLE_OPTIONS: Array<{
  id: FrameStyle;
  label: string;
  desc: string;
}> = [
  {
    id: 'none',
    label: 'None (Edge-to-Edge Panel)',
    desc: 'Frameless artwork panel across full footprint.',
  },
  {
    id: 'base-border',
    label: 'Integrated Flat Base Border',
    desc: 'Base-color outer margin at Band 0 height (still 1 color/layer).',
  },
  {
    id: 'rear-beveled',
    label: 'Separate Plate: Front Beveled Frame',
    desc: 'Exports on separate plate (face-down, zero supports); panel inserts from back.',
  },
  {
    id: 'rear-shadowbox',
    label: 'Separate Plate: Front Shadow Box',
    desc: 'Exports on separate plate with deep architectural reveal; panel inserts from back.',
  },
  {
    id: 'rear-gallery',
    label: 'Separate Plate: Front Gallery Frame',
    desc: 'Exports on separate plate with stepped wide molding; panel inserts from back.',
  },
  {
    id: 'front-tray',
    label: '1-Piece Frame + Back (Front Insert)',
    desc: 'Frame & solid back combined into 1 watertight tray (back-down, zero supports); artwork inserts from front with 0.5–1.0 mm buffer.',
  },
];

const REST_FOOT_STYLE_OPTIONS: Array<{
  id: RestFootStyle;
  label: string;
  desc: string;
}> = [
  {
    id: 'none',
    label: 'None (Wall Hang / Flat)',
    desc: 'No shelf rest foot hardware included.',
  },
  {
    id: 'swivel-wedge',
    label: 'Swivel Wedge Kickstand (Snap Boss)',
    desc: 'Tapered arm snaps onto rear boss; pivots 90° to prop frame or fold flat.',
  },
  {
    id: 'hinged-wing',
    label: 'Hinged Easel Wing + Vertical Bracket',
    desc: 'Classic folding easel wing + snap hinge bracket; prints flat with zero supports.',
  },
  {
    id: 'twist-pedestal',
    label: 'Twist-Lock Shelf Foot + Tilt Bracket',
    desc: 'Low-profile shelf bar + tilted mount bracket; twists 90° for narrow shelves.',
  },
];

export const RightSidebar: React.FC<RightSidebarProps> = ({
  bands,
  settings,
  bandGeometries,
  tiles = [],
  frameGeometry,
  backPlateGeometry,
  standParts = [],
  activeImageEl,
  isExporting,
  canExport,
  isolatedBandIndex = null,
  onToggleIsolateBand,
  materialEstimate = null,
  validationReport = null,
  onSelectMaterialProfile,
  onSnapBandsToProfile,
  onMoveBand,
  onUpdateBand,
  onUpdateSettings,
  onExport3MF,
  onExportFrame3MF,
  onOpenSwapGuide,
}) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragReadyIndex, setDragReadyIndex] = useState<number | null>(null);
  const activeProfile = getFilamentProfile(settings.materialProfileId);

  const totalLayers =
    settings.baseLayers +
    bands.reduce((acc, b) => acc + Math.max(1, b.layers), 0);
  const artworkTopMm = totalLayers * settings.layerHeightMm;
  const totalTriangles =
    tiles.length > 0
      ? tiles.reduce(
          (sum, t) =>
            sum + t.bandGeometries.reduce((acc, g) => acc + g.triangleCount, 0),
          0
        )
      : bandGeometries.reduce((acc, g) => acc + g.triangleCount, 0);
  const swapCount = Math.max(0, bands.length - 1);
  const isSeparateRearFrame =
    settings.frameStyle !== 'none' && settings.frameStyle !== 'base-border';
  const isFrontTrayFrame = settings.frameStyle === 'front-tray';

  const trayClearanceMm = Math.max(
    0.5,
    Math.min(1.0, settings.frameClearanceMm || 0.6)
  );
  const trayBackThicknessMm = Number(
    Math.max(
      1.0,
      Math.min(
        8.0,
        settings.frontTrayBackThicknessMm ?? settings.backPlateThicknessMm ?? 2.4
      )
    ).toFixed(1)
  );
  const minTrayHeightMm = Number(
    (
      Math.ceil(
        (trayBackThicknessMm + Math.max(artworkTopMm, 1.0)) * 10
      ) / 10
    ).toFixed(1)
  );
  const maxTrayHeightMm = Math.max(
    25.0,
    Math.min(35.0, Math.ceil((minTrayHeightMm + 15) * 10) / 10)
  );
  const defaultTrayHeightMm = Number(
    (
      Math.ceil(
        (trayBackThicknessMm + Math.max(artworkTopMm + trayClearanceMm, 3.0)) *
          10
      ) / 10
    ).toFixed(1)
  );
  const effectiveTrayHeightMm = Number(
    Math.max(
      minTrayHeightMm,
      Math.min(
        maxTrayHeightMm,
        settings.frontTrayFrameHeightMm !== undefined &&
          settings.frontTrayFrameHeightMm > 0
          ? settings.frontTrayFrameHeightMm
          : defaultTrayHeightMm
      )
    ).toFixed(1)
  );

  const isPictureOnlyCutMode =
    settings.bedSplit.enabled &&
    (settings.pictureWidthMm > 350 || settings.pictureHeightMm > 350);

  const splitPlan = computeBedSplitPlan(
    settings.pictureWidthMm,
    settings.pictureHeightMm,
    settings.bedSplit
  );
  const artworkPlateCount = Math.max(1, tiles.length || 1);
  const backPlateCount =
    !isPictureOnlyCutMode && backPlateGeometry ? artworkPlateCount : 0;
  const framePlateCount = !isPictureOnlyCutMode && frameGeometry ? 1 : 0;
  const standPlateCount = !isPictureOnlyCutMode ? standParts.length : 0;
  const plateCount =
    artworkPlateCount + framePlateCount + backPlateCount + standPlateCount;

  const frameExceedsBed =
    !isPictureOnlyCutMode &&
    settings.bedSplit.enabled &&
    frameGeometry &&
    (frameGeometry.outerWidthMm > settings.bedSplit.bedWidthMm ||
      frameGeometry.outerHeightMm > settings.bedSplit.bedHeightMm);

  const updateWidth = (nextW: number) => {
    const clampedW = Math.max(100, Math.min(500, Math.round(nextW)));
    if (settings.aspectLocked) {
      const ratio = settings.pictureHeightMm / settings.pictureWidthMm;
      const nextH = Math.max(
        100,
        Math.min(500, Math.round(clampedW * ratio))
      );
      onUpdateSettings({ pictureWidthMm: clampedW, pictureHeightMm: nextH });
    } else {
      onUpdateSettings({ pictureWidthMm: clampedW });
    }
  };

  const updateHeight = (nextH: number) => {
    const clampedH = Math.max(100, Math.min(500, Math.round(nextH)));
    if (settings.aspectLocked) {
      const ratio = settings.pictureWidthMm / settings.pictureHeightMm;
      const nextW = Math.max(
        100,
        Math.min(500, Math.round(clampedH * ratio))
      );
      onUpdateSettings({ pictureWidthMm: nextW, pictureHeightMm: clampedH });
    } else {
      onUpdateSettings({ pictureHeightMm: clampedH });
    }
  };

  const handleMatchImageRatio = () => {
    if (!activeImageEl) return;
    const iw = activeImageEl.naturalWidth || activeImageEl.width || 1;
    const ih = activeImageEl.naturalHeight || activeImageEl.height || 1;
    const targetMax = Math.max(
      200,
      Math.min(500, Math.max(settings.pictureWidthMm, settings.pictureHeightMm))
    );
    if (iw >= ih) {
      const h = Math.max(100, Math.min(500, Math.round((targetMax * ih) / iw)));
      onUpdateSettings({
        pictureWidthMm: targetMax,
        pictureHeightMm: h,
        aspectLocked: true,
      });
    } else {
      const w = Math.max(100, Math.min(500, Math.round((targetMax * iw) / ih)));
      onUpdateSettings({
        pictureWidthMm: w,
        pictureHeightMm: targetMax,
        aspectLocked: true,
      });
    }
  };

  const updateBedSplit = (patch: Partial<PrintSettings['bedSplit']>) => {
    onUpdateSettings({
      bedSplit: {
        ...settings.bedSplit,
        ...patch,
      },
    });
  };

  const updateRestFoot = (patch: Partial<PrintSettings['restFoot']>) => {
    onUpdateSettings({
      restFoot: {
        ...settings.restFoot,
        ...patch,
      },
    });
  };

  return (
    <aside className="w-full lg:w-[356px] shrink-0 h-full bg-[#13161C] border-l border-white/10 flex flex-col">
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Main Painting Filament Stack */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white tracking-tight">
                Painting Colors Stack
              </h2>
              <p className="text-[11px] text-slate-400">
                1 color/layer · {swapCount} {swapCount === 1 ? 'swap' : 'swaps'}{' '}
                (Back → Front)
              </p>
            </div>
            <span className="font-mono text-xs text-slate-300 shrink-0 tabular-nums">
              {bands.length} Colors
            </span>
          </div>

          {/* Reusable Material Profile Selector */}
          <div className="rounded-lg bg-[#0B0D11] border border-white/10 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="material-profile-select"
                className="text-[11px] font-medium text-slate-300"
              >
                Material Profile
              </label>
              <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                {activeProfile.densityGPerCm3.toFixed(2)} g/cm³ · {activeProfile.materialType}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <select
                id="material-profile-select"
                value={activeProfile.id}
                onChange={(e) => {
                  const nextId = e.target.value as FilamentProfileId;
                  if (onSelectMaterialProfile) {
                    onSelectMaterialProfile(nextId);
                  } else {
                    onUpdateSettings({ materialProfileId: nextId });
                  }
                }}
                className="flex-1 min-w-0 rounded bg-[#13161C] border border-white/10 px-2 py-1 text-[11px] text-slate-100 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {FILAMENT_PROFILES.map((prof) => (
                  <option key={prof.id} value={prof.id}>
                    {prof.name}
                  </option>
                ))}
              </select>
              {onSnapBandsToProfile && (
                <button
                  type="button"
                  onClick={onSnapBandsToProfile}
                  title="Snap all bands to nearest real swatches in this filament profile"
                  className="px-2 py-1 rounded bg-[#13161C] hover:bg-white/10 border border-white/10 text-[11px] font-medium text-blue-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Snap Swatches
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            {bands.map((band, idx) => {
              const geom = bandGeometries[idx];
              const bandUsage = materialEstimate?.bands[idx];
              const isBack = idx === 0;
              const isFront = idx === bands.length - 1;
              const isIsolated = isolatedBandIndex === idx;
              const matchedSwatch =
                activeProfile.swatches.find(
                  (sw) =>
                    sw.id === band.filamentId ||
                    sw.hex.toUpperCase() === band.hex.toUpperCase()
                )?.id ?? '__custom__';

              return (
                <div
                  key={band.id}
                  draggable={dragReadyIndex === idx}
                  onDragStart={(e) => {
                    if (dragReadyIndex !== idx) {
                      e.preventDefault();
                      return;
                    }
                    setDragIndex(idx);
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null && dragIndex !== idx) {
                      onMoveBand(dragIndex, idx);
                    }
                    setDragIndex(null);
                    setDragReadyIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragReadyIndex(null);
                  }}
                  className={`rounded-lg bg-[#0B0D11] border p-2.5 transition-colors ${
                    dragIndex === idx
                      ? 'border-blue-500/70 opacity-75'
                      : isIsolated
                        ? 'border-blue-500/70 ring-1 ring-blue-500/30'
                        : 'border-white/10 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      onPointerDown={() => setDragReadyIndex(idx)}
                      onPointerUp={() => setDragReadyIndex(null)}
                      onMouseLeave={() => {
                        if (dragIndex === null) setDragReadyIndex(null);
                      }}
                      className="text-slate-500 hover:text-slate-300 cursor-grab active:cursor-grabbing shrink-0 p-0.5"
                      title="Drag handle to reorder"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </span>

                    <label
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      className="relative w-7 h-7 rounded-md border border-white/20 shrink-0 cursor-pointer overflow-hidden"
                      style={{ backgroundColor: band.hex }}
                      title="Change filament color"
                    >
                      <input
                        type="color"
                        value={band.hex}
                        onChange={(e) =>
                          onUpdateBand(idx, {
                            hex: e.target.value.toUpperCase(),
                            filamentId: undefined,
                          })
                        }
                        className="sr-only"
                      />
                    </label>

                    <div className="min-w-0 flex-1">
                      <input
                        type="text"
                        value={band.name}
                        onPointerDown={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          onUpdateBand(idx, { name: e.target.value })
                        }
                        aria-label={`Filament ${idx + 1} name`}
                        className="w-full bg-transparent text-xs font-medium text-slate-100 focus:outline-none focus:border-b focus:border-blue-500 truncate"
                      />
                      <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400 tabular-nums flex-wrap">
                        <span>
                          {isBack
                            ? 'Back'
                            : isFront
                              ? 'Front'
                              : `Band ${idx + 1}`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{band.hex}</span>
                        {geom && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {geom.zStartMm.toFixed(2)}–{geom.zEndMm.toFixed(2)}
                              mm
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{geom.coveragePct.toFixed(0)}%</span>
                          </>
                        )}
                        {bandUsage && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-sky-300/90">
                              {bandUsage.grams.toFixed(1)}g
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-0.5 shrink-0"
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                    >
                      {onToggleIsolateBand && (
                        <button
                          type="button"
                          onClick={() => onToggleIsolateBand(idx)}
                          title={
                            isIsolated
                              ? 'Show all color regions'
                              : `Isolate ${band.name} regions in 3D & 2D`
                          }
                          aria-pressed={isIsolated}
                          className={`p-1 rounded transition-colors cursor-pointer ${
                            isIsolated
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-400 hover:text-white hover:bg-white/5'
                          }`}
                        >
                          {isIsolated ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveBand(idx, idx - 1)}
                        title="Move toward back (lower)"
                        className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/5 disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === bands.length - 1}
                        onClick={() => onMoveBand(idx, idx + 1)}
                        title="Move toward front (higher)"
                        className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/5 disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Manual Filament Swatch Mapping */}
                  <div
                    className="mt-2 pt-2 border-t border-white/5 flex items-center justify-between gap-2"
                    onPointerDown={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <span className="text-[11px] text-slate-400 whitespace-nowrap">
                      Filament Map
                    </span>
                    <select
                      aria-label={`Map ${band.name} to filament swatch`}
                      value={matchedSwatch}
                      onChange={(e) => {
                        const swatchId = e.target.value;
                        const found = activeProfile.swatches.find(
                          (sw) => sw.id === swatchId
                        );
                        if (found) {
                          onUpdateBand(idx, {
                            name: found.name,
                            hex: found.hex,
                            filamentId: found.id,
                          });
                        }
                      }}
                      className="flex-1 min-w-0 rounded bg-[#13161C] border border-white/10 px-2 py-0.5 text-[11px] text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="__custom__">
                        Custom ({band.hex})
                      </option>
                      {activeProfile.swatches.map((sw) => (
                        <option key={sw.id} value={sw.id}>
                          {sw.name} ({sw.hex})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Layers per color */}
                  <div
                    className="mt-2 pt-2 border-t border-white/5 flex items-center justify-between gap-3"
                    onPointerDown={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <span className="text-[11px] text-slate-400 whitespace-nowrap">
                      Color Layers
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={20}
                      step={1}
                      value={band.layers}
                      onDragStart={(e) => e.preventDefault()}
                      onChange={(e) =>
                        onUpdateBand(idx, {
                          layers: parseInt(e.target.value, 10) || 1,
                        })
                      }
                      aria-label={`Layers for ${band.name}`}
                      className="studio-slider flex-1"
                    />
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={band.layers}
                      onChange={(e) =>
                        onUpdateBand(idx, {
                          layers: Math.max(
                            1,
                            Math.min(20, parseInt(e.target.value, 10) || 1)
                          ),
                        })
                      }
                      className="w-11 rounded bg-[#13161C] border border-white/10 px-1.5 py-0.5 text-center font-mono text-xs text-slate-100 focus:outline-none focus:border-blue-500 tabular-nums"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="h-px bg-white/10" />

        {/* Picture Size 100-500mm + Predefined Combinations */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-200">
              Picture Size (100–500 mm)
            </h3>
            <div className="flex items-center gap-1.5">
              {activeImageEl && (
                <button
                  type="button"
                  onClick={handleMatchImageRatio}
                  title="Resize composition to match image aspect ratio"
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#0B0D11] border border-white/10 text-[10px] text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  <Maximize className="w-2.5 h-2.5 text-blue-400" />
                  Match Ratio
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ aspectLocked: !settings.aspectLocked })
                }
                title={
                  settings.aspectLocked
                    ? 'Unlock width/height ratio'
                    : 'Lock width/height ratio'
                }
                className={`p-1 rounded border text-[10px] cursor-pointer ${
                  settings.aspectLocked
                    ? 'bg-blue-600/20 border-blue-500/50 text-blue-400'
                    : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {settings.aspectLocked ? (
                  <Link2 className="w-3 h-3" />
                ) : (
                  <Link2Off className="w-3 h-3" />
                )}
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {/* Width */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-300">Width</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={100}
                    max={500}
                    step={1}
                    value={settings.pictureWidthMm}
                    onChange={(e) => {
                      const raw = parseInt(e.target.value, 10);
                      if (!Number.isNaN(raw)) updateWidth(raw);
                    }}
                    aria-label="Picture width in millimeters"
                    className="w-14 rounded bg-[#0B0D11] border border-white/10 px-1.5 py-0.5 text-right font-mono text-xs text-blue-400 focus:outline-none focus:border-blue-500 tabular-nums"
                  />
                  <span className="font-mono text-xs text-slate-400">mm</span>
                </div>
              </div>
              <input
                type="range"
                min={100}
                max={500}
                step={2}
                value={settings.pictureWidthMm}
                onChange={(e) =>
                  updateWidth(parseInt(e.target.value, 10) || 200)
                }
                aria-label="Picture width slider from 100 to 500 mm"
                className="studio-slider w-full"
              />
            </div>

            {/* Height */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-300">Height</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={100}
                    max={500}
                    step={1}
                    value={settings.pictureHeightMm}
                    onChange={(e) => {
                      const raw = parseInt(e.target.value, 10);
                      if (!Number.isNaN(raw)) updateHeight(raw);
                    }}
                    aria-label="Picture height in millimeters"
                    className="w-14 rounded bg-[#0B0D11] border border-white/10 px-1.5 py-0.5 text-right font-mono text-xs text-blue-400 focus:outline-none focus:border-blue-500 tabular-nums"
                  />
                  <span className="font-mono text-xs text-slate-400">mm</span>
                </div>
              </div>
              <input
                type="range"
                min={100}
                max={500}
                step={2}
                value={settings.pictureHeightMm}
                onChange={(e) =>
                  updateHeight(parseInt(e.target.value, 10) || 200)
                }
                aria-label="Picture height slider from 100 to 500 mm"
                className="studio-slider w-full"
              />
            </div>

            {/* Predefined Combinations */}
            <div className="space-y-1">
              <span className="text-[11px] text-slate-400">
                Predefined Combinations
              </span>
              <div className="grid grid-cols-4 gap-1">
                {SIZE_COMBINATIONS.map((combo) => {
                  const active =
                    settings.pictureWidthMm === combo.w &&
                    settings.pictureHeightMm === combo.h;
                  return (
                    <button
                      key={combo.label}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          pictureWidthMm: combo.w,
                          pictureHeightMm: combo.h,
                        })
                      }
                      className={`py-1 rounded font-mono text-[10px] transition-colors cursor-pointer tabular-nums ${
                        active
                          ? 'bg-blue-600 text-white'
                          : 'bg-[#0B0D11] text-slate-400 border border-white/10 hover:text-white'
                      }`}
                    >
                      {combo.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Cut Picture Into Printer Bed Parts */}
          <div className="rounded-lg bg-[#0B0D11] border border-white/10 p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-xs font-medium text-slate-200 block">
                  Cut Picture for Printer Bed
                </span>
                <span className="text-[11px] text-slate-400">
                  Subtracts 50 mm/side for purge tower
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.bedSplit.enabled}
                onClick={() =>
                  updateBedSplit({ enabled: !settings.bedSplit.enabled })
                }
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border border-transparent transition-colors ${
                  settings.bedSplit.enabled ? 'bg-blue-600' : 'bg-white/15'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    settings.bedSplit.enabled
                      ? 'translate-x-4'
                      : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {settings.bedSplit.enabled && (
              <div className="space-y-2.5 pt-2 border-t border-white/5">
                <div className="space-y-1">
                  <span className="text-[11px] text-slate-400">
                    Max Printer Bed Size
                  </span>
                  <div className="grid grid-cols-4 gap-1">
                    {BED_SIZE_PRESETS.map((preset) => {
                      const active =
                        settings.bedSplit.bedWidthMm === preset.w &&
                        settings.bedSplit.bedHeightMm === preset.h;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            updateBedSplit({
                              bedWidthMm: preset.w,
                              bedHeightMm: preset.h,
                            })
                          }
                          className={`py-1 rounded font-mono text-[10px] transition-colors cursor-pointer tabular-nums ${
                            active
                              ? 'bg-blue-600 text-white'
                              : 'bg-[#13161C] text-slate-400 border border-white/10 hover:text-white'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <span className="text-[10px] text-slate-400">
                      Bed Width (mm)
                    </span>
                    <input
                      type="number"
                      min={120}
                      max={600}
                      step={1}
                      value={settings.bedSplit.bedWidthMm}
                      onChange={(e) => {
                        const raw = parseInt(e.target.value, 10);
                        if (!Number.isNaN(raw)) {
                          updateBedSplit({
                            bedWidthMm: Math.max(120, Math.min(600, raw)),
                          });
                        }
                      }}
                      aria-label="Max printer bed width in millimeters"
                      className="w-full rounded bg-[#13161C] border border-white/10 px-2 py-1 font-mono text-xs text-slate-100 focus:outline-none focus:border-blue-500 tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] text-slate-400">
                      Bed Depth (mm)
                    </span>
                    <input
                      type="number"
                      min={120}
                      max={600}
                      step={1}
                      value={settings.bedSplit.bedHeightMm}
                      onChange={(e) => {
                        const raw = parseInt(e.target.value, 10);
                        if (!Number.isNaN(raw)) {
                          updateBedSplit({
                            bedHeightMm: Math.max(120, Math.min(600, raw)),
                          });
                        }
                      }}
                      aria-label="Max printer bed depth in millimeters"
                      className="w-full rounded bg-[#13161C] border border-white/10 px-2 py-1 font-mono text-xs text-slate-100 focus:outline-none focus:border-blue-500 tabular-nums"
                    />
                  </div>
                </div>

                <div className="rounded bg-[#13161C] border border-sky-500/20 px-2.5 py-2 text-[10px] font-mono space-y-1 tabular-nums">
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Usable (−50 mm/side):</span>
                    <span className="text-slate-200">
                      {splitPlan.usableW} × {splitPlan.usableH} mm
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Cut Grid:</span>
                    <span className="text-sky-300">
                      {splitPlan.cols} × {splitPlan.rows} ({splitPlan.totalParts}{' '}
                      {splitPlan.totalParts === 1 ? 'part' : 'parts'})
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Part Size:</span>
                    <span className="text-slate-200">
                      {splitPlan.partWidthMm.toFixed(1)} ×{' '}
                      {splitPlan.partHeightMm.toFixed(1)} mm
                    </span>
                  </div>
                </div>

                {isPictureOnlyCutMode ? (
                  <p className="text-[10px] leading-snug text-sky-300/95">
                    Picture exceeds 350 mm with Cut enabled: exporting artwork
                    parts only (no front frame or back plate components).
                  </p>
                ) : (
                  frameExceedsBed &&
                  frameGeometry && (
                    <p className="text-[10px] leading-snug text-amber-300/90">
                      Outer frame ({frameGeometry.outerWidthMm.toFixed(0)} ×{' '}
                      {frameGeometry.outerHeightMm.toFixed(0)} mm) exceeds one
                      printer bed; export artwork tiles separately or switch
                      Frame to None.
                    </p>
                  )
                )}
              </div>
            )}
          </div>

          {/* Layer Height */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">Layer Height</span>
              <span className="font-mono text-xs text-blue-400 tabular-nums">
                {settings.layerHeightMm.toFixed(2)} mm
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {LAYER_HEIGHT_OPTIONS.map((lh) => (
                <button
                  key={lh}
                  type="button"
                  onClick={() => onUpdateSettings({ layerHeightMm: lh })}
                  className={`py-1.5 rounded-md font-mono text-[11px] transition-colors cursor-pointer tabular-nums ${
                    Math.abs(settings.layerHeightMm - lh) < 0.001
                      ? 'bg-blue-600 text-white'
                      : 'bg-[#0B0D11] text-slate-400 border border-white/10 hover:text-white'
                  }`}
                >
                  {lh.toFixed(2)}
                </button>
              ))}
            </div>
          </div>

          {/* Nozzle Size */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">Nozzle Size</span>
              <span className="font-mono text-xs text-blue-400 tabular-nums">
                {settings.nozzleSizeMm.toFixed(1)} mm
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {NOZZLE_OPTIONS.map((nozzle) => (
                <button
                  key={nozzle}
                  type="button"
                  onClick={() => onUpdateSettings({ nozzleSizeMm: nozzle })}
                  className={`py-1.5 rounded-md font-mono text-[11px] transition-colors cursor-pointer tabular-nums ${
                    Math.abs(settings.nozzleSizeMm - nozzle) < 0.01
                      ? 'bg-blue-600 text-white'
                      : 'bg-[#0B0D11] text-slate-400 border border-white/10 hover:text-white'
                  }`}
                >
                  {nozzle.toFixed(1)}mm
                </button>
              ))}
            </div>
          </div>

          {/* Base Backing Layers */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">
                Base Backing Layers
              </span>
              <span className="font-mono text-xs text-slate-300 tabular-nums">
                {settings.baseLayers} (
                {(settings.baseLayers * settings.layerHeightMm).toFixed(2)} mm)
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={12}
              step={1}
              value={settings.baseLayers}
              onChange={(e) =>
                onUpdateSettings({
                  baseLayers: parseInt(e.target.value, 10) || 1,
                })
              }
              aria-label="Base backing layers"
              className="studio-slider w-full"
            />
          </div>

          {/* Independent Front Frame Configurator */}
          <div
            className={`rounded-lg bg-[#0B0D11] border border-white/10 p-3 space-y-3 ${
              isPictureOnlyCutMode ? 'opacity-50 pointer-events-none' : ''
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="frame-style-select"
                  className="block text-xs font-medium text-slate-200"
                >
                  {isFrontTrayFrame
                    ? '1-Piece Frame + Back (Independent Color)'
                    : 'Front Frame (Independent Color)'}
                </label>
                {isPictureOnlyCutMode && (
                  <span className="text-[10px] text-sky-300 whitespace-nowrap">
                    Disabled &gt;350 mm
                  </span>
                )}
              </div>
              <select
                id="frame-style-select"
                value={settings.frameStyle}
                onChange={(e) =>
                  onUpdateSettings({
                    frameStyle: e.target.value as FrameStyle,
                  })
                }
                className="w-full rounded-lg bg-[#13161C] border border-white/10 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {FRAME_STYLE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] leading-snug text-slate-400">
                {
                  FRAME_STYLE_OPTIONS.find((f) => f.id === settings.frameStyle)
                    ?.desc
                }
              </p>
            </div>

            {settings.frameStyle !== 'none' && (
              <div className="space-y-2.5 pt-2 border-t border-white/5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-400 whitespace-nowrap">
                    {settings.frameStyle === 'base-border'
                      ? 'Margin Width'
                      : 'Frame Width'}
                  </span>
                  <input
                    type="range"
                    min={settings.frameStyle === 'base-border' ? 3 : 6}
                    max={24}
                    step={1}
                    value={settings.frameWidthMm}
                    onChange={(e) =>
                      onUpdateSettings({
                        frameWidthMm: parseInt(e.target.value, 10) || 10,
                      })
                    }
                    aria-label="Frame width in millimeters"
                    className="studio-slider flex-1"
                  />
                  <span className="font-mono text-[11px] text-slate-200 w-11 text-right tabular-nums">
                    {settings.frameWidthMm} mm
                  </span>
                </div>

                {isSeparateRearFrame && (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">
                        {isFrontTrayFrame
                          ? 'Front Buffer (0.5–1mm)'
                          : 'Rear Fit Gap'}
                      </span>
                      <input
                        type="range"
                        min={isFrontTrayFrame ? 0.5 : 0.15}
                        max={isFrontTrayFrame ? 1.0 : 0.8}
                        step={0.05}
                        value={
                          isFrontTrayFrame
                            ? Math.max(
                                0.5,
                                Math.min(1.0, settings.frameClearanceMm)
                              )
                            : settings.frameClearanceMm
                        }
                        onChange={(e) => {
                          const raw = parseFloat(e.target.value);
                          const next = isFrontTrayFrame
                            ? Math.max(
                                0.5,
                                Math.min(1.0, Number.isFinite(raw) ? raw : 0.6)
                              )
                            : Number.isFinite(raw)
                              ? raw
                              : 0.35;
                          onUpdateSettings({ frameClearanceMm: next });
                        }}
                        aria-label={
                          isFrontTrayFrame
                            ? 'Front insert pocket buffer in millimeters'
                            : 'Rear insert pocket clearance'
                        }
                        className="studio-slider flex-1"
                      />
                      <span className="font-mono text-[11px] text-slate-200 w-11 text-right tabular-nums">
                        {(isFrontTrayFrame
                          ? Math.max(
                              0.5,
                              Math.min(1.0, settings.frameClearanceMm)
                            )
                          : settings.frameClearanceMm
                        ).toFixed(2)}
                        mm
                      </span>
                    </div>

                    {isFrontTrayFrame && (
                      <>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[11px] text-slate-400 whitespace-nowrap">
                            Frame Height
                          </span>
                          <input
                            type="range"
                            min={minTrayHeightMm}
                            max={maxTrayHeightMm}
                            step={0.1}
                            value={effectiveTrayHeightMm}
                            onChange={(e) => {
                              const raw = parseFloat(e.target.value);
                              const next = Number.isFinite(raw)
                                ? Math.max(
                                    minTrayHeightMm,
                                    Math.min(maxTrayHeightMm, raw)
                                  )
                                : defaultTrayHeightMm;
                              onUpdateSettings({
                                frontTrayFrameHeightMm: Number(next.toFixed(1)),
                              });
                            }}
                            aria-label="1-piece frame total height in millimeters"
                            className="studio-slider flex-1"
                          />
                          <span className="font-mono text-[11px] text-slate-200 w-11 text-right tabular-nums">
                            {effectiveTrayHeightMm.toFixed(1)}mm
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[11px] text-slate-400 whitespace-nowrap">
                            Backplate Thick
                          </span>
                          <input
                            type="range"
                            min={1.0}
                            max={8.0}
                            step={0.1}
                            value={trayBackThicknessMm}
                            onChange={(e) => {
                              const raw = parseFloat(e.target.value);
                              const next = Number.isFinite(raw)
                                ? Math.max(1.0, Math.min(8.0, raw))
                                : 2.4;
                              onUpdateSettings({
                                frontTrayBackThicknessMm: Number(
                                  next.toFixed(1)
                                ),
                              });
                            }}
                            aria-label="1-piece tray backplate thickness in millimeters"
                            className="studio-slider flex-1"
                          />
                          <span className="font-mono text-[11px] text-slate-200 w-11 text-right tabular-nums">
                            {trayBackThicknessMm.toFixed(1)}mm
                          </span>
                        </div>
                      </>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-slate-400">
                          Frame Color (Separate)
                        </span>
                        <span className="font-mono text-[11px] text-slate-300">
                          {settings.frameColorHex}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {INDEPENDENT_FRAME_COLORS.map((preset) => (
                          <button
                            key={`fc-${preset.hex}`}
                            type="button"
                            onClick={() =>
                              onUpdateSettings({
                                frameColorHex: preset.hex.toUpperCase(),
                              })
                            }
                            title={`${preset.name} (${preset.hex})`}
                            className={`w-5 h-5 rounded border transition-transform cursor-pointer ${
                              settings.frameColorHex.toUpperCase() ===
                              preset.hex.toUpperCase()
                                ? 'border-blue-400 scale-110 ring-1 ring-blue-400'
                                : 'border-white/20 opacity-85 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: preset.hex }}
                          />
                        ))}
                        <label
                          className="w-5 h-5 rounded border border-dashed border-white/40 cursor-pointer overflow-hidden flex items-center justify-center text-[9px] text-slate-200"
                          style={{ backgroundColor: settings.frameColorHex }}
                          title="Custom frame filament color"
                        >
                          <input
                            type="color"
                            value={settings.frameColorHex}
                            onChange={(e) =>
                              onUpdateSettings({
                                frameColorHex: e.target.value.toUpperCase(),
                              })
                            }
                            className="sr-only"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-400">
                        Preview Frame & Back in 3D
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={settings.frameShowInPreview}
                        onClick={() =>
                          onUpdateSettings({
                            frameShowInPreview: !settings.frameShowInPreview,
                          })
                        }
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border border-transparent transition-colors ${
                          settings.frameShowInPreview
                            ? 'bg-blue-600'
                            : 'bg-white/15'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            settings.frameShowInPreview
                              ? 'translate-x-4'
                              : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {frameGeometry && (
                      <div className="pt-1.5 border-t border-white/5 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                          <span>Frame Outer</span>
                          <span className="text-slate-200">
                            {frameGeometry.outerWidthMm.toFixed(1)} ×{' '}
                            {frameGeometry.outerHeightMm.toFixed(1)}
                            {isFrontTrayFrame
                              ? ` × ${frameGeometry.totalHeightMm.toFixed(1)}`
                              : ''}{' '}
                            mm
                          </span>
                        </div>
                        {isFrontTrayFrame && (
                          <div className="flex items-center justify-between text-[11px] font-mono text-emerald-300 tabular-nums">
                            <span className="text-slate-400">Front Pocket</span>
                            <span>
                              {frameGeometry.pocketWidthMm.toFixed(1)}×
                              {frameGeometry.pocketHeightMm.toFixed(1)}×
                              {frameGeometry.pocketDepthMm.toFixed(1)}mm
                            </span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={onExportFrame3MF}
                          className="w-full flex items-center justify-center gap-1.5 rounded-md bg-[#1A1E26] hover:bg-[#242A35] border border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Box className="w-3.5 h-3.5 text-blue-400" />
                          {isFrontTrayFrame
                            ? 'Export Frame + Back (.3MF)'
                            : 'Export Frame Only (.3MF)'}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Separate Back Plate Configurator */}
          <div
            className={`rounded-lg bg-[#0B0D11] border border-white/10 p-3 space-y-3 ${
              isPictureOnlyCutMode || isFrontTrayFrame
                ? 'opacity-50 pointer-events-none'
                : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-medium text-slate-200 block">
                  Separate Back Plate (2–3 mm)
                </span>
                <span className="text-[11px] text-slate-400">
                  {isPictureOnlyCutMode
                    ? 'Excluded when Cut exceeds 350 mm'
                    : isFrontTrayFrame
                      ? 'Included in 1-Piece Frame + Back above'
                      : 'Own plate & color · Fits inside frame pocket'}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                disabled={isFrontTrayFrame}
                aria-checked={settings.backPlateEnabled && !isFrontTrayFrame}
                onClick={() =>
                  onUpdateSettings({
                    backPlateEnabled: !settings.backPlateEnabled,
                  })
                }
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border border-transparent transition-colors ${
                  settings.backPlateEnabled && !isFrontTrayFrame
                    ? 'bg-blue-600'
                    : 'bg-white/15'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    settings.backPlateEnabled && !isFrontTrayFrame
                      ? 'translate-x-4'
                      : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {settings.backPlateEnabled && !isFrontTrayFrame && (
              <div className="space-y-2.5 pt-2 border-t border-white/5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-400 whitespace-nowrap">
                    Thickness (2–3 mm)
                  </span>
                  <input
                    type="range"
                    min={2.0}
                    max={3.0}
                    step={0.1}
                    value={Math.max(
                      2.0,
                      Math.min(3.0, settings.backPlateThicknessMm)
                    )}
                    onChange={(e) =>
                      onUpdateSettings({
                        backPlateThicknessMm:
                          parseFloat(e.target.value) || 2.4,
                      })
                    }
                    aria-label="Back plate thickness in millimeters"
                    className="studio-slider flex-1"
                  />
                  <span className="font-mono text-[11px] text-slate-200 w-12 text-right tabular-nums">
                    {Math.max(
                      2.0,
                      Math.min(3.0, settings.backPlateThicknessMm)
                    ).toFixed(1)}{' '}
                    mm
                  </span>
                </div>

                {frameGeometry && backPlateGeometry && (
                  <div className="rounded bg-[#13161C] border border-emerald-500/20 px-2 py-1.5 text-[10px] font-mono text-emerald-300 space-y-0.5 tabular-nums">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Insert Stack:</span>
                      <span>
                        {backPlateGeometry.widthMm}×{backPlateGeometry.heightMm}
                        ×{(artworkTopMm + backPlateGeometry.thicknessMm).toFixed(1)}
                        mm
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Frame Pocket:</span>
                      <span>
                        {frameGeometry.pocketWidthMm.toFixed(1)}×
                        {frameGeometry.pocketHeightMm.toFixed(1)}×
                        {frameGeometry.pocketDepthMm.toFixed(1)}mm
                      </span>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">
                      Back Plate Color (Separate)
                    </span>
                    <span className="font-mono text-[11px] text-slate-300">
                      {settings.backPlateColorHex}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {INDEPENDENT_FRAME_COLORS.map((preset) => (
                      <button
                        key={`bp-${preset.hex}`}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            backPlateColorHex: preset.hex.toUpperCase(),
                          })
                        }
                        title={`${preset.name} (${preset.hex})`}
                        className={`w-5 h-5 rounded border transition-transform cursor-pointer ${
                          settings.backPlateColorHex.toUpperCase() ===
                          preset.hex.toUpperCase()
                            ? 'border-blue-400 scale-110 ring-1 ring-blue-400'
                            : 'border-white/20 opacity-85 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: preset.hex }}
                      />
                    ))}
                    <label
                      className="w-5 h-5 rounded border border-dashed border-white/40 cursor-pointer overflow-hidden flex items-center justify-center"
                      style={{ backgroundColor: settings.backPlateColorHex }}
                      title="Custom back plate filament color"
                    >
                      <input
                        type="color"
                        value={settings.backPlateColorHex}
                        onChange={(e) =>
                          onUpdateSettings({
                            backPlateColorHex: e.target.value.toUpperCase(),
                          })
                        }
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Optional Rotating Shelf Rest Foot */}
          <div
            className={`rounded-lg bg-[#0B0D11] border border-white/10 p-3 space-y-3 ${
              isPictureOnlyCutMode ? 'opacity-50 pointer-events-none' : ''
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="rest-foot-style-select"
                  className="block text-xs font-medium text-slate-200"
                >
                  Rotating Shelf Rest Foot
                </label>
                {isPictureOnlyCutMode ? (
                  <span className="text-[10px] text-sky-300 whitespace-nowrap">
                    Disabled &gt;350 mm
                  </span>
                ) : (
                  standPlateCount > 0 && (
                    <span className="font-mono text-[10px] text-blue-400 tabular-nums">
                      +{standPlateCount}{' '}
                      {standPlateCount === 1 ? 'plate' : 'plates'} (1/obj)
                    </span>
                  )
                )}
              </div>
              <select
                id="rest-foot-style-select"
                value={settings.restFoot.style}
                onChange={(e) =>
                  updateRestFoot({ style: e.target.value as RestFootStyle })
                }
                className="w-full rounded-lg bg-[#13161C] border border-white/10 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {REST_FOOT_STYLE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] leading-snug text-slate-400">
                {
                  REST_FOOT_STYLE_OPTIONS.find(
                    (f) => f.id === settings.restFoot.style
                  )?.desc
                }
              </p>
            </div>

            {settings.restFoot.style !== 'none' && (
              <div className="space-y-2.5 pt-2 border-t border-white/5">
                {settings.restFoot.style === 'swivel-wedge' && (
                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">
                      Pivot Mount
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          {
                            id: 'backplate-boss',
                            label: 'Integrated Back Boss',
                            disabled:
                              !settings.backPlateEnabled || isFrontTrayFrame,
                          },
                          {
                            id: 'adhesive-hub',
                            label: 'Separate Pivot Hub',
                            disabled: false,
                          },
                        ] as Array<{
                          id: RestFootMount;
                          label: string;
                          disabled: boolean;
                        }>
                      ).map((mOpt) => {
                        const effectiveMount =
                          settings.backPlateEnabled && !isFrontTrayFrame
                            ? settings.restFoot.mount
                            : 'adhesive-hub';
                        const active = effectiveMount === mOpt.id;
                        return (
                          <button
                            key={mOpt.id}
                            type="button"
                            disabled={mOpt.disabled}
                            onClick={() => updateRestFoot({ mount: mOpt.id })}
                            title={
                              mOpt.disabled
                                ? isFrontTrayFrame
                                  ? '1-Piece Front-Insert tray prints back-down; use Separate Pivot Hub for zero supports'
                                  : 'Enable Separate Back Plate above to print boss directly on back'
                                : undefined
                            }
                            className={`py-1.5 px-2 rounded text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                              active
                                ? 'bg-blue-600 text-white'
                                : 'bg-[#13161C] text-slate-400 border border-white/10 hover:text-white'
                            }`}
                          >
                            {mOpt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">
                      Foot Quantity
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      {([1, 2] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => updateRestFoot({ count: cnt })}
                          className={`py-1 rounded font-mono text-[11px] transition-colors cursor-pointer ${
                            settings.restFoot.count === cnt
                              ? 'bg-blue-600 text-white'
                              : 'bg-[#13161C] text-slate-400 border border-white/10 hover:text-white'
                          }`}
                        >
                          {cnt === 1 ? '1 Ctr' : '2 L/R'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">
                      Shelf Tilt
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {[10, 15, 20].map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          onClick={() => updateRestFoot({ tiltDeg: deg })}
                          className={`py-1 rounded font-mono text-[11px] transition-colors cursor-pointer tabular-nums ${
                            settings.restFoot.tiltDeg === deg
                              ? 'bg-blue-600 text-white'
                              : 'bg-[#13161C] text-slate-400 border border-white/10 hover:text-white'
                          }`}
                        >
                          {deg}°
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] text-slate-400 block">
                    3D Preview Angle
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    {[
                      { open: true, label: 'Open (On Shelf)' },
                      { open: false, label: 'Folded (Flat)' },
                    ].map((opt) => (
                      <button
                        key={String(opt.open)}
                        type="button"
                        onClick={() =>
                          updateRestFoot({ previewOpen: opt.open })
                        }
                        className={`py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                          settings.restFoot.previewOpen === opt.open
                            ? 'bg-blue-600 text-white'
                            : 'bg-[#13161C] text-slate-400 border border-white/10 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">
                      Stand Color (Own Plate)
                    </span>
                    <span className="font-mono text-[11px] text-slate-300">
                      {settings.restFoot.colorHex}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {INDEPENDENT_FRAME_COLORS.map((preset) => (
                      <button
                        key={`rf-${preset.hex}`}
                        type="button"
                        onClick={() =>
                          updateRestFoot({
                            colorHex: preset.hex.toUpperCase(),
                          })
                        }
                        title={`${preset.name} (${preset.hex})`}
                        className={`w-5 h-5 rounded border transition-transform cursor-pointer ${
                          settings.restFoot.colorHex.toUpperCase() ===
                          preset.hex.toUpperCase()
                            ? 'border-blue-400 scale-110 ring-1 ring-blue-400'
                            : 'border-white/20 opacity-85 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: preset.hex }}
                      />
                    ))}
                    <label
                      className="w-5 h-5 rounded border border-dashed border-white/40 cursor-pointer overflow-hidden flex items-center justify-center"
                      style={{ backgroundColor: settings.restFoot.colorHex }}
                      title="Custom stand filament color"
                    >
                      <input
                        type="color"
                        value={settings.restFoot.colorHex}
                        onChange={(e) =>
                          updateRestFoot({
                            colorHex: e.target.value.toUpperCase(),
                          })
                        }
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Print Build Summary */}
        <section className="rounded-lg bg-[#0B0D11] border border-white/10 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Panel Footprint</span>
            <span className="font-mono text-slate-200 tabular-nums">
              {settings.pictureWidthMm} × {settings.pictureHeightMm} mm
            </span>
          </div>
          {artworkPlateCount > 1 && (
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Cut Parts</span>
              <span className="font-mono text-sky-400 tabular-nums">
                {splitPlan.cols}×{splitPlan.rows} ({artworkPlateCount} parts)
              </span>
            </div>
          )}
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Panel Height</span>
            <span className="font-mono text-slate-200 tabular-nums">
              {artworkTopMm.toFixed(2)} mm ({totalLayers} layers)
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">3MF Plates (1 obj/plate)</span>
            <span className="font-mono text-blue-400 tabular-nums text-right">
              {plateCount} {plateCount === 1 ? 'Plate' : 'Plates'} (
              {artworkPlateCount > 1
                ? `${artworkPlateCount} Panels`
                : 'Panel'}
              {framePlateCount > 0
                ? isFrontTrayFrame
                  ? ' + Frame+Back'
                  : ' + Frame'
                : ''}
              {backPlateCount > 0
                ? backPlateCount > 1
                  ? ` + ${backPlateCount} Backs`
                  : ' + Back'
                : ''}
              {standPlateCount > 0 ? ` + ${standPlateCount} Stand` : ''}
              )
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Color Changes</span>
            <span className="font-mono text-emerald-400 tabular-nums">
              {swapCount} {swapCount === 1 ? 'swap' : 'swaps'} (1/layer)
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Mesh Complexity</span>
            <span className="font-mono text-slate-200 tabular-nums">
              {totalTriangles.toLocaleString()} tris
            </span>
          </div>

          {materialEstimate && (
            <>
              <div className="h-px bg-white/10" />
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Est. Filament (1.75mm)</span>
                <span className="font-mono text-sky-300 tabular-nums">
                  {materialEstimate.totalGrams.toFixed(1)} g ·{' '}
                  {materialEstimate.totalMeters.toFixed(2)} m
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500">Breakdown</span>
                <span className="font-mono text-slate-400 tabular-nums text-right">
                  Art{' '}
                  {materialEstimate.bands
                    .reduce((s, b) => s + b.grams, 0)
                    .toFixed(1)}
                  g
                  {materialEstimate.frameGrams > 0
                    ? ` · Frame ${materialEstimate.frameGrams.toFixed(1)}g`
                    : ''}
                  {materialEstimate.backPlateGrams > 0
                    ? ` · Back ${materialEstimate.backPlateGrams.toFixed(1)}g`
                    : ''}
                  {materialEstimate.standGrams > 0
                    ? ` · Stand ${materialEstimate.standGrams.toFixed(1)}g`
                    : ''}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Est. Time · all plates</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  ~{formatPrintDuration(materialEstimate.estimatedPrintMinutes)}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 leading-snug">Geometry-based estimate for artwork, frame, back and stand plates shown above. Slicer settings, travel and material swaps may change actual print time.</p>
            </>
          )}

          {validationReport && (
            <>
              <div className="h-px bg-white/10" />
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-400 flex items-center gap-1">
                  <PackageCheck className="w-3.5 h-3.5 text-slate-400" />
                  3MF Validation
                </span>
                {validationReport.valid ? (
                  <span className="flex items-center gap-1 font-mono text-[11px] text-emerald-400 tabular-nums">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Watertight · 0 open
                  </span>
                ) : (
                  <span className="flex items-center gap-1 font-mono text-[11px] text-red-400 tabular-nums">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {validationReport.errors.length} geometry issue
                    {validationReport.errors.length === 1 ? '' : 's'}
                  </span>
                )}
              </div>
              {!validationReport.valid && validationReport.errors.length > 0 && (
                <p className="text-[10px] text-red-300 leading-snug">
                  {validationReport.errors[0]}
                </p>
              )}
            </>
          )}
        </section>
      </div>

      {/* Pinned Export Footer */}
      <div className="p-4 border-t border-white/10 bg-[#13161C] space-y-2">
        <button
          type="button"
          disabled={!canExport}
          onClick={onExport3MF}
          className="w-full flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-4 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          {isExporting
            ? 'Packaging 3MF...'
            : `Export 3MF (${plateCount} ${plateCount === 1 ? 'Plate' : 'Plates'})`}
        </button>

        <button
          type="button"
          onClick={onOpenSwapGuide}
          className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-[#0B0D11] hover:bg-white/5 border border-white/10 px-3 py-1.5 text-[11px] font-medium text-slate-300 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Info className="w-3.5 h-3.5" />
          View Filament Swap & Plate Guide
        </button>
      </div>
    </aside>
  );
};
