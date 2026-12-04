import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { STUDIO_COMMAND_EVENT, STUDIO_EXPORT_STATE_EVENT, type StudioCommand } from '../../studioCommands';
import { Download } from 'lucide-react';
import { LeftSidebar } from './components/LeftSidebar';
import { RightSidebar } from './components/RightSidebar';
import { SwapGuideModal } from './components/SwapGuideModal';
import { Viewport3D } from './components/Viewport3D';
import type {
  BackPlateGeometryData,
  BandGeometryData,
  ColorBand,
  ExportValidationReport,
  FeatureDiagnostics,
  FilamentProfileId,
  FrameGeometryData,
  ImageCropSettings,
  ImageGuardrailInfo,
  MaterialEstimate,
  PictureTileData,
  PrintSettings,
  ProcessingStatus,
  StandPartGeometryData,
  TraceSettings,
  ViewMode,
} from './types/studio';
import { exportBandsTo3MF, exportFrameTo3MF } from './utils/export3mf';
import {
  getFilamentProfile,
  snapBandsToFilamentProfile,
} from './utils/filamentProfiles';
import {
  DEFAULT_BED_SPLIT_SETTINGS,
  DEFAULT_CROP_SETTINGS,
  DEFAULT_REST_FOOT_SETTINGS,
  DEFAULT_TRACE_SETTINGS,
  computeAutoFitDimensionsMm,
  computeGridDims,
  computeSampleDims,
  drawCroppedImage,
  loadBoundedImageFromFile,
  loadImageElement,
  svgToDataUrl,
} from './utils/imageQuantizer';
import { STARTER_ARTWORKS } from './utils/starterArtworks';
import {
  CancelledError,
  ReliefWorkerClient,
} from './utils/workerPipeline';

const INITIAL_ARTWORK = STARTER_ARTWORKS[0];

const IDLE_STATUS: ProcessingStatus = {
  active: false,
  jobId: 0,
  stage: '',
  progress: 0,
  cancelled: false,
};

type SavedSession = { artworkTitle: string; sourcePreviewUrl: string | null; imageOmitted?: boolean; settings: PrintSettings; cropSettings: ImageCropSettings; bands: ColorBand[] };
function readSavedSession(): SavedSession | null {
  try {
    const raw = sessionStorage.getItem('norholm:chromalayer:session');
    if (!raw) return null;
    const data = JSON.parse(raw) as SavedSession;
    return data && Array.isArray(data.bands) && data.bands.length >= 2 && data.settings?.pictureWidthMm ? data : null;
  } catch { return null; }
}

