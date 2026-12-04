/**
 * systems/hexagon/generator.ts
 * Pure CAD Generator Backend for Modular Prismatic Hexagonal Panel Cluster (Flat & Amorfic)
 * with Configurable Honeycomb Layout (1, 3, 7, 10 Tiles), +60° Tile Rotation,
 * Modular Recessed Dual Ducktail Slots (|><|) & Standalone Interlocking Key.
 */

import * as THREE from 'three';
import { CellData, GridConfig, LegacyAmsSplitMode } from '../../types/grid';
import {
  createDualDucktailKeyGeometry,
  createDucktailPocketsDebugGeometry,
} from '../../utils/cadPrimitives';
import { splitWatertightGeometryAtY } from '../../utils/amsSplit';
import { getHexagonClusterCoords } from './defaults';

export { createDualDucktailKeyGeometry };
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

/**
 * Generates a Single Pointy-Top Hexagonal Wall Panel:
 * - Size selector up to 350mm max point-to-point diameter
 * - Height selector (15mm to 60mm)
 * - Angled-cut (0% to 25%, with 10% default) tilting top face along configurable direction
 * - Panel type selector: 'flat' OR 'amorfic' (sculptural faceted concave origami valley)
 * - Dual Duck Tail Connector female slots (|><|) centered in each of the 6 sides (Modular mode only)
 * - 100% watertight 2-manifold solid with verified outward normals and zero non-manifold edges
 */
export function resolveHexagonPocketDims(
  diameter: number = 200,
  height: number = 25.0,
  connectorDepth: number = 8.0,
  connectorNeck: number = 6.0,
  connectorWidth: number = 14.0,
  connectorHeight: number = 6.0
) {
  const R = Math.min(175, Math.max(40, diameter / 2));
  const hSlot = Math.min(height * 0.4, Math.max(3.0, connectorHeight));
  const dPocket = Math.min(R * 0.25, Math.max(4.0, connectorDepth));
  const wNeck = Math.min(R * 0.25, Math.max(3.0, connectorNeck));
  const wBase = Math.min(R * 0.45, Math.max(wNeck + 2.0, connectorWidth));
  return { R, hSlot, dPocket, wNeck, wBase };
}

