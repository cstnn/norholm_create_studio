/**
 * engine/geometryEngine.ts
 * Pure headless CAD geometry, manifold validation, and export serialization engine.
 * Contains ZERO React / DOM dependencies so it executes identically inside
 * Web Workers, Node/CLI verification scripts, or browser main thread.
 */

import * as THREE from 'three';
import { CellData, GridConfig } from '../types/grid';
import { getTileGenerator } from '../systems/generatorRegistry';
import { ALL_SYSTEM_IDS, getSystemDefaultsPure, SYSTEM_TITLES } from '../systems/defaultsRegistry';
import {
  ExportTargetKind,
  SystemExportBundle,
  SystemPreviewScene,
} from '../systems/generatorTypes';
import { buildSystemConfigJson } from '../utils/configManager';
import { MeshDiagnosticReport, validateAndRepairMeshes } from '../utils/meshRepair';
import { buildStlBinaryBytes } from '../utils/stlExporter';
import { build3MFBytes, PartToExport } from '../utils/threemfExporter';
import { buildZipArchiveCompressed, ZipEntry } from '../utils/zipExporter';
import {
  PrintabilityValidationResult,
  sanitizePrintableConfig,
  validatePrintableConfig,
} from './parameterValidator';

export interface HeadlessPreviewResult {
  previewScene: SystemPreviewScene;
  sanitizedConfig: GridConfig;
  printability: PrintabilityValidationResult;
  adjustments: string[];
}

export interface HeadlessAuditResult {
  report: MeshDiagnosticReport;
  printability: PrintabilityValidationResult;
  adjustments: string[];
}

export interface HeadlessModelExportResult {
  allowed: boolean;
  bytes: Uint8Array | null;
  filename: string;
  mimeType: string;
  report: MeshDiagnosticReport;
  printability: PrintabilityValidationResult;
  adjustments: string[];
}

export interface HeadlessActiveZipResult {
  allowed: boolean;
  bytes: Uint8Array | null;
  filename: string;
  report: MeshDiagnosticReport;
  printability: PrintabilityValidationResult;
  entryCount: number;
}

export interface HeadlessAllZipProgress {
  current: number;
  total: number;
  systemTitle: string;
}

export interface HeadlessAllZipResult {
  allowed: boolean;
  bytes: Uint8Array | null;
  filename: string;
  totalSystems: number;
  blockedSystems: Array<{ id: string; reason: string }>;
}

function bundleToMeshes(bundle: SystemExportBundle): THREE.Mesh[] {
  return bundle.parts.map((part) => {
    const mesh = new THREE.Mesh(part.geometry);
    mesh.name = part.name;
    if (part.position) {
      mesh.position.set(part.position[0], part.position[1], part.position[2]);
    }
    if (part.rotation) {
      mesh.rotation.set(part.rotation[0], part.rotation[1], part.rotation[2]);
    }
    return mesh;
  });
}

function disposeMeshList(meshes: THREE.Mesh[]) {
  meshes.forEach((m) => m.geometry?.dispose());
}

function sanitizeSlug(raw: string): string {
  return (
    raw
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'part'
  );
}

function mergePrintabilityIntoReport(
  report: MeshDiagnosticReport,
  printability: PrintabilityValidationResult
): MeshDiagnosticReport {
  if (printability.isPrintable) {
    return report;
  }
  const paramBlockers = printability.errors.map((e) => e.message);
  const blockers = [...paramBlockers, ...report.blockers];
  return {
    ...report,
    exportAllowed: false,
    status: 'blocked',
    blockers,
    message: `Export blocked: ${blockers[0] || 'Invalid printable configuration'}`,
  };
}

/**
 * Builds the interactive 3D preview scene after running parameter sanitization & printability checks.
 */
export function buildPreviewSceneHeadless(
  config: GridConfig,
  cells: CellData[]
): HeadlessPreviewResult {
  const { config: sanitizedConfig, adjustments } = sanitizePrintableConfig(config);
  const printability = validatePrintableConfig(sanitizedConfig);
  const generator = getTileGenerator(sanitizedConfig.panelSystem);
  const previewScene = generator.buildPreviewScene(sanitizedConfig, cells);
  return {
    previewScene,
    sanitizedConfig,
    printability,
    adjustments,
  };
}

/**
 * Audits full export geometry + printable parameter constraints without generating download bytes.
 */
