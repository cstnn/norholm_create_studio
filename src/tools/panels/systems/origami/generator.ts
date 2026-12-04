/**
 * systems/origami/generator.ts
 * Pure CAD Generator Backend for the Rotatable Single-Pattern Origami Tessellation System.
 *
 * Key geometric guarantees:
 * - Strictly symmetric perimeter edge profile [H_corner -> H_mid -> H_corner] on all 4 sides
 *   so any sibling tile rotated 0° / 90° / 180° / 270° aligns seamlessly across every edge seam.
 * - Asymmetric faceted origami interior (12 watertight triangular facets) producing dramatic
 *   kinetic shadow patterns matching sculptural 3D folded architectural tiles.
 * - Modular mode embeds 4 centered recessed dual ducktail slots (|><|), one per side, plus
 *   1 standalone interlocking key; Standard mode produces clean smooth edges with zero slots.
 * - 100% watertight 2-manifold indexed-free explicit triangle mesh with verified outward normals.
 */

import * as THREE from 'three';
import { CellData, GridConfig, LegacyAmsSplitMode } from '../../types/grid';
import {
  appendSquareGridBowtieDebugMeshes,
  createDualDucktailKeyGeometry,
} from '../../utils/cadPrimitives';
import { splitWatertightGeometryAtY } from '../../utils/amsSplit';
import {
  ExportPartSpec,
  ExportTargetKind,
  PreviewMeshSpec,
  SystemExportBundle,
  SystemPreviewScene,
  SystemTelemetry,
  TelemetryChip,
  TileSystemGeneratorBackend,
} from '../types';

interface Pt2 {
  x: number;
  z: number;
}

interface Pt3 extends Pt2 {
  y: number;
}

interface SideContourSplit {
  cA: Pt2;
  k0: Pt2;
  k1: Pt2;
  mid: Pt2;
  cB: Pt2;
  k2: Pt2;
  k3: Pt2;
}

/**
 * Builds a single 100% watertight 2-manifold Origami Square Tile BufferGeometry.
 */
export function resolveOrigamiPocketDims(
  tileSize: number = 150,
  totalHeight: number = 28,
  connectorDepth: number = 8.0,
  connectorNeck: number = 6.0,
  connectorWidth: number = 14.0,
  connectorHeight: number = 6.0
) {
  const S = Math.max(60, Math.min(300, tileSize));
  const hs = S / 2;
  const hSlot = Math.min(Math.max(3.0, connectorHeight), totalHeight * 0.40);
  const dPocket = Math.min(hs * 0.35, Math.max(3.5, connectorDepth));
  const wNeck = Math.min(hs * 0.45, Math.max(2.5, connectorNeck));
  const wBase = Math.min(hs * 0.72, Math.max(wNeck + 1.5, connectorWidth));
  return { S, hs, hSlot, dPocket, wNeck, wBase };
}

