/**
 * systems/fluted/generator.ts
 * Pure CAD Generator Backend for the Fluted Wedge Acoustic Rotatable Tile System.
 *
 * Key geometric guarantees:
 * - Crisp parallel triangular acoustic ridges (4 to 16 flutes) running across each square tile.
 * - Optional lengthwise wedge taper angle (0° to 15°) creating sculptural height contrast across rotated seams.
 * - Modular mode embeds 4 centered recessed dual ducktail slots (|><|), one per side, plus
 *   1 standalone interlocking key; Standard mode produces clean flat outer walls with zero slots.
 * - Zero T-junctions & 100% watertight 2-manifold topology via segmented valley chords + upright rib teeth.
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
 * Generates a single 100% watertight 2-manifold Fluted Wedge Square Tile BufferGeometry.
 */
export function resolveFlutedPocketDims(
  tileSize: number = 150,
  baseThickness: number = 9,
  connectorDepth: number = 8.0,
  connectorNeck: number = 6.0,
  connectorWidth: number = 14.0,
  connectorHeight: number = 6.0
) {
  const S = Math.max(60, Math.min(300, tileSize));
  const hs = S / 2;
  const rawBase = Math.max(3, Math.min(25, baseThickness));
  const hSlot = Math.min(Math.max(3.0, connectorHeight), Math.max(3.0, rawBase - 1.5));
  const dPocket = Math.min(hs * 0.35, Math.max(3.5, connectorDepth));
  const wNeck = Math.min(hs * 0.45, Math.max(2.5, connectorNeck));
  const wBase = Math.min(hs * 0.72, Math.max(wNeck + 1.5, connectorWidth));
  return { S, hs, rawBase, hSlot, dPocket, wNeck, wBase };
}

