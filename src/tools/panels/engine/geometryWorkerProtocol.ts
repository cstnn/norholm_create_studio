/**
 * engine/geometryWorkerProtocol.ts
 * Typed Transferable message protocol between main UI thread and geometry.worker.ts.
 */

import { CellData, GridConfig } from '../types/grid';
import { ExportTargetKind } from '../systems/generatorTypes';
import { MeshDiagnosticReport } from '../utils/meshRepair';
import { PrintabilityValidationResult } from './parameterValidator';
import { HeadlessAllZipProgress } from './geometryEngine';

export interface SerializedPreviewMesh {
  id: string;
  positionBuffer: Float32Array;
  normalBuffer?: Float32Array;
  indexBuffer?: Uint32Array | Uint16Array;
  material: {
    kind: 'base' | 'color' | 'hitbox' | 'debug-male' | 'debug-female';
    color?: string;
    metalness?: number;
    roughness?: number;
    doubleSide?: boolean;
  };
  position: [number, number, number];
  rotation?: [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
  userData?: Record<string, unknown>;
  explodedBehavior?: 'vertical' | 'fixed';
  baseY?: number;
}

export interface SerializedPreviewScene {
  meshes: SerializedPreviewMesh[];
  boundsWidth: number;
  boundsDepth: number;
}

export type WorkerRequest =
  | {
      type: 'BUILD_PREVIEW';
      requestId: number;
      config: GridConfig;
      cells: CellData[];
    }
  | {
      type: 'AUDIT_MESH';
      requestId: number;
      config: GridConfig;
      cells: CellData[];
    }
  | {
      type: 'EXPORT_MODEL';
      requestId: number;
      config: GridConfig;
      cells: CellData[];
      target: ExportTargetKind;
      format: '3mf' | 'stl';
    }
  | {
      type: 'EXPORT_ACTIVE_ZIP';
      requestId: number;
      config: GridConfig;
      cells: CellData[];
    }
  | {
      type: 'EXPORT_ALL_ZIP';
      requestId: number;
    };

export type WorkerResponse =
  | {
      type: 'PREVIEW_RESULT';
      requestId: number;
      scene: SerializedPreviewScene;
      sanitizedConfig: GridConfig;
      printability: PrintabilityValidationResult;
      adjustments: string[];
    }
  | {
      type: 'AUDIT_RESULT';
      requestId: number;
      report: MeshDiagnosticReport;
      printability: PrintabilityValidationResult;
      adjustments: string[];
    }
  | {
      type: 'EXPORT_MODEL_RESULT';
      requestId: number;
      allowed: boolean;
      bytes: Uint8Array | null;
      filename: string;
      mimeType: string;
      report: MeshDiagnosticReport;
      printability: PrintabilityValidationResult;
      adjustments: string[];
    }
  | {
      type: 'EXPORT_ACTIVE_ZIP_RESULT';
      requestId: number;
      allowed: boolean;
      bytes: Uint8Array | null;
      filename: string;
      report: MeshDiagnosticReport;
      printability: PrintabilityValidationResult;
      entryCount: number;
    }
  | {
      type: 'EXPORT_ALL_ZIP_PROGRESS';
      requestId: number;
      progress: HeadlessAllZipProgress;
    }
  | {
      type: 'EXPORT_ALL_ZIP_RESULT';
      requestId: number;
      allowed: boolean;
      bytes: Uint8Array | null;
      filename: string;
      totalSystems: number;
      blockedSystems: Array<{ id: string; reason: string }>;
    }
  | {
      type: 'ERROR';
      requestId: number;
      message: string;
    };
