/**
 * systems/microhex/generator.ts
 * Pure CAD Generator Backend for Basalt / Micro-Hex Column Array Tiles.
 */

import * as THREE from 'three';
import {
  CellData,
  GridConfig,
  LegacyAmsSplitMode,
  MicroHexTopStyle,
} from '../../types/grid';
import { createBauhausBaseSlabGeometry } from '../bauhaus/generator';
import {
  buildWatertightPolygonColumnGeometry,
  clipPolygonToRectXZ,
} from '../../utils/amsSplit';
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
import { MICROHEX_DEFAULT_BASE_COLOR, MICROHEX_DEFAULT_COLOR } from './defaults';

export function getMicroHexParams(config: GridConfig) {
  const cols = Math.max(1, Math.min(5, Math.round(config.microhexCols ?? 3)));
  const rows = Math.max(1, Math.min(5, Math.round(config.microhexRows ?? 3)));
  const tileSize = Math.max(100, Math.min(220, config.microhexTileSize ?? 150));
  const seamlessPanels = Boolean(config.seamlessPanels);
  const gap = seamlessPanels ? 0 : Math.max(0, Math.min(2.0, config.microhexGap ?? 0.4));
  const rawBase = Math.max(4.0, Math.min(16.0, config.microhexBaseThickness ?? 6.5));
  const radius = Math.max(6.0, Math.min(20.0, config.microhexRadius ?? 11.5));
  const maxHeight = Math.max(4.0, Math.min(24.0, config.microhexMaxHeight ?? 14.0));
  const variance = Math.max(0.0, Math.min(1.0, config.microhexVariance ?? 0.72));
  const topStyle: MicroHexTopStyle =
    config.microhexTopStyle === 'flat' || config.microhexTopStyle === 'cup'
      ? config.microhexTopStyle
      : 'angled';
  const slopeAngle = Math.max(0, Math.min(40, config.microhexSlopeAngle ?? 22));
  const seed = Math.round(config.microhexSeed ?? 707);
  const margin = seamlessPanels ? 0 : Math.max(0, Math.min(12.0, config.microhexMargin ?? 3.0));
  const splitMode: LegacyAmsSplitMode =
    config.microhexSplitMode === 'unified' ? 'unified' : 'elevation';
  const baseColor = config.microhexBaseColor ?? MICROHEX_DEFAULT_BASE_COLOR;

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
    radius,
    maxHeight,
    variance,
    topStyle,
    slopeAngle,
    seed,
    margin,
    splitMode,
    baseColor,
    ...bowtie,
  };
}

function pseudoHash(a: number, b: number, seed: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + seed * 47.3) * 43758.5453123;
  return s - Math.floor(s);
}