export function auditGeometryHeadless(
  config: GridConfig,
  cells: CellData[]
): HeadlessAuditResult {
  const { config: sanitizedConfig, adjustments } = sanitizePrintableConfig(config);
  const printability = validatePrintableConfig(sanitizedConfig);
  const generator = getTileGenerator(sanitizedConfig.panelSystem);
  const bundle = generator.buildExportParts(sanitizedConfig, cells, '3mf');
  const rawMeshes = bundleToMeshes(bundle);
  const { repairedMeshes, report: meshReport } = validateAndRepairMeshes(rawMeshes);

  disposeMeshList(rawMeshes);
  disposeMeshList(repairedMeshes);

  const report = mergePrintabilityIntoReport(meshReport, printability);
  return { report, printability, adjustments };
}

/**
 * Validates geometry & printable parameters and produces 3MF or binary STL bytes.
 * Hard export gate: if `report.exportAllowed` is false, `allowed: false` and `bytes: null` are returned.
 */
export function exportModelHeadless(
  config: GridConfig,
  cells: CellData[],
  target: ExportTargetKind,
  format: '3mf' | 'stl'
): HeadlessModelExportResult {
  const { config: sanitizedConfig, adjustments } = sanitizePrintableConfig(config);
  const printability = validatePrintableConfig(sanitizedConfig);
  const generator = getTileGenerator(sanitizedConfig.panelSystem);
  const bundle = generator.buildExportParts(sanitizedConfig, cells, target);
  const rawMeshes = bundleToMeshes(bundle);
  const { repairedMeshes, report: meshReport } = validateAndRepairMeshes(rawMeshes);
  const report = mergePrintabilityIntoReport(meshReport, printability);

  let bytes: Uint8Array | null = null;
  if (report.exportAllowed) {
    if (format === '3mf') {
      const parts3mf: PartToExport[] = bundle.parts.map((part, idx) => ({
        name: part.name,
        mesh: repairedMeshes[idx],
        hexColor: part.hexColor,
      }));
      bytes = build3MFBytes(parts3mf);
    } else {
      bytes = buildStlBinaryBytes(repairedMeshes);
    }
  }

  disposeMeshList(rawMeshes);
  disposeMeshList(repairedMeshes);

  if (report.exportAllowed && !bytes) {
    const emptyBlocked: MeshDiagnosticReport = {
      ...report,
      exportAllowed: false,
      status: 'blocked',
      blockers: [...report.blockers, 'Serializer produced 0 bytes'],
      message: 'Export blocked: serialized file was empty.',
    };
    return {
      allowed: false,
      bytes: null,
      filename: bundle.filename,
      mimeType: format === '3mf' ? 'application/vnd.ms-package.3dmanufacturing-3dmodel' : 'application/octet-stream',
      report: emptyBlocked,
      printability,
      adjustments,
    };
  }

  return {
    allowed: report.exportAllowed,
    bytes,
    filename: bundle.filename,
    mimeType:
      format === '3mf'
        ? 'application/vnd.ms-package.3dmanufacturing-3dmodel'
        : 'application/octet-stream',
    report,
    printability,
    adjustments,
  };
}

/**
 * Packages a complete validated .ZIP archive for the active panel system.
 * Blocks export if primary geometry fails manifold validation or printability rules.
 */
