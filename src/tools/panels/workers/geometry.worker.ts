/**
 * workers/geometry.worker.ts
 * Dedicated Web Worker offloading CAD mesh generation, watertight manifold repair,
 * 3MF/STL serialization, and ZIP compression off the main UI thread.
 */

/// <reference lib="webworker" />

import * as THREE from 'three';
import {
  auditGeometryHeadless,
  buildPreviewSceneHeadless,
  exportActiveSystemZipHeadless,
  exportAllSystemsZipHeadless,
  exportModelHeadless,
} from '../engine/geometryEngine';
import {
  SerializedPreviewMesh,
  SerializedPreviewScene,
  WorkerRequest,
  WorkerResponse,
} from '../engine/geometryWorkerProtocol';
import { SystemPreviewScene } from '../systems/generatorTypes';

function serializePreviewScene(scene: SystemPreviewScene): {
  serialized: SerializedPreviewScene;
  transferables: Transferable[];
} {
  const transferables: Transferable[] = [];
  const serializedMeshes: SerializedPreviewMesh[] = [];

  for (const spec of scene.meshes) {
    const posAttr = spec.geometry.getAttribute('position');
    if (!posAttr || posAttr.count === 0) {
      spec.geometry.dispose();
      continue;
    }

    // Clone into isolated typed arrays so Transferable ownership never aliases shared BufferGeometries
    const rawPos = posAttr.array;
    const positionBuffer =
      rawPos instanceof Float32Array
        ? rawPos.slice()
        : Float32Array.from(rawPos as ArrayLike<number>);
    transferables.push(positionBuffer.buffer);

    let normalBuffer: Float32Array | undefined;
    const normAttr = spec.geometry.getAttribute('normal');
    if (normAttr && normAttr.count === posAttr.count) {
      const rawNorm = normAttr.array;
      normalBuffer =
        rawNorm instanceof Float32Array
          ? rawNorm.slice()
          : Float32Array.from(rawNorm as ArrayLike<number>);
      transferables.push(normalBuffer.buffer);
    }

    let indexBuffer: Uint32Array | Uint16Array | undefined;
    const idxAttr = spec.geometry.getIndex();
    if (idxAttr && idxAttr.count > 0) {
      const rawIdx = idxAttr.array;
      if (rawIdx instanceof Uint16Array) {
        indexBuffer = rawIdx.slice();
      } else {
        indexBuffer =
          rawIdx instanceof Uint32Array
            ? rawIdx.slice()
            : Uint32Array.from(rawIdx as ArrayLike<number>);
      }
      transferables.push(indexBuffer.buffer);
    }

    spec.geometry.dispose();

    serializedMeshes.push({
      id: spec.id,
      positionBuffer,
      normalBuffer,
      indexBuffer,
      material: spec.material,
      position: spec.position,
      rotation: spec.rotation,
      castShadow: spec.castShadow,
      receiveShadow: spec.receiveShadow,
      userData: spec.userData,
      explodedBehavior: spec.explodedBehavior,
      baseY: spec.baseY,
    });
  }

  return {
    serialized: {
      meshes: serializedMeshes,
      boundsWidth: scene.boundsWidth,
      boundsDepth: scene.boundsDepth,
    },
    transferables,
  };
}

function ownedUint8Transfer(bytes: Uint8Array | null): {
  bytes: Uint8Array | null;
  transfer: Transferable[];
} {
  if (!bytes) return { bytes: null, transfer: [] };
  const owned =
    bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
      ? bytes
      : bytes.slice();
  return { bytes: owned, transfer: [owned.buffer] };
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;

  try {
    if (req.type === 'BUILD_PREVIEW') {
      const res = buildPreviewSceneHeadless(req.config, req.cells);
      const { serialized, transferables } = serializePreviewScene(res.previewScene);
      const msg: WorkerResponse = {
        type: 'PREVIEW_RESULT',
        requestId: req.requestId,
        scene: serialized,
        sanitizedConfig: res.sanitizedConfig,
        printability: res.printability,
        adjustments: res.adjustments,
      };
      self.postMessage(msg, transferables);
      return;
    }

    if (req.type === 'AUDIT_MESH') {
      const res = auditGeometryHeadless(req.config, req.cells);
      const msg: WorkerResponse = {
        type: 'AUDIT_RESULT',
        requestId: req.requestId,
        report: res.report,
        printability: res.printability,
        adjustments: res.adjustments,
      };
      self.postMessage(msg);
      return;
    }

    if (req.type === 'EXPORT_MODEL') {
      const res = exportModelHeadless(req.config, req.cells, req.target, req.format);
      const { bytes, transfer } = ownedUint8Transfer(res.bytes);
      const msg: WorkerResponse = {
        type: 'EXPORT_MODEL_RESULT',
        requestId: req.requestId,
        allowed: res.allowed,
        bytes,
        filename: res.filename,
        mimeType: res.mimeType,
        report: res.report,
        printability: res.printability,
        adjustments: res.adjustments,
      };
      self.postMessage(msg, transfer);
      return;
    }

    if (req.type === 'EXPORT_ACTIVE_ZIP') {
      const res = await exportActiveSystemZipHeadless(req.config, req.cells);
      const { bytes, transfer } = ownedUint8Transfer(res.bytes);
      const msg: WorkerResponse = {
        type: 'EXPORT_ACTIVE_ZIP_RESULT',
        requestId: req.requestId,
        allowed: res.allowed,
        bytes,
        filename: res.filename,
        report: res.report,
        printability: res.printability,
        entryCount: res.entryCount,
      };
      self.postMessage(msg, transfer);
      return;
    }

    if (req.type === 'EXPORT_ALL_ZIP') {
      const res = await exportAllSystemsZipHeadless((progress) => {
        const progMsg: WorkerResponse = {
          type: 'EXPORT_ALL_ZIP_PROGRESS',
          requestId: req.requestId,
          progress,
        };
        self.postMessage(progMsg);
      });
      const { bytes, transfer } = ownedUint8Transfer(res.bytes);
      const msg: WorkerResponse = {
        type: 'EXPORT_ALL_ZIP_RESULT',
        requestId: req.requestId,
        allowed: res.allowed,
        bytes,
        filename: res.filename,
        totalSystems: res.totalSystems,
        blockedSystems: res.blockedSystems,
      };
      self.postMessage(msg, transfer);
      return;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Worker geometry failure';
    const errMsg: WorkerResponse = {
      type: 'ERROR',
      requestId: req.requestId,
      message,
    };
    self.postMessage(errMsg);
  }
};

// Keep THREE reference explicit for bundler tree-shaking safety
void THREE.REVISION;
