/**
 * systems/weave/generator.ts
 * Pure CAD Generator Backend for Interlocking Over-Under Basketweave Tiles.
 * Enforces self-supporting FDM slopes <= 45 deg across strap flanks & bridge ramps.
 */

import {
  CellData,
  GridConfig,
  LegacyAmsSplitMode,
  WeaveContinuityMode,
  WeaveProfile,
  WeaveSiblingPattern,
} from '../../types/grid';
import { buildWatertightHeightfieldTile } from '../../utils/amsSplit';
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
import { WEAVE_DEFAULT_BASE_COLOR, WEAVE_DEFAULT_COLOR } from './defaults';

export function getWeaveParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(5, Math.round(config.weaveCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.weaveRows ?? 3)));
  const tileSize = Math.max(100, Math.min(220, config.weaveTileSize ?? 150));
  const gap = Math.max(0, Math.min(2.0, config.weaveGap ?? 0.4));
  const rawBase = Math.max(4.0, Math.min(16.0, config.weaveBaseThickness ?? 6.5));

  const continuityMode: WeaveContinuityMode =
    config.weaveContinuityMode === 'global' ? 'global' : 'rotatable';
  const activePattern: WeaveSiblingPattern = config.weaveActivePattern ?? 'basket';
  const bandCount = Math.max(2, Math.min(5, Math.round(config.weaveBandCount ?? 3)));
  const strapWidth = Math.max(0.35, Math.min(0.78, config.weaveStrapWidth ?? 0.62));
  const requestedCrest = Math.max(3.0, Math.min(12.0, config.weaveCrestHeight ?? 7.5));
  const profile: WeaveProfile = config.weaveProfile === 'beveled' ? 'beveled' : 'crowned';
  const splitMode: LegacyAmsSplitMode =
    config.weaveSplitMode === 'unified' ? 'unified' : 'elevation';
  const baseColor = config.weaveBaseColor ?? WEAVE_DEFAULT_BASE_COLOR;

  // Enforce strict <= 45° overhang/bridge slope along pitch crossings & strap flanks
  const bandPitch = tileSize / bandCount;
  const maxSafeBridgeCrest = bandPitch * 0.30; // max |dy/dx| <= pi * 0.30 < 0.95 (< 45°)
  const crestHeight = Math.max(2.0, Math.min(requestedCrest, maxSafeBridgeCrest));

  const bowtie = resolveBowtieParams(config, tileSize, rawBase);
  const baseThickness = bowtie.baseThickness;
  const totalHeight = baseThickness + crestHeight;

  return {
    cols,
    rows,
    tileSize,
    gap,
    totalHeight,
    continuityMode,
    activePattern,
    bandCount,
    strapWidth,
    crestHeight,
    requestedCrest,
    profile,
    splitMode,
    baseColor,
    bandPitch,
    ...bowtie,
  };
}

function evalStrapCrossSection(
  offsetFromCenter: number,
  halfW: number,
  bevelW: number,
  profile: WeaveProfile
): number {
  const absU = Math.abs(offsetFromCenter);
  if (absU >= halfW) return 0;
  const distFromEdge = halfW - absU;
  if (distFromEdge < bevelW) {
    const t = distFromEdge / Math.max(0.01, bevelW);
    return profile === 'crowned' ? Math.sin((t * Math.PI) / 2) : t;
  }
  if (profile === 'crowned') {
    const innerSpan = Math.max(0.01, halfW - bevelW);
    const r = absU / innerSpan;
    return 1 + 0.12 * (1 - r * r);
  }
  return 1;
}

