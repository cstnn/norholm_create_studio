/**
 * systems/angled/generator.ts
 * Pure CAD Generator Backend for Square Plate & Angled-Cut Facet Tiles.
 */

import * as THREE from 'three';
import { CellData, GridConfig, GridDerivedMetrics } from '../../types/grid';
import {
  computeDerivedMetrics,
  createBasePlateGeometry,
  createClosedSocketDebugGeometry,
  createPlusCrossHolePath,
  createTaperedPlusConnectorGeometry,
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
 * Creates an Angled-Cut Modular Grid Block geometry:
 * - 100% SOLID and FILLED volume (no hollow gaps, closed 2-manifold).
 * - Planar inclined top slope (0° to 55°).
 * - Direction (0: +X, 1: +Z, 2: -X, 3: -Z) dictates slope orientation.
 */
export function createAngledModularBlockGeometry(
  width: number,
  depth: number,
  baseHeight: number = 18.0,
  cutAngle: number = 25.0,
  direction: number = 0,
  socketDepth: number = 3.0,
  connectorTolerance: number = 0.10,
  hasConnectorHole: boolean = true,
  connectorHeight: number = 7.0,
  nomCrossSpan?: number
): THREE.BufferGeometry {
  const plugHeight = socketDepth;
  const hw = (width - 0.2) / 2;
  const hd = (depth - 0.2) / 2;

  const clampedAngle = Math.max(0, Math.min(55, cutAngle));
  const angleRad = (clampedAngle * Math.PI) / 180;
  const tanA = Math.tan(angleRad);

  const deltaH = 2 * hw * tanA;
  const minSolidH = hasConnectorHole
    ? Math.max(plugHeight + 3.0, connectorHeight + 2.5)
    : plugHeight + 3.0;
  const nominalTotal = plugHeight + baseHeight;
  const yLow = Math.max(minSolidH, nominalTotal - deltaH / 2);
  const yHigh = yLow + deltaH;

  const nomSpan = nomCrossSpan ?? Math.min(20, Math.min(width, depth) * 0.85);
  const nomThick = 3.0;
  const crossSpan = nomSpan + 2 * connectorTolerance;
  const crossThick = nomThick + 2 * connectorTolerance;

  const holeHeight = Math.min(Math.max(2.0, yLow - 1.5), connectorHeight + 1.0);
  const hasPocket = hasConnectorHole && yLow > holeHeight + 0.5;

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

  // 2. Female (+) Pocket Cavity Walls & Ceiling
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
      const bA: [number, number, number] = [pA.x, 0, -pA.y];
      const bB: [number, number, number] = [pB.x, 0, -pB.y];
      const tB: [number, number, number] = [pB.x, holeHeight, -pB.y];
      const tA: [number, number, number] = [pA.x, holeHeight, -pA.y];
      const dx = pB.x - pA.x;
      const dy = pB.y - pA.y;
      const inDir: [number, number, number] = [-dy, 0, -dx];
      pushTri(bA, bB, tB, inDir);
      pushTri(bA, tB, tA, inDir);
    }
  }

  // 3. Continuous Outer Sloped Walls (y = 0 .. yHigh on -X, yLow on +X)
  const botCorners: [number, number, number][] = [
    [-hw, 0, -hd],
    [hw, 0, -hd],
    [hw, 0, hd],
    [-hw, 0, hd],
  ];
  const topCorners: [number, number, number][] = [
    [-hw, yHigh, -hd],
    [hw, yLow, -hd],
    [hw, yLow, hd],
    [-hw, yHigh, hd],
  ];
  const outNormals: [number, number, number][] = [
    [0, 0, -1],
    [1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
  ];
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    pushTri(botCorners[i], botCorners[next], topCorners[next], outNormals[i]);
    pushTri(botCorners[i], topCorners[next], topCorners[i], outNormals[i]);
  }

  // 4. Sloped Top Cap (+Y normal component)
  pushTri(topCorners[0], topCorners[1], topCorners[2], [0, 1, 0]);
  pushTri(topCorners[0], topCorners[2], topCorners[3], [0, 1, 0]);

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.computeVertexNormals();
  if (direction % 4 !== 0) {
    merged.rotateY((-(direction % 4) * Math.PI) / 2);
  }

  return merged;
}

/**
 * Generates Standard Mode geometry for Angled Panel: Monolithic single-piece object with angled tiles.
 */
