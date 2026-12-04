import {
  FRAME_FINISHES,
  LAYER_HEIGHT_OPTIONS,
  LOCATION_PRESETS,
  NUDGE_STEPS_METERS,
  type CompassRoseConfig,
  type CoordinateBadgeConfig,
  type DimensionsConfig,
  type ElevationBandPaletteId,
  type FrameConfig,
  type FrameFinishId,
  type FrameProfile,
  type FrameStyle,
  type LayerHeightMm,
  type LayerStyleConfig,
  type MapLocation,
  type MapShape,
  type NameplateFontId,
  type NudgeStepMeters,
  type Orientation,
  type Print3mfOptions,
  type RestFootMount,
  type RestFootStyle,
  type RestFootTiltDeg,
  type RoadStyle,
  type TerrainMode,
  type TileSplitCount,
} from '../types/map';

export const DEFAULT_LOCATION: MapLocation = {
  queryText: 'Chicago Loop, IL',
  displayName: 'Chicago Loop',
  lat: 41.8825,
  lng: -87.6345,
  source: 'sample',
};

export const DEFAULT_DIMENSIONS: DimensionsConfig = {
  presetId: '200x200',
  mapShape: 'rectangle',
  cornerRadiusMm: 16,
  widthMm: 200,
  heightMm: 200,
  aspectLocked: false,
  orientation: 'portrait',
  coverageMeters: 1200,
  layerHeightMm: 0.2,
  baseLayers: 8,
  baseThicknessMm: 1.6,
  cropBufferMm: 2.8,
  heightScale: 1.0,
  terrainMode: 'flat',
  terrainExaggeration: 1.8,
  terrainStepCount: 7,
  tileSplitCols: 1,
  tileSplitRows: 1,
  tileAlignmentKeys: true,
  explodeFactor: 0,
  layerSnapEnabled: true,
  enforceMinRoadWidth: true,
  capTallBuildings: false,
  maxBuildingHeightMm: 20,
  simplifyForPrint: false,
};

export const DEFAULT_LAYERS: LayerStyleConfig = {
  baseColor: '#c7c3b9',
  buildingsVisible: true,
  buildingColor: '#9ea79f',
  waterVisible: true,
  waterColored: true,
  waterColor: '#2e93c9',
  parksVisible: true,
  parksColored: true,
  parksColor: '#6c9a76',
  roadsStyle: 'raised',
  roadsColored: true,
  roadColor: '#dcdad2',
  contourRingsEnabled: false,
  contourColor: '#2b2d31',
  elevationBandsEnabled: false,
  elevationBandPalette: 'alpine',
};

export const DEFAULT_FRAME: FrameConfig = {
  enabled: true,
  style: 'rear-beveled',
  profile: 'mitered',
  borderWidthMm: 16,
  frameClearanceMm: 0.35,
  frameDepthMm: 16,
  frameThicknessMm: 0,
  frameColorHex: '#1c1d20',
  showInPreview: true,
  backPlateEnabled: true,
  backplateThicknessMm: 2.0,
  backPlateColorHex: '#1c1d20',
  keyholeEnabled: false,
  finish: 'matte-black',
  restFoot: {
    style: 'none',
    mount: 'backplate-boss',
    count: 1,
    tiltDeg: 15,
    previewOpen: true,
    colorHex: '#1c1d20',
  },
  nameplate: {
    enabled: false,
    text: 'CHICAGO LOOP',
    showCoordinatesSubtitle: false,
    subtitleText: '',
    font: 'sans',
    fontSizeMm: 5.5,
    textHeightMm: 1.6,
    textColor: '#f4f4f0',
    pocketDepthMm: 1.6,
  },
  compassRose: {
    enabled: false,
    position: 'top-right',
  },
  coordinateBadge: {
    enabled: false,
  },
};

