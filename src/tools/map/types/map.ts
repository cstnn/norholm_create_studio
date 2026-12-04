export type CameraPreset = 'iso' | 'top' | 'angle' | 'reset';

export type DockTab = 'format' | 'layers' | 'frame' | 'export';

export type Orientation = 'portrait' | 'landscape';

export type MapShape = 'rectangle' | 'rounded-square' | 'circle' | 'hexagon';

export type TerrainMode = 'flat' | 'smooth' | 'stepped';

export type TileSplitCount = 1 | 2 | 3;
export type TileSplitGrid = TileSplitCount;

export type ElevationBandPaletteId = 'alpine' | 'terracotta' | 'coastal' | 'monochrome';

export type RoadStyle = 'raised' | 'engraved' | 'off';

export type LayerHeightMm = 0.08 | 0.12 | 0.16 | 0.20 | 0.24;

export const LAYER_HEIGHT_OPTIONS: LayerHeightMm[] = [0.08, 0.12, 0.16, 0.20, 0.24];

export type FrameProfile = 'mitered' | 'gallery' | 'thin';

export type FrameStyle =
  | 'none'
  | 'base-border'
  | 'rear-beveled'
  | 'rear-shadowbox'
  | 'rear-gallery'
  | 'front-tray';

export type RestFootStyle = 'none' | 'swivel-wedge' | 'hinged-wing' | 'twist-pedestal';

export type RestFootMount = 'backplate-boss' | 'adhesive-hub';

export type RestFootTiltDeg = 10 | 15 | 20;

export interface RestFootConfig {
  style: RestFootStyle;
  mount: RestFootMount;
  count: 1 | 2;
  tiltDeg: RestFootTiltDeg;
  previewOpen: boolean;
  colorHex: string;
}

export type NameplateFontId = 'sans' | 'condensed' | 'serif' | 'mono';

export type NudgeDirection = 'N' | 'S' | 'E' | 'W';

export const NUDGE_STEPS_METERS = [50, 100, 250] as const;
export type NudgeStepMeters = (typeof NUDGE_STEPS_METERS)[number];

export type FrameFinishId =
  | 'matte-black'
  | 'satin-charcoal'
  | 'walnut'
  | 'natural-oak'
  | 'off-white';

export interface MapLocation {
  queryText: string;
  displayName: string;
  lat: number;
  lng: number;
  source: 'sample' | 'nominatim' | 'coords' | 'preset';
}

export interface FrameSizePreset {
  id: string;
  label: string;
  shortLabel: string;
  widthMm: number;
  heightMm: number;
  category: 'frame' | 'bed' | 'custom';
}

export interface DimensionsConfig {
  presetId: string;
  mapShape: MapShape;
  cornerRadiusMm: number; // 4 to 32 mm for rounded-square
  widthMm: number;
  heightMm: number;
  aspectLocked: boolean;
  orientation: Orientation;
  coverageMeters: number;
  layerHeightMm: LayerHeightMm; // 0.08 .. 0.24 mm
  baseLayers: number; // 1 .. 12 layers
  baseThicknessMm: number; // synced from baseLayers * layerHeightMm
  cropBufferMm: number; // 0 to 5 mm border inset so relief never clips the frame
  heightScale: number;
  terrainMode: TerrainMode;
  terrainExaggeration: number; // 0.5 to 4.0
  terrainStepCount: number; // 4 to 14 stepped topo layers
  tileSplitCols: TileSplitCount; // 1, 2, or 3 columns along width (X)
  tileSplitRows: TileSplitCount; // 1, 2, or 3 rows along height (Z)
  tileAlignmentKeys: boolean; // Include underside spline joiners when split > 1x1
  explodeFactor: number; // 0 to 1
  layerSnapEnabled: boolean; // Snap vertical thicknesses to layerHeightMm multiples
  enforceMinRoadWidth: boolean; // Ensure >= 0.45 mm road width for 0.4 mm nozzle
  capTallBuildings: boolean; // Soft-knee skyscraper height compression to slash Z layers
  maxBuildingHeightMm: number; // 12 to 45 mm soft relief cap when capTallBuildings is enabled
  simplifyForPrint: boolean; // 0.4 mm nozzle polygon simplification & sub-nozzle culling
}

