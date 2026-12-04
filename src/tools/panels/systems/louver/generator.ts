/**
 * systems/louver/generator.ts
 * Pure CAD Generator Backend for Kinetic Twisted Louver Blades.
 *
 * FDM Self-Supporting Overhang Guarantee:
 * - Fin twist & lateral lean are strictly clamped to <= 45° overhang angle from vertical
 *   at every lofted cross-section station so prints require zero support material.
 */

import * as THREE from 'three';
import {
  CellData,
  GridConfig,
  LegacyAmsSplitMode,
  LouverEnvelope,
} from '../../types/grid';
import { createBauhausBaseSlabGeometry } from '../bauhaus/generator';
import { safeMergeGeometries } from '../../utils/cadPrimitives';
import {
  appendBowtieKeysAndDebugToScene,
  buildSquareGridExportBundle,
  computeSquareGridPositions,
  resolveBowtieParams,
} from '../../utils/squareGridSystem';
import {
  ExportTargetKind,
  PreviewMeshSpec,
  SystemExportBundle,
  SystemPreviewScene,
  SystemTelemetry,
  TileSystemGeneratorBackend,
} from '../types';
import { LOUVER_DEFAULT_BASE_COLOR, LOUVER_DEFAULT_COLOR } from './defaults';

export function getLouverParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(5, Math.round(config.louverCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.louverRows ?? 3)));
  const tileSize = Math.max(100, Math.min(220, config.louverTileSize ?? 150));
  const seamlessPanels = Boolean(config.seamlessPanels);
  const gap = seamlessPanels ? 0 : Math.max(0, Math.min(2.0, config.louverGap ?? 0.4));
  const rawBase = Math.max(4.0, Math.min(16.0, config.louverBaseThickness ?? 6.5));
  const bladeCount = Math.max(5, Math.min(14, Math.round(config.louverBladeCount ?? 8)));
  const finThickness = Math.max(2.0, Math.min(6.0, config.louverFinThickness ?? 4.2));
  const maxHeight = Math.max(6.0, Math.min(24.0, config.louverMaxHeight ?? 15.0));
  // Strict <= 45° overhang clamp per FDM self-supporting guarantee
  const twistDeg = Math.max(0, Math.min(45, config.louverTwistDeg ?? 34));
  const tiltDeg = Math.max(0, Math.min(45, config.louverTiltDeg ?? 18));
  const envelope: LouverEnvelope =
    config.louverEnvelope === 'dome' || config.louverEnvelope === 'linear'
      ? config.louverEnvelope
      : 'wave';
  const splitMode: LegacyAmsSplitMode =
    config.louverSplitMode === 'unified' ? 'unified' : 'elevation';
  const baseColor = config.louverBaseColor ?? LOUVER_DEFAULT_BASE_COLOR;

  const bowtie = resolveBowtieParams(config, tileSize, rawBase);
  const baseThickness = bowtie.baseThickness;
  const totalHeight = baseThickness + maxHeight;

  return {
    cols,
    rows,
    tileSize,
    gap,
    seamlessPanels,
    totalHeight,
    bladeCount,
    finThickness,
    maxHeight,
    twistDeg,
    tiltDeg,
    envelope,
    splitMode,
    baseColor,
    ...bowtie,
  };
}

function pushTriChecked(
  pos: number[],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  dir: [number, number, number]
) {
  const ax = p2[0] - p1[0], ay = p2[1] - p1[1], az = p2[2] - p1[2];
  const bx = p3[0] - p1[0], by = p3[1] - p1[1], bz = p3[2] - p1[2];
  const nx = ay * bz - az * by;
  const ny = az * bx - ax * bz;
  const nz = ax * by - ay * bx;
  if (nx * dir[0] + ny * dir[1] + nz * dir[2] < 0) pos.push(...p1, ...p3, ...p2);
  else pos.push(...p1, ...p2, ...p3);
}

