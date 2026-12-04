/**
 * utils/bundleExporter.ts
 * Browser-facing exporter facade delegating CAD mesh generation, validation gates,
 * and ZIP packaging to the Web Worker (`geometryWorkerClient`), then triggering download
 * only when geometry passes `exportAllowed === true`.
 */

import { CellData, GridConfig } from '../types/grid';
import { geometryWorkerClient } from '../engine/geometryWorkerClient';
import { HeadlessAllZipProgress } from '../engine/geometryEngine';
import { MeshDiagnosticReport } from './meshRepair';
import { triggerBinaryDownload } from './browserDownload';

export type CatalogueZipProgress = HeadlessAllZipProgress;

export async function exportActiveSystemZipBundle(
  config: GridConfig,
  cells: CellData[]
): Promise<{
  allowed: boolean;
  filename: string;
  report: MeshDiagnosticReport;
  entryCount: number;
}> {
  const res = await geometryWorkerClient.exportActiveZip(config, cells);
  if (res.allowed && res.bytes) {
    triggerBinaryDownload(res.bytes, res.filename, 'application/zip');
  }
  return {
    allowed: res.allowed,
    filename: res.filename,
    report: res.report,
    entryCount: res.entryCount,
  };
}

export async function exportAllSystemsZipBundle(
  onProgress?: (progress: CatalogueZipProgress) => void
): Promise<{
  allowed: boolean;
  filename: string;
  totalSystems: number;
  blockedSystems: Array<{ id: string; reason: string }>;
}> {
  const res = await geometryWorkerClient.exportAllZip(onProgress);
  if (res.allowed && res.bytes) {
    triggerBinaryDownload(res.bytes, res.filename, 'application/zip');
  }
  return {
    allowed: res.allowed,
    filename: res.filename,
    totalSystems: res.totalSystems,
    blockedSystems: res.blockedSystems,
  };
}