export interface LayerStyleConfig {
  baseColor: string;
  buildingsVisible: boolean;
  buildingColor: string;
  waterVisible: boolean;
  waterColored: boolean;
  waterColor: string;
  parksVisible: boolean;
  parksColored: boolean;
  parksColor: string;
  roadsStyle: RoadStyle;
  roadsColored: boolean;
  roadColor: string;
  contourRingsEnabled: boolean;
  contourColor: string;
  elevationBandsEnabled: boolean;
  elevationBandPalette: ElevationBandPaletteId;
}

export interface NameplateConfig {
  enabled: boolean;
  text: string;
  showCoordinatesSubtitle: boolean;
  subtitleText: string; // Empty = auto-formatted lat/lng coordinates
  font: NameplateFontId;
  fontSizeMm: number; // 3.5 to 10.0 mm
  textHeightMm: number; // 1.0 to 3.0 mm raised
  textColor: string;
  pocketDepthMm: number; // 1.0 to 2.0 mm frame pocket depth
}

export interface CompassRoseConfig {
  enabled: boolean;
  position: 'top-right' | 'top-center';
}

export interface CoordinateBadgeConfig {
  enabled: boolean;
}

export interface FrameConfig {
  enabled: boolean;
  style: FrameStyle;
  profile: FrameProfile; // Kept for legacy fallback reference
  borderWidthMm: number; // 3..24 mm (base-border), 6..24 mm (rear-*)
  frameClearanceMm: number; // 0.15..0.80 mm step 0.05 (default 0.35 mm)
  frameDepthMm: number;
  frameThicknessMm: number; // 0 = auto compact fit; >0 sets target total frame height (mm) up to 55 mm
  frameColorHex: string;
  showInPreview: boolean;
  backPlateEnabled: boolean;
  backplateThicknessMm: number; // 2.0 to 3.0 mm separate recessed back plate
  backPlateColorHex: string;
  keyholeEnabled: boolean; // Optional hanging keyhole cut in back plate top side
  finish: FrameFinishId;
  restFoot: RestFootConfig;
  nameplate: NameplateConfig;
  compassRose: CompassRoseConfig;
  coordinateBadge: CoordinateBadgeConfig;
}

export interface Print3mfOptions {
  disablePrimeTower: boolean;
  lightningInfillAndOneWallTop: boolean;
  coarseBaseLayerHeight: boolean;
  singleWallArachne: boolean;
  fastLayerAndSpeed: boolean;
}

export type Point2D = [number, number]; // [x, y] in local meters relative to center

export interface PolygonFeature {
  id: string;
  outer: Point2D[];
  holes?: Point2D[][];
}

export interface BuildingFeature extends PolygonFeature {
  heightMeters: number;
  minHeightMeters: number;
}

export interface PolylineFeature {
  id: string;
  points: Point2D[];
  widthMeters: number;
}

export interface ElevationGrid {
  gridSize: number;
  halfWidthMeters: number;
  halfHeightMeters: number;
  valuesMeters: Float32Array; // Relative meters >= 0 above minElevationMeters
  minElevationMeters: number;
  maxElevationMeters: number;
  sourceLabel: string;
}

export interface NormalizedMapData {
  centerLat: number;
  centerLng: number;
  halfWidthMeters: number;
  halfHeightMeters: number;
  buildings: BuildingFeature[];
  water: PolygonFeature[];
  parks: PolygonFeature[];
  roads: PolylineFeature[];
  elevationGrid?: ElevationGrid;
  sourceLabel: string;
  dedupedTileFeatures?: number;
}

export interface ModelStats {
  buildingCount: number;
  waterCount: number;
  parkCount: number;
  roadCount: number;
  clampedRoadCount: number;
  dedupedTileFeatures: number;
  triangleCount: number;
  outerWidthMm: number;
  outerHeightMm: number;
  outerDepthMm: number;
  maxBuildingTopMm: number;
  culledMicroFeatures: number;
  nameplateWidthMm?: number;
  nameplateHeightMm?: number;
  minElevationMeters?: number;
  maxElevationMeters?: number;
  terrainPeakMm?: number;
  elevationBandCount?: number;
  tileCount?: number;
  tileWidthMm?: number;
  tileHeightMm?: number;
  pocketWidthMm?: number;
  pocketHeightMm?: number;
  pocketDepthMm?: number;
  frontWindowWidthMm?: number;
  frontWindowHeightMm?: number;
  minFrameThicknessMm?: number;
  frameTotalHeightMm?: number;
  mapPeakHeightMm?: number;
  restFootLengthMm?: number;
  restFootStandoffMm?: number;
  restFootBossCount?: number;
}

