export type StylePreset = 'woodcut' | 'poster' | 'ink' | 'stencil' | 'halftone';

export type ViewMode = '3d' | '2d' | 'split';

export type CameraPreset = 'iso' | 'top' | 'side';

export type FrameStyle =
  | 'none'
  | 'base-border'
  | 'rear-beveled'
  | 'rear-shadowbox'
  | 'rear-gallery'
  | 'front-tray';

export type RestFootStyle =
  | 'none'
  | 'swivel-wedge'
  | 'hinged-wing'
  | 'twist-pedestal';

export type RestFootMount = 'backplate-boss' | 'adhesive-hub';

export interface RestFootSettings {
  style: RestFootStyle;
  mount: RestFootMount;
  count: 1 | 2;
  tiltDeg: number;
  colorHex: string;
  previewOpen: boolean;
}

export type CropFitMode = 'fit' | 'fill' | 'custom';

export type PreFilterMode = 'bilateral' | 'gaussian' | 'none';

export type TracePrecision = 'standard' | 'high';

export interface TraceSettings {
  preFilterMode: PreFilterMode;
  preFilterStrength: number; // 0..3
  tracePrecision: TracePrecision;
  curveSmoothness: number; // 0..100
  preserveCorners: boolean;
  detailLevel: number; // 0 (Clean Shapes) .. 100 (Fine Lines)
}

export interface ImageCropSettings {
  fitMode: CropFitMode;
  zoom: number;
  panX: number;
  panY: number;
}

export interface ColorBand {
  id: string;
  name: string;
  hex: string;
  layers: number;
  filamentId?: string;
}

export type FilamentProfileId =
  | 'bambu-pla-basic'
  | 'bambu-pla-matte'
  | 'silk-metallic-pla'
  | 'petg-hf';

export interface FilamentSwatch {
  id: string;
  name: string;
  hex: string;
  tdMm?: number;
}

export interface FilamentProfile {
  id: FilamentProfileId;
  name: string;
  vendor: string;
  materialType: 'PLA' | 'PLA Matte' | 'PLA Silk' | 'PETG';
  filamentIdCode: string;
  settingsId: string;
  densityGPerCm3: number;
  swatches: FilamentSwatch[];
}

export interface PrinterBedSplitSettings {
  enabled: boolean;
  bedWidthMm: number; // Max printer bed width (e.g. 256 mm)
  bedHeightMm: number; // Max printer bed depth (e.g. 256 mm)
  purgeReserveMm: number; // Reserved per side/axis for purge tower (default 50 mm)
}

export interface PrintSettings {
  colorCount: number;
  pictureWidthMm: number;
  pictureHeightMm: number;
  aspectLocked: boolean;
  layerHeightMm: number;
  nozzleSizeMm: number;
  baseLayers: number;
  frameStyle: FrameStyle;
  frameWidthMm: number;
  frameClearanceMm: number;
  frameColorHex: string;
  frameShowInPreview: boolean;
  backPlateEnabled: boolean;
  backPlateThicknessMm: number;
  backPlateColorHex: string;
  frontTrayFrameHeightMm?: number;
  frontTrayBackThicknessMm?: number;
  restFoot: RestFootSettings;
  trace: TraceSettings;
  bedSplit: PrinterBedSplitSettings;
  materialProfileId?: FilamentProfileId;
}

export interface ImageGuardrailInfo {
  originalWidth: number;
  originalHeight: number;
  decodedWidth: number;
  decodedHeight: number;
  fileBytes: number;
  wasDownsampled: boolean;
  note: string | null;
}

export interface FeatureBandWarning {
  bandIndex: number;
  bandName: string;
  hex: string;
  subNozzleRegions: number;
  isolatedCells: number;
  smallestFeatureMm: number;
}

export interface FeatureDiagnostics {
  nozzleSizeMm: number;
  minRecommendedFeatureMm: number;
  cellSizeMm: number;
  totalSubNozzleRegions: number;
  totalIsolatedCells: number;
  hasWarnings: boolean;
  bandWarnings: FeatureBandWarning[];
}

export interface BandMaterialUsage {
  bandIndex: number;
  name: string;
  hex: string;
  volumeCm3: number;
  grams: number;
  meters: number;
  layers: number;
}

export interface MaterialEstimate {
  bands: BandMaterialUsage[];
  frameGrams: number;
  frameMeters: number;
  backPlateGrams: number;
  backPlateMeters: number;
  standGrams: number;
  standMeters: number;
  totalGrams: number;
  totalMeters: number;
  estimatedPrintMinutes: number;
  filamentDensityGPerCm3: number;
  materialType: string;
}

export interface ExportValidationReport {
  valid: boolean;
  checkedMeshes: number;
  totalTriangles: number;
  openEdgeCount: number;
  nonManifoldEdgeCount: number;
  negativeVolumeCount: number;
  plateCount: number;
  colorSlotCount: number;
  errors: string[];
  warnings: string[];
}

export interface ProcessingStatus {
  active: boolean;
  jobId: number;
  stage: string;
  progress: number; // 0..100
  cancelled: boolean;
}

export interface BandGeometryData {
  bandIndex: number;
  id: string;
  name: string;
  hex: string;
  zStartMm: number;
  zEndMm: number;
  layerStart: number;
  layerEnd: number;
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  triangleCount: number;
  coveragePct: number;
}

export interface FrameGeometryData {
  style: FrameStyle;
  name: string;
  hex: string;
  outerWidthMm: number;
  outerHeightMm: number;
  innerWindowWidthMm: number;
  innerWindowHeightMm: number;
  pocketWidthMm: number;
  pocketHeightMm: number;
  pocketDepthMm: number;
  totalHeightMm: number;
  lipHeightMm: number;
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  triangleCount: number;
}

export interface BackPlateGeometryData {
  name: string;
  hex: string;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  hasIntegratedBoss?: boolean;
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  triangleCount: number;
}

export interface StandPartGeometryData {
  id: string;
  name: string;
  plateName: string;
  hex: string;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  previewTransform: {
    xMm: number;
    yMm: number;
    zMm: number;
    rotX: number;
    rotY: number;
    rotZ: number;
  };
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  triangleCount: number;
}

export interface PictureTileData {
  tileIndex: number;
  col: number;
  row: number;
  cols: number;
  rows: number;
  label: string;
  originXMm: number;
  originYMm: number;
  widthMm: number;
  heightMm: number;
  bandGeometries: BandGeometryData[];
  backPlateGeometry: BackPlateGeometryData | null;
}

export interface StarterArtwork {
  id: string;
  title: string;
  colorCount: number;
  stylePreset: StylePreset;
  svg: string;
  colors: Array<{ name: string; hex: string; layers: number }>;
  rationale: string;
}