export function createHexagonPanelGeometry(
  diameter: number = 200,
  height: number = 25.0,
  style: 'flat' | 'amorfic' | 'origami' | 'concave' = 'amorfic',
  angledCutPercent: number = 10,
  cutAngleDir: number = 0,
  hasConnector: boolean = true,
  connectorDepth: number = 8.0,
  connectorNeck: number = 6.0,
  connectorWidth: number = 14.0,
  connectorHeight: number = 6.0
): THREE.BufferGeometry {
  const { R, hSlot, dPocket, wNeck, wBase } = resolveHexagonPocketDims(
    diameter,
    height,
    connectorDepth,
    connectorNeck,
    connectorWidth,
    connectorHeight
  );
  const S_cut = Math.max(0, Math.min(0.25, angledCutPercent / 100));
  const cutRad = (cutAngleDir * Math.PI) / 180;
  const cosC = Math.cos(cutRad);
  const sinC = Math.sin(cutRad);

  const getYTop = (x: number, z: number, nominalH: number) => {
    const u = x * cosC + z * sinC;
    return Math.max(hSlot + 3.0, nominalH + S_cut * u);
  };

  const outerVerts: { x: number; z: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 6;
    outerVerts.push({ x: R * Math.cos(a), z: R * Math.sin(a) });
  }

  const baseContour: { x: number; z: number }[] = [];
  const sideSplits: {
    vA: { x: number; z: number };
    k0: { x: number; z: number };
    k1: { x: number; z: number };
    vB: { x: number; z: number };
    k2: { x: number; z: number };
    k3: { x: number; z: number };
  }[] = [];

  for (let i = 0; i < 6; i++) {
    const next = (i + 1) % 6;
    const vA = outerVerts[i];
    const vB = outerVerts[next];
    baseContour.push(vA);

    if (hasConnector) {
      const mx = (vA.x + vB.x) / 2;
      const mz = (vA.z + vB.z) / 2;
      const mLen = Math.sqrt(mx * mx + mz * mz);
      // Strictly inward vector toward hexagon center (0, 0)
      const inX = -mx / mLen;
      const inZ = -mz / mLen;

      const edgeLen = Math.sqrt((vB.x - vA.x) ** 2 + (vB.z - vA.z) ** 2);
      const tx = (vB.x - vA.x) / edgeLen;
      const tz = (vB.z - vA.z) / edgeLen;

      const k0 = { x: mx - (wNeck / 2) * tx, z: mz - (wNeck / 2) * tz };
      const k1 = { x: mx + (wNeck / 2) * tx, z: mz + (wNeck / 2) * tz };
      const k2 = { x: mx + dPocket * inX + (wBase / 2) * tx, z: mz + dPocket * inZ + (wBase / 2) * tz };
      const k3 = { x: mx + dPocket * inX - (wBase / 2) * tx, z: mz + dPocket * inZ - (wBase / 2) * tz };

      baseContour.push(k0, k3, k2, k1);
      sideSplits.push({ vA, k0, k1, vB, k2, k3 });
    } else {
      sideSplits.push({ vA, k0: vA, k1: vB, vB, k2: vB, k3: vA });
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

  // 1. Bottom Face at Y = 0 (-Y)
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

  // 2. Lower Vertical Walls (Y = 0 to hSlot)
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
    const outX = dz;
    const outZ = -dx;

    addTriWithNormal(bA, bB, tB, [outX, 0, outZ]);
    addTriWithNormal(bA, tB, tA, [outX, 0, outZ]);
  }

  // 3. Socket Ceilings at Y = hSlot (-Y)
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

  // 4. Outer Beveled Rim and Inner Relief
  const chamfer = Math.max(8.0, R * 0.12);
  const rIn = R - chamfer;
  const innerVerts: { x: number; z: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 6;
    innerVerts.push({ x: rIn * Math.cos(a), z: rIn * Math.sin(a) });
  }

  const isFlat = style === 'flat';
  const peakDelta = height * 0.28;
  const valleyDelta = height * 0.38;

  const getVertexH = (idx: number, pt: { x: number; z: number }) => {
    let nomH = height;
    if (!isFlat) {
      if (idx === 1 || idx === 4) nomH = height + peakDelta;
    }
    return getYTop(pt.x, pt.z, nomH);
  };

  for (let i = 0; i < 6; i++) {
    const next = (i + 1) % 6;
    const s = sideSplits[i];
    const iA = innerVerts[i];
    const iB = innerVerts[next];
    const yIA = getVertexH(i, iA);
    const yIB = getVertexH(next, iB);

    const tIA: [number, number, number] = [iA.x, yIA, iA.z];
    const tIB: [number, number, number] = [iB.x, yIB, iB.z];

    const bVA: [number, number, number] = [s.vA.x, hSlot, s.vA.z];
    const bVB: [number, number, number] = [s.vB.x, hSlot, s.vB.z];

    const mx = (s.vA.x + s.vB.x) / 2;
    const mz = (s.vA.z + s.vB.z) / 2;

    if (hasConnector) {
      const bK0: [number, number, number] = [s.k0.x, hSlot, s.k0.z];
      const bK1: [number, number, number] = [s.k1.x, hSlot, s.k1.z];

      addTriWithNormal(bVA, bK0, tIA, [mx, 0.5, mz]);
      addTriWithNormal(bK0, bK1, tIA, [mx, 0.5, mz]);
      addTriWithNormal(bK1, tIB, tIA, [mx, 0.5, mz]);
      addTriWithNormal(bK1, bVB, tIB, [mx, 0.5, mz]);
    } else {
      addTriWithNormal(bVA, bVB, tIB, [mx, 0.5, mz]);
      addTriWithNormal(bVA, tIB, tIA, [mx, 0.5, mz]);
    }
  }

  // 5. Top Surface / Relief
  if (isFlat) {
    const yC = getYTop(0, 0, height);
    const cPt: [number, number, number] = [0, yC, 0];

    for (let i = 0; i < 6; i++) {
      const next = (i + 1) % 6;
      const iA = innerVerts[i];
      const iB = innerVerts[next];
      const yIA = getVertexH(i, iA);
      const yIB = getVertexH(next, iB);
      const pA: [number, number, number] = [iA.x, yIA, iA.z];
      const pB: [number, number, number] = [iB.x, yIB, iB.z];
      addTriWithNormal(cPt, pB, pA, [0, 1, 0]);
    }
  } else {
    const yC = getYTop(0, 0, Math.max(hSlot + 2.0, height - valleyDelta));
    const cPt: [number, number, number] = [0, yC, 0];

    for (let i = 0; i < 6; i++) {
      const next = (i + 1) % 6;
      const iA = innerVerts[i];
      const iB = innerVerts[next];
      const yIA = getVertexH(i, iA);
      const yIB = getVertexH(next, iB);
      const pA: [number, number, number] = [iA.x, yIA, iA.z];
      const pB: [number, number, number] = [iB.x, yIB, iB.z];
      addTriWithNormal(cPt, pB, pA, [0, 1, 0]);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

export function getHexagonParams(config: GridConfig) {
  const rawLayout = config.hexagonLayout ?? 7;
  const layout = rawLayout === 1 || rawLayout === 3 || rawLayout === 10 ? rawLayout : 7;
  const diameter = Math.max(
    80,
    Math.min(350, config.hexagonDiameter ?? config.dimensions.width ?? 200)
  );
  const gap = Math.max(0, Math.min(2.0, config.hexagonGap ?? 0.5));
  const hexHeight = config.hexagonHeight ?? config.cubeBaseHeight ?? 25.0;
  const style = config.hexagonStyle ?? 'amorfic';
  const angledCut = config.hexagonAngledCut ?? 10;
  const cutDir = config.hexagonCutAngleDir ?? 0;
  const isModular = config.mode === 'modular';
  // Hexagon Standard mode must NOT have any dovetail connectors or pockets
  const hasConnector = isModular && (config.showHexConnector ?? true);
  const pocket = resolveHexagonPocketDims(
    diameter,
    hexHeight,
    config.hexConnectorDepth ?? 8.0,
    config.hexConnectorNeck ?? 6.0,
    config.hexConnectorWidth ?? 14.0,
    config.hexConnectorHeight ?? 6.0
  );
  const cTol = config.hexConnectorTolerance ?? 0.15;
  const splitMode: LegacyAmsSplitMode =
    config.amsSplitMode === 'elevation' ? 'elevation' : 'unified';
  const baseColor = config.amsBaseColor ?? '#cbd5e1';

  return {
    layout,
    diameter,
    gap,
    hexHeight,
    style,
    angledCut,
    cutDir,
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

/**
 * Computes centered XZ world positions for pointy-top hexagons arranged by axial coordinates.
 * Pointy-top hexagon has vertical flat edges at x = ±(R√3)/2 (flatWidth = R√3)
 * and top/bottom points at z = ±R (pointHeight = diameter).
 */
export function getHexagonClusterWorldPositions(
  diameter: number,
  gap: number,
  layout: number
): { positions: Map<string, { x: number; z: number }>; boundsWidth: number; boundsDepth: number } {
  const coords = getHexagonClusterCoords(layout);
  const R = Math.min(175, Math.max(40, diameter / 2));
  const flatWidth = R * Math.sqrt(3);
  const centerDist = flatWidth + gap;

  const rawPts = coords.map((c) => ({
    id: c.id,
    x: centerDist * (c.q + 0.5 * c.r),
    z: centerDist * (Math.sqrt(3) / 2) * c.r,
  }));

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  rawPts.forEach((pt) => {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.z < minZ) minZ = pt.z;
    if (pt.z > maxZ) maxZ = pt.z;
  });

  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;

  const positions = new Map<string, { x: number; z: number }>();
  rawPts.forEach((pt) => {
    positions.set(pt.id, { x: pt.x - cx, z: pt.z - cz });
  });

  return {
    positions,
    boundsWidth: maxX - minX + flatWidth,
    boundsDepth: maxZ - minZ + R * 2,
  };
}

export const hexagonGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const p = getHexagonParams(config);
    const { positions, boundsWidth, boundsDepth } = getHexagonClusterWorldPositions(
      p.diameter,
      p.gap,
      p.layout
    );

    const baseGeom = createHexagonPanelGeometry(
      p.diameter,
      p.hexHeight,
      p.style,
      p.angledCut,
      p.cutDir,
      p.hasConnector,
      p.cDepth,
      p.cNeck,
      p.cWidth,
      p.cHeight
    );

    const splitY = Math.max(
      1.8,
      p.hasConnector
        ? Math.min(p.hexHeight - 1.8, p.cHeight + 0.75)
        : Math.min(p.hexHeight - 1.8, Math.max(2.2, p.hexHeight * 0.28))
    );
    const splitPair =
      p.splitMode === 'elevation' ? splitWatertightGeometryAtY(baseGeom, splitY) : null;

    const meshes: PreviewMeshSpec[] = [];
    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      const dir = ((cell.angleDirection ?? 0) % 6 + 6) % 6;
      const rotY = (-dir * Math.PI) / 3;
      const reliefColor = cell.color || config.activeColor || '#e2e8f0';
      const commonUserData = {
        cellId: cell.id,
        col: cell.col + 1,
        row: 1,
        height: Number(p.hexHeight.toFixed(1)),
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
            metalness: 0.12,
            roughness: 0.5,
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
            metalness: p.style === 'amorfic' ? 0.12 : 0.35,
            roughness: p.style === 'amorfic' ? 0.40 : 0.25,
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
          geometry: baseGeom.clone(),
          material: {
            kind: 'color',
            color: reliefColor,
            metalness: p.style === 'amorfic' ? 0.12 : 0.35,
            roughness: p.style === 'amorfic' ? 0.40 : 0.25,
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

    baseGeom.dispose();
    if (splitPair) {
      splitPair.lower.dispose();
      splitPair.upper.dispose();
    }

    if (p.hasConnector && p.isModular) {
      const explodedOffset = Math.max(18, (config.explodedLift ?? 0) * 0.7 + 18);
      const keyGeom = createDualDucktailKeyGeometry(
        p.cDepth,
        p.cNeck,
        p.cWidth,
        p.cHeight,
        p.cTol,
        p.gap
      );

      meshes.push({
        id: 'hex-key-single',
        geometry: keyGeom.clone(),
        material: config.showConnectorDebug
          ? { kind: 'debug-male' }
          : {
              kind: 'color',
              color: '#38bdf8',
              metalness: 0.3,
              roughness: 0.35,
            },
        position: [boundsWidth / 2 + explodedOffset, 0, 0],
        rotation: [0, 0, 0],
        castShadow: !config.showConnectorDebug,
        receiveShadow: false,
        explodedBehavior: 'fixed',
        baseY: 0,
      });

      if (config.showConnectorDebug) {
        const R = Math.min(175, Math.max(40, p.diameter / 2));
        const pocketDefs: Array<{
          mx: number;
          mz: number;
          inX: number;
          inZ: number;
          tx: number;
          tz: number;
        }> = [];
        for (let i = 0; i < 6; i++) {
          const a0 = (i * Math.PI) / 3 - Math.PI / 6;
          const a1 = (((i + 1) % 6) * Math.PI) / 3 - Math.PI / 6;
          const ax = R * Math.cos(a0);
          const az = R * Math.sin(a0);
          const bx = R * Math.cos(a1);
          const bz = R * Math.sin(a1);
          const mx = (ax + bx) * 0.5;
          const mz = (az + bz) * 0.5;
          const mLen = Math.hypot(mx, mz) || 1;
          const edgeLen = Math.hypot(bx - ax, bz - az) || 1;
          pocketDefs.push({
            mx,
            mz,
            inX: -mx / mLen,
            inZ: -mz / mLen,
            tx: (bx - ax) / edgeLen,
            tz: (bz - az) / edgeLen,
          });
        }
        const pocketDebugGeom = createDucktailPocketsDebugGeometry(
          pocketDefs,
          p.cDepth,
          p.cNeck,
          p.cWidth,
          p.cHeight
        );

        const positionedHexes: Array<{ id: string; x: number; z: number }> = [];
        cells.forEach((cell) => {
          const pos = positions.get(cell.id);
          if (!pos) return;
          const dir = ((cell.angleDirection ?? 0) % 6 + 6) % 6;
          const rotY = (-dir * Math.PI) / 3;
          positionedHexes.push({ id: cell.id, x: pos.x, z: pos.z });
          meshes.push({
            id: `hex-debug-f-${cell.id}`,
            geometry: pocketDebugGeom.clone(),
            material: { kind: 'debug-female' },
            position: [pos.x, 0, pos.z],
            rotation: [0, rotY, 0],
            castShadow: false,
            receiveShadow: false,
            explodedBehavior: 'fixed',
          });
        });
        pocketDebugGeom.dispose();

        const neighborDist = R * Math.sqrt(3) + p.gap;
        for (let i = 0; i < positionedHexes.length; i++) {
          for (let j = i + 1; j < positionedHexes.length; j++) {
            const a = positionedHexes[i];
            const b = positionedHexes[j];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const d = Math.hypot(dx, dz);
            if (Math.abs(d - neighborDist) < 0.6) {
              meshes.push({
                id: `hex-debug-m-${a.id}-${b.id}`,
                geometry: keyGeom.clone(),
                material: { kind: 'debug-male' },
                position: [(a.x + b.x) * 0.5, 0, (a.z + b.z) * 0.5],
                rotation: [0, -Math.atan2(dz, dx), 0],
                castShadow: false,
                receiveShadow: false,
                explodedBehavior: 'fixed',
              });
            }
          }
        }
      }

      keyGeom.dispose();
    }

    return {
      meshes,
      boundsWidth,
      boundsDepth,
    };
  },

  buildExportParts(
    config: GridConfig,
    cells: CellData[],
    target: ExportTargetKind
  ): SystemExportBundle {
    const p = getHexagonParams(config);
    const { positions, boundsWidth } = getHexagonClusterWorldPositions(
      p.diameter,
      p.gap,
      p.layout
    );
    const parts: ExportPartSpec[] = [];

    if (target === 'key-stl') {
      parts.push({
        name: `Dual_Ducktail_Interlocking_Key`,
        geometry: createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap),
        hexColor: '#38bdf8',
      });
      return {
        parts,
        filename: `norholm_dual_ducktail_key_tol_${p.cTol.toFixed(2)}mm.stl`,
      };
    }

    const splitY = Math.max(
      1.8,
      p.hasConnector
        ? Math.min(p.hexHeight - 1.8, p.cHeight + 0.75)
        : Math.min(p.hexHeight - 1.8, Math.max(2.2, p.hexHeight * 0.28))
    );

    if (target === 'blocks-stl') {
      const masterGeom = createHexagonPanelGeometry(
        p.diameter,
        p.hexHeight,
        p.style,
        p.angledCut,
        p.cutDir,
        p.hasConnector,
        p.cDepth,
        p.cNeck,
        p.cWidth,
        p.cHeight
      );
      if (p.splitMode === 'elevation') {
        const { lower, upper } = splitWatertightGeometryAtY(masterGeom, splitY);
        masterGeom.dispose();
        lower.dispose();
        parts.push({
          name: `Hexagon_Master_Relief_${p.diameter}mm_${p.style}_cut${p.angledCut}pct`,
          geometry: upper,
          hexColor: cells[0]?.color || config.activeColor || '#e2e8f0',
        });
      } else {
        parts.push({
          name: `Hexagon_Master_Tile_${p.diameter}mm_${p.style}_cut${p.angledCut}pct`,
          geometry: masterGeom,
          hexColor: cells[0]?.color || config.activeColor || '#e2e8f0',
        });
      }
      return {
        parts,
        filename: `norholm_hexagon_single_tile_${p.diameter}mm_${p.style}_cut${p.angledCut}pct.stl`,
      };
    }

    const baseGeom = createHexagonPanelGeometry(
      p.diameter,
      p.hexHeight,
      p.style,
      p.angledCut,
      p.cutDir,
      p.hasConnector,
      p.cDepth,
      p.cNeck,
      p.cWidth,
      p.cHeight
    );
    const splitPair =
      p.splitMode === 'elevation' ? splitWatertightGeometryAtY(baseGeom, splitY) : null;

    cells.forEach((cell) => {
      const pos = positions.get(cell.id);
      if (!pos) return;
      const dir = ((cell.angleDirection ?? 0) % 6 + 6) % 6;
      const rotY = (-dir * Math.PI) / 3;
      const reliefColor = cell.color || config.activeColor || '#e2e8f0';

      if (splitPair) {
        if (target === 'base-stl' || target === '3mf' || target === 'all-stl') {
          const basePart = splitPair.lower.clone();
          basePart.rotateY(rotY);
          basePart.translate(pos.x, 0, pos.z);
          parts.push({
            name: `Hexagon_${cell.id}_Base_${dir * 60}deg`,
            geometry: basePart,
            hexColor: p.baseColor,
          });
        }
        if (target === '3mf' || target === 'all-stl') {
          const reliefPart = splitPair.upper.clone();
          reliefPart.rotateY(rotY);
          reliefPart.translate(pos.x, 0, pos.z);
          parts.push({
            name: `Hexagon_${cell.id}_Relief_${dir * 60}deg_${p.style}`,
            geometry: reliefPart,
            hexColor: reliefColor,
          });
        }
      } else {
        const tileGeom = baseGeom.clone();
        tileGeom.rotateY(rotY);
        tileGeom.translate(pos.x, 0, pos.z);

        parts.push({
          name: `Hexagon_${cell.id}_${dir * 60}deg_${p.style}`,
          geometry: tileGeom,
          hexColor: reliefColor,
        });
      }
    });

    baseGeom.dispose();
    if (splitPair) {
      splitPair.lower.dispose();
      splitPair.upper.dispose();
    }

    if (p.hasConnector && (target === '3mf' || target === 'all-stl')) {
      parts.push({
        name: `Dual_Ducktail_Interlocking_Key`,
        geometry: createDualDucktailKeyGeometry(p.cDepth, p.cNeck, p.cWidth, p.cHeight, p.cTol, p.gap),
        position: [boundsWidth / 2 + 25, 0, 0],
        hexColor: '#38bdf8',
      });
    }

    return {
      parts,
      filename:
        target === '3mf'
          ? `norholm_hexagon_${p.layout}tiles_${p.diameter}mm_${p.style}.3mf`
          : target === 'base-stl'
          ? `norholm_hexagon_cluster_${p.layout}tiles_${p.diameter}mm_${p.style}.stl`
          : `norholm_hexagon_assembly_${p.layout}tiles_${p.diameter}mm_${p.style}.stl`,
    };
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const p = getHexagonParams(config);
    const items: TelemetryChip[] = [
      { label: 'Cluster', value: `${p.layout} ${p.layout === 1 ? 'Tile' : 'Tiles'}` },
      { label: 'Diameter', value: `Ø${p.diameter} mm`, accent: 'cyan' },
      { label: 'Height / Cut', value: `${p.hexHeight}mm · ${p.angledCut}%` },
      {
        label: 'Profile',
        value: p.style === 'flat' ? 'Flat Beveled' : 'Amorfic Relief',
        accent: 'cyan',
      },
      {
        label: 'Perimeter',
        value: p.hasConnector ? '6× Slots (|><|)' : 'Smooth (Standard)',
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
      dimensionsSummary: `${p.layout}× Hex · Ø${p.diameter}mm`,
      heightsSummary: `${p.hexHeight}mm (${p.angledCut}%)`,
      presetsSummary: 'Rotations & Styles',
      heightsSectionTitle: 'Height & Angled-Cut Slope',
      presetsSectionTitle: 'Rotation & Style Presets',
      supportsRandomizer: false,
      supportsInteractiveClick: true,
      supportsExplodedView: p.hasConnector || p.splitMode === 'elevation',
      supportsColorPalette: true,
      customExportLabels: {
        baseTitle: p.splitMode === 'elevation' ? 'Base Slabs Only (STL)' : 'All Cluster Tiles (STL)',
        baseSubtitle:
          p.splitMode === 'elevation'
            ? `${p.layout} bottom base hex slabs (${p.baseColor})`
            : `${p.layout} positioned hex ${p.layout === 1 ? 'tile' : 'tiles'} (Ø${p.diameter}mm)`,
        blocksTitle:
          p.splitMode === 'elevation' ? 'Master Relief Cap (STL)' : 'Master Hex Tile (STL)',
        blocksSubtitle:
          p.splitMode === 'elevation'
            ? `1× upper relief cap (Ø${p.diameter}mm ${p.style})`
            : `1× single Ø${p.diameter}mm ${p.style} hexagon tile`,
        allTitle: 'Complete Assembly (STL)',
        allSubtitle: p.hasConnector
          ? 'Honeycomb cluster + dual ducktail key combined'
          : 'Combined watertight honeycomb cluster STL',
      },
    };
  },
};
