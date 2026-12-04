import type {
  BackPlateGeometryData,
  BandGeometryData,
  ColorBand,
  ExportValidationReport,
  FeatureDiagnostics,
  FilamentProfileId,
  FrameGeometryData,
  MaterialEstimate,
  PictureTileData,
  PrintSettings,
  StandPartGeometryData,
  TraceSettings,
} from '../types/studio';
import { validateSceneGeometry } from '../utils/exportValidator';
import {
  getFilamentProfile,
  snapBandsToFilamentProfile,
} from '../utils/filamentProfiles';
import {
  cleanSubNozzleSpecksInGrid,
  detectMinPrintableFeatures,
  extractPaletteFromRgba,
  quantizeRgbaToSlotGrid,
  suggestCompositionFromRgba,
} from '../utils/imageQuantizer';
import { estimateMaterialUsage } from '../utils/materialEstimator';
import {
  buildBackPlateGeometry,
  buildBandGeometriesFromCache,
  buildPictureTiles,
  buildRestFootGeometries,
  buildSeparateFrameGeometry,
  extractBandContoursCache,
} from '../utils/reliefMesher';

export type WorkerRequest =
  | {
      type: 'analyze-image';
      jobId: number;
      mode: 'auto' | 'fixed' | 'ams4';
      colorCount: number;
      sampleW: number;
      sampleH: number;
      rgbaBuffer: ArrayBuffer;
      isSvg: boolean;
      trace: TraceSettings;
      profileId?: FilamentProfileId;
    }
  | {
      type: 'build-relief';
      jobId: number;
      rgbaBuffer?: ArrayBuffer;
      existingGridBuffer?: ArrayBuffer;
      cleanSpecks?: boolean;
      gridW: number;
      gridH: number;
      isSvg: boolean;
      bands: ColorBand[];
      settings: PrintSettings;
      insetXFrac: number;
      insetYFrac: number;
    };

export type WorkerResponse =
  | {
      type: 'progress';
      jobId: number;
      stage: string;
      progress: number;
    }
  | {
      type: 'analyze-result';
      jobId: number;
      suggestedCount: number;
      bands: ColorBand[];
      rationale: string;
    }
  | {
      type: 'build-result';
      jobId: number;
      quantizedGrid: Uint8Array;
      bandGeometries: BandGeometryData[];
      tiles: PictureTileData[];
      frameGeometry: FrameGeometryData | null;
      backPlateGeometry: BackPlateGeometryData | null;
      standParts: StandPartGeometryData[];
      featureDiagnostics: FeatureDiagnostics;
      materialEstimate: MaterialEstimate;
      validationReport: ExportValidationReport;
    }
  | {
      type: 'error';
      jobId: number;
      message: string;
    };

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse, transfer?: Transferable[]) => void;
};

function postProgress(jobId: number, stage: string, progress: number) {
  const msg: WorkerResponse = { type: 'progress', jobId, stage, progress };
  workerScope.postMessage(msg);
}

function collectTransferables(
  quantizedGrid: Uint8Array,
  bandGeometries: BandGeometryData[],
  tiles: PictureTileData[],
  frameGeometry: FrameGeometryData | null,
  backPlateGeometry: BackPlateGeometryData | null,
  standParts: StandPartGeometryData[]
): Transferable[] {
  const seen = new Set<ArrayBuffer>();
  const addBuf = (buf: ArrayBuffer | undefined | null) => {
    if (buf && !seen.has(buf)) seen.add(buf);
  };

  addBuf(quantizedGrid.buffer as ArrayBuffer);

  for (const b of bandGeometries) {
    addBuf(b.positions.buffer as ArrayBuffer);
    addBuf(b.normals.buffer as ArrayBuffer);
    addBuf(b.indices.buffer as ArrayBuffer);
  }
  for (const tile of tiles) {
    for (const b of tile.bandGeometries) {
      addBuf(b.positions.buffer as ArrayBuffer);
      addBuf(b.normals.buffer as ArrayBuffer);
      addBuf(b.indices.buffer as ArrayBuffer);
    }
    if (tile.backPlateGeometry) {
      addBuf(tile.backPlateGeometry.positions.buffer as ArrayBuffer);
      addBuf(tile.backPlateGeometry.normals.buffer as ArrayBuffer);
      addBuf(tile.backPlateGeometry.indices.buffer as ArrayBuffer);
    }
  }
  if (frameGeometry) {
    addBuf(frameGeometry.positions.buffer as ArrayBuffer);
    addBuf(frameGeometry.normals.buffer as ArrayBuffer);
    addBuf(frameGeometry.indices.buffer as ArrayBuffer);
  }
  if (backPlateGeometry) {
    addBuf(backPlateGeometry.positions.buffer as ArrayBuffer);
    addBuf(backPlateGeometry.normals.buffer as ArrayBuffer);
    addBuf(backPlateGeometry.indices.buffer as ArrayBuffer);
  }
  for (const sp of standParts) {
    addBuf(sp.positions.buffer as ArrayBuffer);
    addBuf(sp.normals.buffer as ArrayBuffer);
    addBuf(sp.indices.buffer as ArrayBuffer);
  }

  return Array.from(seen);
}

