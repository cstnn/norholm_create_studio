import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RestFootConfig } from '../types/map';

export const SNAP_BOSS_SPEC = {
  rShaft: 5.4, // Ø10.8 mm shaft diameter
  shaftH: 3.8, // mm above plate surface
  rFlare: 6.1, // Ø12.2 mm top mushroom retention lip (+0.7 mm radial undercut)
  flareH: 1.0, // conical flare height
  totalH: 4.8, // 3.8 + 1.0 = 4.8 mm
} as const;

export const COLLAR_SPEC = {
  armWidth: 18.0,
  outerR: 9.0,
  innerR: 5.65, // Ø11.3 mm bore (0.50 mm diametral clearance over Ø10.8 mm shaft)
  collarH: 4.6, // leaves ~0.2 mm axial clearance under Ø12.2 mm flare
  openHalfAngleDeg: 52, // ±52° jaw mouth (256° wrap, mouth ≈ 8.90 mm)
} as const;

export const ADHESIVE_HUB_SPEC = {
  sizeMm: 24.0,
  baseH: 2.8,
  cornerR: 3.0,
  totalH: 7.6, // 2.8 + 4.8
} as const;

export interface SwivelWedgeMetrics {
  tiltDeg: number;
  maxWReach: number;
  footLen: number;
  standoffMm: number;
  pivotY: number;
  hTipAboveBottom: number;
  hFromPicBottom: number;
}

export interface RestFootBossPosition {
  pivotX: number;
  hFromPicBottom: number;
  zOnPlate: number;
  footLen: number;
  standoffMm: number;
  pivotY: number;
}

export function computeSwivelWedgeMetrics(
  mapW: number,
  mapH: number,
  count: 1 | 2,
  tiltDeg: number,
  frameBottomExtraMm = 0,
): SwivelWedgeMetrics {
  const clampedTilt = Math.max(8, Math.min(25, tiltDeg));
  const maxWReach =
    count === 1
      ? Math.max(52, Math.round(mapW * 0.44))
      : Math.max(52, Math.round(mapW * 0.23));
  const rawFootLen = Math.min(Math.round(mapH * 0.42), maxWReach);
  const footLen = Math.max(54, Math.min(115, rawFootLen));
  const standoffMm = Math.max(
    20,
    Math.min(
      44,
      Math.round(20 + (clampedTilt - 10) * 1.1 + (footLen - 54) * 0.12),
    ),
  );
  const pivotY = footLen - COLLAR_SPEC.outerR; // footLen - 9.0
  const hTipAboveBottom = standoffMm * Math.tan((clampedTilt * Math.PI) / 180);
  const hFromPicBottom = Math.max(
    22,
    Math.min(
      Math.max(24, mapH - 14),
      Math.round(hTipAboveBottom + pivotY - frameBottomExtraMm),
    ),
  );

  return {
    tiltDeg: clampedTilt,
    maxWReach,
    footLen,
    standoffMm,
    pivotY,
    hTipAboveBottom,
    hFromPicBottom,
  };
}

export function getRestFootBossPositions(
  mapW: number,
  mapH: number,
  count: 1 | 2,
  tiltDeg: number,
  frameBottomExtraMm = 0,
): RestFootBossPosition[] {
  const m = computeSwivelWedgeMetrics(mapW, mapH, count, tiltDeg, frameBottomExtraMm);
  const xs = count === 1 ? [0] : [-mapW * 0.25, mapW * 0.25];
  // Bottom edge of map/backplate is +mapH/2 in Three.js (+Z = bottom)
  const zOnPlate = mapH * 0.5 - m.hFromPicBottom;
  return xs.map((pivotX) => ({
    pivotX,
    hFromPicBottom: m.hFromPicBottom,
    zOnPlate,
    footLen: m.footLen,
    standoffMm: m.standoffMm,
    pivotY: m.pivotY,
  }));
}

function normalizeAndMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const prepared: THREE.BufferGeometry[] = [];
  for (const g of geos) {
    const ni = g.index ? g.toNonIndexed() : g.clone();
    if (!ni.attributes.normal) ni.computeVertexNormals();
    for (const k of Object.keys(ni.attributes)) {
      if (k !== 'position' && k !== 'normal') ni.deleteAttribute(k);
    }
    prepared.push(ni);
  }
  const merged = mergeGeometries(prepared, false);
  prepared.forEach((g) => g.dispose());
  return merged ?? new THREE.BufferGeometry();
}