export const DEFAULT_PRINT_3MF_OPTIONS: Print3mfOptions = {
  disablePrimeTower: false,
  lightningInfillAndOneWallTop: false,
  coarseBaseLayerHeight: false,
  singleWallArachne: false,
  fastLayerAndSpeed: false,
};

export interface NormalizedConfigResult {
  location: MapLocation;
  activePresetId: string | null;
  dimensions: DimensionsConfig;
  layers: LayerStyleConfig;
  frame: FrameConfig;
  includeFrameSeparatePlate3mf: boolean;
  print3mfOptions: Print3mfOptions;
  nudgeStepMeters: NudgeStepMeters;
  migratedNotes: string[];
  defaultedKeys: string[];
}

type UnknownRecord = Record<string, unknown>;

function isPlainObject(v: unknown): v is UnknownRecord {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function pickEnum<T extends string | number>(
  raw: unknown,
  allowed: readonly T[],
  fallback: T,
  key: string,
  defaultedKeys: string[],
): T {
  if (allowed.includes(raw as T)) {
    return raw as T;
  }
  if (raw !== undefined) {
    defaultedKeys.push(key);
  }
  return fallback;
}

function pickNum(
  raw: unknown,
  min: number,
  max: number,
  fallback: number,
  key: string,
  defaultedKeys: string[],
): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(min, Math.min(max, raw));
  }
  if (raw !== undefined) {
    defaultedKeys.push(key);
  }
  return fallback;
}

function pickBool(raw: unknown, fallback: boolean): boolean {
  return typeof raw === 'boolean' ? raw : fallback;
}

function pickStr(raw: unknown, fallback: string): string {
  return typeof raw === 'string' ? raw : fallback;
}

function pickHex(
  raw: unknown,
  fallback: string,
  key: string,
  defaultedKeys: string[],
): string {
  if (typeof raw === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw.trim())) {
    return raw.trim();
  }
  if (raw !== undefined) {
    defaultedKeys.push(key);
  }
  return fallback;
}

function migrateFrameStyle(
  rawFrame: UnknownRecord,
  migratedNotes: string[],
  defaultedKeys: string[],
): FrameStyle {
  const validStyles: readonly FrameStyle[] = [
    'none',
    'base-border',
    'rear-beveled',
    'rear-shadowbox',
    'rear-gallery',
    'front-tray',
  ];
  const rawStyle = rawFrame.style;
  if (typeof rawStyle === 'string') {
    if (validStyles.includes(rawStyle as FrameStyle)) {
      return rawStyle as FrameStyle;
    }
    // Deprecated style aliases from older schema versions
    const aliasMap: Record<string, FrameStyle> = {
      beveled: 'rear-beveled',
      shadowbox: 'rear-shadowbox',
      gallery: 'rear-gallery',
      tray: 'front-tray',
      mitered: 'rear-beveled',
      thin: 'rear-beveled',
      border: 'base-border',
    };
    const mapped = aliasMap[rawStyle.toLowerCase()];
    if (mapped) {
      migratedNotes.push(`frame.style (${rawStyle} -> ${mapped})`);
      return mapped;
    }
    defaultedKeys.push('frame.style');
    return DEFAULT_FRAME.style;
  }

  // Legacy pre-style schema using frame.enabled + frame.profile
  if (rawFrame.enabled === false) {
    migratedNotes.push('frame.enabled -> frame.style');
    return 'none';
  }
  if (rawFrame.profile === 'gallery') {
    migratedNotes.push('frame.profile -> frame.style');
    return 'rear-gallery';
  }
  if (rawFrame.profile === 'mitered' || rawFrame.profile === 'thin') {
    migratedNotes.push('frame.profile -> frame.style');
    return 'rear-beveled';
  }

  defaultedKeys.push('frame.style');
  return DEFAULT_FRAME.style;
}

/**
 * Normalizes a persisted or uploaded JSON config object, migrating deprecated
 * keys/enum aliases and falling back to safe defaults for missing or invalid fields.
 */