function buildLouverBladesGeometry(
  p: ReturnType<typeof getLouverParams>,
  yBottom: number,
  offsetX: number = 0,
  offsetZ: number = 0,
  totalW: number = p.tileSize,
  totalD: number = p.tileSize
): THREE.BufferGeometry {
  const hs = p.tileSize * 0.5;
  const pitch = p.tileSize / p.bladeCount;
  const halfBase = p.finThickness * 0.5;
  const halfTip = halfBase * 0.55;
  const stations = 36;
  const pos: number[] = [];

  for (let b = 0; b < p.bladeCount; b++) {
    const xBase = -hs + (b + 0.5) * pitch;
    const bladeNorm = p.seamlessPanels
      ? (offsetX + xBase + totalW * 0.5) / Math.max(1, totalW)
      : (b + 0.5) / p.bladeCount;

    interface Ring {
      z: number;
      bL: number;
      bR: number;
      tL: number;
      tR: number;
      yTop: number;
    }

    const rings: Ring[] = [];
    for (let s = 0; s <= stations; s++) {
      const t = s / stations; // [0..1] along Z from -hs to +hs
      const z = -hs + t * p.tileSize;
      const tField = p.seamlessPanels
        ? (offsetZ + z + totalD * 0.5) / Math.max(1, totalD)
        : t;

      // Height envelope (flat minimum at edges if dome, continuous periodic wave if wave/linear)
      let hFactor = 1.0;
      if (p.envelope === 'wave') {
        hFactor = 0.62 + 0.38 * Math.sin(tField * Math.PI * 2 + bladeNorm * Math.PI * 2);
      } else if (p.envelope === 'dome') {
        hFactor = 0.45 + 0.55 * Math.sin(tField * Math.PI) * Math.sin(bladeNorm * Math.PI);
      } else {
        hFactor = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(tField * Math.PI * 2));
      }

      const h = Math.max(2.5, p.maxHeight * hFactor);
      const yTop = p.baseThickness + h;

      // Progressive twist + lean along blade span, strictly clamped so max flank slope <= 45°
      const twistPhase = Math.sin(tField * Math.PI * 2 + bladeNorm * Math.PI * 1.5);
      const rawAngleDeg = Math.max(-45, Math.min(45, p.tiltDeg + p.twistDeg * twistPhase));
      const rawDx = h * Math.tan((rawAngleDeg * Math.PI) / 180);

      // Strict overhang clamp: |dxTop| + (halfBase - halfTip) <= 0.96 * h  (=> tan(overhang) <= 0.96 < 1.0 => angle < 44°)
      const maxSafeDx = Math.max(0, h * 0.96 - (halfBase - halfTip));
      const dxTop = Math.max(-maxSafeDx, Math.min(maxSafeDx, rawDx));

      // Keep top edge safely inside tile [-hs, +hs] margin
      const bL = Math.max(-hs + 0.2, xBase - halfBase);
      const bR = Math.min(hs - 0.2, xBase + halfBase);
      const tL = Math.max(-hs + 0.2, xBase + dxTop - halfTip);
      const tR = Math.min(hs - 0.2, xBase + dxTop + halfTip);

      rings.push({ z, bL, bR, tL, tR, yTop });
    }

    // Loft side skirts + top crest along Z stations
    for (let s = 0; s < stations; s++) {
      const r0 = rings[s];
      const r1 = rings[s + 1];

      // Bottom cap (-Y)
      pushTriChecked(pos, [r0.bL, yBottom, r0.z], [r1.bR, yBottom, r1.z], [r1.bL, yBottom, r1.z], [0, -1, 0]);
      pushTriChecked(pos, [r0.bL, yBottom, r0.z], [r0.bR, yBottom, r0.z], [r1.bR, yBottom, r1.z], [0, -1, 0]);

      // Top ridge (+Y)
      pushTriChecked(pos, [r0.tL, r0.yTop, r0.z], [r1.tL, r1.yTop, r1.z], [r1.tR, r1.yTop, r1.z], [0, 1, 0]);
      pushTriChecked(pos, [r0.tL, r0.yTop, r0.z], [r1.tR, r1.yTop, r1.z], [r0.tR, r0.yTop, r0.z], [0, 1, 0]);

      // Left flank (-X)
      pushTriChecked(pos, [r0.bL, yBottom, r0.z], [r1.bL, yBottom, r1.z], [r1.tL, r1.yTop, r1.z], [-1, 0, 0]);
      pushTriChecked(pos, [r0.bL, yBottom, r0.z], [r1.tL, r1.yTop, r1.z], [r0.tL, r0.yTop, r0.z], [-1, 0, 0]);

      // Right flank (+X)
      pushTriChecked(pos, [r0.bR, yBottom, r0.z], [r1.tR, r1.yTop, r1.z], [r1.bR, yBottom, r1.z], [1, 0, 0]);
      pushTriChecked(pos, [r0.bR, yBottom, r0.z], [r0.tR, r0.yTop, r0.z], [r1.tR, r1.yTop, r1.z], [1, 0, 0]);
    }

    // North end cap (z = -hs, -Z) and South end cap (z = +hs, +Z)
    const rStart = rings[0];
    pushTriChecked(
      pos,
      [rStart.bL, yBottom, rStart.z],
      [rStart.bR, yBottom, rStart.z],
      [rStart.tR, rStart.yTop, rStart.z],
      [0, 0, -1]
    );
    pushTriChecked(
      pos,
      [rStart.bL, yBottom, rStart.z],
      [rStart.tR, rStart.yTop, rStart.z],
      [rStart.tL, rStart.yTop, rStart.z],
      [0, 0, -1]
    );

    const rEnd = rings[stations];
    pushTriChecked(
      pos,
      [rEnd.bL, yBottom, rEnd.z],
      [rEnd.tR, rEnd.yTop, rEnd.z],
      [rEnd.bR, yBottom, rEnd.z],
      [0, 0, 1]
    );
    pushTriChecked(
      pos,
      [rEnd.bL, yBottom, rEnd.z],
      [rEnd.tL, rEnd.yTop, rEnd.z],
      [rEnd.tR, rEnd.yTop, rEnd.z],
      [0, 0, 1]
    );
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function buildLouverTileParts(
  p: ReturnType<typeof getLouverParams>,
  offsetX: number = 0,
  offsetZ: number = 0,
  totalW: number = p.tileSize,
  totalD: number = p.tileSize
) {
  const baseGeom = createBauhausBaseSlabGeometry(
    p.tileSize,
    p.baseThickness,
    p.hasConnector,
    p.cDepth,
    p.cNeck,
    p.cWidth,
    p.cHeight
  );

  if (p.splitMode === 'elevation') {
    const reliefGeom = buildLouverBladesGeometry(p, p.baseThickness, offsetX, offsetZ, totalW, totalD);
    return { baseGeom, reliefGeom };
  }

  const bladesGeom = buildLouverBladesGeometry(p, p.baseThickness - 0.05, offsetX, offsetZ, totalW, totalD);
  const unifiedGeom = safeMergeGeometries([baseGeom, bladesGeom]);
  baseGeom.dispose();
  bladesGeom.dispose();
  return { unifiedGeom };
}

export const louverGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getLouverParams(config);
    const { positions, totalW, totalD } = computeSquareGridPositions(
      'louver',
      p.cols,
      p.rows,
      p.tileSize,
      p.gap
    );

    const cellsByKey = new Map<string, CellData>();
    cells.forEach((c) => cellsByKey.set(c.id, c));

    const template = p.seamlessPanels ? null : buildLouverTileParts(p);
    const meshes: PreviewMeshSpec[] = [];
    const dirByCellId = new Map<string, number>();

    for (let r = 0; r < p.rows; r++) {
      for (let c = 0; c < p.cols; c++) {
        const id = `louver-${c}-${r}`;
        const cell = cellsByKey.get(id);
        const pos = positions.get(id);
        if (!pos) continue;

        const dir = p.seamlessPanels ? 0 : (cell?.angleDirection ?? 0);
        dirByCellId.set(id, dir);
        const rotY = (-dir * Math.PI) / 2;
        const color = cell?.color || config.activeColor || LOUVER_DEFAULT_COLOR;
        const built = template ?? buildLouverTileParts(p, pos.x, pos.z, totalW, totalD);

        if (p.splitMode === 'elevation' && built.baseGeom && built.reliefGeom) {
          meshes.push({
            id: `${id}-base`,
            geometry: template ? built.baseGeom.clone() : built.baseGeom,
            material: { kind: 'color', color: p.baseColor, roughness: 0.55, metalness: 0.04 },
            position: [pos.x, 0, pos.z],
            rotation: [0, rotY, 0],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'fixed',
            userData: { cellId: id, col: c, row: r, height: Number(p.totalHeight.toFixed(1)), tierIndex: dir },
          });
          meshes.push({
            id,
            geometry: template ? built.reliefGeom.clone() : built.reliefGeom,
            material: { kind: 'color', color, roughness: 0.34, metalness: 0.12 },
            position: [pos.x, config.explodedLift, pos.z],
            rotation: [0, rotY, 0],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'vertical',
            baseY: 0,
            userData: { cellId: id, col: c, row: r, height: Number(p.totalHeight.toFixed(1)), tierIndex: dir },
          });
        } else if (built.unifiedGeom) {
          meshes.push({
            id,
            geometry: template ? built.unifiedGeom.clone() : built.unifiedGeom,
            material: { kind: 'color', color, roughness: 0.36, metalness: 0.12 },
            position: [pos.x, 0, pos.z],
            rotation: [0, rotY, 0],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'fixed',
            userData: { cellId: id, col: c, row: r, height: Number(p.totalHeight.toFixed(1)), tierIndex: dir },
          });
        }
      }
    }

    template?.baseGeom?.dispose();
    template?.reliefGeom?.dispose();
    template?.unifiedGeom?.dispose();

    appendBowtieKeysAndDebugToScene(
      meshes,
      'louver',
      p.cols,
      p.rows,
      p.tileSize,
      p.gap,
      p,
      positions,
      dirByCellId,
      Boolean(config.showConnectorDebug)
    );

    return { meshes, boundsWidth: totalW, boundsDepth: totalD };
  },

  buildExportParts(
    config: GridConfig,
    cells: CellData[],
    target: ExportTargetKind
  ): SystemExportBundle {
    const p = getLouverParams(config);
    const { positions, totalW, totalD } = computeSquareGridPositions('louver', p.cols, p.rows, p.tileSize, p.gap);
    const cellsByKey = new Map<string, CellData>();
    cells.forEach((c) => cellsByKey.set(c.id, c));

    const template = p.seamlessPanels ? null : buildLouverTileParts(p);

    const bundle = buildSquareGridExportBundle({
      prefix: 'louver',
      fileSlug: `louver_${p.bladeCount}fins_${p.envelope}`,
      target,
      cols: p.cols,
      rows: p.rows,
      tileSize: p.tileSize,
      gap: p.gap,
      bowtie: p,
      splitMode: p.splitMode,
      baseColor: p.baseColor,
      positions,
      cellsByKey,
      buildTileParts: (c, r, cell) => {
        if (!p.seamlessPanels && template) {
          return {
            unified: template.unifiedGeom?.clone(),
            base: template.baseGeom?.clone(),
            relief: template.reliefGeom?.clone(),
            color: cell?.color || config.activeColor || LOUVER_DEFAULT_COLOR,
          };
        }
        const pos = positions.get(`louver-${c}-${r}`) ?? { x: 0, z: 0 };
        const built = buildLouverTileParts(p, pos.x, pos.z, totalW, totalD);
        return {
          unified: built.unifiedGeom,
          base: built.baseGeom,
          relief: built.reliefGeom,
          color: cell?.color || config.activeColor || LOUVER_DEFAULT_COLOR,
        };
      },
    });

    template?.baseGeom?.dispose();
    template?.reliefGeom?.dispose();
    template?.unifiedGeom?.dispose();
    return bundle;
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getLouverParams(config);
    const totalW = Math.round(p.cols * p.tileSize + (p.cols - 1) * p.gap);
    const totalD = Math.round(p.rows * p.tileSize + (p.rows - 1) * p.gap);
    const isSplit = p.splitMode === 'elevation';

    return {
      items: [
        { label: 'Blades', value: `${p.bladeCount}`, accent: 'cyan' },
        { label: 'Overhang', value: '≤ 45° Safe', accent: 'emerald' },
        { label: 'AMS', value: isSplit ? '2-Tone' : 'Unified', accent: 'amber' },
      ],
      dimensionsSummary: `${p.cols}×${p.rows} · ${totalW}×${totalD}mm`,
      heightsSummary: `${p.bladeCount} Fins · ${p.twistDeg}° Twist`,
      presetsSummary: p.envelope,
      heightsSectionTitle: 'Twisted Louver Fins',
      presetsSectionTitle: 'Kinetic Presets',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: isSplit || p.hasConnector,
      supportsColorPalette: true,
    };
  },
};