export interface LocationPreset {
  id: string;
  label: string;
  subtitle: string;
  lat: number;
  lng: number;
  recommendedSpanMeters: number;
  recommendedTerrainMode?: TerrainMode;
  useSampleOnInit?: boolean;
}

export const FRAME_SIZE_PRESETS: FrameSizePreset[] = [
  { id: '150x150', label: '150 × 150 mm (6×6")', shortLabel: '150×150', widthMm: 150, heightMm: 150, category: 'frame' },
  { id: '180x180', label: '180 × 180 mm (Mini Bed)', shortLabel: '180×180', widthMm: 180, heightMm: 180, category: 'bed' },
  { id: '200x200', label: '200 × 200 mm (8×8")', shortLabel: '200×200', widthMm: 200, heightMm: 200, category: 'frame' },
  { id: '200x250', label: '200 × 250 mm (8×10")', shortLabel: '200×250', widthMm: 200, heightMm: 250, category: 'frame' },
  { id: '210x297', label: '210 × 297 mm (A4)', shortLabel: 'A4', widthMm: 210, heightMm: 297, category: 'frame' },
  { id: '240x300', label: '240 × 300 mm (Gallery)', shortLabel: '240×300', widthMm: 240, heightMm: 300, category: 'frame' },
  { id: '256x256', label: '256 × 256 mm (Print Bed)', shortLabel: '256×256', widthMm: 256, heightMm: 256, category: 'bed' },
  { id: '300x350', label: '300 × 350 mm (Large)', shortLabel: '300×350', widthMm: 300, heightMm: 350, category: 'frame' },
  { id: 'custom', label: 'Custom Dimensions', shortLabel: 'Custom', widthMm: 200, heightMm: 200, category: 'custom' },
];

export const FRAME_SWATCHES = [
  { id: 'matte-black', label: 'Matte Black', hex: '#1c1d20' },
  { id: 'satin-charcoal', label: 'Satin Charcoal', hex: '#34373c' },
  { id: 'graphite', label: 'Graphite Slate', hex: '#4b5059' },
  { id: 'walnut', label: 'Dark Walnut', hex: '#543927' },
  { id: 'natural-oak', label: 'Natural Oak', hex: '#c29b6f' },
  { id: 'off-white', label: 'Gallery White', hex: '#f0efe9' },
  { id: 'brass', label: 'Warm Brass', hex: '#c8a24b' },
  { id: 'sage', label: 'Architectural Sage', hex: '#6c9a76' },
];

export const LOCATION_PRESETS: LocationPreset[] = [
  {
    id: 'chicago-loop',
    label: 'Chicago Loop',
    subtitle: 'Willis Tower & Riverwalk',
    lat: 41.8825,
    lng: -87.6345,
    recommendedSpanMeters: 1200,
    useSampleOnInit: true,
  },
  {
    id: 'manhattan-midtown',
    label: 'Manhattan',
    subtitle: 'Central Park South & Midtown',
    lat: 40.7644,
    lng: -73.9745,
    recommendedSpanMeters: 1400,
  },
  {
    id: 'paris-seine',
    label: 'Paris',
    subtitle: 'Île de la Cité & Seine',
    lat: 48.8548,
    lng: 2.3465,
    recommendedSpanMeters: 1300,
  },
  {
    id: 'venice-canal',
    label: 'Venice',
    subtitle: 'Grand Canal & San Marco',
    lat: 45.4342,
    lng: 12.3388,
    recommendedSpanMeters: 1100,
  },
  {
    id: 'tokyo-shibuya',
    label: 'Tokyo',
    subtitle: 'Shibuya & Yoyogi Edge',
    lat: 35.6619,
    lng: 139.7005,
    recommendedSpanMeters: 1200,
  },
  {
    id: 'san-francisco',
    label: 'San Francisco',
    subtitle: 'Nob Hill & Embarcadero',
    lat: 37.7918,
    lng: -122.4068,
    recommendedSpanMeters: 1600,
    recommendedTerrainMode: 'smooth',
  },
];