workerScope.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  try {
    if (req.type === 'analyze-image') {
      postProgress(req.jobId, 'Analyzing CIELAB color regions', 35);
      const rgba = new Uint8ClampedArray(req.rgbaBuffer);

      if (req.mode === 'auto') {
        const suggestion = suggestCompositionFromRgba(
          rgba,
          req.sampleW,
          req.sampleH,
          req.isSvg,
          req.trace
        );
        const msg: WorkerResponse = {
          type: 'analyze-result',
          jobId: req.jobId,
          suggestedCount: suggestion.suggestedCount,
          bands: suggestion.bands,
          rationale: suggestion.rationale,
        };
        workerScope.postMessage(msg);
        return;
      }

      if (req.mode === 'ams4') {
        const raw4 = extractPaletteFromRgba(
          rgba,
          req.sampleW,
          req.sampleH,
          4,
          req.isSvg,
          req.trace
        );
        const profile = getFilamentProfile(req.profileId);
        const snapped = snapBandsToFilamentProfile(raw4, profile);
        const msg: WorkerResponse = {
          type: 'analyze-result',
          jobId: req.jobId,
          suggestedCount: 4,
          bands: snapped,
          rationale: `Auto-reduced to 4 AMS-compatible ${profile.name} filaments ordered Back → Front.`,
        };
        workerScope.postMessage(msg);
        return;
      }

      const bands = extractPaletteFromRgba(
        rgba,
        req.sampleW,
        req.sampleH,
        req.colorCount,
        req.isSvg,
        req.trace
      );
      const msg: WorkerResponse = {
        type: 'analyze-result',
        jobId: req.jobId,
        suggestedCount: bands.length,
        bands,
        rationale: `Recomputed ${bands.length} colors and Back → Front layer sequence using ${req.trace.preFilterMode === 'bilateral' ? 'edge-smart bilateral' : req.trace.preFilterMode} pre-filtering.`,
      };
      workerScope.postMessage(msg);
      return;
    }

    if (req.type === 'build-relief') {
      const { gridW, gridH, bands, settings } = req;
      let quantizedGrid: Uint8Array;

      if (req.rgbaBuffer) {
        postProgress(req.jobId, 'Pre-filtering & quantizing pixels', 18);
        const rgba = new Uint8ClampedArray(req.rgbaBuffer);
        quantizedGrid = quantizeRgbaToSlotGrid(
          rgba,
          bands,
          gridW,
          gridH,
          req.isSvg,
          settings.trace
        );
      } else if (req.existingGridBuffer) {
        quantizedGrid = new Uint8Array(req.existingGridBuffer);
      } else {
        quantizedGrid = new Uint8Array(gridW * gridH);
      }

      if (req.cleanSpecks) {
        postProgress(req.jobId, 'Cleaning sub-nozzle specks', 26);
        quantizedGrid = cleanSubNozzleSpecksInGrid(
          quantizedGrid,
          gridW,
          gridH,
          settings.pictureWidthMm,
          settings.pictureHeightMm,
          settings.nozzleSizeMm,
          bands.length
        );
      }

      postProgress(req.jobId, 'Inspecting minimum printable features', 32);
      const featureDiagnostics = detectMinPrintableFeatures(
        quantizedGrid,
        gridW,
        gridH,
        settings.pictureWidthMm,
        settings.pictureHeightMm,
        settings.nozzleSizeMm,
        bands
      );

      postProgress(req.jobId, 'Tracing & smoothing layer contours', 52);
      const contourCache = extractBandContoursCache(
        quantizedGrid,
        gridW,
        gridH,
        bands.length,
        settings.nozzleSizeMm,
        req.insetXFrac,
        req.insetYFrac,
        settings.trace
      );

      postProgress(req.jobId, 'Extruding & triangulating color bands', 68);
      const bandGeometries = buildBandGeometriesFromCache(
        contourCache,
        bands,
        settings
      );

      postProgress(req.jobId, 'Building panel tiles & hardware', 82);
      const tiles = buildPictureTiles(
        quantizedGrid,
        gridW,
        gridH,
        bands,
        settings,
        contourCache,
        bandGeometries
      );

      const totalLayers =
        settings.baseLayers +
        bands.reduce((acc, b) => acc + Math.max(1, b.layers), 0);
      const panelTotalHeightMm = Number(
        (totalLayers * settings.layerHeightMm).toFixed(4)
      );

      const frameGeometry = buildSeparateFrameGeometry(
        settings,
        panelTotalHeightMm
      );
      const backPlateGeometry = buildBackPlateGeometry(settings);
      const standParts = buildRestFootGeometries(settings);

      postProgress(req.jobId, 'Estimating filament & validating meshes', 94);
      const materialEstimate = estimateMaterialUsage(
        bandGeometries,
        tiles,
        frameGeometry,
        backPlateGeometry,
        standParts,
        settings,
        settings.materialProfileId
      );
      const validationReport = validateSceneGeometry(
        bandGeometries,
        settings,
        frameGeometry,
        backPlateGeometry,
        tiles,
        standParts
      );

      const transferables = collectTransferables(
        quantizedGrid,
        bandGeometries,
        tiles,
        frameGeometry,
        backPlateGeometry,
        standParts
      );

      const msg: WorkerResponse = {
        type: 'build-result',
        jobId: req.jobId,
        quantizedGrid,
        bandGeometries,
        tiles,
        frameGeometry,
        backPlateGeometry,
        standParts,
        featureDiagnostics,
        materialEstimate,
        validationReport,
      };
      workerScope.postMessage(msg, transferables);
    }
  } catch (err: any) {
    const msg: WorkerResponse = {
      type: 'error',
      jobId: req.jobId,
      message: err?.message || 'Worker processing failed.',
    };
    workerScope.postMessage(msg);
  }
};