export function createOrigamiTileGeometry(
  tileSize: number = 150,
  totalHeight: number = 28,
  valleyDepth: number = 14,
  hasConnector: boolean = true,
  connectorDepth: number = 8.0,
  connectorNeck: number = 6.0,
  connectorWidth: number = 14.0,
  connectorHeight: number = 6.0
): THREE.BufferGeometry {
  const { hs, hSlot, dPocket, wNeck, wBase } = resolveOrigamiPocketDims(
    tileSize,
    totalHeight,
    connectorDepth,
    connectorNeck,
    connectorWidth,
    connectorHeight
  );

  // Minimum solid floor beneath deepest valley cleft (protects printability & slot ceilings even at 10mm height)
  const minFloor = hasConnector ? hSlot + 1.5 : 3.0;
  const H_total = Math.max(minFloor + 2.0, totalHeight);
  const effectiveValleyDepth = Math.min(valleyDepth, H_total - minFloor);

  // Symmetric 4-edge boundary heights: [H_corner -> H_mid -> H_corner] identical on N/E/S/W
  const H_mid = Math.max(minFloor + 1.5, H_total - effectiveValleyDepth * 0.14);
  const H_corner = Math.max(minFloor + 0.5, H_total - effectiveValleyDepth * 0.58);

  // Asymmetric interior origami fold heights
  const H_ridge = H_total;
  const H_valley = Math.max(minFloor, H_total - effectiveValleyDepth);
  const H_elbow = Math.max(minFloor, H_total - effectiveValleyDepth * 0.72);

  // 4 outer corners in CCW order viewed from +Y (TL -> BL -> BR -> TR)
  const corners: Pt2[] = [
    { x: -hs, z: -hs }, // C0: Top-Left (NW)
    { x: -hs, z: hs },  // C1: Bottom-Left (SW)
    { x: hs, z: hs },   // C2: Bottom-Right (SE)
    { x: hs, z: -hs },  // C3: Top-Right (NE)
  ];

  const baseContour: Pt2[] = [];
  const sideSplits: SideContourSplit[] = [];

  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    const cA = corners[i];
    const cB = corners[next];
    const mid: Pt2 = { x: (cA.x + cB.x) / 2, z: (cA.z + cB.z) / 2 };
    baseContour.push(cA);

    if (hasConnector) {
      const mLen = Math.hypot(mid.x, mid.z);
      const inX = -mid.x / mLen;
      const inZ = -mid.z / mLen;
      const edgeLen = Math.hypot(cB.x - cA.x, cB.z - cA.z);
      const tx = (cB.x - cA.x) / edgeLen;
      const tz = (cB.z - cA.z) / edgeLen;

      const k0: Pt2 = { x: mid.x - (wNeck / 2) * tx, z: mid.z - (wNeck / 2) * tz };
      const k1: Pt2 = { x: mid.x + (wNeck / 2) * tx, z: mid.z + (wNeck / 2) * tz };
      const k2: Pt2 = {
        x: mid.x + dPocket * inX + (wBase / 2) * tx,
        z: mid.z + dPocket * inZ + (wBase / 2) * tz,
      };
      const k3: Pt2 = {
        x: mid.x + dPocket * inX - (wBase / 2) * tx,
        z: mid.z + dPocket * inZ - (wBase / 2) * tz,
      };

      baseContour.push(k0, k3, k2, k1);
      sideSplits.push({ cA, k0, k1, mid, cB, k2, k3 });
    } else {
      sideSplits.push({ cA, k0: cA, k1: cB, mid, cB, k2: cB, k3: cA });
    }
  }

  const positions: number[] = [];

  const addTriWithNormal = (
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    dir: [number, number, number]
  ) => {
    const ax = p2[0] - p1[0];
    const ay = p2[1] - p1[1];
    const az = p2[2] - p1[2];
    const bx = p3[0] - p1[0];
    const by = p3[1] - p1[1];
    const bz = p3[2] - p1[2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    const dot = nx * dir[0] + ny * dir[1] + nz * dir[2];
    if (dot < 0) {
      positions.push(...p1, ...p3, ...p2);
    } else {
      positions.push(...p1, ...p2, ...p3);
    }
  };

  // 1. Flat Bottom Cap at Y = 0 (-Y normal)
  const botShape = new THREE.Shape();
  botShape.moveTo(baseContour[0].x, baseContour[0].z);
  for (let i = 1; i < baseContour.length; i++) {
    botShape.lineTo(baseContour[i].x, baseContour[i].z);
  }
  botShape.closePath();

  const botGeo = new THREE.ShapeGeometry(botShape);
  const botPos = botGeo.attributes.position;
  const botIdx = botGeo.index;
  if (botIdx) {
    for (let i = 0; i < botIdx.count; i += 3) {
      const a = botIdx.getX(i);
      const b = botIdx.getX(i + 1);
      const c = botIdx.getX(i + 2);
      addTriWithNormal(
        [botPos.getX(a), 0, botPos.getY(a)],
        [botPos.getX(c), 0, botPos.getY(c)],
        [botPos.getX(b), 0, botPos.getY(b)],
        [0, -1, 0]
      );
    }
  }
  botGeo.dispose();

  // 2. Lower Vertical Perimeter & Pocket Cavity Walls (Y = 0 to Y = hSlot)
  const nContour = baseContour.length;
  for (let i = 0; i < nContour; i++) {
    const next = (i + 1) % nContour;
    const pA = baseContour[i];
    const pB = baseContour[next];

    const bA: [number, number, number] = [pA.x, 0, pA.z];
    const bB: [number, number, number] = [pB.x, 0, pB.z];
    const tB: [number, number, number] = [pB.x, hSlot, pB.z];
    const tA: [number, number, number] = [pA.x, hSlot, pA.z];

    // Outward normal for CCW contour viewed from +Y is (-dz, 0, +dx)
    const dx = pB.x - pA.x;
    const dz = pB.z - pA.z;
    const outX = -dz;
    const outZ = dx;

    addTriWithNormal(bA, bB, tB, [outX, 0, outZ]);
    addTriWithNormal(bA, tB, tA, [outX, 0, outZ]);
  }

  // 3. Socket Ceilings at Y = hSlot (-Y normal)
  if (hasConnector) {
    for (const s of sideSplits) {
      const k0: [number, number, number] = [s.k0.x, hSlot, s.k0.z];
      const k1: [number, number, number] = [s.k1.x, hSlot, s.k1.z];
      const k2: [number, number, number] = [s.k2.x, hSlot, s.k2.z];
      const k3: [number, number, number] = [s.k3.x, hSlot, s.k3.z];

      addTriWithNormal(k0, k2, k1, [0, -1, 0]);
      addTriWithNormal(k0, k3, k2, [0, -1, 0]);
    }
  }

  // 4. Upper Vertical Rim Walls (from Y = hSlot up to [H_corner -> H_mid -> H_corner])
  // Carefully shares exact endpoints with socket mouths (k0, k1) and corners/midpoints (zero T-junctions!)
  for (const s of sideSplits) {
    const outX = s.mid.x;
    const outZ = s.mid.z;
    const wallDir: [number, number, number] = [outX, 0, outZ];

    const bCA: [number, number, number] = [s.cA.x, hSlot, s.cA.z];
    const bCB: [number, number, number] = [s.cB.x, hSlot, s.cB.z];
    const topCA: [number, number, number] = [s.cA.x, H_corner, s.cA.z];
    const topMid: [number, number, number] = [s.mid.x, H_mid, s.mid.z];
    const topCB: [number, number, number] = [s.cB.x, H_corner, s.cB.z];

    if (hasConnector) {
      const bK0: [number, number, number] = [s.k0.x, hSlot, s.k0.z];
      const bK1: [number, number, number] = [s.k1.x, hSlot, s.k1.z];

      // Left span: bCA -> bK0 -> topMid -> topCA
      addTriWithNormal(bCA, bK0, topMid, wallDir);
      addTriWithNormal(bCA, topMid, topCA, wallDir);
      // Center span over slot mouth: bK0 -> bK1 -> topMid
      addTriWithNormal(bK0, bK1, topMid, wallDir);
      // Right span: bK1 -> bCB -> topCB -> topMid
      addTriWithNormal(bK1, bCB, topCB, wallDir);
      addTriWithNormal(bK1, topCB, topMid, wallDir);
    } else {
      addTriWithNormal(bCA, bCB, topMid, wallDir);
      addTriWithNormal(bCA, topMid, topCA, wallDir);
      addTriWithNormal(bCB, topCB, topMid, wallDir);
    }
  }

  // 5. Origami Sculpted Top Surface (8 Boundary + 3 Interior Asymmetric Vertices -> 12 Crisp Facets)
  const C0: Pt3 = { x: -hs, y: H_corner, z: -hs }; // NW
  const M0: Pt3 = { x: -hs, y: H_mid, z: 0 };      // W
  const C1: Pt3 = { x: -hs, y: H_corner, z: hs };  // SW
  const M1: Pt3 = { x: 0, y: H_mid, z: hs };       // S
  const C2: Pt3 = { x: hs, y: H_corner, z: hs };   // SE
  const M2: Pt3 = { x: hs, y: H_mid, z: 0 };       // E
  const C3: Pt3 = { x: hs, y: H_corner, z: -hs };  // NE
  const M3: Pt3 = { x: 0, y: H_mid, z: -hs };      // N

  // Interior crease vertices: asymmetric spur ridge (A), deep valley canyon apex (B), diagonal elbow (C)
  const A: Pt3 = { x: -0.18 * hs, y: H_ridge, z: -0.38 * hs };
  const B: Pt3 = { x: -0.24 * hs, y: H_valley, z: 0.08 * hs };
  const C: Pt3 = { x: 0.28 * hs, y: H_elbow, z: -0.12 * hs };

  const pt = (p: Pt3): [number, number, number] => [p.x, p.y, p.z];

  const topFacets: [Pt3, Pt3, Pt3][] = [
    [A, B, C],     // Central cleft facet
    [C0, M0, A],   // Upper-west shoulder
    [M0, B, A],    // Inner-west ridge fold
    [M0, C1, B],   // Lower-west slope
    [C1, M1, B],   // South-west canyon wall
    [M1, C2, B],   // South-east bright facet
    [C2, C, B],    // Lower-right cleft wall
    [C2, M2, C],   // East-south slope
    [M2, C3, C],   // East-north slope
    [C3, M3, C],   // North-east roof slope
    [M3, A, C],    // Upper-center ridge fold
    [M3, C0, A],   // North-west corner slope
  ];

  for (const [p1, p2, p3] of topFacets) {
    addTriWithNormal(pt(p1), pt(p2), pt(p3), [0, 1, 0]);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

export function getOrigamiParams(config: GridConfig) {
  const gridSize = Math.max(1, Math.min(4, Math.round(config.origamiGridSize ?? 3)));
  const tileSize = Math.max(80, Math.min(250, config.origamiTileSize ?? 150));
  const totalHeight = Math.max(10, Math.min(60, config.origamiHeight ?? 28));
  const valleyDepth = Math.max(2, Math.min(50, config.origamiValleyDepth ?? 14));
  const gap = Math.max(0, Math.min(2.0, config.origamiGap ?? 0.4));

  const isModular = config.mode === 'modular';
  // Standard mode has ZERO dovetail pockets or standalone keys
  const hasConnector = isModular && (config.showHexConnector ?? true);
  const pocket = resolveOrigamiPocketDims(
    tileSize,
    totalHeight,
    config.hexConnectorDepth ?? 8.0,
    config.hexConnectorNeck ?? 6.0,
    config.hexConnectorWidth ?? 14.0,
    config.hexConnectorHeight ?? 6.0
  );
  const cTol = config.hexConnectorTolerance ?? 0.15;

  const pitch = tileSize + gap;
  const totalSpan = gridSize * tileSize + (gridSize - 1) * gap;
  const splitMode: LegacyAmsSplitMode =
    config.amsSplitMode === 'elevation' ? 'elevation' : 'unified';
  const baseColor = config.amsBaseColor ?? '#cbd5e1';

  return {
    gridSize,
    tileSize,
    totalHeight,
    valleyDepth,
    gap,
    pitch,
    totalSpan,
    isModular,
    hasConnector,
    cDepth: pocket.dPocket,
    cNeck: pocket.wNeck,
    cWidth: pocket.wBase,
    cHeight: pocket.hSlot,
    cTol,
    splitMode,
    baseColor,
  };
}

function getTileWorldPosition(
  col: number,
  row: number,
  gridSize: number,
  pitch: number
): { x: number; z: number } {
  const halfSpan = ((gridSize - 1) * pitch) / 2;
  return {
    x: col * pitch - halfSpan,
    z: row * pitch - halfSpan,
  };
}

export const origamiGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getOrigamiParams(config);
    const baseTileGeom = createOrigamiTileGeometry(
      p.tileSize,
      p.totalHeight,
      p.valleyDepth,
      p.hasConnector,
      p.cDepth,
      p.cNeck,
      p.cWidth,
      p.cHeight
    );

    const splitY = Math.max(1.8, p.hasConnector ? p.cHeight + 0.75 : 2.2);
    const splitPair =
      p.splitMode === 'elevation' ? splitWatertightGeometryAtY(baseTileGeom, splitY) : null;

    const meshes: PreviewMeshSpec[] = [];
    const posMap = new Map<string, { x: number; z: number }>();
    const dirMap = new Map<string, number>();

    cells.forEach((cell) => {
      if (cell.col >= p.gridSize || cell.row >= p.gridSize) return;
      const pos = getTileWorldPosition(cell.col, cell.row, p.gridSize, p.pitch);
      const dir = ((cell.angleDirection ?? 0) % 4 + 4) % 4;
      const rotY = (-dir * Math.PI) / 2;
      posMap.set(cell.id, pos);
      dirMap.set(cell.id, dir);
      const reliefColor = cell.color || config.activeColor || '#e2e8f0';
      const commonUserData = {
        cellId: cell.id,
        col: cell.col,
        row: cell.row,
        height: p.totalHeight,
        tierIndex: dir,
        angleDirection: dir,
      };

      if (splitPair) {
        meshes.push({
          id: `${cell.id}-base`,
          geometry: splitPair.lower.clone(),
          material: {
            kind: 'color',
            color: p.baseColor,
            metalness: 0.08,
            roughness: 0.52,
          },
          position: [pos.x, 0, pos.z],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'fixed',
          userData: commonUserData,
        });
        meshes.push({
          id: cell.id,
          geometry: splitPair.upper.clone(),
          material: {
            kind: 'color',
            color: reliefColor,
            metalness: 0.08,
            roughness: 0.48,
          },
          position: [pos.x, config.explodedLift ?? 0, pos.z],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'vertical',
          baseY: 0,
          userData: commonUserData,
        });
      } else {
        meshes.push({
          id: cell.id,
          geometry: baseTileGeom.clone(),
          material: {
            kind: 'color',
            color: reliefColor,
            metalness: 0.08,
            roughness: 0.48,
          },
          position: [pos.x, 0, pos.z],
          rotation: [0, rotY, 0],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'fixed',
          userData: commonUserData,
        });
      }
    });

    baseTileGeom.dispose();
    if (splitPair) {
      splitPair.lower.dispose();
      splitPair.upper.dispose();
    }

    // Standalone Dual Ducktail Key in Modular mode placed cleanly alongside right edge of array
    if (p.hasConnector && p.isModular) {
      const explodedOffset = Math.max(14, (config.explodedLift ?? 0) * 0.7 + 14);
      meshes.push({
        id: 'origami-key-single',
        geometry: createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap),
        material: config.showConnectorDebug
          ? { kind: 'debug-male' }
          : {
              kind: 'color',
              color: '#38bdf8',
              metalness: 0.3,
              roughness: 0.35,
            },
        position: [p.totalSpan / 2 + explodedOffset, 0, 0],
        rotation: [0, 0, 0],
        castShadow: !config.showConnectorDebug,
        receiveShadow: false,
        explodedBehavior: 'fixed',
        baseY: 0,
      });

      if (config.showConnectorDebug) {
        appendSquareGridBowtieDebugMeshes(
          meshes,
          'origami',
          p.tileSize,
          p.cDepth,
          p.cNeck,
          p.cWidth,
          p.cHeight,
          p.cTol,
          p.gap,
          p.gridSize,
          p.gridSize,
          posMap,
          (c, r) => cells.find((cl) => cl.col === c && cl.row === r)?.id ?? `origami-${c}-${r}`,
          dirMap
        );
      }
    }

    return {
      meshes,
      boundsWidth: p.totalSpan,
      boundsDepth: p.totalSpan,
    };
  },

  buildExportParts(
    config: GridConfig,
    cells: CellData[],
    target: ExportTargetKind
  ): SystemExportBundle {
    const p = getOrigamiParams(config);
    const parts: ExportPartSpec[] = [];

    const splitY = Math.max(1.8, p.hasConnector ? p.cHeight + 0.75 : 2.2);

    if (target === 'key-stl' || target === 'blocks-stl') {
      if (target === 'key-stl') {
        parts.push({
          name: 'Dual_Ducktail_Interlocking_Key',
          geometry: createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap),
          hexColor: '#38bdf8',
        });
        return {
          parts,
          filename: `norholm_origami_ducktail_key_tol_${p.cTol.toFixed(2)}mm.stl`,
        };
      }
      // blocks-stl: Export single canonical master tile (or upper relief cap in 2-tone mode)
      const singleGeom = createOrigamiTileGeometry(
        p.tileSize,
        p.totalHeight,
        p.valleyDepth,
        p.hasConnector,
        p.cDepth,
        p.cNeck,
        p.cWidth,
        p.cHeight
      );
      if (p.splitMode === 'elevation') {
        const { lower, upper } = splitWatertightGeometryAtY(singleGeom, splitY);
        singleGeom.dispose();
        lower.dispose();
        parts.push({
          name: `Origami_Master_Relief_${p.tileSize}mm`,
          geometry: upper,
          hexColor: cells[0]?.color || config.activeColor || '#e2e8f0',
        });
      } else {
        parts.push({
          name: `Origami_Master_Tile_${p.tileSize}mm`,
          geometry: singleGeom,
          hexColor: cells[0]?.color || config.activeColor || '#e2e8f0',
        });
      }
      return {
        parts,
        filename: `norholm_origami_single_tile_${p.tileSize}mm_h${p.totalHeight}mm.stl`,
      };
    }

    const baseTileGeom = createOrigamiTileGeometry(
      p.tileSize,
      p.totalHeight,
      p.valleyDepth,
      p.hasConnector,
      p.cDepth,
      p.cNeck,
      p.cWidth,
      p.cHeight
    );
    const splitPair =
      p.splitMode === 'elevation' ? splitWatertightGeometryAtY(baseTileGeom, splitY) : null;

    const visibleCells = cells.filter((c) => c.col < p.gridSize && c.row < p.gridSize);

    visibleCells.forEach((cell) => {
      const pos = getTileWorldPosition(cell.col, cell.row, p.gridSize, p.pitch);
      const dir = ((cell.angleDirection ?? 0) % 4 + 4) % 4;
      const rotY = (-dir * Math.PI) / 2;
      const reliefColor = cell.color || config.activeColor || '#e2e8f0';

      if (splitPair) {
        if (target === 'base-stl' || target === '3mf' || target === 'all-stl') {
          const basePart = splitPair.lower.clone();
          basePart.rotateY(rotY);
          basePart.translate(pos.x, 0, pos.z);
          parts.push({
            name: `OrigamiTile_Base_C${cell.col + 1}R${cell.row + 1}_${dir * 90}deg`,
            geometry: basePart,
            hexColor: p.baseColor,
          });
        }
        if (target === '3mf' || target === 'all-stl') {
          const reliefPart = splitPair.upper.clone();
          reliefPart.rotateY(rotY);
          reliefPart.translate(pos.x, 0, pos.z);
          parts.push({
            name: `OrigamiTile_Relief_C${cell.col + 1}R${cell.row + 1}_${dir * 90}deg`,
            geometry: reliefPart,
            hexColor: reliefColor,
          });
        }
      } else {
        const tileGeom = baseTileGeom.clone();
        tileGeom.rotateY(rotY);
        tileGeom.translate(pos.x, 0, pos.z);

        parts.push({
          name: `OrigamiTile_C${cell.col + 1}R${cell.row + 1}_${dir * 90}deg`,
          geometry: tileGeom,
          hexColor: reliefColor,
        });
      }
    });

    baseTileGeom.dispose();
    if (splitPair) {
      splitPair.lower.dispose();
      splitPair.upper.dispose();
    }

    // Include standalone Dual Ducktail Interlocking Key in Modular full exports (3mf / all-stl)
    if (p.hasConnector && (target === '3mf' || target === 'all-stl')) {
      parts.push({
        name: 'Dual_Ducktail_Interlocking_Key',
        geometry: createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap),
        position: [p.totalSpan / 2 + 25, 0, 0],
        hexColor: '#38bdf8',
      });
    }

    return {
      parts,
      filename:
        target === '3mf'
          ? `norholm_origami_${p.gridSize}x${p.gridSize}_${p.tileSize}mm.3mf`
          : target === 'base-stl'
          ? `norholm_origami_tiles_${p.gridSize}x${p.gridSize}_${p.tileSize}mm.stl`
          : `norholm_origami_assembly_${p.gridSize}x${p.gridSize}_${p.tileSize}mm.stl`,
    };
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getOrigamiParams(config);
    const items: TelemetryChip[] = [
      { label: 'Matrix', value: `${p.gridSize}×${p.gridSize} (${p.gridSize * p.gridSize} tiles)` },
      { label: 'Tile Size', value: `${p.tileSize}×${p.tileSize} mm`, accent: 'cyan' },
      { label: 'Relief', value: `${p.totalHeight}mm / -${p.valleyDepth}mm` },
      {
        label: 'Edge Joints',
        value: p.hasConnector ? '4× Slots (|><|)' : 'Smooth (Standard)',
        accent: p.hasConnector ? 'emerald' : 'default',
      },
    ];

    if (p.hasConnector) {
      items.push({
        label: 'Key Tol',
        value: `±${p.cTol.toFixed(2)}mm`,
        accent: 'emerald',
      });
    }

    items.push({
      label: 'AMS',
      value: p.splitMode === 'elevation' ? '2-Tone Split' : 'Unified',
      accent: p.splitMode === 'elevation' ? 'amber' : 'default',
    });

    return {
      items,
      dimensionsSummary: `${p.gridSize}×${p.gridSize} · ${p.tileSize}mm`,
      heightsSummary: `${p.totalHeight}mm (-${p.valleyDepth}mm)`,
      presetsSummary: '6 Rotation Patterns',
      heightsSectionTitle: 'Relief Height & Valley Depth',
      presetsSectionTitle: 'Rotation Presets',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: p.hasConnector || p.splitMode === 'elevation',
      supportsColorPalette: true,
      customExportLabels: {
        baseTitle: p.splitMode === 'elevation' ? 'Base Slabs Only (STL)' : 'All Rotated Tiles (STL)',
        baseSubtitle:
          p.splitMode === 'elevation'
            ? `${p.gridSize * p.gridSize} bottom base slabs (${p.baseColor})`
            : `${p.gridSize * p.gridSize} positioned tiles as printed panel`,
        blocksTitle: p.splitMode === 'elevation' ? 'Master Relief Cap (STL)' : 'Master Tile Only (STL)',
        blocksSubtitle:
          p.splitMode === 'elevation'
            ? `1× single ${p.tileSize}mm folded relief cap`
            : `1× single ${p.tileSize}mm printable repeat tile`,
        allTitle: 'Complete Assembly (STL)',
        allSubtitle: p.hasConnector
          ? 'Rotated tiles + dual ducktail key combined'
          : 'Combined watertight rotated tile array STL',
      },
    };
  },
};