export const WATER_SWATCHES = [
  { id: 'azure', label: 'Azure Acrylic', hex: '#2e93c9' },
  { id: 'deep-navy', label: 'Deep Navy', hex: '#1b4965' },
  { id: 'glacier', label: 'Glacier Blue', hex: '#72b6d9' },
  { id: 'teal', label: 'Harbor Teal', hex: '#2a7b88' },
];

export const PARK_SWATCHES = [
  { id: 'sage', label: 'Architectural Sage', hex: '#6c9a76' },
  { id: 'forest', label: 'Botanical Forest', hex: '#386641' },
  { id: 'moss', label: 'Muted Moss', hex: '#84a98c' },
  { id: 'olive', label: 'Warm Olive', hex: '#7f8c5a' },
];

export const BUILDING_SWATCHES = [
  { id: 'arch-white', label: 'Architectural White', hex: '#f4f4f0' },
  { id: 'warm-ivory', label: 'Warm Ivory', hex: '#ebe6dc' },
  { id: 'charcoal', label: 'Graphite Slate', hex: '#3a3d42' },
  { id: 'terracotta', label: 'Terracotta Clay', hex: '#c87a5e' },
];

export const ROAD_SWATCHES = [
  { id: 'warm-stone', label: 'Architectural Stone', hex: '#dcdad2' },
  { id: 'asphalt', label: 'Asphalt Slate', hex: '#4b5059' },
  { id: 'charcoal', label: 'Deep Charcoal', hex: '#26282d' },
  { id: 'sandstone', label: 'Warm Sandstone', hex: '#c5b79c' },
];

export const ELEVATION_BAND_PALETTES: Record<
  ElevationBandPaletteId,
  { label: string; colors: string[] }
> = {
  alpine: {
    label: 'Alpine Slate',
    colors: ['#dad7ce', '#b7b3a8', '#8c8a82', '#64635e', '#f2f1ec'],
  },
  terracotta: {
    label: 'Terracotta Canyon',
    colors: ['#eadbc8', '#d9ae84', '#c87a5e', '#994e38', '#f5ede2'],
  },
  coastal: {
    label: 'Coastal Sage',
    colors: ['#e5e0cf', '#adc19e', '#769a76', '#4c6e54', '#d9d8cf'],
  },
  monochrome: {
    label: 'Architectural Stone',
    colors: ['#f4f4f0', '#dfded8', '#c4c3bc', '#a6a59e', '#86857f'],
  },
};

export const CONTOUR_SWATCHES = [
  { id: 'charcoal', label: 'Graphite Ink', hex: '#2b2d31' },
  { id: 'white', label: 'Crisp Chalk', hex: '#f7f6f2' },
  { id: 'brass', label: 'Warm Brass', hex: '#c8a24b' },
  { id: 'copper', label: 'Terra Bronze', hex: '#b3664b' },
];

export const FRAME_FINISHES: Record<
  FrameFinishId,
  { label: string; hex: string; roughness: number; metalness: number; woodGrain?: boolean }
> = {
  'matte-black': { label: 'Matte Black', hex: '#1c1d20', roughness: 0.62, metalness: 0.05 },
  'satin-charcoal': { label: 'Satin Charcoal', hex: '#34373c', roughness: 0.48, metalness: 0.14 },
  walnut: { label: 'Dark Walnut', hex: '#543927', roughness: 0.58, metalness: 0.02, woodGrain: true },
  'natural-oak': { label: 'Natural Oak', hex: '#c29b6f', roughness: 0.64, metalness: 0.02, woodGrain: true },
  'off-white': { label: 'Gallery White', hex: '#f0efe9', roughness: 0.55, metalness: 0.02 },
};

export const NAMEPLATE_FONTS: Array<{ id: NameplateFontId; label: string }> = [
  { id: 'sans', label: 'Sans' },
  { id: 'condensed', label: 'Narrow' },
  { id: 'serif', label: 'Serif' },
  { id: 'mono', label: 'Mono' },
];

export const NAMEPLATE_TEXT_SWATCHES = [
  { id: 'arch-white', label: 'Architectural White', hex: '#f4f4f0' },
  { id: 'brass', label: 'Brushed Brass', hex: '#d4af37' },
  { id: 'matte-black', label: 'Matte Black', hex: '#1c1d20' },
  { id: 'copper', label: 'Copper Clay', hex: '#c87a5e' },
];
