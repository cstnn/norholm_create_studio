/**
 * Types and interfaces for the Parametric 3D Modular Grid Generator
 */

export type AppMode = 'standard' | 'modular';
export type ToolMode = 'height' | 'paint' | 'pattern' | 'inspect' | 'angle';
export type CameraPreset = 'iso' | 'top' | 'front' | 'side';
export type ColorAssignmentMode = 'by-height' | 'by-angle' | 'random' | 'manual';
export type LatticePatternType = 'diagonal' | 'chevron' | 'arc' | 'straight';
export type ArcReliefPatternType = 'quarter' | 'twin' | 'arch' | 'straight';
export type ArcRibProfile = 'rounded' | 'beveled' | 'fluted';
export type RibbonPatternType = 'ribbon' | 'fan' | 'split' | 'straight';
export type RibbonGrooveProfile = 'rounded' | 'vcut' | 'square';
export type BauhausShapeType =
  | 'circle'
  | 'semicircle'
  | 'quarter'
  | 'triangle'
  | 'rectangle'
  | 'bars';
export type WaveContinuityMode = 'global' | 'rotatable';
export type WaveType = 'sine' | 'cosine' | 'multi' | 'ripple' | 'cross';
export type WaveReliefStyle = 'raised' | 'recessed' | 'symmetric' | 'layered';
export type WaveSiblingPattern = 'diagonal' | 'ripple' | 'cross' | 'flow';
export type WaveSplitMode = 'unified' | 'elevation';
export type TopoPeakLayout = 'single' | 'multiple' | 'ridge' | 'radial';
export type TopoSymmetry = 'none' | 'mirrored' | 'radial';
export type TopoBoundaryMode = 'clipped' | 'fade';
export type TopoFalloff = 'linear' | 'smooth' | 'sharper';
export type TopoEdgeProfile = 'vertical' | 'chamfer';
export type TopoSplitMode = 'unified' | 'elevation';
export type VoronoiContinuityMode = 'global' | 'rotatable';
export type VoronoiSiblingPattern = 'shard' | 'canyon' | 'basalt' | 'organic';
export type VoronoiCellStyle = 'planar' | 'stepped' | 'smooth';
export type VoronoiEdgeMode = 'sharp' | 'chamfer' | 'rounded';
export type VoronoiHeightDist = 'linear' | 'ease-in' | 'ease-out' | 'custom';
export type VoronoiSplitMode = 'unified' | 'elevation';
export type PerforatedShape = 'circle' | 'square' | 'triangle';
export type PerforatedGradientType = 'linear' | 'radial' | 'corner';
export type PerforatedConstruction = 'blind' | 'through' | 'variable';
export type PerforatedContinuityMode = 'rotatable' | 'global';
export type PerforatedSiblingPattern = 'diagonal' | 'corner' | 'radial' | 'split';
export type PerforatedSplitMode = 'unified' | 'elevation';
export type DiscFieldGridType = 'orthogonal' | 'staggered' | 'brick' | 'loose';
export type DiscFieldTopProfile = 'flat' | 'chamfered' | 'domed';
export type DiscFieldContinuityMode = 'rotatable' | 'global';
export type DiscFieldSiblingPattern = 'composed' | 'accent' | 'clustered' | 'cadence';
export type DiscFieldSplitMode = 'unified' | 'elevation';
export type AngledCylContinuityMode = 'rotatable' | 'global';
export type AngledCylSiblingPattern = 'uniform' | 'chevron' | 'spiral' | 'radial';
export type AngledCylSplitMode = 'unified' | 'elevation';

// Universal AMS Split Mode for legacy solid-slab systems
export type LegacyAmsSplitMode = 'unified' | 'elevation';

// 1. Hilbert Curve Relief
export type HilbertContinuityMode = 'global' | 'rotatable';
export type HilbertSiblingPattern = 'hilbert' | 'corner-loop' | 'double-u' | 'straight-u';
export type HilbertSculptMode = 'raised' | 'carved';
export type HilbertProfile = 'rounded' | 'beveled' | 'flat';

// 2. Concave Scallop & Bead Fluting
export type ScallopDirection = 'vertical' | 'horizontal' | 'diagonal' | 'chevron';

// 3. Basalt / Micro-Hex Column Array
export type MicroHexTopStyle = 'flat' | 'angled' | 'cup';

// 5. Kinetic Twisted Louver Blades
export type LouverEnvelope = 'wave' | 'dome' | 'linear';

// 6. Interlocking Over-Under Basketweave
export type WeaveContinuityMode = 'rotatable' | 'global';
export type WeaveSiblingPattern = 'basket' | 'corner' | 'crossing' | 'diagonal';
export type WeaveProfile = 'crowned' | 'beveled';

// 7. Accordion Herringbone & Chevron Pleats
export type HerringbonePattern = 'chevron' | 'herringbone' | 'diamond' | 'vertical';

// 9. Stepped Micro-Voxel Canyon (QRD Diffuser)
export type VoxelAlgoMode = 'qrd' | 'skyline' | 'canyon' | 'spiral';

