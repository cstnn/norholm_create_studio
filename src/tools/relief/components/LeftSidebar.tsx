import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Crop,
  Maximize2,
  Minimize2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import type {
  ColorBand,
  FeatureDiagnostics,
  ImageCropSettings,
  ImageGuardrailInfo,
  PreFilterMode,
  TracePrecision,
  TraceSettings,
} from '../types/studio';
import { drawCroppedImage } from '../utils/imageQuantizer';

interface LeftSidebarProps {
  colorCount: number;
  suggestedColorCount: number | null;
  onColorCountChange: (count: number) => void;
  onReduceToFourAms?: () => void;
  pictureWidthMm: number;
  pictureHeightMm: number;
  cropSettings: ImageCropSettings;
  onCropChange: (patch: Partial<ImageCropSettings>) => void;
  onResetCrop: () => void;
  onAutoFitToImage: () => void;
  traceSettings: TraceSettings;
  onUpdateTrace: (patch: Partial<TraceSettings>) => void;
  activeImageEl: HTMLImageElement | null;
  uploadError: string | null;
  guardrailInfo?: ImageGuardrailInfo | null;
  featureDiagnostics?: FeatureDiagnostics | null;
  onCleanSubNozzleSpecks?: () => void;
  isProcessing?: boolean;
  artworkTitle: string;
  sourcePreviewUrl: string | null;
  stackRationale: string;
  bands: ColorBand[];
  onUploadFile: (file: File) => void;
  onTryExample: () => void;
  onReoptimizeStack: () => void;
}

const COLOR_COUNTS = [2, 3, 4, 5, 6, 7, 8];

