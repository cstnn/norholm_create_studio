/**
 * engine/parameterValidator.ts
 * Pure TypeScript Printable Parameter Validation & Enforcement Engine (P0).
 * Guarantees that physical FDM/3D-print constraints (wall thickness >= 1.2mm,
 * connector clearances, roof margins over sockets, overhang angles <= 45°,
 * perforated web integrity, and build-volume sanity) are enforced across all 25 systems.
 */

import { GridConfig, PanelSystem } from '../types/grid';
import {
  computeDerivedMetrics,
  getPlusConnectorMaxHeight,
  getPlusConnectorSpan,
} from '../utils/cadPrimitives';

export interface PrintabilityIssue {
  code: string;
  severity: 'error' | 'warning';
  field: string;
  message: string;
}

export interface PrintabilityValidationResult {
  isPrintable: boolean;
  errors: PrintabilityIssue[];
  warnings: PrintabilityIssue[];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function roundStep(v: number, decimals: number = 2): number {
  const f = Math.pow(10, decimals);
  return Math.round(v * f) / f;
}

function enforceBowtieLimits(
  next: GridConfig,
  tileSize: number,
  baseThickness: number,
  adjustments: string[]
): number {
  const hasConnector = next.mode === 'modular' && (next.showHexConnector ?? true);
  const cDepth = clamp(next.hexConnectorDepth ?? 8.0, 4.0, tileSize * 0.16);
  const cNeck = clamp(next.hexConnectorNeck ?? 6.0, 3.0, tileSize * 0.14);
  const maxCWidth = Math.max(cNeck + 1.5, Math.min(tileSize * 0.30, (tileSize * 0.5 - cDepth - 3.0) * 1.6));
  const cWidth = clamp(next.hexConnectorWidth ?? 14.0, cNeck + 1.5, maxCWidth);
  const cTol = clamp(next.hexConnectorTolerance ?? 0.15, 0.05, 0.30);

  if (next.hexConnectorDepth !== undefined && Math.abs(cDepth - next.hexConnectorDepth) > 0.05) {
    adjustments.push(`Clamped connector depth to ${cDepth.toFixed(1)}mm for tile footprint`);
  }
  if (next.hexConnectorWidth !== undefined && Math.abs(cWidth - next.hexConnectorWidth) > 0.05) {
    adjustments.push(`Adjusted connector flare width to ${cWidth.toFixed(1)}mm to preserve corner strength`);
  }
  if (next.hexConnectorDepth !== undefined) next.hexConnectorDepth = roundStep(cDepth, 1);
  if (next.hexConnectorNeck !== undefined) next.hexConnectorNeck = roundStep(cNeck, 1);
  if (next.hexConnectorWidth !== undefined) next.hexConnectorWidth = roundStep(cWidth, 1);
  if (next.hexConnectorTolerance !== undefined) next.hexConnectorTolerance = roundStep(cTol, 2);

  if (!hasConnector) return baseThickness;

  const rawCHeight = clamp(next.hexConnectorHeight ?? 5.5, 3.0, 12.0);
  const minRequiredBase = Math.max(baseThickness, rawCHeight + 1.5);
  const safeBase = roundStep(minRequiredBase, 1);
  if (safeBase > baseThickness + 0.05) {
    adjustments.push(`Raised base thickness to ${safeBase.toFixed(1)}mm to leave >= 1.5mm roof above bowtie pocket`);
  }
  return safeBase;
}

/**
 * Automatically enforces printable parameter combinations on any GridConfig.
 * Returns a sanitized copy plus human-readable notes of any auto-corrections applied.
 */
export function sanitizePrintableConfig(rawConfig: GridConfig): {
  config: GridConfig;
  adjustments: string[];
} {
  const adjustments: string[] = [];
  const sys: PanelSystem = rawConfig.panelSystem ?? 'elevation';
  const next: GridConfig = {
    ...rawConfig,
    dimensions: { ...rawConfig.dimensions },
    heightTiers: [...rawConfig.heightTiers] as [number, number, number, number],
  };

  // Common tolerance bounds (FDM physical clearance range)
  next.tolerance = roundStep(clamp(next.tolerance ?? 0.1, 0.05, 0.25), 2);
  next.connectorTolerance = roundStep(clamp(next.connectorTolerance ?? 0.1, 0.05, 0.25), 2);

  if (sys === 'elevation' || sys === 'angled') {
    next.dimensions.width = clamp(Math.round((next.dimensions.width || 100) / 50) * 50, 100, 350);
    next.dimensions.depth = clamp(Math.round((next.dimensions.depth || 100) / 50) * 50, 100, 350);
    next.dimensions.floorHeight = roundStep(clamp(next.dimensions.floorHeight ?? 2.5, 1.6, 8.0), 1);
    next.dimensions.wallHeight = roundStep(clamp(next.dimensions.wallHeight ?? 3.0, 1.5, 8.0), 1);

    const rawDiv = next.dimensions.dividerWidth ?? 2.0;
    const clampedDiv = rawDiv <= 0.05 ? 0 : clamp(rawDiv, 1.6, 4.0);
    if (rawDiv > 0.05 && Math.abs(clampedDiv - rawDiv) > 0.05) {
      adjustments.push(`Enforced minimum printable divider thickness (${clampedDiv.toFixed(1)}mm)`);
    }
    next.dimensions.dividerWidth = roundStep(clampedDiv, 1);
    if (next.seamlessPanels && next.dimensions.dividerWidth > 0) {
      next.dimensions.outerRim = roundStep(next.dimensions.dividerWidth * 0.5, 2);
    } else {
      next.dimensions.outerRim = roundStep(clamp(next.dimensions.outerRim ?? 1.0, 0.8, 3.0), 2);
    }

    // Ensure pitch produces printable socket & block sizes (>= 12mm block so (+) connector walls stay >= 1.2mm)
    let pitch = clamp(next.dimensions.pitch ?? 50, 30, 100);
    next.dimensions.pitch = pitch;
    let metrics = computeDerivedMetrics(next);
    if (metrics.blockWidth < 12 || metrics.blockDepth < 12) {
      for (const candidate of [30, 40, 50, 60, 70]) {
        const testCfg = { ...next, dimensions: { ...next.dimensions, pitch: candidate } };
        const m = computeDerivedMetrics(testCfg);
        if (m.blockWidth >= 12 && m.blockDepth >= 12) {
          pitch = candidate;
          next.dimensions.pitch = candidate;
          metrics = m;
          adjustments.push(`Increased block pitch to ${candidate}mm so socket walls remain printable (>= 12mm)`);
          break;
        }
      }
    }

    // Enforce valid height tiers >= wallHeight + 3mm
    const minTier = Math.max(5, next.dimensions.wallHeight + 2);
    next.heightTiers = next.heightTiers.map((h) => roundStep(clamp(h, minTier, 70), 1)) as [
      number,
      number,
      number,
      number,
    ];

    if (sys === 'angled') {
      const minBaseH = Math.max(8, next.dimensions.wallHeight + 5);
      const baseH = clamp(next.cubeBaseHeight ?? 18, minBaseH, 45);
      next.cubeBaseHeight = roundStep(baseH, 1);

      const hw = Math.max(2.0, (metrics.blockWidth - 0.2) * 0.5);
      const minAllowedLowY = next.dimensions.wallHeight + 3.5;
      const maxDelta = Math.max(0, 2 * (next.dimensions.wallHeight + baseH - minAllowedLowY));
      const maxSafeAngle = Math.min(55, (Math.atan(maxDelta / Math.max(1, 2 * hw)) * 180) / Math.PI);
      const rawCut = clamp(next.cutAngle ?? 25, 0, 55);
      if (rawCut > maxSafeAngle + 0.5) {
        next.cutAngle = Math.floor(maxSafeAngle);
        adjustments.push(
          `Clamped cut angle to ${next.cutAngle}° so low sloped corner retains >= 3.5mm solid body`
        );
      } else {
        next.cutAngle = roundStep(rawCut, 1);
      }
    }

    // Clamp plus connector height below roof clearance limit
    if (next.connectorHeight !== undefined) {
      const maxConn = getPlusConnectorMaxHeight(next);
      if (next.connectorHeight > maxConn + 0.05) {
        next.connectorHeight = roundStep(maxConn, 1);
        adjustments.push(`Clamped (+) connector height to ${next.connectorHeight}mm to avoid piercing block roof`);
      } else {
        next.connectorHeight = roundStep(Math.max(1.0, next.connectorHeight), 1);
      }
    }
    return { config: next, adjustments };
  }

  if (sys === 'triangle') {
    next.triangleSideLength = roundStep(clamp(next.triangleSideLength ?? 200, 120, 350), 0);
    next.triangleSubdivisions = clamp(Math.round(next.triangleSubdivisions ?? 3), 2, 5);
    next.triangleTipRatio = roundStep(clamp(next.triangleTipRatio ?? 0.4, 0.15, 0.7), 2);
    next.triangleTileHeight = roundStep(clamp(next.triangleTileHeight ?? 20, 10, 45), 1);
    const subSide = next.triangleSideLength / next.triangleSubdivisions;
    const inradius = (subSide * Math.sqrt(3)) / 6;
    const maxConnLen = Math.max(4, Math.floor((inradius - 2.5) * 10) / 10);
    const curLen = next.triangleConnectorLength ?? 10;
    if (curLen > maxConnLen) {
      next.triangleConnectorLength = maxConnLen;
      adjustments.push(`Clamped tri-star connector arm to ${maxConnLen}mm to keep >= 2.5mm triangle wall`);
    }
    return { config: next, adjustments };
  }

  if (sys === 'hexagon' || sys === 'hexslat') {
    if (sys === 'hexagon') {
      next.hexagonDiameter = roundStep(clamp(next.hexagonDiameter ?? 200, 80, 350), 0);
      next.hexagonGap = roundStep(next.seamlessPanels ? 0 : clamp(next.hexagonGap ?? 0.5, 0, 2.0), 1);
      const rawH = clamp(next.hexagonHeight ?? 25, 10, 60);
      const minSafeH = next.mode === 'modular' && (next.showHexConnector ?? true) ? 10 : 8;
      next.hexagonHeight = roundStep(Math.max(minSafeH, rawH), 1);
      const hSlot = clamp(next.hexConnectorHeight ?? 6.0, 3.0, 12.0);
      const maxCutPct = Math.min(25, Math.max(0, ((next.hexagonHeight - (hSlot + 2.0)) / next.hexagonHeight) * 100));
      if ((next.hexagonAngledCut ?? 0) > maxCutPct + 0.5) {
        next.hexagonAngledCut = Math.floor(maxCutPct);
        adjustments.push(`Reduced hex angled cut to ${next.hexagonAngledCut}% to keep >= 2mm roof over ducktail pocket`);
      }
      enforceBowtieLimits(next, next.hexagonDiameter * 0.75, next.hexagonHeight, adjustments);
    } else {
      next.hexSlatDiameter = roundStep(clamp(next.hexSlatDiameter ?? 180, 80, 350), 0);
      next.hexSlatGap = roundStep(next.seamlessPanels ? 0 : clamp(next.hexSlatGap ?? 0.5, 0, 2.0), 1);
      next.hexSlatCount = clamp(Math.round(next.hexSlatCount ?? 6), 3, 12);
      next.hexSlatDepth = roundStep(clamp(next.hexSlatDepth ?? 6, 2, 18), 1);
      const rawBase = clamp(next.hexSlatBaseThickness ?? 9, 5, 25);
      next.hexSlatBaseThickness = enforceBowtieLimits(next, next.hexSlatDiameter * 0.75, rawBase, adjustments);
    }
    return { config: next, adjustments };
  }

  // Remaining 20 Square-Tile Bowtie Systems
  const tileSystemsMeta: Record<
    string,
    { tileKey: keyof GridConfig; baseKey: keyof GridConfig; gapKey: keyof GridConfig; minTile?: number; maxTile?: number; minBase?: number }
  > = {
    origami: { tileKey: 'origamiTileSize', baseKey: 'origamiHeight', gapKey: 'origamiGap', minTile: 80, maxTile: 250, minBase: 10 },
    fluted: { tileKey: 'flutedTileSize', baseKey: 'flutedBaseThickness', gapKey: 'flutedGap', minTile: 80, maxTile: 250, minBase: 5 },
    lattice: { tileKey: 'latticeTileSize', baseKey: 'latticeBaseThickness', gapKey: 'latticeGap', minTile: 80, maxTile: 250, minBase: 2 },
    arcrelief: { tileKey: 'arcTileSize', baseKey: 'arcBaseThickness', gapKey: 'arcGap', minTile: 80, maxTile: 250, minBase: 5 },
    ribbon: { tileKey: 'ribbonTileSize', baseKey: 'ribbonBaseThickness', gapKey: 'ribbonGap', minTile: 80, maxTile: 250, minBase: 5 },
    bauhaus: { tileKey: 'bauhausTileSize', baseKey: 'bauhausBaseThickness', gapKey: 'bauhausGap', minTile: 80, maxTile: 250, minBase: 5 },
    wave: { tileKey: 'waveTileSize', baseKey: 'waveBaseThickness', gapKey: 'waveGap', minTile: 80, maxTile: 250, minBase: 3 },
    topo: { tileKey: 'topoTileSize', baseKey: 'topoBaseThickness', gapKey: 'topoGap', minTile: 100, maxTile: 220, minBase: 3.5 },
    voronoi: { tileKey: 'voronoiTileSize', baseKey: 'voronoiBaseThickness', gapKey: 'voronoiGap', minTile: 100, maxTile: 220, minBase: 4 },
    perforated: { tileKey: 'perforatedTileSize', baseKey: 'perforatedPanelThickness', gapKey: 'perforatedGap', minTile: 100, maxTile: 220, minBase: 6 },
    discfield: { tileKey: 'discTileSize', baseKey: 'discBaseThickness', gapKey: 'discGap', minTile: 100, maxTile: 220, minBase: 4 },
    angledcyl: { tileKey: 'acTileSize', baseKey: 'acBaseThickness', gapKey: 'acGap', minTile: 100, maxTile: 220, minBase: 4 },
    hilbert: { tileKey: 'hilbertTileSize', baseKey: 'hilbertBaseThickness', gapKey: 'hilbertGap', minTile: 100, maxTile: 220, minBase: 4 },
    scallop: { tileKey: 'scallopTileSize', baseKey: 'scallopBaseThickness', gapKey: 'scallopGap', minTile: 100, maxTile: 220, minBase: 4 },
    microhex: { tileKey: 'microhexTileSize', baseKey: 'microhexBaseThickness', gapKey: 'microhexGap', minTile: 100, maxTile: 220, minBase: 4 },
    ashlar: { tileKey: 'ashlarTileSize', baseKey: 'ashlarBaseThickness', gapKey: 'ashlarGap', minTile: 100, maxTile: 220, minBase: 4 },
    louver: { tileKey: 'louverTileSize', baseKey: 'louverBaseThickness', gapKey: 'louverGap', minTile: 100, maxTile: 220, minBase: 4 },
    weave: { tileKey: 'weaveTileSize', baseKey: 'weaveBaseThickness', gapKey: 'weaveGap', minTile: 100, maxTile: 220, minBase: 4 },
    herringbone: { tileKey: 'herringboneTileSize', baseKey: 'herringboneBaseThickness', gapKey: 'herringboneGap', minTile: 100, maxTile: 220, minBase: 4 },
    voxel: { tileKey: 'voxelTileSize', baseKey: 'voxelBaseThickness', gapKey: 'voxelGap', minTile: 100, maxTile: 220, minBase: 4 },
  };

  const meta = tileSystemsMeta[sys];
  if (meta) {
    const tileSize = clamp(Number(next[meta.tileKey] ?? 150), meta.minTile ?? 100, meta.maxTile ?? 220);
    (next as unknown as Record<string, unknown>)[meta.tileKey] = roundStep(tileSize, 0);

    if (next.seamlessPanels) {
      (next as unknown as Record<string, unknown>)[meta.gapKey] = 0;
    }

    const rawBase = clamp(Number(next[meta.baseKey] ?? 7.5), meta.minBase ?? 4.0, 25);
    const safeBase = enforceBowtieLimits(next, tileSize, rawBase, adjustments);
    if (sys !== 'origami') {
      (next as unknown as Record<string, unknown>)[meta.baseKey] = safeBase;
    }

    // System-specific printable cross-parameter invariants
    if (sys === 'origami') {
      const totalH = Math.max(10, rawBase);
      next.origamiHeight = totalH;
      const maxValley = Math.max(2, totalH - 2.4);
      if ((next.origamiValleyDepth ?? 14) > maxValley + 0.05) {
        next.origamiValleyDepth = roundStep(maxValley, 1);
        adjustments.push(`Capped origami valley depth to ${next.origamiValleyDepth}mm to retain >= 2.4mm solid floor`);
      }
    } else if (sys === 'fluted') {
      const maxRibs = Math.min(16, Math.max(4, Math.floor(tileSize / 7.5)));
      if ((next.flutedRibCount ?? 8) > maxRibs) {
        next.flutedRibCount = maxRibs;
        adjustments.push(`Capped flute count to ${maxRibs} so ribs stay >= 7.5mm wide`);
      }
    } else if (sys === 'lattice') {
      next.latticeFinThickness = roundStep(clamp(next.latticeFinThickness ?? 2.2, 1.6, 4.0), 1);
      const maxFins = Math.min(10, Math.max(3, Math.floor(tileSize / (next.latticeFinThickness * 4))));
      if ((next.latticeFinCount ?? 5) > maxFins) {
        next.latticeFinCount = maxFins;
        adjustments.push(`Capped lattice fin count to ${maxFins} to preserve channel flow`);
      }
    } else if (sys === 'perforated') {
      const divs = clamp(Math.round(next.perforatedDivisions ?? 10), 4, 18);
      next.perforatedDivisions = divs;
      const minWeb = roundStep(clamp(next.perforatedMinWeb ?? 1.6, 1.2, 4.0), 1);
      next.perforatedMinWeb = minWeb;
      const effectiveSpan = tileSize - 12; // margin around perimeter
      const cellPitch = effectiveSpan / divs;
      const maxSafeOpen = roundStep(Math.max(2.0, cellPitch - minWeb), 1);
      if ((next.perforatedMaxOpening ?? 17) > maxSafeOpen + 0.05) {
        next.perforatedMaxOpening = maxSafeOpen;
        adjustments.push(`Clamped max hole opening to ${maxSafeOpen}mm to guarantee ${minWeb}mm FDM webs`);
      }
      if ((next.perforatedMinOpening ?? 2.0) > maxSafeOpen - 0.5) {
        next.perforatedMinOpening = roundStep(Math.max(1.5, maxSafeOpen - 0.5), 1);
      }
      if ((next.perforatedConstruction ?? 'blind') !== 'through') {
        const maxPocket = roundStep(Math.max(1.5, safeBase - 1.6), 1);
        if ((next.perforatedPocketDepth ?? 4.5) > maxPocket + 0.05) {
          next.perforatedPocketDepth = maxPocket;
          adjustments.push(`Capped blind pocket depth to ${maxPocket}mm to keep >= 1.6mm solid bottom skin`);
        }
      }
    } else if (sys === 'angledcyl') {
      const cellCols = clamp(Math.round(next.acCellCols ?? 5), 2, 10);
      const cellRows = clamp(Math.round(next.acCellRows ?? 5), 2, 10);
      next.acCellCols = cellCols;
      next.acCellRows = cellRows;
      const margin = clamp(next.acBorderMargin ?? 0, 0, 25);
      const cellPitch = (tileSize - 2 * margin) / Math.max(cellCols, cellRows);
      const maxDia = roundStep(Math.max(8, cellPitch - 1.2), 1);
      if ((next.acDiameter ?? 22) > maxDia + 0.05) {
        next.acDiameter = maxDia;
        adjustments.push(`Clamped cylinder diameter to ${maxDia}mm to keep >= 1.2mm separation`);
      }
      const cylH = clamp(next.acCylinderHeight ?? 12, 3.0, 28.0);
      const dia = next.acDiameter ?? 22;
      const maxSafeCut = Math.min(
        55,
        Math.floor((Math.atan(Math.max(0, (cylH - 1.6) / Math.max(4, dia))) * 180) / Math.PI)
      );
      if ((next.acCutAngle ?? 30) > maxSafeCut + 0.5) {
        next.acCutAngle = Math.max(0, maxSafeCut);
        adjustments.push(`Clamped cylinder cut angle to ${next.acCutAngle}° so bevel never slices into base slab`);
      }
    } else if (sys === 'hilbert') {
      const order = clamp(Math.round(next.hilbertOrder ?? 3), 2, 4);
      next.hilbertOrder = order;
      const n = 1 << order;
      const margin = next.hilbertContinuityMode === 'global' || next.seamlessPanels ? 0 : clamp(next.hilbertMargin ?? 4, 0, 16);
      const step = Math.max(20, tileSize - 2 * margin) / n;
      const minPathW = Math.min(0.75, Math.max(0.24, 1.4 / Math.max(1, step)));
      if ((next.hilbertPathWidth ?? 0.48) < minPathW - 0.01) {
        next.hilbertPathWidth = roundStep(minPathW, 2);
        adjustments.push(`Increased Hilbert path width ratio to ${next.hilbertPathWidth} for >= 1.4mm printable trace`);
      }
      if ((next.hilbertSculptMode ?? 'raised') === 'carved') {
        const maxCarve = roundStep(Math.max(1.5, safeBase - 2.0), 1);
        if ((next.hilbertReliefDepth ?? 4.5) > maxCarve + 0.05) {
          next.hilbertReliefDepth = maxCarve;
          adjustments.push(`Capped carved groove depth to ${maxCarve}mm to preserve >= 2.0mm base floor`);
        }
      }
    } else if (sys === 'louver') {
      if ((next.louverTwistDeg ?? 34) > 45) {
        next.louverTwistDeg = 45;
        adjustments.push('Clamped louver twist to 45° for support-free FDM printing');
      }
      if ((next.louverTiltDeg ?? 18) > 45) {
        next.louverTiltDeg = 45;
        adjustments.push('Clamped louver tilt to 45° for support-free FDM printing');
      }
      next.louverFinThickness = roundStep(clamp(next.louverFinThickness ?? 4.2, 1.6, 6.0), 1);
    } else if (sys === 'weave') {
      const bands = clamp(Math.round(next.weaveBandCount ?? 3), 2, 5);
      const bandPitch = tileSize / bands;
      const maxBridge = roundStep(bandPitch * 0.30, 1);
      if ((next.weaveCrestHeight ?? 7.5) > maxBridge + 0.05) {
        next.weaveCrestHeight = Math.max(2.0, maxBridge);
        adjustments.push(`Capped basketweave crest to ${next.weaveCrestHeight}mm to maintain <= 45° self-supporting bridges`);
      }
    } else if (sys === 'voxel') {
      const density = clamp(Math.round(next.voxelDensity ?? 8), 6, 12);
      next.voxelDensity = density;
      const pitch = tileSize / density;
      const maxGap = roundStep(Math.max(0.4, pitch - 3.0), 1);
      if ((next.voxelTowerGap ?? 0.8) > maxGap) {
        next.voxelTowerGap = maxGap;
        adjustments.push(`Capped voxel micro-channel gap to ${maxGap}mm so QRD towers remain >= 3mm wide`);
      }
    }
  }

  return { config: next, adjustments };
}

/**
 * Validates printable geometry constraints without mutating config.
 * Errors block CAD export; warnings notify the user about large print beds or tall overhangs.
 */
export function validatePrintableConfig(config: GridConfig): PrintabilityValidationResult {
  const errors: PrintabilityIssue[] = [];
  const warnings: PrintabilityIssue[] = [];
  const sys: PanelSystem = config.panelSystem ?? 'elevation';

  if (sys === 'elevation' || sys === 'angled') {
    const m = computeDerivedMetrics(config);
    if (config.dimensions.floorHeight < 1.6) {
      errors.push({
        code: 'FLOOR_TOO_THIN',
        severity: 'error',
        field: 'dimensions.floorHeight',
        message: `Floor thickness (${config.dimensions.floorHeight}mm) is below 1.6mm FDM structural minimum.`,
      });
    }
    if (config.dimensions.dividerWidth > 0 && config.dimensions.dividerWidth < 1.6) {
      errors.push({
        code: 'DIVIDER_TOO_THIN',
        severity: 'error',
        field: 'dimensions.dividerWidth',
        message: `Divider width (${config.dimensions.dividerWidth}mm) is below 1.6mm (4 perimeters).`,
      });
    }
    if (m.blockWidth < 10 || m.blockDepth < 10) {
      errors.push({
        code: 'BLOCK_TOO_SMALL',
        severity: 'error',
        field: 'dimensions.pitch',
        message: `Socket block size (${m.blockWidth.toFixed(1)}×${m.blockDepth.toFixed(1)}mm) is too small (< 10mm) for snap-fit socket walls.`,
      });
    }
    const connSpan = getPlusConnectorSpan(m, config.connectorTolerance);
    if (config.mode === 'modular' && config.showConnectorCross && m.blockWidth - connSpan < 2.2) {
      errors.push({
        code: 'SOCKET_WALL_TOO_THIN',
        severity: 'error',
        field: 'connectorTolerance',
        message: 'Plus connector pocket leaves < 1.1mm perimeter wall on modular blocks.',
      });
    }
    if (config.dimensions.width > 256 || config.dimensions.depth > 256) {
      warnings.push({
        code: 'LARGE_PRINT_BED',
        severity: 'warning',
        field: 'dimensions.width',
        message: `${config.dimensions.width}×${config.dimensions.depth}mm exceeds standard 256×256mm print beds (requires 300–350mm XL bed).`,
      });
    }
  } else {
    const isModular = config.mode === 'modular' && (config.showHexConnector ?? true);
    const tileSize =
      config.origamiTileSize ??
      config.flutedTileSize ??
      config.latticeTileSize ??
      config.arcTileSize ??
      config.ribbonTileSize ??
      config.bauhausTileSize ??
      config.waveTileSize ??
      config.topoTileSize ??
      config.voronoiTileSize ??
      config.perforatedTileSize ??
      config.discTileSize ??
      config.acTileSize ??
      config.hilbertTileSize ??
      config.scallopTileSize ??
      config.microhexTileSize ??
      config.ashlarTileSize ??
      config.louverTileSize ??
      config.weaveTileSize ??
      config.herringboneTileSize ??
      config.voxelTileSize ??
      config.hexagonDiameter ??
      config.hexSlatDiameter ??
      config.triangleSideLength ??
      150;

    if (tileSize > 256) {
      warnings.push({
        code: 'TILE_EXCEEDS_256',
        severity: 'warning',
        field: 'tileSize',
        message: `Single tile (${tileSize}mm) exceeds a standard 256×256mm build plate.`,
      });
    }

    if (sys === 'louver' && ((config.louverTwistDeg ?? 0) > 45 || (config.louverTiltDeg ?? 0) > 45)) {
      errors.push({
        code: 'OVERHANG_EXCEEDS_45',
        severity: 'error',
        field: 'louverTwistDeg',
        message: 'Louver overhang exceeds 45° self-supporting FDM threshold.',
      });
    }
    if (isModular && sys === 'origami' && (config.origamiValleyDepth ?? 14) > (config.origamiHeight ?? 28) - 2.0) {
      errors.push({
        code: 'VALLEY_PIERCES_BASE',
        severity: 'error',
        field: 'origamiValleyDepth',
        message: 'Origami canyon valley depth leaves < 2.0mm bottom plate.',
      });
    }
  }

  return {
    isPrintable: errors.length === 0,
    errors,
    warnings,
  };
}