function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.max(0.2, Math.min(r, hw * 0.48, hh * 0.48));
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.absarc(hw - cr, -hh + cr, cr, -Math.PI * 0.5, 0, false);
  s.lineTo(hw, hh - cr);
  s.absarc(hw - cr, hh - cr, cr, 0, Math.PI * 0.5, false);
  s.lineTo(-hw + cr, hh);
  s.absarc(-hw + cr, hh - cr, cr, Math.PI * 0.5, Math.PI, false);
  s.lineTo(-hw, -hh + cr);
  s.absarc(-hw + cr, -hh + cr, cr, Math.PI, Math.PI * 1.5, false);
  s.closePath();
  return s;
}

/**
 * Watertight Male Snap Boss (Pin) sitting on Y = 0 and rising +Y to 4.8 mm.
 * embedMm > 0 extends bottom stem slightly into host plate for clean solid intersection.
 */
export function buildSnapBossGeometry(embedMm = 0, segments = 48): THREE.BufferGeometry {
  const { rShaft, shaftH, rFlare, flareH } = SNAP_BOSS_SPEC;
  const pts = [
    new THREE.Vector2(0, -embedMm),
    new THREE.Vector2(rShaft, -embedMm),
    new THREE.Vector2(rShaft, shaftH),
    new THREE.Vector2(rFlare, shaftH + flareH),
    new THREE.Vector2(0, shaftH + flareH),
  ];
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Standalone Adhesive Hub: 24 x 24 x 2.8 mm rounded square (cornerR = 3.0 mm) +
 * centered Snap Boss (4.8 mm), total height 7.6 mm lying flat on Y = 0.
 */
export function buildAdhesiveHubGeometry(): THREE.BufferGeometry {
  const { sizeMm, baseH, cornerR } = ADHESIVE_HUB_SPEC;
  const baseShape = makeRoundedRectShape(sizeMm, sizeMm, cornerR);
  const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
    depth: baseH,
    bevelEnabled: false,
    curveSegments: 8,
  });
  baseGeo.rotateX(-Math.PI / 2); // Y in [0, baseH]

  const bossGeo = buildSnapBossGeometry(0.06, 48);
  bossGeo.translate(0, baseH, 0);

  const merged = normalizeAndMerge([baseGeo, bossGeo]);
  baseGeo.dispose();
  bossGeo.dispose();
  return merged;
}

/**
 * Watertight Female Swivel Wedge Arm printed flat on Y = 0 (Z_print = 0 in 3MF).
 * Local axes:
 *   X: [-9.0, +9.0] mm (armWidth = 18.0 mm)
 *   Y: [0, standoffMm] upward thickness (Z-print height)
 *   Z: 0 (heel shelf contact) .. pivotY (C-collar center = footLen - 9.0) .. footLen (collar tip)
 */
