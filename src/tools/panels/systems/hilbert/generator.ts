/**
 * systems/hilbert/generator.ts
 * Pure CAD Generator Backend for the Hilbert Curve Relief Wall Tile System.
 *
 * Generates order 2–4 Hilbert space-filling curves sculpted as either Raised Ridges
 * or Carved Grooves with Rounded, Beveled, or Flat cross-sections across Global Continuous
 * or +90° Rotatable sibling tile topologies, with full Base + Relief AMS split support.
 */

import * as THREE from 'three';
import {
  CellData,
  GridConfig,
  HilbertContinuityMode,
  HilbertProfile,
  HilbertSculptMode,
  HilbertSiblingPattern,
  LegacyAmsSplitMode,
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
import { HILBERT_DEFAULT_BASE_COLOR, HILBERT_DEFAULT_COLOR } from './defaults';

interface Seg2 {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  lenSq: number;
}

export function getHilbertParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(5, Math.round(config.hilbertCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.hilbertRows ?? 3)));
  const tileSize = Math.max(100, Math.min(220, config.hilbertTileSize ?? 150));
  const gap = Math.max(0, Math.min(2.0, config.hilbertGap ?? 0.4));
  const rawBase = Math.max(4.0, Math.min(16.0, config.hilbertBaseThickness ?? 7.5));

  const continuityMode: HilbertContinuityMode =
    config.hilbertContinuityMode === 'rotatable' ? 'rotatable' : 'global';
  const activePattern: HilbertSiblingPattern = config.hilbertActivePattern ?? 'hilbert';
  const order = Math.max(2, Math.min(4, Math.round(config.hilbertOrder ?? 3)));
  const sculptMode: HilbertSculptMode =
    config.hilbertSculptMode === 'carved' ? 'carved' : 'raised';
  const profile: HilbertProfile =
    config.hilbertProfile === 'rounded' || config.hilbertProfile === 'flat'
      ? config.hilbertProfile
      : 'beveled';
  const pathWidthFactor = Math.max(0.24, Math.min(0.76, config.hilbertPathWidth ?? 0.48));
  const reliefDepth = Math.max(1.5, Math.min(10.0, config.hilbertReliefDepth ?? 4.5));
  const margin = Math.max(0, Math.min(16.0, config.hilbertMargin ?? 4.0));
  const splitMode: LegacyAmsSplitMode =
    config.hilbertSplitMode === 'elevation' ? 'elevation' : 'unified';
  const baseColor = config.hilbertBaseColor ?? HILBERT_DEFAULT_BASE_COLOR;

  const bowtie = resolveBowtieParams(config, tileSize, rawBase);
  const baseThickness = bowtie.baseThickness;
  const totalHeight = baseThickness + reliefDepth;

  return {
    cols,
    rows,
    tileSize,
    gap,
    totalHeight,
    continuityMode,
    activePattern,
    order,
    sculptMode,
    profile,
    pathWidthFactor,
    reliefDepth,
    margin,
    splitMode,
    baseColor,
    ...bowtie,
  };
}

// Standard Hilbert curve d -> (x, y) in [0..n-1]^2 where n = 2^order
function hilbertD2XY(n: number, d: number): [number, number] {
  let x = 0;
  let y = 0;
  let t = d;
  for (let s = 1; s < n; s *= 2) {
    const rx = 1 & (t >> 1);
    const ry = 1 & (t ^ rx);
    if (ry === 0) {
      if (rx === 1) {
        x = s - 1 - x;
        y = s - 1 - y;
      }
      const tmp = x;
      x = y;
      y = tmp;
    }
    x += s * rx;
    y += s * ry;
    t >>= 2;
  }
  return [x, y];
}