export function normalizeConfigPayload(
  parsedRaw: unknown,
  options: {
    fallbackLocation?: MapLocation;
    resetExplodeOnLoad?: boolean;
  } = {},
): NormalizedConfigResult {
  if (!isPlainObject(parsedRaw)) {
    throw new Error('Configuration must be a valid JSON object.');
  }

  const hasKnownSection =
    isPlainObject(parsedRaw.dimensions) ||
    isPlainObject(parsedRaw.layers) ||
    isPlainObject(parsedRaw.frame) ||
    isPlainObject(parsedRaw.location) ||
    isPlainObject(parsedRaw.print3mfOptions);

  if (!hasKnownSection) {
    throw new Error('JSON does not contain recognized CartoForm configuration fields.');
  }

  const migratedNotes: string[] = [];
  const defaultedKeys: string[] = [];

  const fallbackLoc = options.fallbackLocation ?? DEFAULT_LOCATION;
  const rawLoc = isPlainObject(parsedRaw.location) ? parsedRaw.location : null;
  let location: MapLocation = { ...fallbackLoc };
  if (rawLoc) {
    const latOk =
      typeof rawLoc.lat === 'number' && Number.isFinite(rawLoc.lat) && rawLoc.lat >= -85 && rawLoc.lat <= 85;
    const lngOk =
      typeof rawLoc.lng === 'number' && Number.isFinite(rawLoc.lng) && rawLoc.lng >= -180 && rawLoc.lng <= 180;
    const rawDisplay =
      pickStr(rawLoc.displayName, '') ||
      pickStr(rawLoc.label, '') ||
      pickStr(rawLoc.name, '') ||
      fallbackLoc.displayName;
    if (rawLoc.label !== undefined && rawLoc.displayName === undefined) {
      migratedNotes.push('location.label -> location.displayName');
    }
    const source = pickEnum(
      rawLoc.source,
      ['sample', 'nominatim', 'coords', 'preset'] as const,
      latOk && lngOk ? 'coords' : fallbackLoc.source,
      'location.source',
      defaultedKeys,
    );
    if (!latOk || !lngOk) {
      defaultedKeys.push('location.coordinates');
    }
    location = {
      lat: latOk ? (rawLoc.lat as number) : fallbackLoc.lat,
      lng: lngOk ? (rawLoc.lng as number) : fallbackLoc.lng,
      displayName: rawDisplay.trim() || fallbackLoc.displayName,
      queryText: pickStr(rawLoc.queryText, rawDisplay).trim() || fallbackLoc.queryText,
      source,
    };
  } else {
    defaultedKeys.push('location');
  }

  let activePresetId: string | null = null;
  if (typeof parsedRaw.activePresetId === 'string') {
    const exists = LOCATION_PRESETS.some((p) => p.id === parsedRaw.activePresetId);
    if (exists) {
      activePresetId = parsedRaw.activePresetId;
    } else {
      defaultedKeys.push('activePresetId');
    }
  }

  // Dimensions + migrations (tileSplit -> tileSplitCols/Rows, shape -> mapShape, etc.)
  const rawDims = isPlainObject(parsedRaw.dimensions) ? parsedRaw.dimensions : {};
  if (!isPlainObject(parsedRaw.dimensions)) defaultedKeys.push('dimensions');

  const rawShape = rawDims.mapShape ?? rawDims.shape;
  if (rawDims.shape !== undefined && rawDims.mapShape === undefined) {
    migratedNotes.push('dimensions.shape -> dimensions.mapShape');
  }
  const mapShape = pickEnum<MapShape>(
    rawShape,
    ['rectangle', 'rounded-square', 'circle', 'hexagon'],
    DEFAULT_DIMENSIONS.mapShape,
    'dimensions.mapShape',
    defaultedKeys,
  );

  const layerHeightMm = pickEnum<LayerHeightMm>(
    rawDims.layerHeightMm,
    LAYER_HEIGHT_OPTIONS,
    DEFAULT_DIMENSIONS.layerHeightMm,
    'dimensions.layerHeightMm',
    defaultedKeys,
  );

  const baseLayers =
    typeof rawDims.baseLayers === 'number' && Number.isFinite(rawDims.baseLayers)
      ? Math.max(1, Math.min(12, Math.round(rawDims.baseLayers)))
      : Math.max(
          1,
          Math.min(
            12,
            Math.round(
              pickNum(
                rawDims.baseThicknessMm,
                0.4,
                4.0,
                DEFAULT_DIMENSIONS.baseThicknessMm,
                'dimensions.baseThicknessMm',
                defaultedKeys,
              ) / layerHeightMm,
            ),
          ),
        );

  const legacySplitRaw = rawDims.tileSplit ?? rawDims.splitGrid;
  if (legacySplitRaw !== undefined && (rawDims.tileSplitCols === undefined || rawDims.tileSplitRows === undefined)) {
    migratedNotes.push('dimensions.tileSplit -> tileSplitCols/Rows');
  }
  const legacySplit = pickEnum<TileSplitCount>(
    legacySplitRaw,
    [1, 2, 3],
    DEFAULT_DIMENSIONS.tileSplitCols,
    'dimensions.tileSplit',
    defaultedKeys,
  );

  const tileSplitCols = pickEnum<TileSplitCount>(
    rawDims.tileSplitCols ?? legacySplit,
    [1, 2, 3],
    DEFAULT_DIMENSIONS.tileSplitCols,
    'dimensions.tileSplitCols',
    defaultedKeys,
  );
  const tileSplitRows = pickEnum<TileSplitCount>(
    rawDims.tileSplitRows ?? legacySplit,
    [1, 2, 3],
    DEFAULT_DIMENSIONS.tileSplitRows,
    'dimensions.tileSplitRows',
    defaultedKeys,
  );

  const widthMm = Math.round(
    pickNum(rawDims.widthMm, 100, 1000, DEFAULT_DIMENSIONS.widthMm, 'dimensions.widthMm', defaultedKeys),
  );
  const heightMm = Math.round(
    pickNum(rawDims.heightMm, 100, 1000, DEFAULT_DIMENSIONS.heightMm, 'dimensions.heightMm', defaultedKeys),
  );
  const orientation = pickEnum<Orientation>(
    rawDims.orientation,
    ['portrait', 'landscape'],
    widthMm > heightMm ? 'landscape' : 'portrait',
    'dimensions.orientation',
    defaultedKeys,
  );
  const terrainMode = pickEnum<TerrainMode>(
    rawDims.terrainMode ?? rawDims.terrainType,
    ['flat', 'smooth', 'stepped'],
    DEFAULT_DIMENSIONS.terrainMode,
    'dimensions.terrainMode',
    defaultedKeys,
  );
  if (rawDims.terrainType !== undefined && rawDims.terrainMode === undefined) {
    migratedNotes.push('dimensions.terrainType -> terrainMode');
  }

  const dimensions: DimensionsConfig = {
    presetId: pickStr(rawDims.presetId, DEFAULT_DIMENSIONS.presetId),
    mapShape,
    cornerRadiusMm: Math.round(
      pickNum(rawDims.cornerRadiusMm, 4, 32, DEFAULT_DIMENSIONS.cornerRadiusMm, 'dimensions.cornerRadiusMm', defaultedKeys),
    ),
    widthMm,
    heightMm,
    aspectLocked: pickBool(rawDims.aspectLocked, DEFAULT_DIMENSIONS.aspectLocked),
    orientation,
    coverageMeters: Math.round(
      pickNum(rawDims.coverageMeters, 200, 25000, DEFAULT_DIMENSIONS.coverageMeters, 'dimensions.coverageMeters', defaultedKeys),
    ),
    layerHeightMm,
    baseLayers,
    baseThicknessMm: Number((baseLayers * layerHeightMm).toFixed(2)),
    cropBufferMm: pickNum(rawDims.cropBufferMm, 0, 5, DEFAULT_DIMENSIONS.cropBufferMm, 'dimensions.cropBufferMm', defaultedKeys),
    heightScale: pickNum(rawDims.heightScale, 0.2, 4.0, DEFAULT_DIMENSIONS.heightScale, 'dimensions.heightScale', defaultedKeys),
    terrainMode,
    terrainExaggeration: pickNum(
      rawDims.terrainExaggeration,
      0.5,
      4.0,
      DEFAULT_DIMENSIONS.terrainExaggeration,
      'dimensions.terrainExaggeration',
      defaultedKeys,
    ),
    terrainStepCount: Math.round(
      pickNum(
        rawDims.terrainStepCount,
        4,
        14,
        DEFAULT_DIMENSIONS.terrainStepCount,
        'dimensions.terrainStepCount',
        defaultedKeys,
      ),
    ),
    tileSplitCols,
    tileSplitRows,
    tileAlignmentKeys: pickBool(rawDims.tileAlignmentKeys, DEFAULT_DIMENSIONS.tileAlignmentKeys),
    explodeFactor: options.resetExplodeOnLoad
      ? 0
      : pickNum(rawDims.explodeFactor, 0, 1, DEFAULT_DIMENSIONS.explodeFactor, 'dimensions.explodeFactor', defaultedKeys),
    layerSnapEnabled: pickBool(rawDims.layerSnapEnabled, DEFAULT_DIMENSIONS.layerSnapEnabled),
    enforceMinRoadWidth: pickBool(rawDims.enforceMinRoadWidth, DEFAULT_DIMENSIONS.enforceMinRoadWidth),
    capTallBuildings: pickBool(rawDims.capTallBuildings, DEFAULT_DIMENSIONS.capTallBuildings),
    maxBuildingHeightMm: pickNum(
      rawDims.maxBuildingHeightMm,
      8,
      60,
      DEFAULT_DIMENSIONS.maxBuildingHeightMm,
      'dimensions.maxBuildingHeightMm',
      defaultedKeys,
    ),
    simplifyForPrint: pickBool(rawDims.simplifyForPrint, DEFAULT_DIMENSIONS.simplifyForPrint),
  };

  // Layers
  const rawLayers = isPlainObject(parsedRaw.layers) ? parsedRaw.layers : {};
  if (!isPlainObject(parsedRaw.layers)) defaultedKeys.push('layers');

  let roadsStyleRaw = rawLayers.roadsStyle;
  if (roadsStyleRaw === undefined && rawLayers.roadsVisible === false) {
    roadsStyleRaw = 'off';
    migratedNotes.push('layers.roadsVisible -> layers.roadsStyle');
  }

  const layers: LayerStyleConfig = {
    baseColor: pickHex(rawLayers.baseColor, DEFAULT_LAYERS.baseColor, 'layers.baseColor', defaultedKeys),
    buildingsVisible: pickBool(rawLayers.buildingsVisible, DEFAULT_LAYERS.buildingsVisible),
    buildingColor: pickHex(rawLayers.buildingColor, DEFAULT_LAYERS.buildingColor, 'layers.buildingColor', defaultedKeys),
    waterVisible: pickBool(rawLayers.waterVisible, DEFAULT_LAYERS.waterVisible),
    waterColored: pickBool(rawLayers.waterColored, DEFAULT_LAYERS.waterColored),
    waterColor: pickHex(rawLayers.waterColor, DEFAULT_LAYERS.waterColor, 'layers.waterColor', defaultedKeys),
    parksVisible: pickBool(rawLayers.parksVisible, DEFAULT_LAYERS.parksVisible),
    parksColored: pickBool(rawLayers.parksColored, DEFAULT_LAYERS.parksColored),
    parksColor: pickHex(rawLayers.parksColor, DEFAULT_LAYERS.parksColor, 'layers.parksColor', defaultedKeys),
    roadsStyle: pickEnum<RoadStyle>(
      roadsStyleRaw,
      ['raised', 'engraved', 'off'],
      DEFAULT_LAYERS.roadsStyle,
      'layers.roadsStyle',
      defaultedKeys,
    ),
    roadsColored: pickBool(rawLayers.roadsColored, DEFAULT_LAYERS.roadsColored),
    roadColor: pickHex(rawLayers.roadColor, DEFAULT_LAYERS.roadColor, 'layers.roadColor', defaultedKeys),
    contourRingsEnabled: pickBool(rawLayers.contourRingsEnabled, DEFAULT_LAYERS.contourRingsEnabled),
    contourColor: pickHex(rawLayers.contourColor, DEFAULT_LAYERS.contourColor, 'layers.contourColor', defaultedKeys),
    elevationBandsEnabled: pickBool(rawLayers.elevationBandsEnabled, DEFAULT_LAYERS.elevationBandsEnabled),
    elevationBandPalette: pickEnum<ElevationBandPaletteId>(
      rawLayers.elevationBandPalette,
      ['alpine', 'terracotta', 'coastal', 'monochrome'],
      DEFAULT_LAYERS.elevationBandPalette,
      'layers.elevationBandPalette',
      defaultedKeys,
    ),
  };

  // Frame + sub-sections
  const rawFrame = isPlainObject(parsedRaw.frame) ? parsedRaw.frame : {};
  if (!isPlainObject(parsedRaw.frame)) defaultedKeys.push('frame');

  const mergedEffectiveH =
    dimensions.mapShape === 'circle' || dimensions.mapShape === 'hexagon'
      ? dimensions.widthMm
      : dimensions.heightMm;
  const overFrameLimit = Math.max(dimensions.widthMm, mergedEffectiveH) > 350;

  const finish = pickEnum<FrameFinishId>(
    rawFrame.finish,
    ['matte-black', 'satin-charcoal', 'walnut', 'natural-oak', 'off-white'],
    DEFAULT_FRAME.finish,
    'frame.finish',
    defaultedKeys,
  );
  const style = migrateFrameStyle(rawFrame, migratedNotes, defaultedKeys);
  const profile = pickEnum<FrameProfile>(
    rawFrame.profile,
    ['mitered', 'gallery', 'thin'],
    DEFAULT_FRAME.profile,
    'frame.profile',
    defaultedKeys,
  );

  const rawRestFoot = isPlainObject(rawFrame.restFoot) ? rawFrame.restFoot : {};
  const restFootStyle = pickEnum<RestFootStyle>(
    rawRestFoot.style,
    ['none', 'swivel-wedge', 'hinged-wing', 'twist-pedestal'],
    DEFAULT_FRAME.restFoot.style,
    'frame.restFoot.style',
    defaultedKeys,
  );
  let restFootMount = pickEnum<RestFootMount>(
    rawRestFoot.mount,
    ['backplate-boss', 'adhesive-hub'],
    DEFAULT_FRAME.restFoot.mount,
    'frame.restFoot.mount',
    defaultedKeys,
  );
  if (style === 'front-tray' && restFootMount !== 'adhesive-hub') {
    restFootMount = 'adhesive-hub';
    migratedNotes.push('front-tray mount -> adhesive-hub');
  }

  const rawNameplate = isPlainObject(rawFrame.nameplate) ? rawFrame.nameplate : {};
  const rawCompass = isPlainObject(rawFrame.compassRose) ? rawFrame.compassRose : {};
  const rawBadge = isPlainObject(rawFrame.coordinateBadge) ? rawFrame.coordinateBadge : {};

  // Handle legacy casing variants for backPlateEnabled / backplateThicknessMm
  const rawBackPlateEnabled = rawFrame.backPlateEnabled ?? rawFrame.backplateEnabled;
  const rawBackPlateThick = rawFrame.backplateThicknessMm ?? rawFrame.backPlateThicknessMm;

  const frame: FrameConfig = {
    enabled: overFrameLimit ? false : style !== 'none',
    style,
    profile,
    borderWidthMm: Math.round(
      pickNum(rawFrame.borderWidthMm, 3, 24, DEFAULT_FRAME.borderWidthMm, 'frame.borderWidthMm', defaultedKeys),
    ),
    frameClearanceMm: pickNum(
      rawFrame.frameClearanceMm,
      0.15,
      0.8,
      DEFAULT_FRAME.frameClearanceMm,
      'frame.frameClearanceMm',
      defaultedKeys,
    ),
    frameDepthMm: pickNum(rawFrame.frameDepthMm, 6, 40, DEFAULT_FRAME.frameDepthMm, 'frame.frameDepthMm', defaultedKeys),
    frameThicknessMm: pickNum(
      rawFrame.frameThicknessMm,
      0,
      55,
      DEFAULT_FRAME.frameThicknessMm,
      'frame.frameThicknessMm',
      defaultedKeys,
    ),
    frameColorHex: pickHex(
      rawFrame.frameColorHex,
      FRAME_FINISHES[finish]?.hex ?? DEFAULT_FRAME.frameColorHex,
      'frame.frameColorHex',
      defaultedKeys,
    ),
    showInPreview: pickBool(rawFrame.showInPreview, DEFAULT_FRAME.showInPreview),
    backPlateEnabled: pickBool(rawBackPlateEnabled, DEFAULT_FRAME.backPlateEnabled),
    backplateThicknessMm: pickNum(
      rawBackPlateThick,
      2.0,
      3.0,
      DEFAULT_FRAME.backplateThicknessMm,
      'frame.backplateThicknessMm',
      defaultedKeys,
    ),
    backPlateColorHex: pickHex(
      rawFrame.backPlateColorHex,
      DEFAULT_FRAME.backPlateColorHex,
      'frame.backPlateColorHex',
      defaultedKeys,
    ),
    keyholeEnabled: pickBool(rawFrame.keyholeEnabled, DEFAULT_FRAME.keyholeEnabled),
    finish,
    restFoot: {
      style: restFootStyle,
      mount: restFootMount,
      count: pickEnum<1 | 2>(rawRestFoot.count, [1, 2], DEFAULT_FRAME.restFoot.count, 'frame.restFoot.count', defaultedKeys),
      tiltDeg: pickEnum<RestFootTiltDeg>(
        rawRestFoot.tiltDeg,
        [10, 15, 20],
        DEFAULT_FRAME.restFoot.tiltDeg,
        'frame.restFoot.tiltDeg',
        defaultedKeys,
      ),
      previewOpen: pickBool(rawRestFoot.previewOpen, DEFAULT_FRAME.restFoot.previewOpen),
      colorHex: pickHex(
        rawRestFoot.colorHex,
        DEFAULT_FRAME.restFoot.colorHex,
        'frame.restFoot.colorHex',
        defaultedKeys,
      ),
    },
    nameplate: {
      enabled: pickBool(rawNameplate.enabled, DEFAULT_FRAME.nameplate.enabled),
      text: pickStr(rawNameplate.text, location.displayName.toUpperCase() || DEFAULT_FRAME.nameplate.text),
      showCoordinatesSubtitle: pickBool(
        rawNameplate.showCoordinatesSubtitle,
        DEFAULT_FRAME.nameplate.showCoordinatesSubtitle,
      ),
      subtitleText: pickStr(rawNameplate.subtitleText, DEFAULT_FRAME.nameplate.subtitleText),
      font: pickEnum<NameplateFontId>(
        rawNameplate.font,
        ['sans', 'condensed', 'serif', 'mono'],
        DEFAULT_FRAME.nameplate.font,
        'frame.nameplate.font',
        defaultedKeys,
      ),
      fontSizeMm: pickNum(
        rawNameplate.fontSizeMm,
        3.5,
        10.0,
        DEFAULT_FRAME.nameplate.fontSizeMm,
        'frame.nameplate.fontSizeMm',
        defaultedKeys,
      ),
      textHeightMm: pickNum(
        rawNameplate.textHeightMm,
        1.0,
        3.0,
        DEFAULT_FRAME.nameplate.textHeightMm,
        'frame.nameplate.textHeightMm',
        defaultedKeys,
      ),
      textColor: pickHex(
        rawNameplate.textColor,
        DEFAULT_FRAME.nameplate.textColor,
        'frame.nameplate.textColor',
        defaultedKeys,
      ),
      pocketDepthMm: pickNum(
        rawNameplate.pocketDepthMm,
        1.0,
        2.4,
        DEFAULT_FRAME.nameplate.pocketDepthMm,
        'frame.nameplate.pocketDepthMm',
        defaultedKeys,
      ),
    },
    compassRose: {
      enabled: pickBool(rawCompass.enabled, DEFAULT_FRAME.compassRose.enabled),
      position: pickEnum<CompassRoseConfig['position']>(
        rawCompass.position,
        ['top-right', 'top-center'],
        DEFAULT_FRAME.compassRose.position,
        'frame.compassRose.position',
        defaultedKeys,
      ),
    },
    coordinateBadge: {
      enabled: pickBool(rawBadge.enabled, DEFAULT_FRAME.coordinateBadge.enabled),
    } satisfies CoordinateBadgeConfig,
  };

  const rawPrintOpts = isPlainObject(parsedRaw.print3mfOptions) ? parsedRaw.print3mfOptions : {};
  const print3mfOptions: Print3mfOptions = {
    disablePrimeTower: pickBool(rawPrintOpts.disablePrimeTower, DEFAULT_PRINT_3MF_OPTIONS.disablePrimeTower),
    lightningInfillAndOneWallTop: pickBool(
      rawPrintOpts.lightningInfillAndOneWallTop,
      DEFAULT_PRINT_3MF_OPTIONS.lightningInfillAndOneWallTop,
    ),
    coarseBaseLayerHeight: pickBool(
      rawPrintOpts.coarseBaseLayerHeight,
      DEFAULT_PRINT_3MF_OPTIONS.coarseBaseLayerHeight,
    ),
    singleWallArachne: pickBool(rawPrintOpts.singleWallArachne, DEFAULT_PRINT_3MF_OPTIONS.singleWallArachne),
    fastLayerAndSpeed: pickBool(rawPrintOpts.fastLayerAndSpeed, DEFAULT_PRINT_3MF_OPTIONS.fastLayerAndSpeed),
  };

  const includeFrameSeparatePlate3mf = pickBool(parsedRaw.includeFrameSeparatePlate3mf, true);
  const nudgeStepMeters = pickEnum<NudgeStepMeters>(
    parsedRaw.nudgeStepMeters,
    NUDGE_STEPS_METERS,
    100,
    'nudgeStepMeters',
    defaultedKeys,
  );

  return {
    location,
    activePresetId,
    dimensions,
    layers,
    frame,
    includeFrameSeparatePlate3mf,
    print3mfOptions,
    nudgeStepMeters,
    migratedNotes,
    defaultedKeys,
  };
}

export function parseImportedConfigJson(
  jsonText: string,
  fallbackLocation?: MapLocation,
): NormalizedConfigResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Could not parse configuration file: invalid JSON syntax.');
  }
  return normalizeConfigPayload(parsed, {
    fallbackLocation,
    resetExplodeOnLoad: false,
  });
}