export async function exportActiveSystemZipHeadless(
  config: GridConfig,
  cells: CellData[]
): Promise<HeadlessActiveZipResult> {
  const encoder = new TextEncoder();
  const { config: sanitizedConfig } = sanitizePrintableConfig(config);
  const printability = validatePrintableConfig(sanitizedConfig);
  const sysId = sanitizedConfig.panelSystem ?? 'elevation';
  const generator = getTileGenerator(sysId);
  const telemetry = generator.computeTelemetry(sanitizedConfig, cells);
  const sysTitle = SYSTEM_TITLES[sysId]?.fullTitle ?? sysId.toUpperCase();

  const bundle3mf = generator.buildExportParts(sanitizedConfig, cells, '3mf');
  const raw3mfMeshes = bundleToMeshes(bundle3mf);
  const { repairedMeshes: repaired3mfMeshes, report: meshReport } = validateAndRepairMeshes(raw3mfMeshes);
  const report = mergePrintabilityIntoReport(meshReport, printability);

  if (!report.exportAllowed) {
    disposeMeshList(raw3mfMeshes);
    disposeMeshList(repaired3mfMeshes);
    return {
      allowed: false,
      bytes: null,
      filename: `norholm_${sysId}_complete_bundle.zip`,
      report,
      printability,
      entryCount: 0,
    };
  }

  const entries: ZipEntry[] = [];
  const parts3mf: PartToExport[] = bundle3mf.parts.map((part, idx) => ({
    name: part.name,
    mesh: repaired3mfMeshes[idx],
    hexColor: part.hexColor,
  }));

  entries.push({
    filename: bundle3mf.filename || `norholm_${sysId}.3mf`,
    data: build3MFBytes(parts3mf),
  });

  parts3mf.forEach((part, idx) => {
    const partBytes = buildStlBinaryBytes([part.mesh]);
    if (partBytes) {
      const prefix = String(idx + 1).padStart(2, '0');
      entries.push({
        filename: `parts/${prefix}_${sanitizeSlug(part.name)}.stl`,
        data: partBytes,
      });
    }
  });

  disposeMeshList(raw3mfMeshes);
  disposeMeshList(repaired3mfMeshes);

  const stlTargets: Array<{ target: ExportTargetKind; fallbackName: string }> = [
    { target: 'base-stl', fallbackName: `norholm_${sysId}_base.stl` },
    { target: 'blocks-stl', fallbackName: `norholm_${sysId}_relief.stl` },
    { target: 'all-stl', fallbackName: `norholm_${sysId}_assembly.stl` },
  ];

  const seenFilenames = new Set(entries.map((e) => e.filename));
  for (const { target, fallbackName } of stlTargets) {
    const res = exportModelHeadless(sanitizedConfig, cells, target, 'stl');
    if (res.allowed && res.bytes) {
      let name = res.filename || fallbackName;
      if (seenFilenames.has(name)) {
        name = `${target}_${name}`;
      }
      seenFilenames.add(name);
      entries.push({ filename: name, data: res.bytes });
    }
  }

  const keyBundle = generator.buildExportParts(sanitizedConfig, cells, 'key-stl');
  const hasExplicitKey =
    keyBundle.filename.toLowerCase().includes('key') ||
    keyBundle.parts.some((p) => /key/i.test(p.name));
  if (hasExplicitKey && keyBundle.parts.length > 0) {
    const rawKey = bundleToMeshes(keyBundle);
    const { repairedMeshes: repairedKey, report: keyReport } = validateAndRepairMeshes(rawKey);
    if (keyReport.exportAllowed) {
      const keyBytes = buildStlBinaryBytes(repairedKey);
      if (keyBytes) {
        let keyName = keyBundle.filename || `norholm_${sysId}_key.stl`;
        if (seenFilenames.has(keyName)) {
          keyName = `key_${keyName}`;
        }
        entries.push({ filename: keyName, data: keyBytes });
      }
    }
    disposeMeshList(rawKey);
    disposeMeshList(repairedKey);
  } else {
    keyBundle.parts.forEach((p) => p.geometry?.dispose());
  }

  const cfgPayload = buildSystemConfigJson(sanitizedConfig, cells);
  entries.push({
    filename: cfgPayload.filename,
    data: encoder.encode(cfgPayload.jsonString),
  });

  const uniqueColors = Array.from(new Set(bundle3mf.parts.map((p) => p.hexColor.toUpperCase())));
  const readmeLines = [
    `NORHOLM MODULAR WALL PANEL GENERATOR — COMPLETE EXPORT BUNDLE`,
    `================================================================`,
    `System:       ${sysTitle} (${sysId})`,
    `Mode:         ${sanitizedConfig.mode.toUpperCase()}`,
    `Seamless:     ${sanitizedConfig.seamlessPanels ? 'ENABLED' : 'Standard'}`,
    `Dimensions:   ${telemetry.dimensionsSummary}`,
    `Relief/Pitch: ${telemetry.heightsSummary}`,
    `Colors (3MF): ${uniqueColors.join(', ')}`,
    `Manifold:     ${report.message}`,
    ``,
    `INCLUDED FILES (${entries.length + 1}):`,
    ...entries.map((e) => `  - ${e.filename}`),
    `  - README.txt`,
    ``,
  ];
  entries.push({
    filename: 'README.txt',
    data: encoder.encode(readmeLines.join('\n')),
  });

  const zipBytes = await buildZipArchiveCompressed(entries);
  const zipFilename = `norholm_${sysId}_complete_bundle.zip`;

  return {
    allowed: true,
    bytes: zipBytes,
    filename: zipFilename,
    report,
    printability,
    entryCount: entries.length,
  };
}

