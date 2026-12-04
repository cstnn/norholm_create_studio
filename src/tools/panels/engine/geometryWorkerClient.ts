/**
 * engine/geometryWorkerClient.ts
 * Main-thread coordinator for geometry.worker.ts with request superseding,
 * BufferGeometry rehydration from Transferable typed arrays, and graceful fallback
 * if Web Workers are unavailable.
 */

import * as THREE from 'three';
import { CellData, GridConfig } from '../types/grid';
import { ExportTargetKind, PreviewMeshSpec, SystemPreviewScene } from '../systems/generatorTypes';
import {
  auditGeometryHeadless,
  buildPreviewSceneHeadless,
  exportActiveSystemZipHeadless,
  exportAllSystemsZipHeadless,
  exportModelHeadless,
  HeadlessActiveZipResult,
  HeadlessAllZipProgress,
  HeadlessAllZipResult,
  HeadlessAuditResult,
  HeadlessModelExportResult,
  HeadlessPreviewResult,
} from './geometryEngine';
import {
  SerializedPreviewScene,
  WorkerRequest,
  WorkerResponse,
} from './geometryWorkerProtocol';

interface PendingJob<T = unknown> {
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
  onProgress?: (progress: HeadlessAllZipProgress) => void;
  type: WorkerRequest['type'];
}

function hydratePreviewScene(serialized: SerializedPreviewScene): SystemPreviewScene {
  const meshes: PreviewMeshSpec[] = serialized.meshes.map((spec) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(spec.positionBuffer, 3));
    if (spec.normalBuffer) {
      geometry.setAttribute('normal', new THREE.BufferAttribute(spec.normalBuffer, 3));
    } else {
      geometry.computeVertexNormals();
    }
    if (spec.indexBuffer) {
      geometry.setIndex(new THREE.BufferAttribute(spec.indexBuffer, 1));
    }

    return {
      id: spec.id,
      geometry,
      material: spec.material,
      position: spec.position,
      rotation: spec.rotation,
      castShadow: spec.castShadow,
      receiveShadow: spec.receiveShadow,
      userData: spec.userData,
      explodedBehavior: spec.explodedBehavior,
      baseY: spec.baseY,
    };
  });

  return {
    meshes,
    boundsWidth: serialized.boundsWidth,
    boundsDepth: serialized.boundsDepth,
  };
}

class GeometryWorkerClient {
  private worker: Worker | null = null;
  private nextRequestId = 1;
  private latestPreviewRequestId = 0;
  private pending = new Map<number, PendingJob<unknown>>();