function buildDishedHexCupGeometry(
  polyXZ: Array<[number, number]>,
  yBottom: number,
  colY: number,
  cupDip: number
): THREE.BufferGeometry {
  // Build crisp watertight cup column using outer ring -> top rim -> depressed centroid
  const n = polyXZ.length;
  let signedArea = 0;
  for (let i = 0; i < n; i++) {
    const p = polyXZ[i];
    const q = polyXZ[(i + 1) % n];
    signedArea += p[0] * q[1] - q[0] * p[1];
  }
  const ring = signedArea < 0 ? [...polyXZ].reverse() : polyXZ;

  let cx = 0;
  let cz = 0;
  for (const p of ring) {
    cx += p[0];
    cz += p[1];
  }
  cx /= n;
  cz /= n;

  const pos: number[] = [];
  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number], dir: [number, number, number]) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    if (nx * dir[0] + ny * dir[1] + nz * dir[2] < 0) pos.push(...a, ...c, ...b);
    else pos.push(...a, ...b, ...c);
  };

  const yCenter = Math.max(yBottom + 0.6, colY - cupDip);
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    // Bottom fan (-Y)
    pushTri([cx, yBottom, cz], [b[0], yBottom, b[1]], [a[0], yBottom, a[1]], [0, -1, 0]);
    // Outer wall (outward normal for CCW ring in XZ is [+dz, 0, -dx])
    const outN: [number, number, number] = [b[1] - a[1], 0, -(b[0] - a[0])];
    pushTri([a[0], yBottom, a[1]], [b[0], yBottom, b[1]], [b[0], colY, b[1]], outN);
    pushTri([a[0], yBottom, a[1]], [b[0], colY, b[1]], [a[0], colY, a[1]], outN);
    // Top concave facet fan (+Y)
    pushTri([cx, yCenter, cz], [a[0], colY, a[1]], [b[0], colY, b[1]], [0, 1, 0]);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function buildMicroHexColumnsGeometry(
  p: ReturnType<typeof getMicroHexParams>,
  yBottom: number,
  offsetX: number = 0,
  offsetZ: number = 0
): THREE.BufferGeometry {
  const hs = p.tileSize * 0.5;
  const bound = hs - p.margin;
  const rOuter = p.radius;
  const rHex = Math.max(3.5, rOuter - 0.55); // Clean micro-chamfer reveal channel between columns
  const dx = Math.sqrt(3) * rOuter;
  const dz = 1.5 * rOuter;

  const minWorldX = (p.seamlessPanels ? offsetX : 0) - bound - rOuter;
  const maxWorldX = (p.seamlessPanels ? offsetX : 0) + bound + rOuter;
  const minWorldZ = (p.seamlessPanels ? offsetZ : 0) - bound - rOuter;
  const maxWorldZ = (p.seamlessPanels ? offsetZ : 0) + bound + rOuter;

  const irMin = Math.floor(minWorldZ / dz) - 1;
  const irMax = Math.ceil(maxWorldZ / dz) + 1;
  const geoms: THREE.BufferGeometry[] = [];
  const tanSlope = Math.tan((p.slopeAngle * Math.PI) / 180);

  for (let ir = irMin; ir <= irMax; ir++) {
    const gcz = ir * dz;
    const xShift = (ir & 1) !== 0 ? dx * 0.5 : 0;
    const icMin = Math.floor((minWorldX - xShift) / dx) - 1;
    const icMax = Math.ceil((maxWorldX - xShift) / dx) + 1;

    for (let ic = icMin; ic <= icMax; ic++) {
      const gcx = ic * dx + xShift;
      const cx = p.seamlessPanels ? gcx - offsetX : gcx;
      const cz = p.seamlessPanels ? gcz - offsetZ : gcz;
      if (Math.abs(cx) > bound + rOuter || Math.abs(cz) > bound + rOuter) continue;

      const rawPoly: Array<[number, number]> = [];
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI / 6) + (k * Math.PI) / 3;
        rawPoly.push([cx + rHex * Math.cos(ang), cz + rHex * Math.sin(ang)]);
      }

      const clipped = clipPolygonToRectXZ(rawPoly, -bound, bound, -bound, bound);
      if (clipped.length < 3) continue;

      // Check polygon area is substantial enough to be printable
      let area = 0;
      for (let i = 0; i < clipped.length; i++) {
        const a = clipped[i];
        const b = clipped[(i + 1) % clipped.length];
        area += a[0] * b[1] - b[0] * a[1];
      }
      if (Math.abs(area) * 0.5 < 12) continue;

      const hRand = pseudoHash(ic, ir, p.seed);
      const colHeight =
        p.maxHeight * (1 - p.variance * 0.72 + p.variance * 0.72 * hRand);
      const colTopY = p.baseThickness + Math.max(1.8, colHeight);

      if (p.topStyle === 'cup') {
        const dip = Math.min(colHeight * 0.55, rHex * 0.36);
        geoms.push(buildDishedHexCupGeometry(clipped, yBottom, colTopY, dip));
      } else if (p.topStyle === 'angled') {
        const az = Math.floor(pseudoHash(ic + 17, ir - 9, p.seed + 13) * 6) * (Math.PI / 3);
        const dirX = Math.cos(az);
        const dirZ = Math.sin(az);
        geoms.push(
          buildWatertightPolygonColumnGeometry(
            clipped,
            yBottom,
            (x, z) => {
              const offset = ((x - cx) * dirX + (z - cz) * dirZ) * tanSlope;
              return Math.max(yBottom + 0.8, colTopY + offset);
            },
            0.35
          )
        );
      } else {
        geoms.push(
          buildWatertightPolygonColumnGeometry(clipped, yBottom, () => colTopY, 0.35)
        );
      }
    }
  }

  if (geoms.length === 0) {
    return buildWatertightPolygonColumnGeometry(
      [
        [-20, -20],
        [20, -20],
        [20, 20],
        [-20, 20],
      ],
      yBottom,
      () => p.baseThickness + p.maxHeight,
      0.35
    );
  }
  const merged = safeMergeGeometries(geoms);
  geoms.forEach((g) => g.dispose());
  return merged;
}