function buildHilbertPolylinePoints(
  order: number,
  tileSize: number,
  margin: number,
  motif: HilbertSiblingPattern,
  continuityMode: HilbertContinuityMode,
  col: number,
  row: number,
  cols: number,
  rows: number
): Array<[number, number]> {
  const n = 1 << order;
  const hs = tileSize * 0.5;
  const effectiveMargin = continuityMode === 'global' ? 0 : margin;
  const span = Math.max(20, tileSize - 2 * effectiveMargin);
  const step = span / n;
  const origin = -span * 0.5 + step * 0.5;

  const pts: Array<[number, number]> = [];

  if (continuityMode === 'global') {
    // Serpentine macro-routing across cols x rows so adjacent tiles bridge across borders
    const rawPts: Array<[number, number]> = [];
    for (let d = 0; d < n * n; d++) {
      const [ix, iz] = hilbertD2XY(n, d);
      rawPts.push([origin + ix * step, origin + (n - 1 - iz) * step]);
    }
    // Transform standard SW->SE tile curve based on row parity for continuous serpentine flow
    const flipX = row % 2 === 1;
    const mapped = rawPts.map(([px, pz]): [number, number] => [flipX ? -px : px, pz]);
    const hasLeft = (!flipX && col > 0) || (flipX && col < cols - 1);
    const hasRight = (!flipX && col < cols - 1) || (flipX && col > 0);

    // Bridge seamlessly to left/right neighbor or turn downward to next serpentine row
    const first = mapped[0];
    const last = mapped[mapped.length - 1];
    if (hasLeft) {
      pts.push([flipX ? hs + 0.5 : -hs - 0.5, first[1]]);
    } else if (row > 0) {
      pts.push([first[0], -hs - 0.5]);
    }
    pts.push(...mapped);
    if (hasRight) {
      pts.push([flipX ? -hs - 0.5 : hs + 0.5, last[1]]);
    } else if (row < rows - 1) {
      pts.push([last[0], hs + 0.5]);
    }
    return pts;
  }

  // Rotatable sibling motifs inside [-span/2 .. +span/2]^2
  if (motif === 'hilbert') {
    for (let d = 0; d < n * n; d++) {
      const [ix, iz] = hilbertD2XY(n, d);
      pts.push([origin + ix * step, origin + (n - 1 - iz) * step]);
    }
    if (effectiveMargin <= 1.0) {
      // Seamless edge bridges across SW->SE
      pts.unshift([-hs - 0.5, pts[0][1]]);
      pts.push([hs + 0.5, pts[pts.length - 1][1]]);
    }
  } else if (motif === 'corner-loop') {
    // Rotated 90° corner loop: entries on West (-hs) and South (+hs) at symmetric offset
    const halfN = Math.max(2, n);
    for (let d = 0; d < halfN * halfN; d++) {
      const [ix, iz] = hilbertD2XY(halfN, d);
      pts.push([origin + iz * step, origin + ix * step]);
    }
    if (effectiveMargin <= 1.0) {
      pts.unshift([pts[0][0], -hs - 0.5]);
      pts.push([pts[pts.length - 1][0], hs + 0.5]);
    }
  } else if (motif === 'double-u') {
    // Two concentric/symmetric sub-order U-chains
    const subO = Math.max(1, order - 1);
    const sn = 1 << subO;
    const subSpan = span * 0.44;
    const subStep = subSpan / sn;
    for (let q = 0; q < 2; q++) {
      const offZ = q === 0 ? -span * 0.25 : span * 0.25;
      const startIdx = pts.length;
      for (let d = 0; d < sn * sn; d++) {
        const [ix, iz] = hilbertD2XY(sn, d);
        const px = -subSpan * 0.5 + subStep * 0.5 + ix * subStep;
        const pz = offZ + (q === 0 ? -1 : 1) * (-subSpan * 0.5 + subStep * 0.5 + iz * subStep);
        pts.push([px, pz]);
      }
      if (q === 0) {
        // Insert NaN sentinel break via segment builder skip if separate loops
        pts.splice(startIdx, 0, [Number.NaN, Number.NaN]);
      }
    }
  } else {
    // 'straight-u': mirrored opposing U labyrinth linking center axes
    const subO = Math.max(1, order - 1);
    const sn = 1 << subO;
    for (let d = 0; d < n * n; d++) {
      const [ix, iz] = hilbertD2XY(n, d);
      // Mirror lower half symmetrically for architectural meander balance
      const mz = iz < sn ? iz : n - 1 - (iz - sn);
      pts.push([origin + ix * step, origin + mz * step]);
    }
  }

  return pts.filter((p, idx, arr) => {
    if (idx === 0 && Number.isNaN(p[0])) return false;
    if (Number.isNaN(p[0]) && idx > 0 && Number.isNaN(arr[idx - 1][0])) return false;
    return true;
  });
}

function distToSegmentSq(
  px: number,
  pz: number,
  s: Seg2
): number {
  const dx = s.x1 - s.x0;
  const dz = s.z1 - s.z0;
  if (s.lenSq < 1e-10) {
    const ex = px - s.x0;
    const ez = pz - s.z0;
    return ex * ex + ez * ez;
  }
  const t = Math.max(0, Math.min(1, ((px - s.x0) * dx + (pz - s.z0) * dz) / s.lenSq));
  const cx = s.x0 + t * dx;
  const cz = s.z0 + t * dz;
  const ex = px - cx;
  const ez = pz - cz;
  return ex * ex + ez * ez;
}