  private getWorker(): Worker | null {
    if (typeof Worker === 'undefined') return null;
    if (this.worker) return this.worker;

    try {
      const worker = new Worker(new URL('../workers/geometry.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        this.handleMessage(event.data);
      };
      worker.onerror = (err) => {
        const error = new Error(err.message || 'Geometry Web Worker error');
        this.pending.forEach((job) => job.reject(error));
        this.pending.clear();
        this.worker?.terminate();
        this.worker = null;
      };
      this.worker = worker;
      return worker;
    } catch {
      return null;
    }
  }

  private handleMessage(msg: WorkerResponse) {
    if (msg.type === 'EXPORT_ALL_ZIP_PROGRESS') {
      const job = this.pending.get(msg.requestId);
      job?.onProgress?.(msg.progress);
      return;
    }

    const job = this.pending.get(msg.requestId);
    if (!job) return;
    this.pending.delete(msg.requestId);

    if (msg.type === 'ERROR') {
      job.reject(new Error(msg.message));
      return;
    }

    if (msg.type === 'PREVIEW_RESULT') {
      if (msg.requestId !== this.latestPreviewRequestId) {
        // Superseded by a newer preview build — drop stale result silently
        job.reject(new DOMException('Superseded preview request', 'AbortError'));
        return;
      }
      job.resolve({
        previewScene: hydratePreviewScene(msg.scene),
        sanitizedConfig: msg.sanitizedConfig,
        printability: msg.printability,
        adjustments: msg.adjustments,
      } satisfies HeadlessPreviewResult);
      return;
    }

    if (msg.type === 'AUDIT_RESULT') {
      job.resolve({
        report: msg.report,
        printability: msg.printability,
        adjustments: msg.adjustments,
      } satisfies HeadlessAuditResult);
      return;
    }

    if (msg.type === 'EXPORT_MODEL_RESULT') {
      job.resolve({
        allowed: msg.allowed,
        bytes: msg.bytes,
        filename: msg.filename,
        mimeType: msg.mimeType,
        report: msg.report,
        printability: msg.printability,
        adjustments: msg.adjustments,
      } satisfies HeadlessModelExportResult);
      return;
    }

    if (msg.type === 'EXPORT_ACTIVE_ZIP_RESULT') {
      job.resolve({
        allowed: msg.allowed,
        bytes: msg.bytes,
        filename: msg.filename,
        report: msg.report,
        printability: msg.printability,
        entryCount: msg.entryCount,
      } satisfies HeadlessActiveZipResult);
      return;
    }

    if (msg.type === 'EXPORT_ALL_ZIP_RESULT') {
      job.resolve({
        allowed: msg.allowed,
        bytes: msg.bytes,
        filename: msg.filename,
        totalSystems: msg.totalSystems,
        blockedSystems: msg.blockedSystems,
      } satisfies HeadlessAllZipResult);
    }
  }

  private dispatch<T>(
    requestFactory: (requestId: number) => WorkerRequest,
    onProgress?: (progress: HeadlessAllZipProgress) => void
  ): { requestId: number; promise: Promise<T> } | null {
    const worker = this.getWorker();
    if (!worker) return null;

    const requestId = this.nextRequestId++;
    const req = requestFactory(requestId);
    const promise = new Promise<T>((resolve, reject) => {
      this.pending.set(requestId, {
        resolve: resolve as (value: unknown) => void,
        reject,
        onProgress,
        type: req.type,
      });
    });
    worker.postMessage(req);
    return { requestId, promise };
  }

  async buildPreview(config: GridConfig, cells: CellData[]): Promise<HeadlessPreviewResult> {
    const worker = this.getWorker();
    if (!worker) {
      return buildPreviewSceneHeadless(config, cells);
    }

    const requestId = this.nextRequestId++;
    this.latestPreviewRequestId = requestId;

    // Cancel older pending preview promises immediately on client side
    this.pending.forEach((job, id) => {
      if (job.type === 'BUILD_PREVIEW' && id !== requestId) {
        this.pending.delete(id);
        job.reject(new DOMException('Superseded preview request', 'AbortError'));
      }
    });

    return new Promise<HeadlessPreviewResult>((resolve, reject) => {
      this.pending.set(requestId, {
        resolve: resolve as (value: unknown) => void,
        reject,
        type: 'BUILD_PREVIEW',
      });
      worker.postMessage({
        type: 'BUILD_PREVIEW',
        requestId,
        config,
        cells,
      } satisfies WorkerRequest);
    });
  }

  async auditMesh(config: GridConfig, cells: CellData[]): Promise<HeadlessAuditResult> {
    const dispatched = this.dispatch<HeadlessAuditResult>((requestId) => ({
      type: 'AUDIT_MESH',
      requestId,
      config,
      cells,
    }));
    if (!dispatched) return auditGeometryHeadless(config, cells);
    return dispatched.promise;
  }

  async exportModel(
    config: GridConfig,
    cells: CellData[],
    target: ExportTargetKind,
    format: '3mf' | 'stl'
  ): Promise<HeadlessModelExportResult> {
    const dispatched = this.dispatch<HeadlessModelExportResult>((requestId) => ({
      type: 'EXPORT_MODEL',
      requestId,
      config,
      cells,
      target,
      format,
    }));
    if (!dispatched) return exportModelHeadless(config, cells, target, format);
    return dispatched.promise;
  }

  async exportActiveZip(config: GridConfig, cells: CellData[]): Promise<HeadlessActiveZipResult> {
    const dispatched = this.dispatch<HeadlessActiveZipResult>((requestId) => ({
      type: 'EXPORT_ACTIVE_ZIP',
      requestId,
      config,
      cells,
    }));
    if (!dispatched) return exportActiveSystemZipHeadless(config, cells);
    return dispatched.promise;
  }

  async exportAllZip(
    onProgress?: (progress: HeadlessAllZipProgress) => void
  ): Promise<HeadlessAllZipResult> {
    const dispatched = this.dispatch<HeadlessAllZipResult>(
      (requestId) => ({
        type: 'EXPORT_ALL_ZIP',
        requestId,
      }),
      onProgress
    );
    if (!dispatched) return exportAllSystemsZipHeadless(onProgress);
    return dispatched.promise;
  }
}

export const geometryWorkerClient = new GeometryWorkerClient();