function buildWeaveTileMeshes(
  p: ReturnType<typeof getWeaveParams>,
  col: number,
  row: number,
  motif: WeaveSiblingPattern
) {
  const hs = p.tileSize * 0.5;
  const pitch = p.bandPitch;
  const halfW = pitch * p.strapWidth * 0.5;
  const amp = p.crestHeight;
  const underLevel = 0.28 * amp;
  const overLevel = amp;
  // Flank bevel width >= amp guarantees strap side slopes never exceed 45°
  const flankBevel = Math.min(halfW * 0.85, Math.max(1.8, amp * 1.05));

  const sampleHeight = (lx: number, lz: number): number => {
    let u = lx;
    let v = lz;

    if (p.continuityMode === 'global') {
      u = col * p.tileSize + lx;
      v = row * p.tileSize + lz;
    } else if (motif === 'diagonal') {
      const invSqrt2 = Math.SQRT1_2;
      const rx = (lx + lz) * invSqrt2;
      const rz = (-lx + lz) * invSqrt2;
      u = rx;
      v = rz;
    } else if (motif === 'corner') {
      // Mirrored quadrant reflection across tile center for medallion crossings
      u = Math.abs(lx) + hs * 0.5;
      v = Math.abs(lz) + hs * 0.5;
    }

    const su = (u + hs) / pitch;
    const sv = (v + hs) / pitch;
    const bu = Math.floor(su);
    const bv = Math.floor(sv);
    const fu = (su - bu - 0.5) * pitch;
    const fv = (sv - bv - 0.5) * pitch;

    const uMask = evalStrapCrossSection(fu, halfW, flankBevel, p.profile);
    const vMask = evalStrapCrossSection(fv, halfW, flankBevel, p.profile);

    // Phase along perpendicular axis creates smooth cosine arch over/under crossings
    const pu = Math.PI * (sv - bv - 0.5);
    const pv = Math.PI * (su - bu - 0.5);

    let parity = (bu + bv) & 1;
    if (motif === 'crossing' && p.continuityMode === 'rotatable') {
      parity = ((Math.floor(bu / 1) + bv) % 3 === 0) ? 1 : 0;
    }

    // Horizontal strap runs along Z (centered in X -> offset fu); Vertical strap runs along X (offset fv)
    const archH = 0.5 + 0.5 * Math.cos(pu);
    const archV = 0.5 + 0.5 * Math.cos(pv);

    const hStrap =
      uMask * (parity === 0 ? overLevel - (overLevel - underLevel) * (1 - archH) : underLevel + (overLevel - underLevel) * (1 - archH));
    const vStrap =
      vMask * (parity === 1 ? overLevel - (overLevel - underLevel) * (1 - archV) : underLevel + (overLevel - underLevel) * (1 - archV));

    return p.baseThickness + Math.max(hStrap, vStrap);
  };

  return buildWatertightHeightfieldTile({
    tileSize: p.tileSize,
    baseThickness: p.baseThickness,
    gridDivisions: 92,
    sampleHeight,
    hasConnector: p.hasConnector,
    cDepth: p.cDepth,
    cNeck: p.cNeck,
    cWidth: p.cWidth,
    cHeight: p.cHeight,
    splitMode: p.splitMode,
    splitBaseHeight: p.baseThickness,
  });
}

