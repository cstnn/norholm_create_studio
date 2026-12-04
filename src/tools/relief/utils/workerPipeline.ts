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
  TraceSettings,
} from '../types/studio';
import type { StandPartGeometryData } from '../types/studio';
import type { WorkerRequest, WorkerResponse } from '../workers/reliefPipeline.worker';

export interface AnalyzeResultPayload {
  suggestedCount: number;
  bands: ColorBand[];
  rationale: string;
}

export interface BuildReliefResultPayload {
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

interface PendingJob {
  jobId: number;
  kind: 'analyze' | 'build';
  resolve: (value: any) => void;
  reject: (reason?: any) => void;
  onProgress?: (stage: string, progress: number) => void;
}

export class CancelledError extends Error {
  constructor() {
    super('Processing cancelled by user.');
    this.name = 'CancelledError';
  }
}

/**
 * Manages a dedicated Web Worker for local ChromaLayer image analysis & 3D relief meshing,
 * supporting job superseding, progress reporting, and immediate hard cancellation.
 */
export class ReliefWorkerClient {
  private worker: Worker | null = null;
  private nextJobId = 1;
  private pendingByKind = new Map<'analyze' | 'build', PendingJob>();

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(
      new URL('../workers/reliefPipeline.worker.ts', import.meta.url),
      { type: 'module' }
    );
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const res = event.data;
      const kind: 'analyze' | 'build' | null =
        res.type === 'analyze-result'
          ? 'analyze'
          : res.type === 'build-result'
            ? 'build'
            : null;

      if (res.type === 'progress') {
        for (const job of this.pendingByKind.values()) {
          if (job.jobId === res.jobId) {
            job.onProgress?.(res.stage, res.progress);
          }
        }
        return;
      }

      if (res.type === 'error') {
        for (const [k, job] of this.pendingByKind.entries()) {
          if (job.jobId === res.jobId) {
            this.pendingByKind.delete(k);
            job.reject(new Error(res.message));
          }
        }
        return;
      }

      if (kind) {
        const job = this.pendingByKind.get(kind);
        if (job && job.jobId === res.jobId) {
          this.pendingByKind.delete(kind);
          job.resolve(res);
        }
      }
    };
    worker.onerror = (err) => {
      for (const job of this.pendingByKind.values()) {
        job.reject(new Error(err.message || 'Worker execution error.'));
      }
      this.pendingByKind.clear();
      this.worker?.terminate();
      this.worker = null;
    };
    this.worker = worker;
    return worker;
  }

  public cancelAll(): void {
    for (const job of this.pendingByKind.values()) {
      job.reject(new CancelledError());
    }
    this.pendingByKind.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  public dispose(): void {
    this.cancelAll();
  }

  public analyzeImage(
    params: {
      mode: 'auto' | 'fixed' | 'ams4';
      colorCount: number;
      sampleW: number;
      sampleH: number;
      rgbaBuffer: ArrayBuffer;
      isSvg: boolean;
      trace: TraceSettings;
      profileId?: FilamentProfileId;
    },
    onProgress?: (stage: string, progress: number) => void
  ): { jobId: number; promise: Promise<AnalyzeResultPayload> } {
    const prev = this.pendingByKind.get('analyze');
    if (prev) {
      prev.reject(new CancelledError());
      this.pendingByKind.delete('analyze');
    }

    const jobId = this.nextJobId++;
    const worker = this.ensureWorker();
    const promise = new Promise<AnalyzeResultPayload>((resolve, reject) => {
      this.pendingByKind.set('analyze', {
        jobId,
        kind: 'analyze',
        resolve: (res: Extract<WorkerResponse, { type: 'analyze-result' }>) =>
          resolve({
            suggestedCount: res.suggestedCount,
            bands: res.bands,
            rationale: res.rationale,
          }),
        reject,
        onProgress,
      });

      const req: WorkerRequest = {
        type: 'analyze-image',
        jobId,
        ...params,
      };
      worker.postMessage(req, [params.rgbaBuffer]);
    });

    return { jobId, promise };
  }

  public buildRelief(
    params: {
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
    },
    onProgress?: (stage: string, progress: number) => void
  ): { jobId: number; promise: Promise<BuildReliefResultPayload> } {
    const prev = this.pendingByKind.get('build');
    if (prev) {
      prev.reject(new CancelledError());
      this.pendingByKind.delete('build');
    }

    const jobId = this.nextJobId++;
    const worker = this.ensureWorker();
    const promise = new Promise<BuildReliefResultPayload>((resolve, reject) => {
      this.pendingByKind.set('build', {
        jobId,
        kind: 'build',
        resolve: (res: Extract<WorkerResponse, { type: 'build-result' }>) =>
          resolve({
            quantizedGrid: res.quantizedGrid,
            bandGeometries: res.bandGeometries,
            tiles: res.tiles,
            frameGeometry: res.frameGeometry,
            backPlateGeometry: res.backPlateGeometry,
            standParts: res.standParts,
            featureDiagnostics: res.featureDiagnostics,
            materialEstimate: res.materialEstimate,
            validationReport: res.validationReport,
          }),
        reject,
        onProgress,
      });

      const transferables: Transferable[] = [];
      if (params.rgbaBuffer) transferables.push(params.rgbaBuffer);
      if (params.existingGridBuffer)
        transferables.push(params.existingGridBuffer);

      const req: WorkerRequest = {
        type: 'build-relief',
        jobId,
        ...params,
      };
      worker.postMessage(req, transferables);
    });

    return { jobId, promise };
  }
}