export function buildSwivelWedgeArmGeometry(
  footLen: number,
  standoffMm: number,
): THREE.BufferGeometry {
  const { outerR, innerR, collarH, openHalfAngleDeg } = COLLAR_SPEC;
  const pivotY = footLen - outerR;
  const joinZ = pivotY - outerR; // flat collar transition line (18 x 4.6 mm)
  const hw = outerR;

  // Part A: Tapered Wedge Body along Z in [0, joinZ + 0.04]
  // Heel plateau z = 0 .. 5 mm stays at full standoffMm; then straight ramp down to collarH at joinZ
  const heelFlatZ = Math.min(5.0, Math.max(2.0, joinZ * 0.14));
  const zStations: Array<{ z: number; h: number }> = [
    { z: 0, h: standoffMm },
    { z: heelFlatZ, h: standoffMm },
    { z: joinZ + 0.04, h: collarH },
  ];

  const pos: number[] = [];
  const pushTri = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
  ) => {
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  };
  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
  ) => {
    pushTri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    pushTri(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
  };

  for (let i = 0; i < zStations.length - 1; i++) {
    const s0 = zStations[i];
    const s1 = zStations[i + 1];
    // Top face (+Y normal when stepping along +Z)
    pushQuad([-hw, s0.h, s0.z], [-hw, s1.h, s1.z], [hw, s1.h, s1.z], [hw, s0.h, s0.z]);
    // Bottom face (-Y normal)
    pushQuad([-hw, 0, s0.z], [hw, 0, s0.z], [hw, 0, s1.z], [-hw, 0, s1.z]);
    // Left wall (-X normal)
    pushQuad([-hw, 0, s0.z], [-hw, 0, s1.z], [-hw, s1.h, s1.z], [-hw, s0.h, s0.z]);
    // Right wall (+X normal)
    pushQuad([hw, 0, s0.z], [hw, s0.h, s0.z], [hw, s1.h, s1.z], [hw, 0, s1.z]);
  }
  // Heel cap at z = 0 (-Z normal)
  pushQuad([-hw, 0, 0], [-hw, zStations[0].h, 0], [hw, zStations[0].h, 0], [hw, 0, 0]);
  // Collar junction end cap at z = joinZ + 0.04 (+Z normal)
  const endS = zStations[zStations.length - 1];
  pushQuad([-hw, 0, endS.z], [hw, 0, endS.z], [hw, endS.h, endS.z], [-hw, endS.h, endS.z]);

  const wedgeGeo = new THREE.BufferGeometry();
  wedgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wedgeGeo.computeVertexNormals();

  // Part B: 2D Extruded C-Snap Collar from joinZ around (0, pivotY) with ±52° opening toward +Z
  const halfRad = (openHalfAngleDeg * Math.PI) / 180;
  const aRightTip = Math.PI * 0.5 - halfRad; // 38°
  const aLeftTip = Math.PI * 0.5 + halfRad; // 142°
  const segsOuter = 16;
  const segsInner = 40;

  const collarShape = new THREE.Shape();
  collarShape.moveTo(-outerR, joinZ);
  collarShape.lineTo(outerR, joinZ);
  collarShape.lineTo(outerR, pivotY);

  // Right outer arc: 0 -> aRightTip (38°)
  for (let i = 1; i <= segsOuter; i++) {
    const a = (i / segsOuter) * aRightTip;
    collarShape.lineTo(Math.cos(a) * outerR, pivotY + Math.sin(a) * outerR);
  }
  // Inner bore arc backward: aRightTip (38°) down through 0°, -90°, -180° to aLeftTip - 2π (-218°)
  const innerEnd = aLeftTip - Math.PI * 2;
  for (let i = 0; i <= segsInner; i++) {
    const a = aRightTip + (i / segsInner) * (innerEnd - aRightTip);
    collarShape.lineTo(Math.cos(a) * innerR, pivotY + Math.sin(a) * innerR);
  }
  // Left outer arc: aLeftTip (142°) -> π (180°)
  for (let i = 0; i <= segsOuter; i++) {
    const a = aLeftTip + (i / segsOuter) * (Math.PI - aLeftTip);
    collarShape.lineTo(Math.cos(a) * outerR, pivotY + Math.sin(a) * outerR);
  }
  collarShape.lineTo(-outerR, pivotY);
  collarShape.closePath();

  const collarGeo = new THREE.ExtrudeGeometry(collarShape, {
    depth: collarH,
    bevelEnabled: false,
    curveSegments: 1,
  });
  // Map shape (X, Y_arm) + extrude Z -> (X, Y_up = [0..collarH], +Z_arm)
  collarGeo.rotateX(Math.PI / 2);
  collarGeo.translate(0, collarH, 0);

  const merged = normalizeAndMerge([wedgeGeo, collarGeo]);
  wedgeGeo.dispose();
  collarGeo.dispose();
  return merged;
}

/**
 * Hinged Wing Easel Strut printed flat on Y = 0 + matching adhesive lug option.
 */
