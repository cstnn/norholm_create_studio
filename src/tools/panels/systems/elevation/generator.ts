/**
 * systems/elevation/generator.ts
 * Pure CAD Generator Backend for Square Plate & Multi-Height Cubes.
 */

import * as THREE from 'three';
import { CellData, GridConfig, GridDerivedMetrics } from '../../types/grid';
import {
  computeDerivedMetrics,
  createBasePlateGeometry,
  createClosedSocketDebugGeometry,
  createPlusCrossHolePath,
  createTaperedPlusConnectorGeometry,
  getActiveTierIndices,
  getPlusConnectorHeight,
  getPlusConnectorSpan,
  getPlusCrossPoints,
  getSocketCenter,
  safeMergeGeometries,
} from '../../utils/cadPrimitives';
import {
  ExportPartSpec,
  ExportTargetKind,
  PreviewMeshSpec,
  SystemExportBundle,
  SystemPreviewScene,
  SystemTelemetry,
  TileSystemGeneratorBackend,
} from '../types';

/**
 * Creates a single modular grid block geometry with female (+) connector pocket.
 */
export function createModularBlockGeometry(
  width: number,
  depth: number,
  height: number,
  socketDepth: number = 3.0,
  connectorTolerance: number = 0.10,
  hasConnectorHole: boolean = true,
  connectorHeight: number = 7.0,
  nomCrossSpan?: number
): THREE.BufferGeometry {
  const plugHeight = socketDepth;
  const totalHeight = plugHeight + height;
  const topChamfer = 1.0;

  const nomSpan = nomCrossSpan ?? Math.min(20, Math.min(width, depth) * 0.85);
  const nomThick = 3.0;

  const crossSpan = nomSpan + 2 * connectorTolerance;
  const crossThick = nomThick + 2 * connectorTolerance;

  const holeHeight = Math.min(Math.max(2.0, totalHeight - 1.5), connectorHeight + 1.0);

  const hw = (width - 0.2) / 2;
  const hd = (depth - 0.2) / 2;
  const chamfer = Math.min(topChamfer, totalHeight * 0.45);
  const wallTopY = totalHeight - chamfer;
  const chw = hw - chamfer;
  const chd = hd - chamfer;

  const positions: number[] = [];
  const pushTri = (
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    dir: [number, number, number]
  ) => {
    const ax = p2[0] - p1[0], ay = p2[1] - p1[1], az = p2[2] - p1[2];
    const bx = p3[0] - p1[0], by = p3[1] - p1[1], bz = p3[2] - p1[2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    if (nx * dir[0] + ny * dir[1] + nz * dir[2] < 0) {
      positions.push(...p1, ...p3, ...p2);
    } else {
      positions.push(...p1, ...p2, ...p3);
    }
  };

  const emitFlatShapeY = (shape: THREE.Shape, y: number, ny: number) => {
    const g = new THREE.ShapeGeometry(shape);
    const pos = g.attributes.position;
    const idx = g.index;
    if (idx) {
      for (let i = 0; i < idx.count; i += 3) {
        const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
        pushTri(
          [pos.getX(a), y, -pos.getY(a)],
          [pos.getX(b), y, -pos.getY(b)],
          [pos.getX(c), y, -pos.getY(c)],
          [0, ny, 0]
        );
      }
    }
    g.dispose();
  };

  const hasPocket = hasConnectorHole && totalHeight > holeHeight + 1;

  // 1. Bottom Cap at y = 0 (-Y normal)
  const botShape = new THREE.Shape();
  botShape.moveTo(-hw, -hd);
  botShape.lineTo(hw, -hd);
  botShape.lineTo(hw, hd);
  botShape.lineTo(-hw, hd);
  botShape.closePath();
  if (hasPocket) {
    botShape.holes.push(createPlusCrossHolePath(crossSpan, crossThick));
  }
  emitFlatShapeY(botShape, 0, -1);

  // 2. Female (+) Pocket Cavity Walls & Ceiling (when active)
  if (hasPocket) {
    const crossPts = getPlusCrossPoints(crossSpan, crossThick);
    const ceilShape = new THREE.Shape();
    ceilShape.moveTo(crossPts[0].x, crossPts[0].y);
    for (let i = 1; i < crossPts.length; i++) {
      ceilShape.lineTo(crossPts[i].x, crossPts[i].y);
    }
    ceilShape.closePath();
    emitFlatShapeY(ceilShape, holeHeight, -1);

    for (let i = 0; i < crossPts.length; i++) {
      const pA = crossPts[i];
      const pB = crossPts[(i + 1) % crossPts.length];
      // Convert shape 2D (x, y) -> 3D (x, Y, -y). Inward normal points into cavity:
      const bA: [number, number, number] = [pA.x, 0, -pA.y];
      const bB: [number, number, number] = [pB.x, 0, -pB.y];
      const tB: [number, number, number] = [pB.x, holeHeight, -pB.y];
      const tA: [number, number, number] = [pA.x, holeHeight, -pA.y];
      // For CCW shape in (x, y) mapped to (x, -y), pA->pB has tangent (dx, -dy); inward into CCW cross is (-dy, -dx)
      const dx = pB.x - pA.x;
      const dy = pB.y - pA.y;
      const inDir: [number, number, number] = [-dy, 0, -dx];
      pushTri(bA, bB, tB, inDir);
      pushTri(bA, tB, tA, inDir);
    }
  }

  // 3. Continuous Outer Walls (y = 0 .. wallTopY) + Top Bevel (y = wallTopY .. totalHeight)
  const outerRect: [number, number][] = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  const topRect: [number, number][] = [
    [-chw, -chd],
    [chw, -chd],
    [chw, chd],
    [-chw, chd],
  ];
  const outNormals: [number, number, number][] = [
    [0, 0, -1],
    [1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
  ];
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    const [x0, z0] = outerRect[i];
    const [x1, z1] = outerRect[next];
    const [tx0, tz0] = topRect[i];
    const [tx1, tz1] = topRect[next];
    const n = outNormals[i];

    const w0: [number, number, number] = [x0, 0, z0];
    const w1: [number, number, number] = [x1, 0, z1];
    const w2: [number, number, number] = [x1, wallTopY, z1];
    const w3: [number, number, number] = [x0, wallTopY, z0];
    pushTri(w0, w1, w2, n);
    pushTri(w0, w2, w3, n);

    const b2: [number, number, number] = [tx1, totalHeight, tz1];
    const b3: [number, number, number] = [tx0, totalHeight, tz0];
    const bevN: [number, number, number] = [n[0], 1, n[2]];
    pushTri(w3, w2, b2, bevN);
    pushTri(w3, b2, b3, bevN);
  }

  // 4. Top Cap (y = totalHeight, +Y normal)
  pushTri([-chw, totalHeight, -chd], [chw, totalHeight, -chd], [chw, totalHeight, chd], [0, 1, 0]);
  pushTri([-chw, totalHeight, -chd], [chw, totalHeight, chd], [-chw, totalHeight, chd], [0, 1, 0]);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates Standard Mode geometry: Monolithic single-piece object with raised tiers.
 */
export function createStandardMonolithicGeometry(
  config: GridConfig,
  metrics: GridDerivedMetrics,
  cells: CellData[]
): THREE.BufferGeometry {
  const { dimensions } = config;
  const { floorHeight, wallHeight } = dimensions;
  const { socketWidth, socketDepth } = metrics;
  const chamfer = 1.0;

  const baseGeom = createBasePlateGeometry(config, metrics);
  const geometries: THREE.BufferGeometry[] = [baseGeom];

  cells.forEach((cell) => {
    const tierHeight = config.heightTiers[cell.heightTier];
    const center = getSocketCenter(cell.col, cell.row, metrics, dimensions);

    const shape = new THREE.Shape();
    const hw = (socketWidth - 0.2) / 2 - chamfer;
    const hd = (socketDepth - 0.2) / 2 - chamfer;
    shape.moveTo(-hw, -hd);
    shape.lineTo(hw, -hd);
    shape.lineTo(hw, hd);
    shape.lineTo(-hw, hd);
    shape.closePath();

    const blockGeom = new THREE.ExtrudeGeometry(shape, {
      depth: tierHeight,
      bevelEnabled: true,
      bevelSegments: 1,
      bevelSize: chamfer,
      bevelThickness: chamfer,
    });
    blockGeom.rotateX(Math.PI / 2);
    blockGeom.translate(center.x, floorHeight + wallHeight + tierHeight, center.z);
    geometries.push(blockGeom);
  });

  return safeMergeGeometries(geometries);
}

export const elevationGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const metrics = computeDerivedMetrics(config);
    const { floorHeight, wallHeight } = config.dimensions;
    const splitMode = config.amsSplitMode ?? 'unified';
    const isSplit = splitMode === 'elevation';
    const baseColor = config.amsBaseColor ?? '#cbd5e1';
    const meshes: PreviewMeshSpec[] = [];

    if (config.mode === 'standard' && !isSplit) {
      meshes.push({
        id: 'elevation-standard-monolithic',
        geometry: createStandardMonolithicGeometry(config, metrics, cells),
        material: { kind: 'color', color: config.activeColor || '#e2e8f0', metalness: 0.15, roughness: 0.35 },
        position: [0, 0, 0],
        castShadow: true,
        receiveShadow: true,
        explodedBehavior: 'fixed',
      });

      cells.forEach((cell) => {
        const center = getSocketCenter(cell.col, cell.row, metrics, config.dimensions);
        const tierHeight = config.heightTiers[cell.heightTier];
        meshes.push({
          id: cell.id,
          geometry: new THREE.BoxGeometry(metrics.socketWidth, tierHeight, metrics.socketDepth),
          material: { kind: 'hitbox' },
          position: [center.x, floorHeight + wallHeight + tierHeight / 2, center.z],
          explodedBehavior: 'fixed',
          userData: {
            cellId: cell.id,
            col: cell.col,
            row: cell.row,
            height: tierHeight,
            tierIndex: cell.heightTier,
          },
        });
      });
    } else if (config.mode === 'standard' && isSplit) {
      meshes.push({
        id: 'elevation-base-plate-standard',
        geometry: createBasePlateGeometry({ ...config, showConnectorCross: false }, metrics),
        material: { kind: 'color', color: baseColor, metalness: 0.2, roughness: 0.45 },
        position: [0, 0, 0],
        castShadow: true,
        receiveShadow: true,
        explodedBehavior: 'fixed',
      });

      cells.forEach((cell) => {
        if (!cell.active) return;
        const tierHeight = config.heightTiers[cell.heightTier];
        const center = getSocketCenter(cell.col, cell.row, metrics, config.dimensions);
        meshes.push({
          id: cell.id,
          geometry: createModularBlockGeometry(
            metrics.blockWidth,
            metrics.blockDepth,
            tierHeight,
            wallHeight,
            0,
            false
          ),
          material: {
            kind: 'color',
            color: cell.color,
            metalness: 0.15,
            roughness: 0.35,
            doubleSide: true,
          },
          position: [center.x, floorHeight + config.explodedLift, center.z],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'vertical',
          baseY: floorHeight,
          userData: {
            cellId: cell.id,
            col: cell.col,
            row: cell.row,
            height: tierHeight,
            tierIndex: cell.heightTier,
            baseColor: cell.color,
          },
        });
      });
    } else {
      meshes.push({
        id: 'elevation-base-plate',
        geometry: createBasePlateGeometry(config, metrics),
        material: isSplit
          ? { kind: 'color', color: baseColor, metalness: 0.2, roughness: 0.45 }
          : { kind: 'base' },
        position: [0, 0, 0],
        castShadow: true,
        receiveShadow: true,
        explodedBehavior: 'fixed',
      });

      const plusConnectorHeight = getPlusConnectorHeight(config);
      const crossSpanNom = getPlusConnectorSpan(metrics, config.connectorTolerance);
      const isDebug = Boolean(config.showConnectorDebug) && config.showConnectorCross;
      const femCrossPts = isDebug
        ? getPlusCrossPoints(
            crossSpanNom + 2 * config.connectorTolerance,
            3.0 + 2 * config.connectorTolerance
          )
        : [];
      const maleBossTemplate = isDebug
        ? createTaperedPlusConnectorGeometry(crossSpanNom, 3.0, plusConnectorHeight, 0)
        : null;

      if (isDebug && maleBossTemplate) {
        for (let row = 0; row < metrics.rows; row++) {
          for (let col = 0; col < metrics.cols; col++) {
            const center = getSocketCenter(col, row, metrics, config.dimensions);
            meshes.push({
              id: `elevation-debug-m-${col}-${row}`,
              geometry: maleBossTemplate.clone(),
              material: { kind: 'debug-male' },
              position: [center.x, floorHeight, center.z],
              castShadow: false,
              receiveShadow: false,
              explodedBehavior: 'fixed',
            });
          }
        }
        maleBossTemplate.dispose();
      }

      cells.forEach((cell) => {
        if (!cell.active) return;
        const tierHeight = config.heightTiers[cell.heightTier];
        const center = getSocketCenter(cell.col, cell.row, metrics, config.dimensions);
        meshes.push({
          id: cell.id,
          geometry: createModularBlockGeometry(
            metrics.blockWidth,
            metrics.blockDepth,
            tierHeight,
            wallHeight,
            config.connectorTolerance,
            config.showConnectorCross,
            plusConnectorHeight,
            crossSpanNom
          ),
          material: {
            kind: 'color',
            color: cell.color,
            metalness: 0.15,
            roughness: 0.35,
            doubleSide: true,
          },
          position: [center.x, floorHeight + config.explodedLift, center.z],
          castShadow: true,
          receiveShadow: true,
          explodedBehavior: 'vertical',
          baseY: floorHeight,
          userData: {
            cellId: cell.id,
            col: cell.col,
            row: cell.row,
            height: tierHeight,
            tierIndex: cell.heightTier,
            baseColor: cell.color,
          },
        });

        if (isDebug) {
          const totalH = wallHeight + tierHeight;
          const holeH = Math.min(Math.max(2.0, totalH - 1.5), plusConnectorHeight + 1.0);
          if (totalH > holeH + 1) {
            meshes.push({
              id: `elevation-debug-f-${cell.id}`,
              geometry: createClosedSocketDebugGeometry(femCrossPts, holeH),
              material: { kind: 'debug-female' },
              position: [center.x, floorHeight + config.explodedLift, center.z],
              castShadow: false,
              receiveShadow: false,
              explodedBehavior: 'vertical',
              baseY: floorHeight,
            });
          }
        }
      });
    }

    return {
      meshes,
      boundsWidth: metrics.actualWidth,
      boundsDepth: metrics.actualDepth,
    };
  },

  buildExportParts(
    config: GridConfig,
    cells: CellData[],
    target: ExportTargetKind
  ): SystemExportBundle {
    const metrics = computeDerivedMetrics(config);
    const { floorHeight, wallHeight } = config.dimensions;
    const plusConnectorHeight = getPlusConnectorHeight(config);
    const crossSpanNom = getPlusConnectorSpan(metrics, config.connectorTolerance);
    const splitMode = config.amsSplitMode ?? 'unified';
    const isSplit = splitMode === 'elevation';
    const baseColor = config.amsBaseColor ?? '#cbd5e1';
    const resolvedBaseHex = isSplit ? baseColor : '#1E293B';
    const parts: ExportPartSpec[] = [];

    if (target === 'base-stl') {
      parts.push({
        name: `BasePlate_${metrics.actualWidth}x${metrics.actualDepth}mm`,
        geometry:
          config.mode === 'standard' && isSplit
            ? createBasePlateGeometry({ ...config, showConnectorCross: false }, metrics)
            : createBasePlateGeometry(config, metrics),
        hexColor: resolvedBaseHex,
      });
      return {
        parts,
        filename: `norholm_base_plate_${metrics.actualWidth}x${metrics.actualDepth}mm_${metrics.cols}x${metrics.rows}.stl`,
      };
    }

    if (target === 'blocks-stl') {
      const isStdSplit = config.mode === 'standard';
      cells.forEach((cell) => {
        if (!cell.active) return;
        const center = getSocketCenter(cell.col, cell.row, metrics, config.dimensions);
        const tierHeight = config.heightTiers[cell.heightTier];
        parts.push({
          name: `Block_C${cell.col + 1}R${cell.row + 1}_${tierHeight}mm`,
          geometry: createModularBlockGeometry(
            metrics.blockWidth,
            metrics.blockDepth,
            tierHeight,
            wallHeight,
            isStdSplit ? 0 : config.connectorTolerance,
            isStdSplit ? false : config.showConnectorCross,
            plusConnectorHeight,
            crossSpanNom
          ),
          position: [center.x, floorHeight, center.z],
          hexColor: cell.color,
        });
      });
      return {
        parts,
        filename: `norholm_modular_blocks_${metrics.cols}x${metrics.rows}_tol_${config.tolerance.toFixed(2)}mm.stl`,
      };
    }

    // '3mf' or 'all-stl'
    if (config.mode === 'standard' && !isSplit) {
      parts.push({
        name: `Monolithic_Grid_${metrics.actualWidth}x${metrics.actualDepth}mm`,
        geometry: createStandardMonolithicGeometry(config, metrics, cells),
        hexColor: config.activeColor || '#e2e8f0',
      });
      return {
        parts,
        filename:
          target === '3mf'
            ? `norholm_modular_panel_${metrics.actualWidth}x${metrics.actualDepth}mm_colored.3mf`
            : `norholm_monolithic_panel_${metrics.actualWidth}x${metrics.actualDepth}mm.stl`,
      };
    }

    if (config.mode === 'standard' && isSplit) {
      parts.push({
        name: `BasePlate_${metrics.actualWidth}x${metrics.actualDepth}mm`,
        geometry: createBasePlateGeometry({ ...config, showConnectorCross: false }, metrics),
        hexColor: baseColor,
      });

      cells.forEach((cell) => {
        if (!cell.active) return;
        const center = getSocketCenter(cell.col, cell.row, metrics, config.dimensions);
        const tierHeight = config.heightTiers[cell.heightTier];
        parts.push({
          name: `Block_C${cell.col + 1}R${cell.row + 1}_${tierHeight}mm`,
          geometry: createModularBlockGeometry(
            metrics.blockWidth,
            metrics.blockDepth,
            tierHeight,
            wallHeight,
            0,
            false
          ),
          position: [center.x, floorHeight, center.z],
          hexColor: cell.color,
        });
      });

      return {
        parts,
        filename:
          target === '3mf'
            ? `norholm_modular_panel_${metrics.actualWidth}x${metrics.actualDepth}mm_colored.3mf`
            : `norholm_modular_assembly_${metrics.actualWidth}x${metrics.actualDepth}mm.stl`,
      };
    }

    parts.push({
      name: `BasePlate_${metrics.actualWidth}x${metrics.actualDepth}mm`,
      geometry: createBasePlateGeometry(config, metrics),
      hexColor: resolvedBaseHex,
    });

    cells.forEach((cell) => {
      if (!cell.active) return;
      const center = getSocketCenter(cell.col, cell.row, metrics, config.dimensions);
      const tierHeight = config.heightTiers[cell.heightTier];
      parts.push({
        name: `Block_C${cell.col + 1}R${cell.row + 1}_${tierHeight}mm`,
        geometry: createModularBlockGeometry(
          metrics.blockWidth,
          metrics.blockDepth,
          tierHeight,
          wallHeight,
          config.connectorTolerance,
          config.showConnectorCross,
          plusConnectorHeight,
          crossSpanNom
        ),
        position: [center.x, floorHeight, center.z],
        hexColor: cell.color,
      });
    });

    return {
      parts,
      filename:
        target === '3mf'
          ? `norholm_modular_panel_${metrics.actualWidth}x${metrics.actualDepth}mm_colored.3mf`
          : `norholm_modular_assembly_${metrics.actualWidth}x${metrics.actualDepth}mm.stl`,
    };
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const metrics = computeDerivedMetrics(config);
    const activeCount = getActiveTierIndices(config).length;
    const splitMode = config.amsSplitMode ?? 'unified';

    const items: import('../types').TelemetryChip[] = [
      { label: 'Plate', value: `${metrics.actualWidth}×${metrics.actualDepth} mm` },
      { label: 'Grid', value: `${metrics.cols}×${metrics.rows} (${metrics.totalBlocks} cells)` },
      { label: 'Socket', value: `${metrics.socketWidth.toFixed(1)} mm`, accent: 'cyan' },
      { label: 'Block', value: `${metrics.blockWidth.toFixed(2)} mm` },
      { label: 'Tolerance', value: `±${config.tolerance.toFixed(2)} mm` },
      {
        label: 'AMS',
        value: splitMode === 'elevation' ? '2-Tone Split' : 'Unified',
        accent: splitMode === 'elevation' ? 'amber' : 'default',
      },
    ];
    if (config.mode === 'modular' && config.showConnectorCross) {
      items.push({
        label: '(+) Connector',
        value: `±${config.connectorTolerance.toFixed(2)}mm`,
        accent: 'emerald' as const,
      });
    }

    return {
      items,
      dimensionsSummary: `${config.dimensions.width}×${config.dimensions.depth}mm`,
      heightsSummary: `${activeCount} Tiers Active`,
      presetsSummary: '7 Presets',
      heightsSectionTitle: 'Heights & Elevation Tiers',
      presetsSectionTitle: 'Patterns & Presets',
      supportsRandomizer: true,
      supportsInteractiveClick: true,
      supportsExplodedView: true,
      supportsColorPalette: true,
    };
  },
};