export type PanelSystem =
  | 'elevation'
  | 'angled'
  | 'triangle'
  | 'hexagon'
  | 'origami'
  | 'fluted'
  | 'hexslat'
  | 'lattice'
  | 'arcrelief'
  | 'ribbon'
  | 'bauhaus'
  | 'wave'
  | 'topo'
  | 'voronoi'
  | 'perforated'
  | 'discfield'
  | 'angledcyl'
  | 'hilbert'
  | 'scallop'
  | 'microhex'
  | 'ashlar'
  | 'louver'
  | 'weave'
  | 'herringbone'
  | 'voxel';

export interface GridDimensions {
  width: number;        // 100mm to 350mm (increments of 50mm)
  depth: number;        // 100mm to 350mm (increments of 50mm)
  pitch: number;        // Nominal block pitch (30mm, 40mm, 50mm, 60mm, 70mm)
  outerRim: number;     // Rim width (default 2mm so two adjacent panels tile at 4mm)
  dividerWidth: number; // Rib divider width (max 4mm, default 4mm)
  wallHeight: number;   // Divider and rim height (default 3mm)
  floorHeight: number;  // Bottom plate thickness (default 2.5mm)
}

export interface CellData {
  id: string;
  col: number;
  row: number;
  heightTier: number; // 0, 1, 2, 3 (indexes into heightTiers array)
  angleDirection?: number; // 0: 0° (+X), 1: 90° (+Z), 2: 180° (-X), 3: 270° (-Z)
  patternType?: LatticePatternType; // For Truchet Fin Lattice system
  arcPattern?: ArcReliefPatternType; // For Concentric Arc Relief system
  ribbonPattern?: RibbonPatternType; // For Fluted Ribbon Tracks system
  bauhausShape?: BauhausShapeType;   // For Geometric Relief Blocks system
  bauhausNx?: number;                // Normalized X center [0..1]
  bauhausNy?: number;                // Normalized Y center [0..1]
  bauhausSize?: number;              // Normalized size scale [0.4..1.4]
  bauhausRelief?: number;            // Raised height override above base (mm)
  bauhausBarCount?: number;          // Parallel bars count (2..6)
  wavePattern?: WaveSiblingPattern;  // For Parametric Wave Field Rotatable mode
  voronoiPattern?: VoronoiSiblingPattern; // For Voronoi Terrain Rotatable sibling mode
  perforatedPattern?: PerforatedSiblingPattern; // For Perforated Gradient Rotatable sibling mode
  discPattern?: DiscFieldSiblingPattern;       // For Parametric Disc Field Rotatable sibling mode
  angledCylPattern?: AngledCylSiblingPattern;  // For Angled Cylinder Array Rotatable sibling mode
  hilbertPattern?: HilbertSiblingPattern;      // For Hilbert Curve Relief Rotatable sibling mode
  weavePattern?: WeaveSiblingPattern;          // For Basketweave Rotatable sibling mode
  isUpTriangle?: boolean;  // For triangle system: true = points UP (Δ), false = points DOWN (∇)
  color: string;
  active: boolean;    // For modular mode: whether block is inserted
}