function buildHingedWingStrutGeometry(footLen: number, standoffMm: number): THREE.BufferGeometry {
  const hw = 9.0;
  const wingThick = 4.2;
  const wingLen = footLen - 6;
  const heelZ = 5.0;

  // Main strut body tapering from heel standoff down to wingThick
  const pos: number[] = [];
  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
  ) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    pos.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
  };
  const st = [
    { z: 0, h: standoffMm },
    { z: heelZ, h: standoffMm },
    { z: wingLen, h: wingThick },
  ];
  for (let i = 0; i < st.length - 1; i++) {
    const s0 = st[i];
    const s1 = st[i + 1];
    pushQuad([-hw, s0.h, s0.z], [-hw, s1.h, s1.z], [hw, s1.h, s1.z], [hw, s0.h, s0.z]);
    pushQuad([-hw, 0, s0.z], [hw, 0, s0.z], [hw, 0, s1.z], [-hw, 0, s1.z]);
    pushQuad([-hw, 0, s0.z], [-hw, 0, s1.z], [-hw, s1.h, s1.z], [-hw, s0.h, s0.z]);
    pushQuad([hw, 0, s0.z], [hw, s0.h, s0.z], [hw, s1.h, s1.z], [hw, 0, s1.z]);
  }
  pushQuad([-hw, 0, 0], [-hw, st[0].h, 0], [hw, st[0].h, 0], [hw, 0, 0]);
  pushQuad([-hw, 0, wingLen], [hw, 0, wingLen], [hw, wingThick, wingLen], [-hw, wingThick, wingLen]);

  const strutGeo = new THREE.BufferGeometry();
  strutGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  strutGeo.computeVertexNormals();

  // Horizontal cylindrical hinge knuckle along X at top of wing
  const knuckle = new THREE.CylinderGeometry(3.6, 3.6, 17.6, 20);
  knuckle.rotateZ(Math.PI / 2);
  knuckle.translate(0, 3.6, wingLen + 2.0);

  const merged = normalizeAndMerge([strutGeo, knuckle]);
  strutGeo.dispose();
  knuckle.dispose();
  return merged;
}

function buildHingedWingMountPadGeometry(embedMm = 0.05): THREE.BufferGeometry {
  const baseShape = makeRoundedRectShape(24, 18, 3.0);
  const padGeo = new THREE.ExtrudeGeometry(baseShape, {
    depth: 2.8 + embedMm,
    bevelEnabled: false,
    curveSegments: 8,
  });
  padGeo.rotateX(-Math.PI / 2);
  padGeo.translate(0, -embedMm, 0);

  const earL = new THREE.BoxGeometry(3.2, 5.6, 8.0);
  earL.translate(-9.4, 2.8 + 2.8, 0);
  const earR = new THREE.BoxGeometry(3.2, 5.6, 8.0);
  earR.translate(9.4, 2.8 + 2.8, 0);

  const merged = normalizeAndMerge([padGeo, earL, earR]);
  padGeo.dispose();
  earL.dispose();
  earR.dispose();
  return merged;
}

/**
 * Twist/Slot Desktop Pedestal Cradle printed flat on side (Y = 0) with exact tiltDeg angle slot.
 */
function buildTwistPedestalCradleGeometry(
  cradleWidthMm: number,
  slotThicknessMm: number,
  tiltDeg: number,
): THREE.BufferGeometry {
  const baseLen = 46;
  const frontLipH = 11;
  const backTowerH = 26;
  const slotFloorY = 4.2;
  const tiltRad = (Math.max(8, Math.min(25, tiltDeg)) * Math.PI) / 180;
  const slotGap = Math.max(4.5, Math.min(26, slotThicknessMm + 0.6));

  // Draw side profile in 2D shape (X_prof = front->back along -Z..+Z, Y_prof = height above desk)
  const frontSlopeX = -baseLen * 0.5;
  const slotCenterX = -4;
  const dx = (slotGap * 0.5) / Math.max(0.5, Math.cos(tiltRad));

  const s = new THREE.Shape();
  s.moveTo(frontSlopeX, 0);
  s.lineTo(baseLen * 0.5, 0);
  s.lineTo(baseLen * 0.5, 4.0);
  s.lineTo(slotCenterX + dx + 8, backTowerH);
  s.lineTo(slotCenterX + dx + (backTowerH - slotFloorY) * Math.tan(tiltRad), backTowerH);
  s.lineTo(slotCenterX + dx, slotFloorY);
  s.lineTo(slotCenterX - dx, slotFloorY);
  s.lineTo(slotCenterX - dx + (frontLipH - slotFloorY) * Math.tan(tiltRad), frontLipH);
  s.lineTo(frontSlopeX + 5, frontLipH);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: cradleWidthMm,
    bevelEnabled: false,
    curveSegments: 1,
  });
  // Rotate so side profile extrudes along X [-w/2, +w/2], height = +Y, front->back along -Z..+Z
  geo.translate(0, 0, -cradleWidthMm * 0.5);
  geo.rotateY(Math.PI / 2);
  return geo;
}