const PROMPT_STYLES = [
  'Flat Vector Poster',
  'Bold Linocut / Woodcut',
  'Minimalist Geometric',
  'Retro National Park',
];

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  colorCount,
  suggestedColorCount,
  onColorCountChange,
  onReduceToFourAms,
  pictureWidthMm,
  pictureHeightMm,
  cropSettings,
  onCropChange,
  onResetCrop,
  onAutoFitToImage,
  traceSettings,
  onUpdateTrace,
  activeImageEl,
  uploadError,
  guardrailInfo = null,
  featureDiagnostics = null,
  onCleanSubNozzleSpecks,
  isProcessing = false,
  artworkTitle,
  sourcePreviewUrl,
  stackRationale,
  bands,
  onUploadFile,
  onTryExample,
  onReoptimizeStack,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cropPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [promptTopic, setPromptTopic] = useState('Desert cactus hills at sunset');
  const [promptColors, setPromptColors] = useState<number>(colorCount);
  const [promptStyle, setPromptStyle] = useState<string>(PROMPT_STYLES[0]);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  }>({ dragging: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0 });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
      e.target.value = '';
    }
  };

  // Render live aspect-matched crop/resize preview canvas
  useEffect(() => {
    const canvas = cropPreviewCanvasRef.current;
    if (!canvas || !activeImageEl) return;
    const prevW = 240;
    const prevH = Math.max(
      100,
      Math.round((prevW * pictureHeightMm) / pictureWidthMm)
    );
    try {
      const data = drawCroppedImage(
        activeImageEl,
        prevW,
        prevH,
        cropSettings,
        true
      );
      canvas.width = prevW;
      canvas.height = prevH;
      const ctx = canvas.getContext('2d');
      ctx?.putImageData(data, 0, 0);
    } catch {
      // Ignore draw race while image decodes
    }
  }, [activeImageEl, cropSettings, pictureWidthMm, pictureHeightMm, sourcePreviewUrl]);

  const naturalW = activeImageEl?.naturalWidth || activeImageEl?.width || 0;
  const naturalH = activeImageEl?.naturalHeight || activeImageEl?.height || 0;

  return (
    <aside className="w-full lg:w-[318px] shrink-0 h-full bg-[#13161C] border-r border-white/10 flex flex-col overflow-y-auto">
      <div className="studio-relief-settings p-4 space-y-5">
        {/* Step 1: Artwork Image Prompt Guide */}
        <details className="studio-prompt-assist space-y-2.5">
          <summary className="cursor-pointer text-xs font-semibold">Prompt assistance</summary>
          <div className="space-y-2.5 pt-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <h2 className="text-sm font-semibold text-white tracking-tight truncate">
                Step 1 · Generate Image Prompt
              </h2>
            </div>
            <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
              Max {promptColors} colors
            </span>
          </div>

          <p className="text-[11px] leading-snug text-slate-300">
            First generate a flat-color image in any image generation AI using
            the prompt below, then upload it in Step 2.
          </p>

          <div className="rounded-lg bg-[#0B0D11] border border-white/10 p-2.5 space-y-2.5">
            <div className="space-y-1">
              <label
                htmlFor="artwork-topic-input"
                className="text-[11px] text-slate-400 block"
              >
                Theme / Topic
              </label>
              <input
                id="artwork-topic-input"
                type="text"
                value={promptTopic}
                onChange={(e) => setPromptTopic(e.target.value)}
                placeholder="e.g. Alpine fox silhouette in pine forest"
                className="w-full rounded bg-[#13161C] border border-white/10 px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label
                  htmlFor="artwork-style-select"
                  className="text-[11px] text-slate-400 block"
                >
                  Style
                </label>
                <select
                  id="artwork-style-select"
                  value={promptStyle}
                  onChange={(e) => setPromptStyle(e.target.value)}
                  className="w-full rounded bg-[#13161C] border border-white/10 px-2 py-1 text-[11px] text-slate-100 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  {PROMPT_STYLES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] text-slate-400 block">
                  Max Colors
                </span>
                <select
                  aria-label="Maximum colors for artwork prompt"
                  value={promptColors}
                  onChange={(e) =>
                    setPromptColors(parseInt(e.target.value, 10) || 4)
                  }
                  className="w-full rounded bg-[#13161C] border border-white/10 px-2 py-1 font-mono text-[11px] text-slate-100 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  {COLOR_COUNTS.map((c) => (
                    <option key={c} value={c}>
                      {c} colors max
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded bg-[#13161C] border border-white/5 p-2 text-[10px] leading-relaxed text-slate-300 select-all">
              {`Create a ${promptStyle.toLowerCase()} illustration of "${promptTopic.trim() || 'your subject'}" strictly using AT MOST ${promptColors} solid, distinct flat colors (high contrast between every color, clear dark/light separation). Edge-to-edge full bleed composition matching ${pictureWidthMm}:${pictureHeightMm} ratio. Crisp clean vector shapes with thick well-defined boundaries (>= 2mm printable features). NO gradients, NO soft shadows, NO textures, NO halftone dots, NO text, NO borders or frames.`}
            </div>

            <button
              type="button"
              onClick={async () => {
                const promptText = `Create a ${promptStyle.toLowerCase()} illustration of "${promptTopic.trim() || 'your subject'}" strictly using AT MOST ${promptColors} solid, distinct flat colors (high contrast between every color, clear dark/light separation). Edge-to-edge full bleed composition matching ${pictureWidthMm}:${pictureHeightMm} ratio. Crisp clean vector shapes with thick well-defined boundaries (>= 2mm printable features). NO gradients, NO soft shadows, NO textures, NO halftone dots, NO text, NO borders or frames.`;
                try {
                  await navigator.clipboard.writeText(promptText);
                  setCopiedPrompt(true);
                  window.setTimeout(() => setCopiedPrompt(false), 1800);
                } catch {
                  // Ignore clipboard failure
                }
              }}
              className="w-full flex items-center justify-center gap-1.5 rounded-md bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 px-2.5 py-1.5 text-[11px] font-medium text-blue-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedPrompt ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Artwork Prompt Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Artwork Prompt
                </>
              )}
            </button>
          </div>
          </div>
        </details>

        <div className="studio-onboarding-divider h-px bg-white/10" />

        {/* Upload Image & Palette Section */}
        <section className="studio-upload-section space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white tracking-tight">
              Upload image
            </h2>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {pictureWidthMm} × {pictureHeightMm} mm
            </span>
          </div>

          <button type="button" onClick={onTryExample} className="studio-try-example text-xs font-medium">Try example artwork</button>

          {/* Drag-and-drop Upload Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFile(false);
              const file = e.dataTransfer.files?.[0];
              if (file) onUploadFile(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`rounded-lg border border-dashed p-3 text-center transition-colors cursor-pointer ${
              isDraggingFile
                ? 'border-blue-400 bg-blue-500/10'
                : 'border-white/15 bg-[#0B0D11] hover:border-blue-500/60 hover:bg-[#11151E]'
            }`}
          >
            <div className="flex items-center justify-center gap-2 text-xs font-medium text-slate-200">
              <Upload className="w-4 h-4 text-blue-400 shrink-0" />
              <span>Upload Image (PNG, JPG, WebP, SVG)</span>
            </div>
            <p className="mt-1 text-[10px] text-slate-400">
              100% local in-browser processing (≤20 MB, 4.2 MP cap) · Auto-fits ratio
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {guardrailInfo?.note && (
            <div className="rounded-lg bg-sky-500/10 border border-sky-500/25 px-2.5 py-2 text-[11px] text-sky-200 leading-snug">
              {guardrailInfo.note}
            </div>
          )}

          {/* Main Painting Color Count Selector (2..8) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-300">
                Painting Colors (2–8)
              </span>
              <div className="flex items-center gap-1.5">
                {onReduceToFourAms && (
                  <button
                    type="button"
                    disabled={!sourcePreviewUrl || isProcessing}
                    onClick={onReduceToFourAms}
                    title="Auto-reduce image palette to 4 AMS-compatible filament colors"
                    className={`px-1.5 py-0.5 rounded font-mono text-[10px] border transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                      colorCount === 4
                        ? 'bg-blue-600/20 text-blue-300 border-blue-500/40'
                        : 'bg-[#0B0D11] text-slate-300 border-white/10 hover:border-blue-400/50 hover:text-white'
                    }`}
                  >
                    4-Color AMS
                  </button>
                )}
                {suggestedColorCount !== null && (
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => onColorCountChange(suggestedColorCount)}
                    title="Apply auto-suggested color count"
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[10px] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                      colorCount === suggestedColorCount
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-[#0B0D11] text-blue-300 border border-white/10 hover:border-blue-400/50'
                    }`}
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    Auto: {suggestedColorCount}
                  </button>
                )}
                <span className="font-mono text-[11px] text-blue-400 tabular-nums">
                  {colorCount === 2 ? '2c' : `${colorCount}c`}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1 rounded-lg bg-[#0B0D11] p-1 border border-white/5">
              {COLOR_COUNTS.map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  disabled={isProcessing}
                  onClick={() => onColorCountChange(cnt)}
                  className={`relative py-1.5 rounded-md font-mono text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                    colorCount === cnt
                      ? 'bg-blue-600 text-white'
                      : suggestedColorCount === cnt
                        ? 'text-emerald-300 hover:bg-white/5'
                        : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cnt}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-slate-400 leading-snug">
              Changing count recomputes colors & Back → Front sequence. Frame &
              back plate keep separate colors.
            </p>
          </div>

          {uploadError && (
            <div className="flex items-start gap-2 rounded-lg bg-red-500/10 border border-red-500/30 p-2.5 text-xs text-red-200">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{uploadError}</span>
            </div>
          )}
        </section>

        <div className="h-px bg-white/10" />

        {/* Image Resize & Crop Tool */}
        {sourcePreviewUrl && (
          <>
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Crop className="w-3.5 h-3.5 text-blue-400" />
                  <h3 className="text-xs font-semibold text-slate-200">
                    Image Resize & Crop
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  {naturalW > 0 && (
                    <span className="font-mono text-[10px] text-slate-400">
                      {naturalW}×{naturalH}px
                    </span>
                  )}
                  {activeImageEl && (
                    <button
                      type="button"
                      onClick={onAutoFitToImage}
                      title="Auto-resize dimensions to image aspect ratio (≤200mm)"
                      className="px-1.5 py-0.5 rounded bg-[#0B0D11] border border-white/10 text-[10px] text-blue-300 hover:text-white cursor-pointer"
                    >
                      Auto-Fit
                    </button>
                  )}
                </div>
              </div>

              {/* Interactive Drag-to-Pan Frame Preview */}
              <div className="rounded-lg bg-[#0B0D11] border border-white/10 p-2.5 space-y-2.5">
                <div className="flex justify-center">
                  <div
                    className="relative w-full max-w-[200px] max-h-[160px] rounded border border-blue-500/40 overflow-hidden bg-[#171A21] cursor-move select-none"
                    style={{
                      aspectRatio: `${pictureWidthMm} / ${pictureHeightMm}`,
                    }}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      dragStateRef.current = {
                        dragging: true,
                        startX: e.clientX,
                        startY: e.clientY,
                        origPanX: cropSettings.panX,
                        origPanY: cropSettings.panY,
                      };
                    }}
                    onPointerMove={(e) => {
                      if (!dragStateRef.current.dragging) return;
                      const dx = (e.clientX - dragStateRef.current.startX) / 90;
                      const dy = (e.clientY - dragStateRef.current.startY) / 90;
                      onCropChange({
                        fitMode: 'custom',
                        panX: Math.max(
                          -1,
                          Math.min(1, dragStateRef.current.origPanX + dx)
                        ),
                        panY: Math.max(
                          -1,
                          Math.min(1, dragStateRef.current.origPanY + dy)
                        ),
                      });
                    }}
                    onPointerUp={() => {
                      dragStateRef.current.dragging = false;
                    }}
                    title="Drag image to reposition crop"
                  >
                    <canvas
                      ref={cropPreviewCanvasRef}
                      className="w-full h-full object-contain pointer-events-none"
                    />
                  </div>
                </div>

                {/* Fit / Fill / Reset */}
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onCropChange({ fitMode: 'fit', zoom: 1, panX: 0, panY: 0 })
                    }
                    className={`flex items-center justify-center gap-1 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      cropSettings.fitMode === 'fit'
                        ? 'bg-blue-600 text-white'
                        : 'bg-[#13161C] text-slate-300 border border-white/10 hover:text-white'
                    }`}
                  >
                    <Minimize2 className="w-3 h-3" />
                    Fit Whole
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCropChange({
                        fitMode: 'fill',
                        zoom: 1,
                        panX: 0,
                        panY: 0,
                      })
                    }
                    className={`flex items-center justify-center gap-1 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      cropSettings.fitMode === 'fill'
                        ? 'bg-blue-600 text-white'
                        : 'bg-[#13161C] text-slate-300 border border-white/10 hover:text-white'
                    }`}
                  >
                    <Maximize2 className="w-3 h-3" />
                    Fill Crop
                  </button>
                  <button
                    type="button"
                    onClick={onResetCrop}
                    className="flex items-center justify-center gap-1 py-1 rounded text-[11px] font-medium bg-[#13161C] text-slate-300 border border-white/10 hover:text-white transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                </div>

                {/* Zoom / Scale Slider */}
                <div className="space-y-1.5 pt-1 border-t border-white/5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">
                      Image Scale
                    </span>
                    <input
                      type="range"
                      min={0.5}
                      max={3.0}
                      step={0.05}
                      value={cropSettings.zoom}
                      onChange={(e) =>
                        onCropChange({
                          fitMode: 'custom',
                          zoom: parseFloat(e.target.value) || 1,
                        })
                      }
                      aria-label="Image zoom scale"
                      className="studio-slider flex-1"
                    />
                    <span className="font-mono text-[11px] text-slate-200 w-10 text-right">
                      {Math.round(cropSettings.zoom * 100)}%
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">Pan X / Y</span>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={cropSettings.panX}
                      onChange={(e) =>
                        onCropChange({
                          fitMode: 'custom',
                          panX: parseFloat(e.target.value) || 0,
                        })
                      }
                      aria-label="Horizontal crop pan"
                      className="studio-slider flex-1"
                    />
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={cropSettings.panY}
                      onChange={(e) =>
                        onCropChange({
                          fitMode: 'custom',
                          panY: parseFloat(e.target.value) || 0,
                        })
                      }
                      aria-label="Vertical crop pan"
                      className="studio-slider flex-1"
                    />
                  </div>
                </div>
              </div>
            </section>

            <div className="h-px bg-white/10" />
          </>
        )}

        {/* Line Tracing & Smoothness Controls */}
        <details className="studio-advanced-image"><summary>Advanced image processing</summary><section className="space-y-2.5 mt-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-400" />
              <h3 className="text-xs font-semibold text-slate-200">
                Line Tracing & Smoothness
              </h3>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateTrace({
                  preFilterMode: 'bilateral',
                  preFilterStrength: 1.5,
                  tracePrecision: 'standard',
                  curveSmoothness: 65,
                  preserveCorners: true,
                  detailLevel: 65,
                })
              }
              className="text-[10px] text-slate-400 hover:text-white cursor-pointer"
            >
              Reset
            </button>
          </div>

          <div className="rounded-lg bg-[#0B0D11] border border-white/10 p-2.5 space-y-2.5">
            {/* 2D Pre-Filter Mode */}
            <div className="space-y-1">
              <span className="text-[11px] text-slate-400 block">
                2D Pre-Filter (Before Color Split)
              </span>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'bilateral', label: 'Edge-Smart' },
                    { id: 'gaussian', label: 'Gaussian' },
                    { id: 'none', label: 'Off' },
                  ] as Array<{ id: PreFilterMode; label: string }>
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onUpdateTrace({ preFilterMode: mode.id })}
                    className={`py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      traceSettings.preFilterMode === mode.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-[#13161C] text-slate-300 border border-white/10 hover:text-white'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Filter Strength */}
            {traceSettings.preFilterMode !== 'none' && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 whitespace-nowrap">
                  Filter Strength
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={3.0}
                  step={0.25}
                  value={traceSettings.preFilterStrength}
                  onChange={(e) =>
                    onUpdateTrace({
                      preFilterStrength: parseFloat(e.target.value) || 1.5,
                    })
                  }
                  aria-label="Pre-filter strength"
                  className="studio-slider flex-1"
                />
                <span className="font-mono text-[11px] text-slate-200 w-9 text-right">
                  {traceSettings.preFilterStrength.toFixed(1)}
                </span>
              </div>
            )}

            {/* Trace Precision */}
            <div className="space-y-1 pt-1 border-t border-white/5">
              <span className="text-[11px] text-slate-400 block">
                Trace Sampling Precision
              </span>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    { id: 'standard', label: 'Standard' },
                    { id: 'high', label: 'High (1.6× Grid)' },
                  ] as Array<{ id: TracePrecision; label: string }>
                ).map((prec) => (
                  <button
                    key={prec.id}
                    type="button"
                    onClick={() => onUpdateTrace({ tracePrecision: prec.id })}
                    className={`py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      traceSettings.tracePrecision === prec.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-[#13161C] text-slate-300 border border-white/10 hover:text-white'
                    }`}
                  >
                    {prec.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Curve Smoothness */}
            <div className="space-y-1.5 pt-1 border-t border-white/5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 whitespace-nowrap">
                  Curve Smoothness
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={traceSettings.curveSmoothness}
                  onChange={(e) =>
                    onUpdateTrace({
                      curveSmoothness: parseInt(e.target.value, 10) || 0,
                    })
                  }
                  aria-label="Contour curve smoothness"
                  className="studio-slider flex-1"
                />
                <span className="font-mono text-[11px] text-slate-200 w-9 text-right">
                  {traceSettings.curveSmoothness}%
                </span>
              </div>

              {/* Detail Level */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 whitespace-nowrap">
                  Detail Level
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={traceSettings.detailLevel}
                  onChange={(e) =>
                    onUpdateTrace({
                      detailLevel: parseInt(e.target.value, 10) || 0,
                    })
                  }
                  aria-label="Detail level from clean shapes to fine lines"
                  className="studio-slider flex-1"
                />
                <span className="font-mono text-[11px] text-slate-200 w-9 text-right">
                  {traceSettings.detailLevel}%
                </span>
              </div>
            </div>

            {/* Preserve Sharp Corners Switch */}
            <div className="flex items-center justify-between pt-1 border-t border-white/5">
              <span className="text-[11px] text-slate-300">
                Preserve Sharp Corners
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={traceSettings.preserveCorners}
                onClick={() =>
                  onUpdateTrace({
                    preserveCorners: !traceSettings.preserveCorners,
                  })
                }
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border border-transparent transition-colors ${
                  traceSettings.preserveCorners ? 'bg-blue-600' : 'bg-white/15'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    traceSettings.preserveCorners
                      ? 'translate-x-4'
                      : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </section></details>

        <div className="h-px bg-white/10" />

        {/* Active Source Artwork & Layer Sequence */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-200 truncate">
              {artworkTitle}
            </h3>
            <button
              type="button"
              disabled={!sourcePreviewUrl}
              onClick={onReoptimizeStack}
              title="Recompute optimal color matching & Back → Front layer sequence"
              className="flex items-center gap-1 text-[11px] font-medium text-blue-400 hover:text-blue-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Wand2 className="w-3 h-3" />
              Auto Stack
            </button>
          </div>

          {sourcePreviewUrl && (
            <div className="flex items-center gap-3 rounded-lg bg-[#0B0D11] border border-white/10 p-2.5">
              <img
                src={sourcePreviewUrl}
                alt={artworkTitle}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded border border-white/10 object-contain bg-[#171A21] shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[11px] font-medium text-slate-300">
                  Sequence ({bands.length} Colors)
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {bands.map((b, i) => (
                    <div
                      key={b.id}
                      className="flex items-center gap-1 text-[10px] font-mono text-slate-300"
                      title={`${i + 1}. ${b.name} (${b.hex})`}
                    >
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-sm border border-white/20"
                        style={{ backgroundColor: b.hex }}
                      />
                      <span>{i + 1}</span>
                    </div>
                  ))}
                </div>
                <div className="text-[10px] text-slate-400">
                  Back (1) → Front ({bands.length})
                </div>
              </div>
            </div>
          )}

          {stackRationale && (
            <div className="rounded-lg bg-[#0B0D11] border border-white/10 p-2.5 text-[11px] leading-relaxed text-slate-300">
              {stackRationale}
            </div>
          )}

          {/* Minimum Printable Feature Diagnostics */}
          {featureDiagnostics && (
            <div
              className={`rounded-lg border p-2.5 space-y-2 ${
                featureDiagnostics.hasWarnings
                  ? 'bg-amber-500/10 border-amber-500/30'
                  : 'bg-[#0B0D11] border-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {featureDiagnostics.hasWarnings ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  )}
                  <span className="text-[11px] font-medium text-slate-200 truncate">
                    {featureDiagnostics.hasWarnings
                      ? `${featureDiagnostics.totalSubNozzleRegions} Sub-Nozzle Specks`
                      : 'Printable Feature Check'}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-slate-400 shrink-0 tabular-nums">
                  ≥{featureDiagnostics.minRecommendedFeatureMm.toFixed(2)}mm
                </span>
              </div>

              {featureDiagnostics.hasWarnings ? (
                <>
                  <div className="space-y-1">
                    {featureDiagnostics.bandWarnings.slice(0, 4).map((w) => (
                      <div
                        key={w.bandIndex}
                        className="flex items-center justify-between text-[10px] text-amber-200/90 font-mono tabular-nums"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm border border-white/20 shrink-0"
                            style={{ backgroundColor: w.hex }}
                          />
                          <span className="truncate font-sans text-slate-200">
                            {w.bandName}
                          </span>
                        </div>
                        <span className="shrink-0 ml-2">
                          {w.subNozzleRegions}× (min {w.smallestFeatureMm.toFixed(2)}mm)
                        </span>
                      </div>
                    ))}
                  </div>
                  {onCleanSubNozzleSpecks && (
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={onCleanSubNozzleSpecks}
                      className="w-full rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 px-2.5 py-1.5 text-[11px] font-medium text-amber-100 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                    >
                      Clean Sub-Nozzle Specks
                    </button>
                  )}
                </>
              ) : (
                <p className="text-[10px] text-slate-400 leading-snug">
                  All color regions exceed the{' '}
                  {featureDiagnostics.nozzleSizeMm.toFixed(1)} mm nozzle minimum
                  trace threshold.
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};