/**
 * Validates & packages all 25 registered tile systems into one master compressed .ZIP archive.
 */
export async function exportAllSystemsZipHeadless(
  onProgress?: (progress: HeadlessAllZipProgress) => void
): Promise<HeadlessAllZipResult> {
  const encoder = new TextEncoder();
  const entries: ZipEntry[] = [];
  const summaryRows: string[] = [];
  const blockedSystems: Array<{ id: string; reason: string }> = [];
  const total = ALL_SYSTEM_IDS.length;

  for (let i = 0; i < total; i++) {
    const sysId = ALL_SYSTEM_IDS[i];
    const titles = SYSTEM_TITLES[sysId];
    onProgress?.({ current: i + 1, total, systemTitle: titles.shortTitle });

    const { config: rawCfg, cells } = getSystemDefaultsPure(sysId);
    const { config } = sanitizePrintableConfig(rawCfg);
    const printability = validatePrintableConfig(config);
    const generator = getTileGenerator(sysId);
    const folder = `${String(i + 1).padStart(2, '0')}_${sysId}`;

    const bundle3mf = generator.buildExportParts(config, cells, '3mf');
    const rawMeshes = bundleToMeshes(bundle3mf);
    const { repairedMeshes, report: meshReport } = validateAndRepairMeshes(rawMeshes);
    const report = mergePrintabilityIntoReport(meshReport, printability);

    if (!report.exportAllowed) {
      blockedSystems.push({ id: sysId, reason: report.message });
      disposeMeshList(rawMeshes);
      disposeMeshList(repairedMeshes);
      continue;
    }

    const parts3mf: PartToExport[] = bundle3mf.parts.map((part, idx) => ({
      name: part.name,
      mesh: repairedMeshes[idx],
      hexColor: part.hexColor,
    }));

    entries.push({
      filename: `${folder}/${sysId}_multicolor.3mf`,
      data: build3MFBytes(parts3mf),
    });

    const stlBytes = buildStlBinaryBytes(repairedMeshes);
    if (stlBytes) {
      entries.push({
        filename: `${folder}/${sysId}_assembly.stl`,
        data: stlBytes,
      });
    }

    disposeMeshList(rawMeshes);
    disposeMeshList(repairedMeshes);

    const cfgPayload = buildSystemConfigJson(config, cells);
    entries.push({
      filename: `${folder}/${sysId}_config.json`,
      data: encoder.encode(cfgPayload.jsonString),
    });

    const telemetry = generator.computeTelemetry(config, cells);
    summaryRows.push(
      `[${String(i + 1).padStart(2, '0')}] ${titles.fullTitle} (${sysId}) | ${telemetry.dimensionsSummary} | ${report.finalTriangles.toLocaleString()} tris | Manifold: YES`
    );
  }

  if (blockedSystems.length > 0) {
    return {
      allowed: false,
      bytes: null,
      filename: `norholm_all_${total}_systems.zip`,
      totalSystems: total,
      blockedSystems,
    };
  }

  const readme = [
    `NORHOLM ARCHITECTURAL WALL SYSTEMS — FULL ${total}-SYSTEM ARCHIVE`,
    `================================================================`,
    `Generated: ${new Date().toISOString()}`,
    `Each numbered folder contains:`,
    `  - <id>_multicolor.3mf (Color-assigned 2-tone/multi-color printable project)`,
    `  - <id>_assembly.stl   (Combined watertight binary STL)`,
    `  - <id>_config.json    (Editable NORHOLM Studio configuration)`,
    ``,
    `SYSTEMS INCLUDED (${total}):`,
    ...summaryRows,
    ``,
  ].join('\n');

  entries.push({
    filename: 'README.txt',
    data: encoder.encode(readme),
  });

  const zipBytes = await buildZipArchiveCompressed(entries);
  return {
    allowed: true,
    bytes: zipBytes,
    filename: `norholm_all_${total}_systems.zip`,
    totalSystems: total,
    blockedSystems: [],
  };
}