export interface BuiltRestFootBundle {
  /** Group positioned relative to assembly (X, Y, Z) for 3D Studio Preview */
  previewGroup: THREE.Group;
  /** Group placed strictly flat at Y >= 0 for 3MF/STL zero-support printing */
  printStandGroup: THREE.Group;
  /** Separate hub parts group (when adhesive-hub mount is selected) placed flat at Y >= 0 */
  printHubGroup: THREE.Group;
  /** Integrated boss meshes seated on Y = 0 for unioning onto Back Plate rear face */
  integratedBackplateBossGeos: THREE.BufferGeometry[];
  metrics: SwivelWedgeMetrics;
  bossPositions: RestFootBossPosition[];
}

export function buildRestFootAssembly(
  config: RestFootConfig,
  mapW: number,
  mapH: number,
  frameBottomExtraMm: number,
  backPlateEnabled: boolean,
  hasSeparateBackPlate: boolean,
  isSplit: boolean,
  panelAndFrameFrontThickMm: number,
  standMat: THREE.Material,
  backPlateMat: THREE.Material,
): BuiltRestFootBundle {
  const previewGroup = new THREE.Group();
  previewGroup.name = 'rest-foot-preview';

  const printStandGroup = new THREE.Group();
  printStandGroup.name = 'rest-foot-print';

  const printHubGroup = new THREE.Group();
  printHubGroup.name = 'rest-foot-hubs-print';

  const integratedBackplateBossGeos: THREE.BufferGeometry[] = [];
  const metrics = computeSwivelWedgeMetrics(
    mapW,
    mapH,
    config.count,
    config.tiltDeg,
    frameBottomExtraMm,
  );
  const bossPositions = getRestFootBossPositions(
    mapW,
    mapH,
    config.count,
    config.tiltDeg,
    frameBottomExtraMm,
  );

  if (config.style === 'none') {
    return {
      previewGroup,
      printStandGroup,
      printHubGroup,
      integratedBackplateBossGeos,
      metrics,
      bossPositions: [],
    };
  }

  const effectiveMount =
    config.mount === 'backplate-boss' && backPlateEnabled && hasSeparateBackPlate && !isSplit
      ? 'backplate-boss'
      : 'adhesive-hub';

  if (config.style === 'swivel-wedge') {
    const printSpacing = 28;
    const totalPrintSpan = (bossPositions.length - 1) * printSpacing;

    bossPositions.forEach((bp, idx) => {
      // 1. Male Boss / Hub
      if (effectiveMount === 'backplate-boss') {
        const bossGeo = buildSnapBossGeometry(0.06, 48);
        // On Back Plate underside in preview (-Y out from Y=0 rear face)
        bossGeo.rotateX(Math.PI);
        bossGeo.translate(bp.pivotX, 0, bp.zOnPlate);
        integratedBackplateBossGeos.push(bossGeo);
      } else {
        // Preview adhesive hub stuck under map/backplate rear face (Y=0 going down -Y)
        const hubPreviewGeo = buildAdhesiveHubGeometry();
        hubPreviewGeo.rotateX(Math.PI);
        hubPreviewGeo.translate(bp.pivotX, 0.02, bp.zOnPlate);
        const hubPreviewMesh = new THREE.Mesh(hubPreviewGeo, backPlateMat);
        hubPreviewMesh.castShadow = true;
        hubPreviewMesh.receiveShadow = true;
        previewGroup.add(hubPreviewMesh);

        // Flat print adhesive hub
        const hubPrintGeo = buildAdhesiveHubGeometry();
        hubPrintGeo.translate(idx * 30 - (bossPositions.length - 1) * 15, 0, 0);
        const hubPrintMesh = new THREE.Mesh(hubPrintGeo, backPlateMat);
        printHubGroup.add(hubPrintMesh);
      }

      // 2. Female Swivel Wedge Arm
      const armPrintGeo = buildSwivelWedgeArmGeometry(bp.footLen, bp.standoffMm);
      const printX = idx * printSpacing - totalPrintSpan * 0.5;
      const printArmClone = armPrintGeo.clone();
      printArmClone.translate(printX, 0, -bp.footLen * 0.5);
      printStandGroup.add(new THREE.Mesh(printArmClone, standMat));

      // 3. Preview arm engaged over boss in Open (On Shelf) or Folded (Flat) angle
      const hubOffset = effectiveMount === 'adhesive-hub' ? ADHESIVE_HUB_SPEC.baseH : 0;
      const previewArmGeo = armPrintGeo;
      // Put collar center (0, 0, pivotY) at origin, flip -Y outward from rear face
      previewArmGeo.translate(0, 0, -bp.pivotY);
      previewArmGeo.rotateZ(Math.PI); // collar flat back stays at Y=0, heel ramp sticks -Y down
      // Open (180°) aims heel (-Z -> +Z toward bottom of map); Folded (±90°) swings sideways inside map width
      const swingRad = config.previewOpen
        ? Math.PI
        : config.count === 2
          ? idx === 0
            ? Math.PI * 0.5
            : -Math.PI * 0.5
          : Math.PI * 0.5;
      previewArmGeo.rotateY(swingRad);
      previewArmGeo.translate(bp.pivotX, -hubOffset, bp.zOnPlate);

      const armMesh = new THREE.Mesh(previewArmGeo, standMat);
      armMesh.castShadow = true;
      armMesh.receiveShadow = true;
      previewGroup.add(armMesh);
    });
  } else if (config.style === 'hinged-wing') {
    bossPositions.forEach((bp, idx) => {
      if (effectiveMount === 'backplate-boss') {
        const pad = buildHingedWingMountPadGeometry(0.06);
        pad.rotateX(Math.PI);
        pad.translate(bp.pivotX, 0, bp.zOnPlate);
        integratedBackplateBossGeos.push(pad);
      } else {
        const pad = buildHingedWingMountPadGeometry(0);
        const padPreview = pad.clone();
        padPreview.rotateX(Math.PI);
        padPreview.translate(bp.pivotX, 0.02, bp.zOnPlate);
        previewGroup.add(new THREE.Mesh(padPreview, backPlateMat));

        pad.translate(idx * 30 - (bossPositions.length - 1) * 15, 0, 0);
        printHubGroup.add(new THREE.Mesh(pad, backPlateMat));
      }

      const wingGeo = buildHingedWingStrutGeometry(bp.footLen, bp.standoffMm);
      const printWing = wingGeo.clone();
      printWing.translate(idx * 28 - (bossPositions.length - 1) * 14, 0, -bp.footLen * 0.5);
      printStandGroup.add(new THREE.Mesh(printWing, standMat));

      wingGeo.translate(0, 0, -(bp.footLen - 4));
      wingGeo.rotateZ(Math.PI);
      const swingRad = config.previewOpen
        ? Math.PI
        : config.count === 2
          ? idx === 0
            ? Math.PI * 0.5
            : -Math.PI * 0.5
          : Math.PI * 0.5;
      wingGeo.rotateY(swingRad);
      wingGeo.translate(bp.pivotX, -2.8, bp.zOnPlate);
      const wingMesh = new THREE.Mesh(wingGeo, standMat);
      wingMesh.castShadow = true;
      wingMesh.receiveShadow = true;
      previewGroup.add(wingMesh);
    });
  } else if (config.style === 'twist-pedestal') {
    const cradleCount = config.count;
    const cradleWidth = cradleCount === 1 ? Math.min(92, Math.max(56, mapW * 0.4)) : 32;
    const xs = cradleCount === 1 ? [0] : [-mapW * 0.25, mapW * 0.25];

    xs.forEach((px, idx) => {
      const cradleGeo = buildTwistPedestalCradleGeometry(
        cradleWidth,
        panelAndFrameFrontThickMm,
        config.tiltDeg,
      );

      // Print flat on side (rotateZ(PI/2) puts [-w/2..+w/2] height cleanly on Y = 0..w!)
      const flatCradle = cradleGeo.clone();
      flatCradle.rotateZ(Math.PI / 2);
      flatCradle.translate(idx * 56 - (xs.length - 1) * 28, cradleWidth * 0.5, 0);
      printStandGroup.add(new THREE.Mesh(flatCradle, standMat));

      // Preview under the bottom edge of frame/map
      cradleGeo.translate(px, -4.2, mapH * 0.5 + frameBottomExtraMm);
      const mesh = new THREE.Mesh(cradleGeo, standMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      previewGroup.add(mesh);
    });
  }

  return {
    previewGroup,
    printStandGroup,
    printHubGroup,
    integratedBackplateBossGeos,
    metrics,
    bossPositions,
  };
}