export default function App() {
  const saved = useRef(readSavedSession()).current;
  const [artworkTitle, setArtworkTitle] = useState(saved?.artworkTitle ?? INITIAL_ARTWORK.title);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(() =>
    saved ? saved.sourcePreviewUrl : svgToDataUrl(INITIAL_ARTWORK.svg)
  );
  const [isSvgSource, setIsSvgSource] = useState(() => saved ? Boolean(saved.sourcePreviewUrl?.startsWith('data:image/svg+xml')) : true);
  const [stackRationale, setStackRationale] = useState(
    INITIAL_ARTWORK.rationale
  );
  const [suggestedColorCount, setSuggestedColorCount] = useState<number | null>(
    INITIAL_ARTWORK.colorCount
  );

  const [bands, setBands] = useState<ColorBand[]>(() =>
    saved?.bands ?? INITIAL_ARTWORK.colors.map((c, idx) => ({
      id: `init-${idx}`,
      name: c.name,
      hex: c.hex,
      layers: c.layers,
    }))
  );

  const [settings, setSettings] = useState<PrintSettings>({
    colorCount: INITIAL_ARTWORK.colorCount,
    pictureWidthMm: 200,
    pictureHeightMm: 200,
    aspectLocked: true,
    layerHeightMm: 0.12,
    nozzleSizeMm: 0.4,
    baseLayers: 4,
    frameStyle: 'rear-beveled',
    frameWidthMm: 10,
    frameClearanceMm: 0.35,
    frameColorHex: '#1C1F26',
    frameShowInPreview: true,
    backPlateEnabled: true,
    backPlateThicknessMm: 2.4,
    backPlateColorHex: '#141519',
    frontTrayBackThicknessMm: 2.4,
    restFoot: DEFAULT_REST_FOOT_SETTINGS,
    trace: DEFAULT_TRACE_SETTINGS,
    bedSplit: DEFAULT_BED_SPLIT_SETTINGS,
    materialProfileId: 'bambu-pla-basic',
    ...saved?.settings,
  });

  const [cropSettings, setCropSettings] = useState<ImageCropSettings>(
    saved?.cropSettings ?? DEFAULT_CROP_SETTINGS
  );

  const [viewMode, setViewMode] = useState<ViewMode>('3d');
  const [mobilePanel, setMobilePanel] = useState<'create' | 'view' | 'layers'>(
    'view'
  );
  const [swapModalOpen, setSwapModalOpen] = useState(false);

  const [isExporting, setIsExporting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [guardrailInfo, setGuardrailInfo] = useState<ImageGuardrailInfo | null>(
    null
  );
  const [activeImageEl, setActiveImageEl] = useState<HTMLImageElement | null>(
    null
  );

  const [isolatedBandIndex, setIsolatedBandIndex] = useState<number | null>(
    null
  );
  const [processingStatus, setProcessingStatus] =
    useState<ProcessingStatus>(IDLE_STATUS);

  const { gridW, gridH } = useMemo(
    () =>
      computeGridDims(
        settings.pictureWidthMm,
        settings.pictureHeightMm,
        settings.nozzleSizeMm,
        settings.trace.tracePrecision
      ),
    [
      settings.pictureWidthMm,
      settings.pictureHeightMm,
      settings.nozzleSizeMm,
      settings.trace.tracePrecision,
    ]
  );

  // Worker-computed relief geometry & diagnostics state
  const [quantizedGrid, setQuantizedGrid] = useState<Uint8Array>(
    () => new Uint8Array(gridW * gridH)
  );
  const [bandGeometries, setBandGeometries] = useState<BandGeometryData[]>([]);
  const [completedArtworkKey, setCompletedArtworkKey] = useState<string | null>(null);
  const [tiles, setTiles] = useState<PictureTileData[]>([]);
  const [frameGeometry, setFrameGeometry] = useState<FrameGeometryData | null>(
    null
  );
  const [backPlateGeometry, setBackPlateGeometry] =
    useState<BackPlateGeometryData | null>(null);
  const [standParts, setStandParts] = useState<StandPartGeometryData[]>([]);
  const [featureDiagnostics, setFeatureDiagnostics] =
    useState<FeatureDiagnostics | null>(null);
  const [materialEstimate, setMaterialEstimate] =
    useState<MaterialEstimate | null>(null);
  const [validationReport, setValidationReport] =
    useState<ExportValidationReport | null>(null);

  const canExport = !processingStatus.active && !isExporting && bandGeometries.length > 0 && validationReport?.valid !== false;
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(STUDIO_EXPORT_STATE_EVENT, { detail: { tool: 'relief', status: isExporting ? 'exporting' : processingStatus.active ? 'preparing' : validationReport?.valid === false ? 'blocked' : canExport ? 'ready' : 'preparing', reason: validationReport?.valid === false ? validationReport.errors[0] : undefined } }));
  }, [canExport, isExporting, processingStatus.active, validationReport]);

  useEffect(() => {
    try {
      const imageOmitted = Boolean(sourcePreviewUrl && sourcePreviewUrl.length > 2_000_000);
      sessionStorage.setItem('norholm:chromalayer:session', JSON.stringify({ artworkTitle, sourcePreviewUrl: imageOmitted ? null : sourcePreviewUrl, imageOmitted, settings, cropSettings, bands } satisfies SavedSession));
    } catch { /* Browser storage is optional for large artwork. */ }
  }, [artworkTitle, sourcePreviewUrl, settings, cropSettings, bands]);

  const activeImageRef = useRef<HTMLImageElement | null>(null);
  const workerRef = useRef<ReliefWorkerClient | null>(null);
  const lastGridRef = useRef<Uint8Array | null>(null);
  const lastRasterSigRef = useRef<string>('');
  const [gridOverrideNonce, setGridOverrideNonce] = useState(0);
  const cleanSpecksRequestedRef = useRef(false);

  useEffect(() => {
    const client = new ReliefWorkerClient();
    workerRef.current = client;
    return () => {
      client.dispose();
      workerRef.current = null;
    };
  }, []);

  // Load initial/updated sourcePreviewUrl image element
  useEffect(() => {
    if (!sourcePreviewUrl) return;
    let cancelled = false;
    loadImageElement(sourcePreviewUrl)
      .then((img) => {
        if (cancelled) return;
        activeImageRef.current = img;
        setActiveImageEl(img);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [sourcePreviewUrl]);

  // Clear isolatedBandIndex if palette shrinks past it
  useEffect(() => {
    if (isolatedBandIndex !== null && isolatedBandIndex >= bands.length) {
      setIsolatedBandIndex(null);
    }
  }, [bands.length, isolatedBandIndex]);

  const isPictureOnlyCutMode =
    settings.bedSplit.enabled &&
    (settings.pictureWidthMm > 350 || settings.pictureHeightMm > 350);

  const effectiveSettings = useMemo<PrintSettings>(
    () =>
      isPictureOnlyCutMode
        ? {
            ...settings,
            frameStyle: 'none',
            backPlateEnabled: false,
            restFoot: { ...settings.restFoot, style: 'none' },
          }
        : settings,
    [isPictureOnlyCutMode, settings]
  );

  const insetXFrac =
    effectiveSettings.frameStyle === 'base-border'
      ? Math.min(
          0.22,
          effectiveSettings.frameWidthMm / effectiveSettings.pictureWidthMm
        )
      : 0;
  const insetYFrac =
    effectiveSettings.frameStyle === 'base-border'
      ? Math.min(
          0.22,
          effectiveSettings.frameWidthMm / effectiveSettings.pictureHeightMm
        )
      : 0;

  // Raster signature: changes only when pixel quantization must re-run in the worker
  const rasterSignature = useMemo(() => {
    const cropKey = `${cropSettings.fitMode}:${cropSettings.zoom.toFixed(2)}:${cropSettings.panX.toFixed(2)}:${cropSettings.panY.toFixed(2)}`;
    const filterKey = `${settings.trace.preFilterMode}:${settings.trace.preFilterStrength.toFixed(2)}:${settings.trace.detailLevel}`;
    const hexKey = bands.map((b) => b.hex.toUpperCase()).join(',');
    return `${sourcePreviewUrl ?? ''}|${isSvgSource ? 1 : 0}|${gridW}x${gridH}|${cropKey}|${filterKey}|${hexKey}`;
  }, [
    sourcePreviewUrl,
    isSvgSource,
    gridW,
    gridH,
    cropSettings,
    settings.trace.preFilterMode,
    settings.trace.preFilterStrength,
    settings.trace.detailLevel,
    bands,
  ]);

  // Build 3D relief meshes, tiles, frame, backplate, stand, diagnostics, estimates & validation in Web Worker
  useEffect(() => {
    const img = activeImageEl;
    const worker = workerRef.current;
    if (!img || !worker) return;

    let cancelled = false;
    const needsRequantize =
      rasterSignature !== lastRasterSigRef.current ||
      !lastGridRef.current ||
      lastGridRef.current.length !== gridW * gridH;

    let rgbaBuffer: ArrayBuffer | undefined;
    let existingGridBuffer: ArrayBuffer | undefined;

    if (needsRequantize) {
      try {
        const imgData = drawCroppedImage(
          img,
          gridW,
          gridH,
          cropSettings,
          !isSvgSource
        );
        // Dedicated ArrayBuffer owned by this ImageData instance
        rgbaBuffer = imgData.data.buffer as ArrayBuffer;
      } catch (err: any) {
        setUploadError(err?.message || 'Failed to rasterize artwork canvas.');
        return;
      }
    } else if (lastGridRef.current) {
      // Slice a copy so main thread retains its typed array intact while transferring to worker
      existingGridBuffer = lastGridRef.current.slice().buffer as ArrayBuffer;
    }

    const cleanSpecks = cleanSpecksRequestedRef.current;
    cleanSpecksRequestedRef.current = false;

    const { jobId, promise } = worker.buildRelief(
      {
        rgbaBuffer,
        existingGridBuffer,
        cleanSpecks,
        gridW,
        gridH,
        isSvg: isSvgSource,
        bands,
        settings: effectiveSettings,
        insetXFrac,
        insetYFrac,
      },
      (stage, progress) => {
        if (cancelled) return;
        setProcessingStatus({
          active: true,
          jobId,
          stage,
          progress,
          cancelled: false,
        });
      }
    );

    setProcessingStatus({
      active: true,
      jobId,
      stage: needsRequantize
        ? 'Quantizing artwork in worker'
        : 'Updating 3D relief meshes',
      progress: 8,
      cancelled: false,
    });

    promise
      .then((res) => {
        if (cancelled) return;
        lastRasterSigRef.current = rasterSignature;
        lastGridRef.current = res.quantizedGrid;
        setQuantizedGrid(res.quantizedGrid);
        setBandGeometries(res.bandGeometries);
        setCompletedArtworkKey(sourcePreviewUrl);
        setTiles(res.tiles);
        setFrameGeometry(res.frameGeometry);
        setBackPlateGeometry(res.backPlateGeometry);
        setStandParts(res.standParts);
        setFeatureDiagnostics(res.featureDiagnostics);
        setMaterialEstimate(res.materialEstimate);
        setValidationReport(res.validationReport);
        setProcessingStatus(IDLE_STATUS);
      })
      .catch((err) => {
        if (cancelled || err instanceof CancelledError) return;
        setProcessingStatus(IDLE_STATUS);
        setUploadError(
          err?.message || 'Worker failed while building 3D relief meshes.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [
    activeImageEl,
    rasterSignature,
    gridW,
    gridH,
    isSvgSource,
    cropSettings,
    bands,
    effectiveSettings,
    insetXFrac,
    insetYFrac,
    gridOverrideNonce,
  ]);

  const handleCancelProcessing = useCallback(() => {
    workerRef.current?.cancelAll();
    setProcessingStatus({
      active: false,
      jobId: 0,
      stage: 'Cancelled',
      progress: 0,
      cancelled: true,
    });
    window.setTimeout(() => {
      setProcessingStatus((prev) =>
        prev.cancelled && !prev.active ? IDLE_STATUS : prev
      );
    }, 1200);
  }, []);

  const runWorkerAnalysis = useCallback(
    async (
      mode: 'auto' | 'fixed' | 'ams4',
      colorCount: number,
      img: HTMLImageElement,
      widthMm: number,
      heightMm: number,
      crop: ImageCropSettings,
      svgFlag: boolean,
      trace: TraceSettings,
      profileId?: FilamentProfileId
    ) => {
      const worker = workerRef.current;
      if (!worker) return null;
      const { sampleW, sampleH } = computeSampleDims(widthMm, heightMm, 128);
      const sampleData = drawCroppedImage(img, sampleW, sampleH, crop, !svgFlag);
      const rgbaBuffer = sampleData.data.buffer as ArrayBuffer;

      const { jobId, promise } = worker.analyzeImage(
        {
          mode,
          colorCount,
          sampleW,
          sampleH,
          rgbaBuffer,
          isSvg: svgFlag,
          trace,
          profileId,
        },
        (stage, progress) => {
          setProcessingStatus({
            active: true,
            jobId,
            stage,
            progress,
            cancelled: false,
          });
        }
      );

      setProcessingStatus({
        active: true,
        jobId,
        stage: 'Analyzing palette in worker',
        progress: 12,
        cancelled: false,
      });

      return promise;
    },
    []
  );

  // When color count (2..8) changes, redo the entire layer determination in worker
  const handleColorCountChange = useCallback(
    async (nextCount: number) => {
      const clamped = Math.max(2, Math.min(8, Math.round(nextCount)));
      setSettings((prev) => ({
        ...prev,
        colorCount: clamped,
      }));
      const img = activeImageRef.current;
      if (!img) return;
      try {
        const result = await runWorkerAnalysis(
          'fixed',
          clamped,
          img,
          settings.pictureWidthMm,
          settings.pictureHeightMm,
          cropSettings,
          isSvgSource,
          settings.trace,
          settings.materialProfileId
        );
        if (!result) return;
        setBands(result.bands);
        setStackRationale(result.rationale);
      } catch (err: any) {
        if (err instanceof CancelledError) return;
        setProcessingStatus(IDLE_STATUS);
        setUploadError(err?.message || 'Color analysis failed.');
      }
    },
    [
      runWorkerAnalysis,
      settings.pictureWidthMm,
      settings.pictureHeightMm,
      settings.trace,
      settings.materialProfileId,
      cropSettings,
      isSvgSource,
    ]
  );

  // One-click 4-Color AMS reduction + profile swatch mapping in worker
  const handleReduceToFourAms = useCallback(async () => {
    const img = activeImageRef.current;
    if (!img) return;
    setSettings((prev) => ({
      ...prev,
      colorCount: 4,
    }));
    try {
      const result = await runWorkerAnalysis(
        'ams4',
        4,
        img,
        settings.pictureWidthMm,
        settings.pictureHeightMm,
        cropSettings,
        isSvgSource,
        settings.trace,
        settings.materialProfileId
      );
      if (!result) return;
      setBands(result.bands);
      setStackRationale(result.rationale);
    } catch (err: any) {
      if (err instanceof CancelledError) return;
      setProcessingStatus(IDLE_STATUS);
      setUploadError(err?.message || '4-Color AMS reduction failed.');
    }
  }, [
    runWorkerAnalysis,
    settings.pictureWidthMm,
    settings.pictureHeightMm,
    settings.trace,
    settings.materialProfileId,
    cropSettings,
    isSvgSource,
  ]);

  // Re-run full layer determination on current crop/colorCount
  const handleReoptimizeStack = useCallback(async () => {
    const img = activeImageRef.current;
    if (!img) return;
    try {
      const result = await runWorkerAnalysis(
        'fixed',
        settings.colorCount,
        img,
        settings.pictureWidthMm,
        settings.pictureHeightMm,
        cropSettings,
        isSvgSource,
        settings.trace,
        settings.materialProfileId
      );
      if (!result) return;
      setBands(result.bands);
      setStackRationale(
        `Optimized ${result.bands.length}-color Back → Front sequence using CIELAB perceptual matching.`
      );
    } catch (err: any) {
      if (err instanceof CancelledError) return;
      setProcessingStatus(IDLE_STATUS);
      setUploadError(err?.message || 'Stack optimization failed.');
    }
  }, [
    runWorkerAnalysis,
    settings.colorCount,
    settings.pictureWidthMm,
    settings.pictureHeightMm,
    settings.trace,
    settings.materialProfileId,
    cropSettings,
    isSvgSource,
  ]);

  const handleCleanSubNozzleSpecks = useCallback(() => {
    if (!lastGridRef.current) return;
    cleanSpecksRequestedRef.current = true;
    setGridOverrideNonce((n) => n + 1);
  }, []);

  const handleSelectMaterialProfile = useCallback(
    (profileId: FilamentProfileId) => {
      setSettings((prev) => ({
        ...prev,
        materialProfileId: profileId,
      }));
    },
    []
  );

  const handleSnapBandsToProfile = useCallback(() => {
    const profile = getFilamentProfile(settings.materialProfileId);
    setBands((prev) => snapBandsToFilamentProfile(prev, profile));
    setStackRationale(
      `Mapped ${bands.length} bands to calibrated ${profile.name} filament swatches.`
    );
  }, [settings.materialProfileId, bands.length]);

  const handleToggleIsolateBand = useCallback((idx: number) => {
    setIsolatedBandIndex((prev) => (prev === idx ? null : idx));
  }, []);

  const handleAutoFitToImage = useCallback(() => {
    const img = activeImageRef.current;
    if (!img) return;
    const iw = img.naturalWidth || img.width || 200;
    const ih = img.naturalHeight || img.height || 200;
    const fitted = computeAutoFitDimensionsMm(iw, ih, 200);
    setSettings((prev) => ({
      ...prev,
      pictureWidthMm: fitted.widthMm,
      pictureHeightMm: fitted.heightMm,
      aspectLocked: true,
    }));
    setCropSettings(DEFAULT_CROP_SETTINGS);
  }, []);

  const handleCropChange = useCallback((patch: Partial<ImageCropSettings>) => {
    setCropSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetCrop = useCallback(() => {
    setCropSettings(DEFAULT_CROP_SETTINGS);
  }, []);

  const handleMoveBand = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= bands.length ||
        toIndex >= bands.length
      ) {
        return;
      }

      const nextBands = [...bands];
      const [moved] = nextBands.splice(fromIndex, 1);
      nextBands.splice(toIndex, 0, moved);

      const oldToNew = new Uint8Array(bands.length);
      for (let oldIdx = 0; oldIdx < bands.length; oldIdx++) {
        const bandId = bands[oldIdx].id;
        oldToNew[oldIdx] = nextBands.findIndex((b) => b.id === bandId);
      }

      if (lastGridRef.current) {
        const prev = lastGridRef.current;
        const mapped = new Uint8Array(prev.length);
        for (let i = 0; i < prev.length; i++) {
          mapped[i] = oldToNew[prev[i]] ?? 0;
        }
        lastGridRef.current = mapped;
        // Keep raster signature in sync so grid-only rebuild reuses mapped grid instead of re-quantizing pixels
        const cropKey = `${cropSettings.fitMode}:${cropSettings.zoom.toFixed(2)}:${cropSettings.panX.toFixed(2)}:${cropSettings.panY.toFixed(2)}`;
        const filterKey = `${settings.trace.preFilterMode}:${settings.trace.preFilterStrength.toFixed(2)}:${settings.trace.detailLevel}`;
        const hexKey = nextBands.map((b) => b.hex.toUpperCase()).join(',');
        lastRasterSigRef.current = `${sourcePreviewUrl ?? ''}|${isSvgSource ? 1 : 0}|${gridW}x${gridH}|${cropKey}|${filterKey}|${hexKey}`;
        setQuantizedGrid(mapped);
        setGridOverrideNonce((n) => n + 1);
      }

      if (isolatedBandIndex === fromIndex) {
        setIsolatedBandIndex(toIndex);
      } else if (isolatedBandIndex !== null) {
        const oldId = bands[isolatedBandIndex]?.id;
        const newIso = nextBands.findIndex((b) => b.id === oldId);
        setIsolatedBandIndex(newIso >= 0 ? newIso : null);
      }

      setBands(nextBands);
    },
    [
      bands,
      isolatedBandIndex,
      cropSettings,
      settings.trace.preFilterMode,
      settings.trace.preFilterStrength,
      settings.trace.detailLevel,
      sourcePreviewUrl,
      isSvgSource,
      gridW,
      gridH,
    ]
  );

  const handleUpdateBand = useCallback(
    (index: number, patch: Partial<ColorBand>) => {
      setBands((prev) =>
        prev.map((b, idx) => (idx === index ? { ...b, ...patch } : b))
      );
    },
    []
  );

  const handleUpdateSettings = useCallback((patch: Partial<PrintSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      if (patch.backPlateThicknessMm !== undefined) {
        next.backPlateThicknessMm = Math.max(
          2.0,
          Math.min(3.0, patch.backPlateThicknessMm)
        );
      }
      if (patch.frontTrayBackThicknessMm !== undefined) {
        next.frontTrayBackThicknessMm = Number(
          Math.max(1.0, Math.min(8.0, patch.frontTrayBackThicknessMm)).toFixed(
            2
          )
        );
      }
      if (patch.frontTrayFrameHeightMm !== undefined) {
        next.frontTrayFrameHeightMm = Number(
          Math.max(2.0, Math.min(35.0, patch.frontTrayFrameHeightMm)).toFixed(2)
        );
      }
      if (next.frameStyle === 'front-tray') {
        const rawClearance =
          patch.frameClearanceMm ??
          (prev.frameStyle !== 'front-tray' && prev.frameClearanceMm < 0.5
            ? 0.6
            : next.frameClearanceMm);
        next.frameClearanceMm = Number(
          Math.max(0.5, Math.min(1.0, rawClearance)).toFixed(2)
        );
        if (next.frontTrayBackThicknessMm === undefined) {
          next.frontTrayBackThicknessMm = Number(
            Math.max(
              1.0,
              Math.min(8.0, next.backPlateThicknessMm || 2.4)
            ).toFixed(2)
          );
        }
      }
      return next;
    });
  }, []);

  const handleUpdateTrace = useCallback((patch: Partial<TraceSettings>) => {
    setSettings((prev) => ({
      ...prev,
      trace: { ...prev.trace, ...patch },
    }));
  }, []);

  const handleUploadFile = useCallback(
    async (file: File) => {
      setUploadError(null);
      try {
        const loaded = await loadBoundedImageFromFile(file);
        const { img, previewUrl, isSvg, guardrail } = loaded;
        const fitted = computeAutoFitDimensionsMm(
          guardrail.decodedWidth,
          guardrail.decodedHeight,
          200
        );
        const nextCrop: ImageCropSettings = { ...DEFAULT_CROP_SETTINGS };

        const suggestion = await runWorkerAnalysis(
          'auto',
          settings.colorCount,
          img,
          fitted.widthMm,
          fitted.heightMm,
          nextCrop,
          isSvg,
          settings.trace,
          settings.materialProfileId
        );
        if (!suggestion) return;

        activeImageRef.current = img;
        lastRasterSigRef.current = '';
        lastGridRef.current = null;
        setIsolatedBandIndex(null);
        setActiveImageEl(img);
        setGuardrailInfo(guardrail);
        setIsSvgSource(isSvg);
        setCropSettings(nextCrop);
        setArtworkTitle(
          file.name.replace(/\.[^.]+$/, '') || 'Uploaded Picture'
        );
        setSuggestedColorCount(suggestion.suggestedCount);
        setStackRationale(
          `Sized to ${fitted.widthMm}×${fitted.heightMm}mm locally (${guardrail.decodedWidth}×${guardrail.decodedHeight}px). ${suggestion.rationale}`
        );
        setSettings((prev) => ({
          ...prev,
          colorCount: suggestion.suggestedCount,
          pictureWidthMm: fitted.widthMm,
          pictureHeightMm: fitted.heightMm,
          aspectLocked: true,
        }));
        setBands(suggestion.bands);
        setSourcePreviewUrl(previewUrl);
      } catch (err: any) {
        if (err instanceof CancelledError) return;
        setProcessingStatus(IDLE_STATUS);
        setUploadError(err?.message || 'Unable to decode uploaded image.');
      }
    },
    [
      runWorkerAnalysis,
      settings.colorCount,
      settings.trace,
      settings.materialProfileId,
    ]
  );

  const handleExport3MF = useCallback(() => {
    setIsExporting(true);
    setUploadError(null);
    try {
      const wMm = Math.round(settings.pictureWidthMm);
      const hMm = Math.round(settings.pictureHeightMm);
      const safeSlug =
        artworkTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '') || 'chromalayer-relief';
      const blob = exportBandsTo3MF(
        bandGeometries,
        effectiveSettings,
        `${safeSlug}_${wMm}x${hMm}mm`,
        frameGeometry,
        backPlateGeometry,
        tiles,
        standParts
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeSlug}-${wMm}x${hMm}mm.3mf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err: any) {
      setUploadError(err?.message || 'Failed to package .3mf archive.');
    } finally {
      setIsExporting(false);
    }
  }, [
    artworkTitle,
    bandGeometries,
    tiles,
    frameGeometry,
    backPlateGeometry,
    standParts,
    effectiveSettings,
    settings.pictureWidthMm,
    settings.pictureHeightMm,
  ]);

  const handleExportFrame3MF = useCallback(() => {
    if (!frameGeometry || isPictureOnlyCutMode) return;
    setUploadError(null);
    try {
      const wMm = Math.round(effectiveSettings.pictureWidthMm);
      const hMm = Math.round(effectiveSettings.pictureHeightMm);
      const safeSlug =
        artworkTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '') || 'chromalayer';
      const blob = exportFrameTo3MF(
        frameGeometry,
        effectiveSettings,
        `${safeSlug}_frame_${wMm}x${hMm}mm`
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeSlug}-${effectiveSettings.frameStyle}-${wMm}x${hMm}mm.3mf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err: any) {
      setUploadError(err?.message || 'Failed to package frame .3mf archive.');
    }
  }, [artworkTitle, frameGeometry, effectiveSettings, isPictureOnlyCutMode]);

  const handleExportConfig = useCallback(() => {
    const data = { app: 'norholm-chromalayer', version: 1, artworkTitle, settings, cropSettings, bands };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'chromalayer-config.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, [artworkTitle, settings, cropSettings, bands]);

  const handleImportConfig = useCallback(async (file: File) => {
    try {
      const data: unknown = JSON.parse(await file.text());
      if (!data || typeof data !== 'object' || !('app' in data) || data.app !== 'norholm-chromalayer' || !('version' in data) || data.version !== 1) {
        throw new Error('Choose a ChromaLayer configuration JSON file.');
      }
      const imported = data as { artworkTitle?: unknown; settings?: Partial<PrintSettings>; cropSettings?: Partial<ImageCropSettings>; bands?: ColorBand[] };
      if (!imported.settings || !Array.isArray(imported.bands) || imported.bands.length < 2 || imported.bands.length > 8) {
        throw new Error('Configuration is missing valid settings or color bands.');
      }
      if (imported.bands.some(b => typeof b.name !== 'string' || !/^#[0-9a-f]{6}$/i.test(b.hex) || !Number.isInteger(b.layers) || b.layers < 1)) {
        throw new Error('Configuration contains an invalid color band.');
      }
      setSettings(previous => ({ ...previous, ...imported.settings, colorCount: imported.bands!.length,
        trace: { ...previous.trace, ...imported.settings?.trace },
        restFoot: { ...previous.restFoot, ...imported.settings?.restFoot },
        bedSplit: { ...previous.bedSplit, ...imported.settings?.bedSplit },
      }));
      if (imported.cropSettings) setCropSettings(previous => ({ ...previous, ...imported.cropSettings }));
      setBands(imported.bands);
      if (typeof imported.artworkTitle === 'string') setArtworkTitle(imported.artworkTitle);
      setUploadError(null);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Could not import configuration.');
    }
  }, []);

  useEffect(() => {
    const onCommand = (event: Event) => {
      const command = (event as CustomEvent<StudioCommand>).detail;
      if (command.action === 'export3mf' && canExport) handleExport3MF();
      if (command.action === 'exportConfig') handleExportConfig();
      if (command.action === 'importConfig') void handleImportConfig(command.file);
    };
    window.addEventListener(STUDIO_COMMAND_EVENT, onCommand);
    return () => window.removeEventListener(STUDIO_COMMAND_EVENT, onCommand);
  }, [handleExport3MF, handleExportConfig, handleImportConfig, canExport]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0B0D11] text-[#E6E8EE] overflow-hidden">
      <header className="h-14 shrink-0 flex items-center justify-between gap-8 px-5 border-b border-white/10 bg-[#13161C]">
        <a
          href="#top"
          onClick={(e) => e.preventDefault()}
          className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          ChromaLayer 3D
        </a>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-400">
          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className={`hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === '3d' ? 'text-white underline underline-offset-4' : ''
            }`}
          >
            3D Relief
          </button>
          <button
            type="button"
            onClick={() => setViewMode('2d')}
            className={`hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === '2d' ? 'text-white underline underline-offset-4' : ''
            }`}
          >
            2D Artwork
          </button>
          <button
            type="button"
            onClick={() => setSwapModalOpen(true)}
            className="hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Swap Guide
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={!canExport}
            onClick={handleExport3MF}
            data-studio-native-action
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-3.5 py-2 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export 3MF
          </button>
        </div>
      </header>

      <div className="lg:hidden grid grid-cols-3 border-b border-white/10 bg-[#13161C] text-xs font-medium">
        {(
          [
            { id: 'create', label: 'Image & Colors' },
            { id: 'view', label: '3D Viewport' },
            { id: 'layers', label: 'Layers & Print' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMobilePanel(tab.id)}
            className={`py-2.5 text-center transition-colors cursor-pointer ${
              mobilePanel === tab.id
                ? 'text-white border-b-2 border-blue-500 bg-[#0B0D11]/50'
                : 'text-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <main className="flex-1 min-h-0 flex flex-row overflow-hidden">
        <div
          className={`${
            mobilePanel === 'create' ? 'flex w-full' : 'hidden'
          } lg:flex lg:w-auto h-full min-h-0`}
        >
          <LeftSidebar
            colorCount={settings.colorCount}
            suggestedColorCount={suggestedColorCount}
            onColorCountChange={handleColorCountChange}
            onReduceToFourAms={handleReduceToFourAms}
            pictureWidthMm={settings.pictureWidthMm}
            pictureHeightMm={settings.pictureHeightMm}
            cropSettings={cropSettings}
            onCropChange={handleCropChange}
            onResetCrop={handleResetCrop}
            onAutoFitToImage={handleAutoFitToImage}
            traceSettings={settings.trace}
            onUpdateTrace={handleUpdateTrace}
            activeImageEl={activeImageEl}
            uploadError={uploadError}
            guardrailInfo={guardrailInfo}
            featureDiagnostics={featureDiagnostics}
            onCleanSubNozzleSpecks={handleCleanSubNozzleSpecks}
            isProcessing={processingStatus.active}
            artworkTitle={artworkTitle}
            sourcePreviewUrl={sourcePreviewUrl}
            stackRationale={stackRationale}
            bands={bands}
            onUploadFile={handleUploadFile}
            onTryExample={() => { setSourcePreviewUrl(svgToDataUrl(INITIAL_ARTWORK.svg)); setIsSvgSource(true); setArtworkTitle(INITIAL_ARTWORK.title); }}
            onReoptimizeStack={handleReoptimizeStack}
          />
        </div>

        <div
          className={`${
            mobilePanel === 'view' ? 'flex' : 'hidden'
          } lg:flex flex-1 min-w-0 h-full min-h-0`}
        >
          <Viewport3D
            bandGeometries={bandGeometries}
            fitKey={completedArtworkKey}
            tiles={tiles}
            frameGeometry={frameGeometry}
            backPlateGeometry={backPlateGeometry}
            standParts={standParts}
            quantizedGrid={quantizedGrid}
            gridW={gridW}
            gridH={gridH}
            bands={bands}
            settings={effectiveSettings}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            isolatedBandIndex={isolatedBandIndex}
            onClearIsolation={() => setIsolatedBandIndex(null)}
            processingStatus={processingStatus}
            onCancelProcessing={handleCancelProcessing}
          />
        </div>

        <div
          className={`${
            mobilePanel === 'layers' ? 'flex w-full' : 'hidden'
          } lg:flex lg:w-auto h-full min-h-0`}
        >
          <RightSidebar
            bands={bands}
            settings={settings}
            bandGeometries={bandGeometries}
            tiles={tiles}
            frameGeometry={frameGeometry}
            backPlateGeometry={backPlateGeometry}
            standParts={standParts}
            activeImageEl={activeImageEl}
            isExporting={isExporting}
            canExport={canExport}
            isolatedBandIndex={isolatedBandIndex}
            onToggleIsolateBand={handleToggleIsolateBand}
            materialEstimate={materialEstimate}
            validationReport={validationReport}
            onSelectMaterialProfile={handleSelectMaterialProfile}
            onSnapBandsToProfile={handleSnapBandsToProfile}
            onMoveBand={handleMoveBand}
            onUpdateBand={handleUpdateBand}
            onUpdateSettings={handleUpdateSettings}
            onExport3MF={handleExport3MF}
            onExportFrame3MF={handleExportFrame3MF}
            onOpenSwapGuide={() => setSwapModalOpen(true)}
          />
        </div>
      </main>

      <SwapGuideModal
        open={swapModalOpen}
        onClose={() => setSwapModalOpen(false)}
        bandGeometries={bandGeometries}
        tiles={tiles}
        frameGeometry={frameGeometry}
        backPlateGeometry={backPlateGeometry}
        standParts={standParts}
        materialEstimate={materialEstimate}
        validationReport={validationReport}
        settings={effectiveSettings}
        artworkTitle={artworkTitle}
      />
    </div>
  );
}