function buildMicroHexTileParts(
  p: ReturnType<typeof getMicroHexParams>,
  offsetX: number = 0,
  offsetZ: number = 0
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
    const reliefGeom = buildMicroHexColumnsGeometry(p, p.baseThickness, offsetX, offsetZ);
    return { baseGeom, reliefGeom };
  }

  const colsGeom = buildMicroHexColumnsGeometry(p, p.baseThickness - 0.05, offsetX, offsetZ);
  const unifiedGeom = safeMergeGeometries([baseGeom, colsGeom]);
  baseGeom.dispose();
  colsGeom.dispose();
  return { unifiedGeom };
}

export const microhexGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getMicroHexParams(config);
    const { positions, totalW, totalD } = computeSquareGridPositions(
      'microhex',
      p.cols,
      p.rows,
      p.tileSize,
      p.gap
    );

    const cellsByKey = new Map<string, CellData>();
    cells.forEach((c) => cellsByKey.set(c.id, c));

    const template = p.seamlessPanels ? null : buildMicroHexTileParts(p);
    const meshes: PreviewMeshSpec[] = [];
    const dirByCellId = new Map<string, number>();

    for (let r = 0; r < p.rows; r++) {
      for (let c = 0; c < p.cols; c++) {
        const id = `microhex-${c}-${r}`;
        const cell = cellsByKey.get(id);
        const pos = positions.get(id);
        if (!pos) continue;

        const dir = p.seamlessPanels ? 0 : (cell?.angleDirection ?? 0);
        dirByCellId.set(id, dir);
        const rotY = (-dir * Math.PI) / 2;
        const color = cell?.color || config.activeColor || MICROHEX_DEFAULT_COLOR;
        const built = template ?? buildMicroHexTileParts(p, pos.x, pos.z);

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
            material: { kind: 'color', color, roughness: 0.34, metalness: 0.14 },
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
      'microhex',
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
    const p = getMicroHexParams(config);
    const { positions } = computeSquareGridPositions('microhex', p.cols, p.rows, p.tileSize, p.gap);
    const cellsByKey = new Map<string, CellData>();
    cells.forEach((c) => cellsByKey.set(c.id, c));

    const template = p.seamlessPanels ? null : buildMicroHexTileParts(p);

    const bundle = buildSquareGridExportBundle({
      prefix: 'microhex',
      fileSlug: `microhex_${p.topStyle}`,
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
            color: cell?.color || config.activeColor || MICROHEX_DEFAULT_COLOR,
          };
        }
        const pos = positions.get(`microhex-${c}-${r}`) ?? { x: 0, z: 0 };
        const built = buildMicroHexTileParts(p, pos.x, pos.z);
        return {
          unified: built.unifiedGeom,
          base: built.baseGeom,
          relief: built.reliefGeom,
          color: cell?.color || config.activeColor || MICROHEX_DEFAULT_COLOR,
        };
      },
    });

    template?.baseGeom?.dispose();
    template?.reliefGeom?.dispose();
    template?.unifiedGeom?.dispose();
    return bundle;
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getMicroHexParams(config);
    const totalW = Math.round(p.cols * p.tileSize + (p.cols - 1) * p.gap);
    const totalD = Math.round(p.rows * p.tileSize + (p.rows - 1) * p.gap);
    const isSplit = p.splitMode === 'elevation';

    return {
      items: [
        { label: 'Hex R', value: `${p.radius.toFixed(1)}mm`, accent: 'cyan' },
        { label: 'Top', value: p.topStyle, accent: 'emerald' },
        { label: 'AMS', value: isSplit ? '2-Tone' : 'Unified', accent: 'amber' },
      ],
      dimensionsSummary: `${p.cols}×${p.rows} · ${totalW}×${totalD}mm`,
      heightsSummary: `R=${p.radius.toFixed(1)}mm · ${p.maxHeight.toFixed(0)}mm`,
      presetsSummary: p.topStyle,
      heightsSectionTitle: 'Basalt Micro-Hex Relief',
      presetsSectionTitle: 'Basalt Presets',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: isSplit || p.hasConnector,
      supportsColorPalette: true,
    };
  },
};