export function createFlutedTileGeometry(
  tileSize: number = 150,
  ribCount: number = 8,
  ridgeDepth: number = 10,
  baseThickness: number = 9,
  wedgeAngleDeg: number = 0,
  hasConnector: boolean = true,
  connectorDepth: number = 8.0,
  connectorNeck: number = 6.0,
  connectorWidth: number = 14.0,
  connectorHeight: number = 6.0
): THREE.BufferGeometry {
  const { S, hs, rawBase, hSlot, dPocket, wNeck, wBase } = resolveFlutedPocketDims(
    tileSize,
    baseThickness,
    connectorDepth,
    connectorNeck,
    connectorWidth,
    connectorHeight
  );
  const N = Math.max(4, Math.min(16, Math.round(ribCount)));
  const rDepth = Math.max(2, Math.min(25, ridgeDepth));
  const minFloor = hasConnector ? Math.max(rawBase, hSlot + 1.5) : Math.max(3.0, rawBase);

  const wedgeRad = (Math.max(0, Math.min(15, wedgeAngleDeg)) * Math.PI) / 180;
  const dyWedge = S * Math.tan(wedgeRad);

  // Valley floor heights at North (z = -hs) and South (z = +hs)
  const yValNorth = minFloor;
  const yValSouth = minFloor + dyWedge;

  // Corners in CCW order viewed from +Y:
  // Side 0 (West): C0 -> C1
  // Side 1 (South): C1 -> C2
  // Side 2 (East): C2 -> C3
  // Side 3 (North): C3 -> C0
  const corners: Pt2[] = [
    { x: -hs, z: -hs }, // C0: NW
    { x: -hs, z: hs },  // C1: SW
    { x: hs, z: hs },   // C2: SE
    { x: hs, z: -hs },  // C3: NE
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

  // 2. Lower Vertical Walls & Pocket Cavity Walls (Y = 0 to hSlot)
  const nContour = baseContour.length;
  for (let i = 0; i < nContour; i++) {
    const next = (i + 1) % nContour;
    const pA = baseContour[i];
    const pB = baseContour[next];

    const bA: [number, number, number] = [pA.x, 0, pA.z];
    const bB: [number, number, number] = [pB.x, 0, pB.z];
    const tB: [number, number, number] = [pB.x, hSlot, pB.z];
    const tA: [number, number, number] = [pA.x, hSlot, pA.z];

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

  // Compute exact sawtooth x-coordinates along [-hs, +hs] (2*N + 1 points)
  const xs: number[] = [];
  for (let j = 0; j <= 2 * N; j++) {
    xs.push(-hs + (j / (2 * N)) * S);
  }

  // 4A. Longitudinal Side Walls: Side 0 (West, x = -hs) & Side 2 (East, x = +hs)
  const buildLongitudinalWall = (s: SideContourSplit, zStart: number, yStart: number, zEnd: number, yEnd: number, normalDir: [number, number, number]) => {
    const xConst = s.cA.x;
    const topStart: [number, number, number] = [xConst, yStart, zStart];
    const topEnd: [number, number, number] = [xConst, yEnd, zEnd];
    const bCA: [number, number, number] = [s.cA.x, hSlot, s.cA.z];
    const bCB: [number, number, number] = [s.cB.x, hSlot, s.cB.z];

    if (hasConnector) {
      const bK0: [number, number, number] = [s.k0.x, hSlot, s.k0.z];
      const bK1: [number, number, number] = [s.k1.x, hSlot, s.k1.z];
      addTriWithNormal(bCA, bK0, topStart, normalDir);
      addTriWithNormal(bK0, bK1, topStart, normalDir);
      addTriWithNormal(bK1, topEnd, topStart, normalDir);
      addTriWithNormal(bK1, bCB, topEnd, normalDir);
    } else {
      addTriWithNormal(bCA, bCB, topEnd, normalDir);
      addTriWithNormal(bCA, topEnd, topStart, normalDir);
    }
  };

  // West (Side 0: C0(-hs,-hs) -> C1(-hs,+hs))
  buildLongitudinalWall(sideSplits[0], -hs, yValNorth, hs, yValSouth, [-1, 0, 0]);
  // East (Side 2: C2(+hs,+hs) -> C3(+hs,-hs))
  buildLongitudinalWall(sideSplits[2], hs, yValSouth, -hs, yValNorth, [1, 0, 0]);

  // 4B. Transverse Sawtooth Walls: Side 1 (South, z = +hs) & Side 3 (North, z = -hs)
  // Stitches lower band [hSlot -> yVal] via non-overlapping valley chord fan + N upright triangular teeth above!
  const buildSawtoothWall = (
    s: SideContourSplit,
    zConst: number,
    yVal: number,
    reverseXOrder: boolean,
    normalDir: [number, number, number]
  ) => {
    // Ordered valley points along traversal from cA to cB (N + 1 points)
    const valleyX: number[] = [];
    for (let k = 0; k <= N; k++) {
      const idx = reverseXOrder ? (N - k) * 2 : k * 2;
      valleyX.push(xs[idx]);
    }
    const midIdx = Math.floor(N / 2);
    const vMid: [number, number, number] = [valleyX[midIdx], yVal, zConst];

    const bCA: [number, number, number] = [s.cA.x, hSlot, s.cA.z];
    const bCB: [number, number, number] = [s.cB.x, hSlot, s.cB.z];

    if (hasConnector) {
      const bK0: [number, number, number] = [s.k0.x, hSlot, s.k0.z];
      const bK1: [number, number, number] = [s.k1.x, hSlot, s.k1.z];

      // Left valley chord fan anchored at bCA
      for (let k = 0; k < midIdx; k++) {
        const pA: [number, number, number] = [valleyX[k], yVal, zConst];
        const pB: [number, number, number] = [valleyX[k + 1], yVal, zConst];
        addTriWithNormal(bCA, pB, pA, normalDir);
      }
      // Transition & socket mouth bridge strictly matching edges bCA->bK0->bK1->bCB
      addTriWithNormal(bCA, bK0, vMid, normalDir);
      addTriWithNormal(bK0, bK1, vMid, normalDir);
      addTriWithNormal(bK1, bCB, vMid, normalDir);

      // Right valley chord fan anchored at bCB
      for (let k = midIdx; k < N; k++) {
        const pA: [number, number, number] = [valleyX[k], yVal, zConst];
        const pB: [number, number, number] = [valleyX[k + 1], yVal, zConst];
        addTriWithNormal(bCB, pB, pA, normalDir);
      }
    } else {
      for (let k = 0; k < midIdx; k++) {
        const pA: [number, number, number] = [valleyX[k], yVal, zConst];
        const pB: [number, number, number] = [valleyX[k + 1], yVal, zConst];
        addTriWithNormal(bCA, pB, pA, normalDir);
      }
      addTriWithNormal(bCA, bCB, vMid, normalDir);
      for (let k = midIdx; k < N; k++) {
        const pA: [number, number, number] = [valleyX[k], yVal, zConst];
        const pB: [number, number, number] = [valleyX[k + 1], yVal, zConst];
        addTriWithNormal(bCB, pB, pA, normalDir);
      }
    }

    // Upright triangular teeth above valley chords (one tooth per flute k = 0..N-1)
    for (let k = 0; k < N; k++) {
      const leftX = xs[2 * k];
      const peakX = xs[2 * k + 1];
      const rightX = xs[2 * k + 2];
      const pL: [number, number, number] = [leftX, yVal, zConst];
      const pP: [number, number, number] = [peakX, yVal + rDepth, zConst];
      const pR: [number, number, number] = [rightX, yVal, zConst];
      addTriWithNormal(pL, pR, pP, normalDir);
    }
  };

  // South Wall (Side 1: C1(-hs,+hs) -> C2(+hs,+hs), left-to-right +X)
  buildSawtoothWall(sideSplits[1], hs, yValSouth, false, [0, 0, 1]);
  // North Wall (Side 3: C3(+hs,-hs) -> C0(-hs,-hs), right-to-left -X)
  buildSawtoothWall(sideSplits[3], -hs, yValNorth, true, [0, 0, -1]);

  // 5. Fluted Acoustic Rib Strips Across Top Surface (2*N long faceted slopes)
  for (let j = 0; j < 2 * N; j++) {
    const x0 = xs[j];
    const x1 = xs[j + 1];
    const off0 = j % 2 === 1 ? rDepth : 0;
    const off1 = (j + 1) % 2 === 1 ? rDepth : 0;

    const pN0: [number, number, number] = [x0, yValNorth + off0, -hs];
    const pS0: [number, number, number] = [x0, yValSouth + off0, hs];
    const pS1: [number, number, number] = [x1, yValSouth + off1, hs];
    const pN1: [number, number, number] = [x1, yValNorth + off1, -hs];

    addTriWithNormal(pN0, pS0, pS1, [0, 1, 0]);
    addTriWithNormal(pN0, pS1, pN1, [0, 1, 0]);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

export function getFlutedParams(config: GridConfig) {
  const gridSize = Math.max(1, Math.min(4, Math.round(config.flutedGridSize ?? 2)));
  const tileSize = Math.max(80, Math.min(250, config.flutedTileSize ?? 150));
  const ribCount = Math.max(4, Math.min(16, Math.round(config.flutedRibCount ?? 8)));
  const ridgeDepth = Math.max(3, Math.min(25, config.flutedRidgeDepth ?? 10));
  const baseThickness = Math.max(5, Math.min(25, config.flutedBaseThickness ?? 9));
  const wedgeAngle = Math.max(0, Math.min(15, config.flutedWedgeAngle ?? 0));
  const gap = Math.max(0, Math.min(2.0, config.flutedGap ?? 0.3));

  const isModular = config.mode === 'modular';
  // Standard mode has ZERO dovetail pockets or standalone keys
  const hasConnector = isModular && (config.showHexConnector ?? true);
  const pocket = resolveFlutedPocketDims(
    tileSize,
    baseThickness,
    config.hexConnectorDepth ?? 8.0,
    config.hexConnectorNeck ?? 6.0,
    config.hexConnectorWidth ?? 14.0,
    config.hexConnectorHeight ?? 6.0
  );
  const cTol = config.hexConnectorTolerance ?? 0.15;

  const effectiveBase = hasConnector ? Math.max(baseThickness, pocket.hSlot + 1.5) : baseThickness;
  const wedgeDrop = tileSize * Math.tan((wedgeAngle * Math.PI) / 180);
  const maxPeakHeight = effectiveBase + wedgeDrop + ridgeDepth;

  const pitch = tileSize + gap;
  const totalSpan = gridSize * tileSize + (gridSize - 1) * gap;
  const splitMode: LegacyAmsSplitMode =
    config.amsSplitMode === 'elevation' ? 'elevation' : 'unified';
  const baseColor = config.amsBaseColor ?? '#cbd5e1';

  return {
    gridSize,
    tileSize,
    ribCount,
    ridgeDepth,
    baseThickness: effectiveBase,
    wedgeAngle,
    wedgeDrop,
    maxPeakHeight,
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

export const flutedGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getFlutedParams(config);
    const baseTileGeom = createFlutedTileGeometry(
      p.tileSize,
      p.ribCount,
      p.ridgeDepth,
      p.baseThickness,
      p.wedgeAngle,
      p.hasConnector,
      p.cDepth,
      p.cNeck,
      p.cWidth,
      p.cHeight
    );

    const splitY = Math.max(1.8, p.baseThickness - 0.6);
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
        height: Number(p.maxPeakHeight.toFixed(1)),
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
            roughness: 0.56,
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
            roughness: 0.62,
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
            roughness: 0.62,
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

    if (p.hasConnector && p.isModular) {
      const explodedOffset = Math.max(14, (config.explodedLift ?? 0) * 0.7 + 14);
      meshes.push({
        id: 'fluted-key-single',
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
          'fluted',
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
          (c, r) => cells.find((cl) => cl.col === c && cl.row === r)?.id ?? `fluted-${c}-${r}`,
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
    const p = getFlutedParams(config);
    const parts: ExportPartSpec[] = [];

    if (target === 'key-stl') {
      parts.push({
        name: 'Dual_Ducktail_Interlocking_Key',
        geometry: createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap),
        hexColor: '#38bdf8',
      });
      return {
        parts,
        filename: `norholm_fluted_ducktail_key_tol_${p.cTol.toFixed(2)}mm.stl`,
      };
    }

    const splitY = Math.max(1.8, p.baseThickness - 0.6);

    if (target === 'blocks-stl') {
      const singleGeom = createFlutedTileGeometry(
        p.tileSize,
        p.ribCount,
        p.ridgeDepth,
        p.baseThickness,
        p.wedgeAngle,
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
          name: `Fluted_Master_Relief_${p.tileSize}mm_${p.ribCount}ribs`,
          geometry: upper,
          hexColor: cells[0]?.color || config.activeColor || '#e2e8f0',
        });
      } else {
        parts.push({
          name: `Fluted_Master_Tile_${p.tileSize}mm_${p.ribCount}ribs`,
          geometry: singleGeom,
          hexColor: cells[0]?.color || config.activeColor || '#e2e8f0',
        });
      }
      return {
        parts,
        filename: `norholm_fluted_single_tile_${p.tileSize}mm_${p.ribCount}ribs.stl`,
      };
    }

    const baseTileGeom = createFlutedTileGeometry(
      p.tileSize,
      p.ribCount,
      p.ridgeDepth,
      p.baseThickness,
      p.wedgeAngle,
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
            name: `FlutedTile_Base_C${cell.col + 1}R${cell.row + 1}_${dir * 90}deg`,
            geometry: basePart,
            hexColor: p.baseColor,
          });
        }
        if (target === '3mf' || target === 'all-stl') {
          const reliefPart = splitPair.upper.clone();
          reliefPart.rotateY(rotY);
          reliefPart.translate(pos.x, 0, pos.z);
          parts.push({
            name: `FlutedTile_Relief_C${cell.col + 1}R${cell.row + 1}_${dir * 90}deg`,
            geometry: reliefPart,
            hexColor: reliefColor,
          });
        }
      } else {
        const tileGeom = baseTileGeom.clone();
        tileGeom.rotateY(rotY);
        tileGeom.translate(pos.x, 0, pos.z);

        parts.push({
          name: `FlutedTile_C${cell.col + 1}R${cell.row + 1}_${dir * 90}deg`,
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
          ? `norholm_fluted_${p.gridSize}x${p.gridSize}_${p.tileSize}mm.3mf`
          : target === 'base-stl'
          ? `norholm_fluted_tiles_${p.gridSize}x${p.gridSize}_${p.tileSize}mm.stl`
          : `norholm_fluted_assembly_${p.gridSize}x${p.gridSize}_${p.tileSize}mm.stl`,
    };
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getFlutedParams(config);
    const items: TelemetryChip[] = [
      { label: 'Matrix', value: `${p.gridSize}×${p.gridSize} (${p.gridSize * p.gridSize} tiles)` },
      { label: 'Tile Size', value: `${p.tileSize}×${p.tileSize} mm`, accent: 'cyan' },
      { label: 'Ribs / Depth', value: `${p.ribCount} ribs · ${p.ridgeDepth}mm` },
      { label: 'Wedge Slope', value: `${p.wedgeAngle}° (Peak ${p.maxPeakHeight.toFixed(1)}mm)` },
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
      heightsSummary: `${p.ribCount} ribs (${p.wedgeAngle}°)`,
      presetsSummary: '6 Rotation Patterns',
      heightsSectionTitle: 'Rib Profile & Wedge Slope',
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
            ? `1× single ${p.tileSize}mm acoustic rib cap`
            : `1× single ${p.tileSize}mm printable repeat tile`,
        allTitle: 'Complete Assembly (STL)',
        allSubtitle: p.hasConnector
          ? 'Rotated tiles + dual ducktail key combined'
          : 'Combined watertight rotated tile array STL',
      },
    };
  },
};