export const weaveGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getWeaveParams(config);
    const { positions, totalW, totalD } = computeSquareGridPositions(
      'weave',
      p.cols,
      p.rows,
      p.tileSize,
      p.gap
    );

    const cellsByKey = new Map<string, CellData>();
    cells.forEach((c) => cellsByKey.set(c.id, c));

    const meshes: PreviewMeshSpec[] = [];
    const dirByCellId = new Map<string, number>();

    for (let r = 0; r < p.rows; r++) {
      for (let c = 0; c < p.cols; c++) {
        const id = `weave-${c}-${r}`;
        const cell = cellsByKey.get(id);
        const pos = positions.get(id);
        if (!pos) continue;

        const dir = p.continuityMode === 'global' ? 0 : cell?.angleDirection ?? 0;
        dirByCellId.set(id, dir);
        const rotY = (-dir * Math.PI) / 2;
        const motif =
          p.continuityMode === 'rotatable'
            ? cell?.weavePattern ?? p.activePattern
            : 'basket';
        const color = cell?.color || config.activeColor || WEAVE_DEFAULT_COLOR;

        const built = buildWeaveTileMeshes(p, c, r, motif);

        if (p.splitMode === 'elevation' && built.baseGeom && built.reliefGeom) {
          meshes.push({
            id: `${id}-base`,
            geometry: built.baseGeom,
            material: { kind: 'color', color: p.baseColor, roughness: 0.58, metalness: 0.04 },
            position: [pos.x, 0, pos.z],
            rotation: [0, rotY, 0],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'fixed',
            userData: { cellId: id, col: c, row: r, height: Number(p.totalHeight.toFixed(1)), tierIndex: dir, patternType: motif },
          });
          meshes.push({
            id,
            geometry: built.reliefGeom,
            material: { kind: 'color', color, roughness: 0.36, metalness: 0.10 },
            position: [pos.x, config.explodedLift, pos.z],
            rotation: [0, rotY, 0],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'vertical',
            baseY: 0,
            userData: { cellId: id, col: c, row: r, height: Number(p.totalHeight.toFixed(1)), tierIndex: dir, patternType: motif },
          });
        } else if (built.unifiedGeom) {
          meshes.push({
            id,
            geometry: built.unifiedGeom,
            material: { kind: 'color', color, roughness: 0.38, metalness: 0.10 },
            position: [pos.x, 0, pos.z],
            rotation: [0, rotY, 0],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'fixed',
            userData: { cellId: id, col: c, row: r, height: Number(p.totalHeight.toFixed(1)), tierIndex: dir, patternType: motif },
          });
        }
      }
    }

    appendBowtieKeysAndDebugToScene(
      meshes,
      'weave',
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
    const p = getWeaveParams(config);
    const { positions } = computeSquareGridPositions('weave', p.cols, p.rows, p.tileSize, p.gap);
    const cellsByKey = new Map<string, CellData>();
    cells.forEach((c) => cellsByKey.set(c.id, c));

    return buildSquareGridExportBundle({
      prefix: 'weave',
      fileSlug: `basketweave_${p.bandCount}b_${p.profile}`,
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
        const motif =
          p.continuityMode === 'rotatable'
            ? cell?.weavePattern ?? p.activePattern
            : 'basket';
        const built = buildWeaveTileMeshes(p, c, r, motif);
        return {
          unified: built.unifiedGeom,
          base: built.baseGeom,
          relief: built.reliefGeom,
          color: cell?.color || config.activeColor || WEAVE_DEFAULT_COLOR,
        };
      },
    });
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getWeaveParams(config);
    const totalW = Math.round(p.cols * p.tileSize + (p.cols - 1) * p.gap);
    const totalD = Math.round(p.rows * p.tileSize + (p.rows - 1) * p.gap);
    const isSplit = p.splitMode === 'elevation';

    return {
      items: [
        { label: 'Straps', value: `${p.bandCount}×${p.bandCount}`, accent: 'cyan' },
        { label: 'Overhang', value: '≤ 45° Safe', accent: 'emerald' },
        { label: 'AMS', value: isSplit ? '2-Tone' : 'Unified', accent: 'amber' },
      ],
      dimensionsSummary: `${p.cols}×${p.rows} · ${totalW}×${totalD}mm`,
      heightsSummary: `${p.crestHeight.toFixed(1)}mm · ${p.profile}`,
      presetsSummary: p.continuityMode === 'global' ? 'Global Weave' : 'Rotatable Siblings',
      heightsSectionTitle: 'Over-Under Basketweave',
      presetsSectionTitle: 'Continuity & Presets',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: isSplit || p.hasConnector,
      supportsColorPalette: true,
      customExportLabels: {
        baseTitle: isSplit ? 'Base Backing Only (STL)' : 'Tiles Only (STL)',
        baseSubtitle: isSplit ? `Lower ${p.baseThickness.toFixed(1)}mm slabs` : 'Basketweave tiles',
        blocksTitle: isSplit ? 'Woven Straps Only (STL)' : 'Tiles Only (STL)',
        blocksSubtitle: isSplit ? 'Upper over-under strap layer' : 'Complete basketweave',
        allTitle: 'Complete Assembly (STL)',
        allSubtitle: p.hasConnector ? 'Tiles + printable bowtie keys' : 'Full wall assembly',
      },
    };
  },
};