export function createAngledMonolithicGeometry(
  config: GridConfig,
  metrics: GridDerivedMetrics,
  cells: CellData[]
): THREE.BufferGeometry {
  const { dimensions } = config;
  const { floorHeight, wallHeight } = dimensions;
  const { socketWidth, socketDepth } = metrics;
  const cutAngle = config.cutAngle ?? 25.0;
  const baseHeight = config.cubeBaseHeight ?? 18.0;

  const baseGeom = createBasePlateGeometry(config, metrics);
  const geometries: THREE.BufferGeometry[] = [baseGeom];

  cells.forEach((cell) => {
    const center = getSocketCenter(cell.col, cell.row, metrics, dimensions);
    const direction = cell.angleDirection ?? ((cell.col + cell.row) % 4);

    const blockGeom = createAngledModularBlockGeometry(
      socketWidth,
      socketDepth,
      baseHeight,
      cutAngle,
      direction,
      wallHeight,
      0,
      false
    );

    blockGeom.translate(center.x, floorHeight + wallHeight, center.z);
    geometries.push(blockGeom);
  });

  return safeMergeGeometries(geometries);
}

export const angledGenerator: TileSystemGeneratorBackend = {
  buildPreviewScene(config: GridConfig, cells: CellData[]): SystemPreviewScene {
    const metrics = computeDerivedMetrics(config);
    const { floorHeight, wallHeight } = config.dimensions;
    const splitMode = config.amsSplitMode ?? 'unified';
    const isSplit = splitMode === 'elevation';
    const baseColor = config.amsBaseColor ?? '#cbd5e1';
    const meshes: PreviewMeshSpec[] = [];

    if (config.mode === 'standard' && !isSplit) {
      meshes.push({
        id: 'angled-standard-monolithic',
        geometry: createAngledMonolithicGeometry(config, metrics, cells),
        material: { kind: 'color', color: config.activeColor || '#e2e8f0', metalness: 0.15, roughness: 0.35 },
        position: [0, 0, 0],
        castShadow: true,
        receiveShadow: true,
        explodedBehavior: 'fixed',
      });

      cells.forEach((cell) => {
        const center = getSocketCenter(cell.col, cell.row, metrics, config.dimensions);
        const tierHeight = config.cubeBaseHeight ?? 18.0;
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
            angleDirection: cell.angleDirection ?? 0,
          },
        });
      });
    } else if (config.mode === 'standard' && isSplit) {
      meshes.push({
        id: 'angled-base-plate-standard',
        geometry: createBasePlateGeometry({ ...config, showConnectorCross: false }, metrics),
        material: { kind: 'color', color: baseColor, metalness: 0.2, roughness: 0.45 },
        position: [0, 0, 0],
        castShadow: true,
        receiveShadow: true,
        explodedBehavior: 'fixed',
      });

      cells.forEach((cell) => {
        if (!cell.active) return;
        const tierHeight = config.cubeBaseHeight ?? 18.0;
        const center = getSocketCenter(cell.col, cell.row, metrics, config.dimensions);
        const dir = cell.angleDirection ?? ((cell.col + cell.row) % 4);
        meshes.push({
          id: cell.id,
          geometry: createAngledModularBlockGeometry(
            metrics.blockWidth,
            metrics.blockDepth,
            tierHeight,
            config.cutAngle ?? 25.0,
            dir,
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
            angleDirection: dir,
            baseColor: cell.color,
          },
        });
      });
    } else {
      meshes.push({
        id: 'angled-base-plate',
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
              id: `angled-debug-m-${col}-${row}`,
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
        const tierHeight = config.cubeBaseHeight ?? 18.0;
        const center = getSocketCenter(cell.col, cell.row, metrics, config.dimensions);
        const dir = cell.angleDirection ?? ((cell.col + cell.row) % 4);

        meshes.push({
          id: cell.id,
          geometry: createAngledModularBlockGeometry(
            metrics.blockWidth,
            metrics.blockDepth,
            tierHeight,
            config.cutAngle ?? 25.0,
            dir,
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
          const hw = (metrics.blockWidth - 0.2) / 2;
          const clampedAngle = Math.max(0, Math.min(55, config.cutAngle ?? 25.0));
          const deltaH = 2 * hw * Math.tan((clampedAngle * Math.PI) / 180);
          const minSolidH = Math.max(wallHeight + 3.0, plusConnectorHeight + 2.5);
          const yLow = Math.max(minSolidH, wallHeight + tierHeight - deltaH / 2);
          const holeH = Math.min(Math.max(2.0, yLow - 1.5), plusConnectorHeight + 1.0);
          if (yLow > holeH + 0.5) {
            meshes.push({
              id: `angled-debug-f-${cell.id}`,
              geometry: createClosedSocketDebugGeometry(femCrossPts, holeH),
              material: { kind: 'debug-female' },
              position: [center.x, floorHeight + config.explodedLift, center.z],
              rotation: [0, (-(dir % 4) * Math.PI) / 2, 0],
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
      const isStd = config.mode === 'standard';
      cells.forEach((cell) => {
        if (!cell.active) return;
        const center = getSocketCenter(cell.col, cell.row, metrics, config.dimensions);
        const dir = cell.angleDirection ?? ((cell.col + cell.row) % 4);
        const dirLabel = ['0deg_X', '90deg_Z', '180deg_nX', '270deg_nZ'][dir];
        parts.push({
          name: `AngledTile_C${cell.col + 1}R${cell.row + 1}_${dirLabel}`,
          geometry: createAngledModularBlockGeometry(
            metrics.blockWidth,
            metrics.blockDepth,
            config.cubeBaseHeight ?? 18.0,
            config.cutAngle ?? 25.0,
            dir,
            wallHeight,
            isStd ? 0 : config.connectorTolerance,
            isStd ? false : config.showConnectorCross,
            plusConnectorHeight,
            crossSpanNom
          ),
          position: [center.x, floorHeight, center.z],
          hexColor: cell.color,
        });
      });
      return {
        parts,
        filename: `norholm_angled_tiles_${metrics.cols}x${metrics.rows}_tol_${config.tolerance.toFixed(2)}mm.stl`,
      };
    }

    // '3mf' or 'all-stl'
    if (config.mode === 'standard' && !isSplit) {
      parts.push({
        name: `Angled_Panel_${metrics.actualWidth}x${metrics.actualDepth}mm_${config.cutAngle ?? 25}deg`,
        geometry: createAngledMonolithicGeometry(config, metrics, cells),
        hexColor: config.activeColor || '#e2e8f0',
      });
      return {
        parts,
        filename:
          target === '3mf'
            ? `norholm_angled_panel_${metrics.actualWidth}x${metrics.actualDepth}mm_colored.3mf`
            : `norholm_angled_monolithic_${metrics.actualWidth}x${metrics.actualDepth}mm.stl`,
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
        const dir = cell.angleDirection ?? ((cell.col + cell.row) % 4);
        const dirLabel = ['0deg_X', '90deg_Z', '180deg_nX', '270deg_nZ'][dir];
        parts.push({
          name: `AngledTile_C${cell.col + 1}R${cell.row + 1}_${dirLabel}`,
          geometry: createAngledModularBlockGeometry(
            metrics.blockWidth,
            metrics.blockDepth,
            config.cubeBaseHeight ?? 18.0,
            config.cutAngle ?? 25.0,
            dir,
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
            ? `norholm_angled_panel_${metrics.actualWidth}x${metrics.actualDepth}mm_colored.3mf`
            : `norholm_angled_assembly_${metrics.actualWidth}x${metrics.actualDepth}mm.stl`,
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
      const dir = cell.angleDirection ?? ((cell.col + cell.row) % 4);
      const dirLabel = ['0deg_X', '90deg_Z', '180deg_nX', '270deg_nZ'][dir];
      parts.push({
        name: `AngledTile_C${cell.col + 1}R${cell.row + 1}_${dirLabel}`,
        geometry: createAngledModularBlockGeometry(
          metrics.blockWidth,
          metrics.blockDepth,
          config.cubeBaseHeight ?? 18.0,
          config.cutAngle ?? 25.0,
          dir,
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
          ? `norholm_angled_panel_${metrics.actualWidth}x${metrics.actualDepth}mm_colored.3mf`
          : `norholm_angled_assembly_${metrics.actualWidth}x${metrics.actualDepth}mm.stl`,
    };
  },

  computeTelemetry(config: GridConfig): SystemTelemetry {
    const metrics = computeDerivedMetrics(config);
    const splitMode = config.amsSplitMode ?? 'unified';
    const items: import('../types').TelemetryChip[] = [
      { label: 'Plate', value: `${metrics.actualWidth}×${metrics.actualDepth} mm` },
      { label: 'Grid', value: `${metrics.cols}×${metrics.rows} (${metrics.totalBlocks} cells)` },
      { label: 'Socket', value: `${metrics.socketWidth.toFixed(1)} mm`, accent: 'cyan' },
      { label: 'Block', value: `${metrics.blockWidth.toFixed(2)} mm` },
      { label: 'Cut Angle', value: `${config.cutAngle ?? 25}°` },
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
      heightsSummary: `${config.cutAngle ?? 25}° Angle`,
      presetsSummary: '6 Facet Presets',
      heightsSectionTitle: 'Cut Angles & Base Height',
      presetsSectionTitle: 'Faceted Angle Patterns',
      supportsRandomizer: true,
      supportsInteractiveClick: true,
      supportsExplodedView: true,
      supportsColorPalette: true,
    };
  },
};