function buildHilbertTileMeshes(
  p: ReturnType<typeof getHilbertParams>,
  col: number,
  row: number,
  motif: HilbertSiblingPattern
): {
  unifiedGeom?: THREE.BufferGeometry;
  baseGeom?: THREE.BufferGeometry;
  reliefGeom?: THREE.BufferGeometry;
} {
  const pts = buildHilbertPolylinePoints(
    p.order,
    p.tileSize,
    p.margin,
    motif,
    p.continuityMode,
    col,
    row,
    p.cols,
    p.rows
  );

  const segments: Seg2[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (Number.isNaN(a[0]) || Number.isNaN(b[0])) continue;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    segments.push({ x0: a[0], z0: a[1], x1: b[0], z1: b[1], lenSq: dx * dx + dz * dz });
  }

  const nCells = 1 << p.order;
  const effMargin = p.continuityMode === 'global' ? 0 : p.margin;
  const stepPitch = (p.tileSize - 2 * effMargin) / nCells;
  const halfW = Math.max(1.2, stepPitch * p.pathWidthFactor * 0.5);

  // Spatial bucket grid so Order 4 (255 segments) evaluates cleanly in ~3ms
  const binRes = 16;
  const hs = p.tileSize * 0.5;
  const binSize = p.tileSize / binRes;
  const bins: Seg2[][] = Array.from({ length: binRes * binRes }, () => []);

  for (const s of segments) {
    const minX = Math.min(s.x0, s.x1) - halfW - 0.5;
    const maxX = Math.max(s.x0, s.x1) + halfW + 0.5;
    const minZ = Math.min(s.z0, s.z1) - halfW - 0.5;
    const maxZ = Math.max(s.z0, s.z1) + halfW + 0.5;
    const bx0 = Math.max(0, Math.floor((minX + hs) / binSize));
    const bx1 = Math.min(binRes - 1, Math.floor((maxX + hs) / binSize));
    const bz0 = Math.max(0, Math.floor((minZ + hs) / binSize));
    const bz1 = Math.min(binRes - 1, Math.floor((maxZ + hs) / binSize));
    for (let bz = bz0; bz <= bz1; bz++) {
      for (let bx = bx0; bx <= bx1; bx++) {
        bins[bz * binRes + bx].push(s);
      }
    }
  }

  const evalProfile = (x: number, z: number): number => {
    const bx = Math.max(0, Math.min(binRes - 1, Math.floor((x + hs) / binSize)));
    const bz = Math.max(0, Math.min(binRes - 1, Math.floor((z + hs) / binSize)));
    const list = bins[bz * binRes + bx];
    let minDistSq = halfW * halfW;
    for (let i = 0; i < list.length; i++) {
      const d2 = distToSegmentSq(x, z, list[i]);
      if (d2 < minDistSq) minDistSq = d2;
    }
    const dist = Math.sqrt(minDistSq);
    const t = Math.max(0, Math.min(1, 1 - dist / halfW));
    if (t <= 0) return 0;
    if (p.profile === 'rounded') return Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)));
    if (p.profile === 'beveled') return Math.min(1, t * 2.1);
    return Math.min(1, t * 4.8);
  };

  // Resolution tailored cleanly to recursion order so ridges/grooves are crisp
  const gridDivs = p.order === 4 ? 112 : p.order === 3 ? 84 : 60;

  // In Carved mode, slab top is at (baseThickness + reliefDepth), grooves carve down toward baseThickness
  const sampleHeight =
    p.sculptMode === 'raised'
      ? (x: number, z: number) => p.baseThickness + p.reliefDepth * evalProfile(x, z)
      : (x: number, z: number) => p.baseThickness + p.reliefDepth * (1 - evalProfile(x, z));

  return buildWatertightHeightfieldTile({
    tileSize: p.tileSize,
    baseThickness: p.baseThickness,
    gridDivisions: gridDivs,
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

export const hilbertGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getHilbertParams(config);
    const { positions, totalW, totalD } = computeSquareGridPositions(
      'hilbert',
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
        const id = `hilbert-${c}-${r}`;
        const cell = cellsByKey.get(id);
        const pos = positions.get(id);
        if (!pos) continue;

        const dir = p.continuityMode === 'global' ? 0 : cell?.angleDirection ?? 0;
        dirByCellId.set(id, dir);
        const rotY = (-dir * Math.PI) / 2;
        const motif =
          p.continuityMode === 'rotatable'
            ? cell?.hilbertPattern ?? p.activePattern
            : 'hilbert';
        const color = cell?.color || config.activeColor || HILBERT_DEFAULT_COLOR;

        const built = buildHilbertTileMeshes(p, c, r, motif);

        if (p.splitMode === 'elevation' && built.baseGeom && built.reliefGeom) {
          meshes.push({
            id: `${id}-base`,
            geometry: built.baseGeom,
            material: { kind: 'color', color: p.baseColor, roughness: 0.55, metalness: 0.04 },
            position: [pos.x, 0, pos.z],
            rotation: [0, rotY, 0],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'fixed',
            userData: {
              cellId: id,
              col: c,
              row: r,
              height: Number(p.totalHeight.toFixed(1)),
              tierIndex: dir,
              patternType: motif,
            },
          });
          meshes.push({
            id,
            geometry: built.reliefGeom,
            material: { kind: 'color', color, roughness: 0.35, metalness: 0.12 },
            position: [pos.x, config.explodedLift, pos.z],
            rotation: [0, rotY, 0],
            castShadow: true,
            receiveShadow: true,
            explodedBehavior: 'vertical',
            baseY: 0,
            userData: {
              cellId: id,
              col: c,
              row: r,
              height: Number(p.totalHeight.toFixed(1)),
              tierIndex: dir,
              patternType: motif,
            },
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
            userData: {
              cellId: id,
              col: c,
              row: r,
              height: Number(p.totalHeight.toFixed(1)),
              tierIndex: dir,
              patternType: motif,
            },
          });
        }
      }
    }

    appendBowtieKeysAndDebugToScene(
      meshes,
      'hilbert',
      p.cols,
      p.rows,
      p.tileSize,
      p.gap,
      p,
      positions,
      dirByCellId,
      Boolean(config.showConnectorDebug)
    );

    return {
      meshes,
      boundsWidth: totalW,
      boundsDepth: totalD,
    };
  },

  buildExportParts(
    config: GridConfig,
    cells: CellData[],
    target: ExportTargetKind
  ): SystemExportBundle {
    const p = getHilbertParams(config);
    const { positions } = computeSquareGridPositions('hilbert', p.cols, p.rows, p.tileSize, p.gap);
    const cellsByKey = new Map<string, CellData>();
    cells.forEach((c) => cellsByKey.set(c.id, c));

    return buildSquareGridExportBundle({
      prefix: 'hilbert',
      fileSlug: `hilbert_o${p.order}_${p.sculptMode}`,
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
            ? cell?.hilbertPattern ?? p.activePattern
            : 'hilbert';
        const built = buildHilbertTileMeshes(p, c, r, motif);
        return {
          unified: built.unifiedGeom,
          base: built.baseGeom,
          relief: built.reliefGeom,
          color: cell?.color || config.activeColor || HILBERT_DEFAULT_COLOR,
        };
      },
    });
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getHilbertParams(config);
    const totalW = Math.round(p.cols * p.tileSize + (p.cols - 1) * p.gap);
    const totalD = Math.round(p.rows * p.tileSize + (p.rows - 1) * p.gap);
    const isSplit = p.splitMode === 'elevation';

    return {
      items: [
        { label: 'Order', value: `O${p.order} (${1 << p.order}×${1 << p.order})`, accent: 'cyan' },
        { label: 'Mode', value: p.sculptMode === 'raised' ? 'Raised' : 'Carved', accent: 'emerald' },
        { label: 'AMS', value: isSplit ? '2-Tone' : 'Unified', accent: 'amber' },
      ],
      dimensionsSummary: `${p.cols}×${p.rows} · ${totalW}×${totalD}mm`,
      heightsSummary: `${p.sculptMode === 'raised' ? '+' : '-'}${p.reliefDepth.toFixed(1)}mm · O${p.order}`,
      presetsSummary: p.continuityMode === 'global' ? 'Global Circuit' : 'Rotatable Siblings',
      heightsSectionTitle: 'Hilbert Curve Relief',
      presetsSectionTitle: 'Continuity & Presets',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: isSplit || p.hasConnector,
      supportsColorPalette: true,
      customExportLabels: {
        baseTitle: isSplit ? 'Base Slabs Only (STL)' : 'Tiles Only (STL)',
        baseSubtitle: isSplit ? `Lower ${p.baseThickness.toFixed(1)}mm slabs` : 'Hilbert curve tiles',
        blocksTitle: isSplit ? 'Hilbert Reliefs Only (STL)' : 'Tiles Only (STL)',
        blocksSubtitle: isSplit ? 'Upper space-filling relief layer' : 'Complete Hilbert relief',
        allTitle: 'Complete Assembly (STL)',
        allSubtitle: p.hasConnector ? 'Tiles + printable bowtie keys' : 'Full wall assembly',
      },
    };
  },
};