export interface GridConfig {
  panelSystem?: PanelSystem;   // 'elevation' | 'angled' | 'triangle' | 'hexagon' | 'origami' | 'fluted' | 'hexslat' | 'lattice' | 'arcrelief' | 'ribbon'
  mode: AppMode;
  seamlessPanels?: boolean;    // Enforce flush zero-gap & cross-panel continuous transitions across adjacent panels
  dimensions: GridDimensions;
  tolerance: number;           // 0.05mm to 0.25mm (gap per socket edge)
  connectorTolerance: number;  // 0.05mm to 0.25mm (gap for the plus (+) connector hole)
  showConnectorCross: boolean; // Plus (+) / Tri-star connector in center of each socket
  connectorHeight?: number;    // Plus (+) connector height slider (1mm to 70% of min cube size)
  heightTiers: [number, number, number, number]; // 4 heights in mm (default 18, 25, 32, 40mm)
  enableTier2?: boolean;       // When false, 1 single uniform height is active (default)
  enableTier3: boolean;        // Allow deactivating Tier 3
  enableTier4: boolean;        // Allow deactivating Tier 4
  // Angled Cut System parameters:
  cutAngle?: number;           // 0 to 55 degrees top cut angle (default 25°)
  cubeBaseHeight?: number;     // Nominal height before top cut (default 18mm)
  anglePatternPreset?: string; // 'checker' | 'chevron' | 'spiral' | 'pyramid' | 'uniform' | 'random'
  // Hexagon System parameters (Prismatic Hexagonal Panel):
  hexagonLayout?: number;         // Honeycomb layout count: 1, 3, 7 (rosette), or 10 (staggered cluster)
  hexagonGap?: number;            // Seam reveal gap between neighboring hexagons 0 to 2mm (default 0.5mm)
  hexagonStyle?: 'flat' | 'amorfic' | 'origami' | 'concave'; // 'flat' OR 'amorfic' (sculptural faceted origami)
  hexagonDiameter?: number;       // Size selector: 80 to 350mm (max width 350mm)
  hexagonHeight?: number;         // Nominal panel height (15 to 60mm, default 25mm)
  hexagonAngledCut?: number;      // Angled-cut percentage: 0 to 25% (default 10%)
  hexagonCutAngleDir?: number;    // Direction angle for angled cut in degrees (0, 60, 120, 180, 240, 300)
  showHexConnector?: boolean;     // Option for dual duck tail connector on sides (|><|)
  hexConnectorDepth?: number;     // Pocket depth into side (default 8mm)
  hexConnectorWidth?: number;     // Ducktail base width inside pocket (default 14mm)
  hexConnectorNeck?: number;      // Ducktail neck width at seam edge (default 6mm)
  hexConnectorHeight?: number;    // Height of ducktail slot from bottom (default 6mm)
  hexConnectorTolerance?: number; // Clearance tolerance for smooth fit (default 0.15mm)
  // Origami Tessellation System parameters:
  origamiGridSize?: number;       // 1..4 (1x1 to 4x4 grid matrix, default 3)
  origamiTileSize?: number;       // 80 to 250mm per square tile (default 150mm)
  origamiHeight?: number;         // Total tile height 10 to 60mm (default 28mm)
  origamiValleyDepth?: number;    // Interior canyon valley depth 2 to 50mm (default 14mm)
  origamiGap?: number;            // Seam reveal gap between sibling tiles 0 to 2mm (default 0.4mm)
  // Fluted Wedge Acoustic Tile System parameters:
  flutedGridSize?: number;        // 1..4 (1x1 to 4x4 grid matrix, default 2)
  flutedTileSize?: number;        // 80 to 250mm per square tile (default 150mm)
  flutedRibCount?: number;        // 4 to 16 parallel triangular flutes (default 8)
  flutedRidgeDepth?: number;      // Peak-to-valley rib depth 3 to 25mm (default 10mm)
  flutedBaseThickness?: number;   // Solid thickness beneath deepest valley 5 to 25mm (default 9mm)
  flutedWedgeAngle?: number;      // Optional lengthwise wedge taper angle 0 to 15° (default 0°)
  flutedGap?: number;             // Seam reveal gap between sibling tiles 0 to 2mm (default 0.3mm)
  // Hexagonal Slatted Tile System parameters (2-Half Mirrored):
  hexSlatLayout?: number;         // Honeycomb layout count: 1, 3, 7 (rosette), or 10 (staggered cluster)
  hexSlatDiameter?: number;       // Corner-to-corner outer diameter 80 to 350mm (default 180mm)
  hexSlatCount?: number;          // Horizontal slats per half 3 to 12 (default 6)
  hexSlatDepth?: number;          // Slat rib depth 2 to 18mm (default 6mm)
  hexSlatBaseThickness?: number;  // Solid thickness beneath valleys 5 to 25mm (default 9mm)
  hexSlatGap?: number;            // Sibling honeycomb seam reveal gap 0 to 2mm (default 0.5mm)
  // Truchet Fin Lattice Tile System parameters:
  latticeCols?: number;           // 1..6 tile columns (default 4)
  latticeRows?: number;           // 1..4 tile rows (default 2)
  latticeTileSize?: number;       // 80 to 250mm square tile size (default 140mm)
  latticeGap?: number;            // Seam reveal gap between tiles 0 to 2.0mm (default 0.4mm)
  latticeBackingMode?: 'open' | 'solid'; // Hollow open-frame grille vs solid backing plate
  latticeFinCount?: number;       // Edge fin ports per side 3 to 10 (default 5)
  latticeFinThickness?: number;   // Fin rib wall thickness 1.6 to 4.0mm (default 2.2mm)
  latticeFinHeight?: number;      // Fin depth 10 to 35mm (default 20mm)
  latticeBaseThickness?: number;  // Backing plate thickness in Solid mode 2 to 12mm (default 4mm)
  latticeActivePattern?: LatticePatternType; // Active pattern brush for Pattern mode
  latticeConnectorArmLen?: number;    // Corner cross arm reach into tile 6 to 18mm (default 11mm)
  latticeConnectorArmWidth?: number;  // Corner cross arm width 3 to 8mm (default 4.4mm)
  latticeConnectorHeight?: number;    // Corner pocket height 3 to 12mm (default 6mm)
  latticeConnectorTolerance?: number; // Fit clearance tolerance 0.05 to 0.30mm (default 0.15mm)
  // Concentric Arc Relief Tile System parameters:
  arcCols?: number;                   // 1..6 tile columns (default 4)
  arcRows?: number;                   // 1..4 tile rows (default 3)
  arcTileSize?: number;               // 80 to 250mm square tile size (default 140mm)
  arcGap?: number;                    // Seam reveal gap between tiles 0 to 2.0mm (default 0.4mm)
  arcRibCount?: number;               // Concentric rib count per edge 3 to 7 (default 4)
  arcRibDepth?: number;               // Relief rib projection depth 2 to 10mm (default 4.5mm)
  arcBaseThickness?: number;          // Solid backing slab thickness 5 to 18mm (default 8mm)
  arcRibProfile?: ArcRibProfile;      // 'rounded' | 'beveled' | 'fluted'
  arcGrooveRatio?: number;            // Recessed channel width ratio 0.15 to 0.50 (default 0.28)
  arcActivePattern?: ArcReliefPatternType; // Active motif brush for Pattern mode
  // Fluted Ribbon Tracks Tile System parameters:
  ribbonCols?: number;                // 1..6 tile columns (default 4)
  ribbonRows?: number;                // 1..4 tile rows (default 4)
  ribbonTileSize?: number;            // 80 to 250mm square tile size (default 140mm)
  ribbonGap?: number;                 // Seam reveal gap between tiles 0 to 2.0mm (default 0.4mm)
  ribbonTrackWidth?: number;          // Track width ratio 0.40 to 0.85 (default 0.56)
  ribbonGrooveCount?: number;         // Fine groove cycles across full tile width 8 to 28 (default 16)
  ribbonAmplitude?: number;           // Groove amplitude / relief depth 1.0 to 6.0mm (default 2.4mm)
  ribbonBandStep?: number;            // Pedestal step height above recessed stone base 0.5 to 5.0mm (default 2.0mm)
  ribbonBaseThickness?: number;       // Solid stone slab base thickness 5 to 18mm (default 8mm)
  ribbonGrooveProfile?: RibbonGrooveProfile; // 'rounded' | 'vcut' | 'square'
  ribbonActivePattern?: RibbonPatternType; // Active motif brush for Pattern mode
  // Geometric Relief Blocks (Bauhaus Normalized Primitives) parameters:
  bauhausCols?: number;                // 1..6 tile columns (default 4)
  bauhausRows?: number;                // 1..4 tile rows (default 4)
  bauhausTileSize?: number;            // 80 to 250mm square tile size (default 150mm)
  bauhausGap?: number;                 // Seam reveal gap between tiles 0 to 2.0mm (default 0.4mm)
  bauhausBaseThickness?: number;       // Solid stone backing slab thickness 5 to 18mm (default 8mm)
  bauhausRelief?: number;              // Default raised block relief height 2 to 16mm (default 8mm)
  bauhausBevel?: number;               // Top edge bevel chamfer 0 to 2.0mm (default 0.8mm)
  bauhausBaseColor?: string;           // Two-tone AMS backing slab filament color
  bauhausActiveShape?: BauhausShapeType; // Active primitive brush for Pattern mode
  bauhausSelectedCellId?: string;      // Currently selected tile in Primitive Editor
  // Parametric Wave Field Tile System parameters:
  waveCols?: number;                   // 1..6 tile columns (default 3)
  waveRows?: number;                   // 1..4 tile rows (default 3)
  waveTileSize?: number;               // 80 to 250mm square tile size (default 150mm)
  waveGap?: number;                    // Seam reveal gap between tiles 0 to 2.0mm (default 0.4mm)
  waveContinuityMode?: WaveContinuityMode; // 'global' continuous wall field vs 'rotatable' sibling motifs
  waveType?: WaveType;                 // 'sine' | 'cosine' | 'multi' | 'ripple' | 'cross'
  waveReliefStyle?: WaveReliefStyle;   // 'raised' | 'recessed' | 'symmetric' | 'layered'
  waveAmplitude?: number;              // Height difference 0.5 to 8.0mm (default 4.0mm)
  waveFrequency?: number;              // Cycles per tile 1.0 to 10.0 (default 3.0)
  waveDirection?: number;              // Wave angle 0 to 180° (default 30°)
  wavePhase?: number;                  // Phase offset 0 to 360° (default 45°)
  waveSmoothness?: number;             // 0.0 (crisp raised bands) to 1.0 (smooth rolling wave), default 0.8
  waveRandomness?: number;             // 0.0 to 1.0 coherent organic variation (default 0.2)
  waveSeed?: number;                   // Deterministic noise seed (default 101)
  waveBaseThickness?: number;          // Flat structural backing thickness 3.0 to 15.0mm (default 7.0mm)
  waveSplitMode?: WaveSplitMode;       // 'unified' solid vs 'elevation' two-tone base+crest split
  waveBaseColor?: string;              // Backing slab AMS filament color in split mode
  waveActivePattern?: WaveSiblingPattern; // Active rotatable motif brush for Pattern mode
  // Topographic Contours (Continuous Procedural Stepped Terraces) parameters:
  topoCols?: number;                   // 1..5 tile columns (default 3)
  topoRows?: number;                   // 1..5 tile rows (default 3)
  topoTileSize?: number;               // 100 to 220mm square tile size (default 150mm)
  topoGap?: number;                    // Seam reveal gap between tiles 0 to 2.0mm (default 0.4mm)
  topoBoundaryMode?: TopoBoundaryMode; // 'clipped' flush edges vs 'fade' outer margin taper
  topoPeakLayout?: TopoPeakLayout;     // 'single' | 'multiple' | 'ridge' | 'radial'
  topoSymmetry?: TopoSymmetry;         // 'none' | 'mirrored' | 'radial'
  topoBasin?: boolean;                 // Invert hills into sunken basin valleys
  topoPeakCount?: number;              // 1..8 focal hills (default 5)
  topoPeakRadius?: number;             // 20 to 150mm hill spread sigma (default 85mm)
  topoPeakStrength?: number;           // 0.4 to 1.5 relative hill strength variance (default 1.0)
  topoSmoothness?: number;             // 0.0 to 1.0 contour noise smoothness (default 0.70)
  topoRandomness?: number;             // 0.0 to 1.0 domain warp & noise irregularity (default 0.42)
  topoSeed?: number;                   // Deterministic integer terrain seed (default 4237)
  topoTerraceCount?: number;           // 2..12 discrete quantized steps (default 8)
  topoTotalRelief?: number;            // 2.0 to 12.0mm sculptural depth (default 6.0mm)
  topoFalloff?: TopoFalloff;           // 'linear' | 'smooth' | 'sharper' elevation distribution
  topoEdgeProfile?: TopoEdgeProfile;   // 'vertical' crisp steps vs 'chamfer' beveled risers
  topoChamferAmount?: number;          // 0.2 to 1.0 subtle chamfer width factor (default 0.45)
  topoBaseThickness?: number;          // 3.5 to 15.0mm backing slab thickness (default 7.5mm)
  topoSplitMode?: TopoSplitMode;       // 'unified' solid vs 'elevation' two-tone base+crest split
  topoSplitTerrace?: number;           // Cutoff terrace step 1..(N-1) splitting Base from Crest
  topoBaseColor?: string;              // Lower Base + lower terraces AMS filament color
  // Voronoi Terrain Modular Tile System parameters:
  voronoiCols?: number;                // 1..5 tile columns (default 3)
  voronoiRows?: number;                // 1..5 tile rows (default 3)
  voronoiTileSize?: number;            // 100 to 220mm square tile size (default 150mm)
  voronoiGap?: number;                 // Seam reveal gap between physical tiles 0 to 2.0mm (default 0.4mm)
  voronoiContinuityMode?: VoronoiContinuityMode; // 'global' continuous field vs 'rotatable' siblings
  voronoiCellCount?: number;           // 4..60 Voronoi seeds per tile (default 16)
  voronoiRegularity?: number;          // 0.0 to 1.0 Lloyd/hex regularity (default 0.30)
  voronoiSeed?: number;                // Deterministic seed (default 4827)
  voronoiCellStyle?: VoronoiCellStyle; // 'planar' (faceted) | 'stepped' (terraces) | 'smooth' (curved)
  voronoiHeightRange?: number;         // 1.0 to 12.0mm relief height (default 6.0mm)
  voronoiHeightVariation?: number;     // 0.0 to 1.0 cell-to-cell height variance (default 0.85)
  voronoiHeightDist?: VoronoiHeightDist; // 'linear' | 'ease-in' | 'ease-out' | 'custom'
  voronoiTerraceLevels?: number;       // 2..12 stepped plateau levels (default 5)
  voronoiInvert?: boolean;             // Invert peaks into sunken valley craters
  voronoiGradientAngle?: number;       // 0..360° directional ridge/slope angle (default 35°)
  voronoiGradientStrength?: number;    // 0.0..1.0 directional gradient emphasis (default 0.25)
  voronoiEdgeMode?: VoronoiEdgeMode;   // 'sharp' | 'chamfer' | 'rounded'
  voronoiEdgeBevel?: number;           // 0.0..2.0mm edge bevel inset/chamfer (default 0.3mm)
  voronoiCellGap?: number;             // 0.0..2.0mm inter-cell channel gap (default 0.0mm)
  voronoiBaseThickness?: number;       // 4.0..15.0mm backing slab thickness (default 7.5mm)
  voronoiSplitMode?: VoronoiSplitMode; // 'unified' solid vs 'elevation' two-tone base+crest split
  voronoiBaseColor?: string;           // Backing slab AMS filament color in split mode
  voronoiActivePattern?: VoronoiSiblingPattern; // Active rotatable motif brush for Pattern mode
  // Perforated Gradient Modular Tile System parameters:
  perforatedCols?: number;             // 1..5 tile columns (default 3)
  perforatedRows?: number;             // 1..5 tile rows (default 3)
  perforatedTileSize?: number;         // 100 to 220mm square tile size (default 150mm)
  perforatedGap?: number;              // Seam reveal gap between physical tiles 0 to 2.0mm (default 0.4mm)
  perforatedContinuityMode?: PerforatedContinuityMode; // 'rotatable' siblings vs 'global' continuous field
  perforatedShape?: PerforatedShape;   // 'circle' | 'square' | 'triangle'
  perforatedGradientType?: PerforatedGradientType; // 'linear' | 'radial' | 'corner'
  perforatedConstruction?: PerforatedConstruction; // 'blind' | 'through' | 'variable'
  perforatedDivisions?: number;        // 4..18 pocket grid divisions per tile (default 10)
  perforatedMinOpening?: number;       // 1.5..16.0mm minimum opening size (default 2.0mm)
  perforatedMaxOpening?: number;       // 4.0..28.0mm maximum opening size (default 17.0mm)
  perforatedDirection?: number;        // 0..360° gradient direction angle (default 45°)
  perforatedRandomness?: number;       // 0.0..1.0 organic size jitter (default 0.0)
  perforatedSeed?: number;             // Deterministic integer seed (default 2048)
  perforatedInvert?: boolean;          // Invert gradient polarity (small <-> large / shallow <-> deep)
  perforatedPanelThickness?: number;   // 6.0..18.0mm total tile thickness (default 10.0mm)
  perforatedPocketDepth?: number;      // 1.5..12.0mm blind/variable pocket depth (default 4.5mm)
  perforatedMinWeb?: number;           // 0.8..4.0mm FDM minimum web thickness between holes (default 1.6mm)
  perforatedRimChamfer?: number;       // 0.0..1.5mm opening rim bevel chamfer (default 0.25mm)
  perforatedSplitMode?: PerforatedSplitMode; // 'unified' solid vs 'elevation' two-tone backing split
  perforatedBaseColor?: string;        // Backing contrasting AMS filament color in split mode
  perforatedActivePattern?: PerforatedSiblingPattern; // Active rotatable motif brush for Pattern mode
  // Parametric Disc Field Modular Wall System parameters:
  discCols?: number;                   // 1..5 tile columns (default 3)
  discRows?: number;                   // 1..5 tile rows (default 3)
  discTileSize?: number;               // 100 to 220mm square tile size (default 150mm)
  discGap?: number;                    // Seam reveal gap between tiles 0 to 2.0mm (default 0.4mm)
  discBaseThickness?: number;          // Backing slab thickness 4.0 to 15.0mm (default 7.5mm)
  discBorderMargin?: number;           // Optional empty border margin 0 to 25mm (default 0mm)
  discCornerRadius?: number;           // Optional perimeter corner radius 0 to 12mm (default 0mm)
  discContinuityMode?: DiscFieldContinuityMode; // 'rotatable' siblings vs 'global' continuous field
  discActivePattern?: DiscFieldSiblingPattern;  // Active motif brush for Pattern mode
  discGridType?: DiscFieldGridType;    // 'orthogonal' | 'staggered' | 'brick' | 'loose'
  discCellCols?: number;               // 3..10 disc columns per tile (default 5)
  discCellRows?: number;               // 3..10 disc rows per tile (default 5)
  discSpacingX?: number;               // 0.75..1.35 horizontal cell spacing scale (default 1.0)
  discSpacingY?: number;               // 0.75..1.35 vertical cell spacing scale (default 1.0)
  discDiameter?: number;               // 10..48mm dominant disc diameter (default 24mm)
  discDiameterVariation?: number;      // 0.0..1.0 variation across size classes (default 0.22)
  discSizeClasses?: number;            // 1, 2, or 3 distinct size classes (default 2)
  discHeight?: number;                 // 1.5..14.0mm disc extrusion height (default 4.5mm)
  discHeightVariation?: number;        // 0.0..1.0 subtle height modulation (default 0.35)
  discTopProfile?: DiscFieldTopProfile; // 'flat' | 'chamfered' | 'domed'
  discEdgeFillet?: number;             // 0.0..2.5mm top edge bevel/softness fillet (default 0.65mm)
  discJitterX?: number;                // 0.0..0.40 X jitter fraction of cell width (default 0.15)
  discJitterY?: number;                // 0.0..0.40 Y jitter fraction of cell height (default 0.15)
  discSeed?: number;                   // Deterministic arrangement seed (default 3142)
  discJitterFalloff?: number;          // 0.0..1.0 spatial jitter falloff (default 0.30)
  discAlignmentBias?: number;          // 0.0 (organic) .. 1.0 (ordered) bias (default 0.55)
  discDensity?: number;                // 0.45..1.0 fill density / open pockets (default 0.94)
  discClusterStrength?: number;        // 0.0..1.0 cluster attractor strength (default 0.25)
  discFocalPoints?: number;            // 0.0..1.0 scale focal accent strength (default 0.35)
  discDirectionalDrift?: number;       // -1.0..1.0 directional drift lean (default 0.18)
  discDriftAngle?: number;             // 0..360° drift direction angle (default 45°)
  discSplitMode?: DiscFieldSplitMode;  // 'unified' solid vs 'elevation' base+discs AMS split
  discBaseColor?: string;              // Backing slab AMS filament color in split mode
  discMultiShade?: boolean;            // 3-tone subtle stone shade variation across discs in split mode
  // Angled Cylinder Array Modular Wall System parameters:
  acCols?: number;                   // 1..5 tile columns (default 3)
  acRows?: number;                   // 1..5 tile rows (default 3)
  acTileSize?: number;               // 100 to 220mm square tile size (default 150mm)
  acGap?: number;                    // Seam reveal gap between tiles 0 to 2.0mm (default 0.4mm)
  acBaseThickness?: number;          // Backing slab thickness 4.0 to 15.0mm (default 7.5mm)
  acBorderMargin?: number;           // Optional empty border margin 0 to 25mm (default 0mm)
  acCornerRadius?: number;           // Optional perimeter corner radius 0 to 12mm (default 0mm)
  acContinuityMode?: AngledCylContinuityMode; // 'rotatable' siblings vs 'global' continuous field
  acActivePattern?: AngledCylSiblingPattern;  // Active motif brush for Pattern mode
  acCellCols?: number;               // 2..10 aligned cylinder columns per tile (default 5)
  acCellRows?: number;               // 2..10 aligned cylinder rows per tile (default 5)
  acEqualSpacing?: boolean;          // Symmetric equal row/column spacing pitch (default true)
  acDiameter?: number;               // 10..50mm cylinder diameter (default 22mm)
  acCylinderHeight?: number;         // 3.0..28.0mm nominal cylinder height above base (default 12mm)
  acCutAngle?: number;               // 0..55° top slant cut angle (default 30°)
  acRotation?: number;               // 0..360° cut azimuth rotation angle (default 45°)
  acBevel?: number;                  // 0.0..2.0mm top rim edge bevel chamfer (default 0.6mm)
  acSplitMode?: AngledCylSplitMode;  // 'unified' solid vs 'elevation' base+cylinders AMS split
  acBaseColor?: string;              // Backing slab AMS filament color in split mode
  // Universal AMS Base + Relief Split for pre-existing solid-slab systems:
  amsSplitMode?: LegacyAmsSplitMode; // 'unified' solid vs 'elevation' base+relief AMS split
  amsBaseColor?: string;             // Contrasting Base tray AMS filament color
  // Hilbert Curve Relief parameters:
  hilbertCols?: number;
  hilbertRows?: number;
  hilbertTileSize?: number;
  hilbertGap?: number;
  hilbertBaseThickness?: number;
  hilbertContinuityMode?: HilbertContinuityMode;
  hilbertActivePattern?: HilbertSiblingPattern;
  hilbertOrder?: number;             // 2, 3, or 4
  hilbertSculptMode?: HilbertSculptMode; // 'raised' | 'carved'
  hilbertProfile?: HilbertProfile;   // 'rounded' | 'beveled' | 'flat'
  hilbertPathWidth?: number;         // Relative path width factor 0.25..0.75
  hilbertReliefDepth?: number;       // Raised ridge height or carved groove depth 1.5..10mm
  hilbertMargin?: number;            // Outer frame border margin 0..16mm
  hilbertSplitMode?: LegacyAmsSplitMode;
  hilbertBaseColor?: string;
  // Concave Scallop & Bead Fluting parameters:
  scallopCols?: number;
  scallopRows?: number;
  scallopTileSize?: number;
  scallopGap?: number;
  scallopBaseThickness?: number;
  scallopCount?: number;             // 4..14 concave flutes per tile
  scallopDepth?: number;             // 2..12mm flute carve depth
  scallopBeadRatio?: number;         // 0.0..0.45 raised bead land between flutes
  scallopDirection?: ScallopDirection;
  scallopEndTaper?: boolean;         // Arched pill ends vs flush continuous fluting
  scallopSplitMode?: LegacyAmsSplitMode;
  scallopBaseColor?: string;
  // Basalt / Micro-Hex Column Array parameters:
  microhexCols?: number;
  microhexRows?: number;
  microhexTileSize?: number;
  microhexGap?: number;
  microhexBaseThickness?: number;
  microhexRadius?: number;           // 6..18mm micro-hex circumradius
  microhexMaxHeight?: number;        // 4..24mm column extrusion height
  microhexVariance?: number;         // 0.0..1.0 height step randomness
  microhexTopStyle?: MicroHexTopStyle;
  microhexSlopeAngle?: number;       // 0..40° angled cut slope
  microhexSeed?: number;
  microhexMargin?: number;
  microhexSplitMode?: LegacyAmsSplitMode;
  microhexBaseColor?: string;
  // Split-Face Masonry / Tilted Ashlar parameters:
  ashlarCols?: number;
  ashlarRows?: number;
  ashlarTileSize?: number;
  ashlarGap?: number;
  ashlarBaseThickness?: number;
  ashlarCourseCount?: number;        // 3..8 horizontal stone courses per tile
  ashlarBondOffset?: number;         // 0.25..0.5 running bond stagger
  ashlarDepthVariance?: number;      // 0.1..1.0 stone relief variation
  ashlarMaxProtrusion?: number;      // 3..16mm stone depth projection
  ashlarTiltAngle?: number;          // 0..18° micro-tilt face plane angle
  ashlarGroutGap?: number;           // 0.8..3.5mm recessed mortar gap
  ashlarSeed?: number;
  ashlarSplitMode?: LegacyAmsSplitMode;
  ashlarBaseColor?: string;
  // Kinetic Twisted Louver Blades parameters (overhangs clamped <= 45°):
  louverCols?: number;
  louverRows?: number;
  louverTileSize?: number;
  louverGap?: number;
  louverBaseThickness?: number;
  louverBladeCount?: number;         // 5..14 parallel louver fins per tile
  louverFinThickness?: number;       // 2.0..6.0mm fin thickness
  louverMaxHeight?: number;          // 6..24mm fin height above base
  louverTwistDeg?: number;           // 0..45° twist angle (FDM overhang-safe)
  louverTiltDeg?: number;            // 0..45° lean tilt (FDM overhang-safe)
  louverEnvelope?: LouverEnvelope;
  louverSplitMode?: LegacyAmsSplitMode;
  louverBaseColor?: string;
  // Interlocking Over-Under Basketweave parameters (overhangs clamped <= 45°):
  weaveCols?: number;
  weaveRows?: number;
  weaveTileSize?: number;
  weaveGap?: number;
  weaveBaseThickness?: number;
  weaveContinuityMode?: WeaveContinuityMode;
  weaveActivePattern?: WeaveSiblingPattern;
  weaveBandCount?: number;           // 2..5 woven straps per tile
  weaveStrapWidth?: number;          // 0.35..0.78 strap fill ratio
  weaveCrestHeight?: number;         // 3..12mm strap relief peak height
  weaveProfile?: WeaveProfile;
  weaveSplitMode?: LegacyAmsSplitMode;
  weaveBaseColor?: string;
  // Accordion Herringbone & Chevron Pleats parameters:
  herringboneCols?: number;
  herringboneRows?: number;
  herringboneTileSize?: number;
  herringboneGap?: number;
  herringboneBaseThickness?: number;
  herringboneFoldCount?: number;     // 4..12 pleats per tile
  herringbonePleatAngle?: number;    // 20..60° miter angle in XZ
  herringboneCrestHeight?: number;   // 3..16mm fold crest height
  herringbonePattern?: HerringbonePattern;
  herringboneChamfer?: number;       // 0.0..2.0mm flat top peak chamfer
  herringboneSplitMode?: LegacyAmsSplitMode;
  herringboneBaseColor?: string;
  // Stepped Micro-Voxel Canyon (QRD Diffuser) parameters:
  voxelCols?: number;
  voxelRows?: number;
  voxelTileSize?: number;
  voxelGap?: number;
  voxelBaseThickness?: number;
  voxelDensity?: number;             // 6..12 towers per tile axis
  voxelAlgoMode?: VoxelAlgoMode;     // 'qrd' | 'skyline' | 'canyon' | 'spiral'
  voxelMaxHeight?: number;           // 5..28mm max QRD well/tower depth
  voxelTowerGap?: number;            // 0.0..2.0mm micro-channel spacing
  voxelStepQuant?: number;           // 3..12 discrete height steps
  voxelSeed?: number;
  voxelSplitMode?: LegacyAmsSplitMode;
  voxelBaseColor?: string;
  // Triangle System parameters:
  triangleSideLength?: number;    // 120 to 350mm (nominal side of big equilateral triangle, default 200mm)
  triangleSubdivisions?: number;  // N: 2, 3, 4, 5 divisions per side (giving 4, 9, 16, or 25 tiles)
  triangleTipRatio?: number;      // 0.15 to 0.70 (ratio of top flat cut tip vs base, default 0.40)
  triangleTileHeight?: number;    // 10 to 45mm nominal pyramid height
  triangleConnectorLength?: number; // Arm length of 3-way connector from center towards corners (default 10mm)
  showScrewHoles: boolean;     // Countersunk screw holes in corner squares outside plus connector
  showKeyholeSlot?: boolean;   // Deprecated (keyhole removed)
  showCenterGusset: boolean;   // Center divider cross fillet
  explodedLift: number;        // Modular mode exploded lift height (0 to 60mm)
  activeColor: string;
  toolMode: ToolMode;
  colorAssignmentMode: ColorAssignmentMode; // 'by-height' | 'by-angle' | 'random' | 'manual'
  colorCount: number;          // Number of active palette colors (2, 3, 4, 6, 8)
  showDimensions: boolean;     // Dimension markers in 3D
  showWireframe: boolean;
  showConnectorDebug?: boolean; // Visual fit debug mode: Magenta = Male, Yellow = Female
}

export interface GridDerivedMetrics {
  cols: number;
  rows: number;
  socketWidth: number;
  socketDepth: number;
  blockWidth: number;
  blockDepth: number;
  totalBlocks: number;
  actualWidth: number;
  actualDepth: number;
}
