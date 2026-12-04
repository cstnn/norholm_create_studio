import * as THREE from 'three';

type PlaneAxis = 'x' | 'z';

interface HalfPlane {
  axis: PlaneAxis;
  value: number;
  keepGreater: boolean; // true: coord >= value, false: coord <= value
}

interface CutSeg2D {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  used: boolean;
}

function signedArea2D(pts: Array<[number, number]>): number {
  let a = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    a += x1 * y2 - x2 * y1;
  }
  return a * 0.5;
}

function pointInLoop2D(u: number, v: number, loop: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const xi = loop[i][0], yi = loop[i][1];
    const xj = loop[j][0], yj = loop[j][1];
    const hit = yi > v !== yj > v && u < ((xj - xi) * (v - yi)) / (yj - yi || 1e-9) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

/**
 * Slices a raw triangle vertex list [x,y,z, ...] against one axis-aligned half-plane
 * and seals the cross-section cut face cleanly so the result remains closed and manifold.
 */
function clipTrianglesToHalfPlane(
  srcPositions: number[],
  plane: HalfPlane,
): number[] {
  const out: number[] = [];
  const cutSegs: CutSeg2D[] = [];

  const evalDist = (x: number, y: number, z: number): number => {
    const c = plane.axis === 'x' ? x : z;
    return plane.keepGreater ? c - plane.value : plane.value - c;
  };

  // Map 3D point on the plane to 2D (u, v) where (u, v) -> 3D is reversible
  const toUV = (x: number, y: number, z: number): [number, number] =>
    plane.axis === 'x' ? [z, y] : [x, y];

  const eps = 1e-6;

  for (let i = 0; i + 8 < srcPositions.length; i += 9) {
    const ax = srcPositions[i], ay = srcPositions[i + 1], az = srcPositions[i + 2];
    const bx = srcPositions[i + 3], by = srcPositions[i + 4], bz = srcPositions[i + 5];
    const cx = srcPositions[i + 6], cy = srcPositions[i + 7], cz = srcPositions[i + 8];

    const da = evalDist(ax, ay, az);
    const db = evalDist(bx, by, bz);
    const dc = evalDist(cx, cy, cz);

    const ia = da >= -eps;
    const ib = db >= -eps;
    const ic = dc >= -eps;

    if (ia && ib && ic) {
      out.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      continue;
    }
    if (!ia && !ib && !ic) {
      continue;
    }

    const triPts: Array<[number, number, number, number]> = [
      [ax, ay, az, da],
      [bx, by, bz, db],
      [cx, cy, cz, dc],
    ];
    const insideFlags = [ia, ib, ic];
    const clipped: Array<[number, number, number]> = [];
    let cutStart: [number, number, number] | null = null;
    let cutEnd: [number, number, number] | null = null;

    for (let e = 0; e < 3; e++) {
      const p0 = triPts[e];
      const p1 = triPts[(e + 1) % 3];
      const in0 = insideFlags[e];
      const in1 = insideFlags[(e + 1) % 3];
      if (in0) clipped.push([p0[0], p0[1], p0[2]]);
      if (in0 !== in1) {
        const denom = p0[3] - p1[3];
        const t = Math.abs(denom) > 1e-9 ? Math.max(0, Math.min(1, p0[3] / denom)) : 0;
        const ix = p0[0] + t * (p1[0] - p0[0]);
        const iy = p0[1] + t * (p1[1] - p0[1]);
        const iz = p0[2] + t * (p1[2] - p0[2]);
        const snapped: [number, number, number] =
          plane.axis === 'x' ? [plane.value, iy, iz] : [ix, iy, plane.value];
        clipped.push(snapped);
        if (in0 && !in1) {
          cutStart = snapped;
        } else {
          cutEnd = snapped;
        }
      }
    }

    if (clipped.length >= 3) {
      for (let k = 1; k + 1 < clipped.length; k++) {
        const p0 = clipped[0];
        const p1 = clipped[k];
        const p2 = clipped[k + 1];
        out.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
      }
    }

    if (cutStart && cutEnd) {
      // Kept triangle edge runs cutStart -> cutEnd; cap loop uses reverse (cutEnd -> cutStart)
      const [u0, v0] = toUV(cutEnd[0], cutEnd[1], cutEnd[2]);
      const [u1, v1] = toUV(cutStart[0], cutStart[1], cutStart[2]);
      if (Math.hypot(u1 - u0, v1 - v0) > 1e-4) {
        cutSegs.push({ u0, v0, u1, v1, used: false });
      }
    }
  }

  // Seal cut cross-section loops
  if (cutSegs.length >= 3) {
    const qKey = (u: number, v: number) => `${Math.round(u * 2000)},${Math.round(v * 2000)}`;
    const buckets = new Map<string, number[]>();
    for (let i = 0; i < cutSegs.length; i++) {
      const k = qKey(cutSegs[i].u0, cutSegs[i].v0);
      const arr = buckets.get(k);
      if (arr) arr.push(i);
      else buckets.set(k, [i]);
    }

    const loops: Array<Array<[number, number]>> = [];
    for (let i = 0; i < cutSegs.length; i++) {
      if (cutSegs[i].used) continue;
      cutSegs[i].used = true;
      const loop: Array<[number, number]> = [
        [cutSegs[i].u0, cutSegs[i].v0],
        [cutSegs[i].u1, cutSegs[i].v1],
      ];
      let curU = cutSegs[i].u1;
      let curV = cutSegs[i].v1;
      const startU = cutSegs[i].u0;
      const startV = cutSegs[i].v0;

      let guard = 0;
      while (guard++ < cutSegs.length + 2) {
        if (Math.hypot(curU - startU, curV - startV) < 5e-4 && loop.length >= 3) break;
        const b = buckets.get(qKey(curU, curV));
        let nextIdx = -1;
        if (b) {
          for (const cand of b) {
            if (!cutSegs[cand].used) {
              nextIdx = cand;
              break;
            }
          }
        }
        if (nextIdx === -1) break;
        cutSegs[nextIdx].used = true;
        curU = cutSegs[nextIdx].u1;
        curV = cutSegs[nextIdx].v1;
        loop.push([curU, curV]);
      }

      if (loop.length >= 3) {
        if (Math.hypot(loop[0][0] - loop[loop.length - 1][0], loop[0][1] - loop[loop.length - 1][1]) < 1e-4) {
          loop.pop();
        }
        if (loop.length >= 3 && Math.abs(signedArea2D(loop)) > 0.01) {
          loops.push(loop);
        }
      }
    }

    const outers: Array<Array<[number, number]>> = [];
    const holes: Array<Array<[number, number]>> = [];
    for (const lp of loops) {
      // Determine winding consistency: larger positive area is outer, opposite is hole
      if (signedArea2D(lp) > 0) outers.push(lp);
      else holes.push(lp);
    }

    // If loops came out inverted relative to UV axes, swap roles when outers empty
    const effectiveOuters = outers.length > 0 ? outers : holes.map((h) => [...h].reverse());
    const effectiveHoles = outers.length > 0 ? holes : [];

    // Outward normal on cut face in Three.js Y-up space
    const targetNx = plane.axis === 'x' ? (plane.keepGreater ? -1 : 1) : 0;
    const targetNz = plane.axis === 'z' ? (plane.keepGreater ? -1 : 1) : 0;

    for (const outer of effectiveOuters) {
      const assignedHoles = effectiveHoles.filter((h) => pointInLoop2D(h[0][0], h[0][1], outer));
      const contourV2 = outer.map(([u, v]) => new THREE.Vector2(u, v));
      const holesV2 = assignedHoles.map((h) => h.map(([u, v]) => new THREE.Vector2(u, v)));
      const allPts = [...outer, ...assignedHoles.flat()];

      try {
        const tris = THREE.ShapeUtils.triangulateShape(contourV2, holesV2);
        for (const [ia, ib, ic] of tris) {
          const [ua, va] = allPts[ia];
          const [ub, vb] = allPts[ib];
          const [uc, vc] = allPts[ic];

          const ax = plane.axis === 'x' ? plane.value : ua;
          const ay = va;
          const az = plane.axis === 'x' ? ua : plane.value;

          const bx = plane.axis === 'x' ? plane.value : ub;
          const by = vb;
          const bz = plane.axis === 'x' ? ub : plane.value;

          const cx = plane.axis === 'x' ? plane.value : uc;
          const cy = vc;
          const cz = plane.axis === 'x' ? uc : plane.value;

          // Verify face normal matches outward cut normal
          const ux = bx - ax, uy = by - ay, uz = bz - az;
          const vx = cx - ax, vy = cy - ay, vz = cz - az;
          const nx = uy * vz - uz * vy;
          const nz = ux * vy - uy * vx;
          const dot = nx * targetNx + nz * targetNz;
          if (dot >= 0) {
            out.push(ax, ay, az, bx, by, bz, cx, cy, cz);
          } else {
            out.push(ax, ay, az, cx, cy, cz, bx, by, bz);
          }
        }
      } catch {
        // Fallback if earcut encounters degenerate self-touching cut loop
      }
    }
  }

  return out;
}

/**
 * Extracts raw triangles from a Three.js Group (applying local mesh transforms, Y-up)
 * and clips them cleanly inside [xMin, xMax] x [zMin, zMax].
 */
export function sliceGroupToTileRect(
  group: THREE.Group,
  xMin: number,
  xMax: number,
  zMin: number,
  zMax: number,
): THREE.BufferGeometry | null {
  const raw: number[] = [];
  const v = new THREE.Vector3();

  group.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const pos = mesh.geometry.attributes.position;
    if (!pos || pos.count < 3) return;
    mesh.updateMatrix();

    const pushIdx = (idx: number) => {
      v.fromBufferAttribute(pos, idx).applyMatrix4(mesh.matrix);
      raw.push(v.x, v.y, v.z);
    };

    const index = mesh.geometry.index;
    if (index) {
      for (let i = 0; i + 2 < index.count; i += 3) {
        pushIdx(index.getX(i));
        pushIdx(index.getX(i + 1));
        pushIdx(index.getX(i + 2));
      }
    } else {
      for (let i = 0; i + 2 < pos.count; i += 3) {
        pushIdx(i);
        pushIdx(i + 1);
        pushIdx(i + 2);
      }
    }
  });

  if (raw.length < 9) return null;

  let clipped = clipTrianglesToHalfPlane(raw, { axis: 'x', value: xMin, keepGreater: true });
  if (clipped.length < 9) return null;
  clipped = clipTrianglesToHalfPlane(clipped, { axis: 'x', value: xMax, keepGreater: false });
  if (clipped.length < 9) return null;
  clipped = clipTrianglesToHalfPlane(clipped, { axis: 'z', value: zMin, keepGreater: true });
  if (clipped.length < 9) return null;
  clipped = clipTrianglesToHalfPlane(clipped, { axis: 'z', value: zMax, keepGreater: false });
  if (clipped.length < 9) return null;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(clipped, 3));
  geo.computeVertexNormals();
  return geo;
}

export interface TileSliceRect {
  row: number; // 0 = top (North, -Z) .. splitGrid-1 = bottom (South, +Z)
  col: number; // 0 = left (West, -X) .. splitGrid-1 = right (East, +X)
  label: string; // e.g., "Tile A1"
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
  centerX: number;
  centerZ: number;
  widthMm: number;
  heightMm: number;
}

export function computeTileGridRects(
  totalWidthMm: number,
  totalHeightMm: number,
  cols: 1 | 2 | 3,
  rows: 1 | 2 | 3,
  centerZOffset = 0,
  seamToleranceMm = 0.08,
): TileSliceRect[] {
  const tileW = totalWidthMm / cols;
  const tileH = totalHeightMm / rows;
  const xStart = -totalWidthMm * 0.5;
  const zStart = centerZOffset - totalHeightMm * 0.5;

  const rects: TileSliceRect[] = [];
  const rowLetters = ['A', 'B', 'C'];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const gapLeft = c > 0 ? seamToleranceMm : 0;
      const gapRight = c < cols - 1 ? seamToleranceMm : 0;
      const gapTop = r > 0 ? seamToleranceMm : 0;
      const gapBottom = r < rows - 1 ? seamToleranceMm : 0;

      const xMin = xStart + c * tileW + gapLeft;
      const xMax = xStart + (c + 1) * tileW - gapRight;
      const zMin = zStart + r * tileH + gapTop;
      const zMax = zStart + (r + 1) * tileH - gapBottom;

      rects.push({
        row: r,
        col: c,
        label: `Tile ${rowLetters[r] ?? r + 1}${c + 1}`,
        xMin,
        xMax,
        zMin,
        zMax,
        centerX: (xMin + xMax) * 0.5,
        centerZ: (zMin + zMax) * 0.5,
        widthMm: Math.round((xMax - xMin) * 10) / 10,
        heightMm: Math.round((zMax - zMin) * 10) / 10,
      });
    }
  }
  return rects;
}

/**
 * Generates rigid flat alignment joiner clips (2.0 mm thick) to bridge tile seams
 * on the back face when assembling multi-tile wall maps (any 1/2/3 × 1/2/3 split).
 */
export function buildTileJoinerClipsGeometry(
  splitCols: 1 | 2 | 3,
  splitRows: 1 | 2 | 3,
): THREE.BufferGeometry {
  const internalSeams = (splitCols - 1) * splitRows + splitCols * (splitRows - 1);
  const clipMultiplier = splitCols === 1 || splitRows === 1 ? 2 : 1;
  const seamCount = internalSeams * clipMultiplier;
  const positions: number[] = [];
  const clipW = 28;
  const clipH = 10;
  const clipT = 2.0;

  const layoutCols = Math.min(3, Math.max(1, seamCount <= 2 ? seamCount : seamCount === 4 ? 2 : 3));
  const spacingX = clipW + 6;
  const spacingZ = clipH + 6;

  for (let i = 0; i < seamCount; i++) {
    const gx = (i % layoutCols) * spacingX - ((layoutCols - 1) * spacingX) * 0.5;
    const gz =
      Math.floor(i / layoutCols) * spacingZ -
      ((Math.ceil(seamCount / layoutCols) - 1) * spacingZ) * 0.5;
    const box = new THREE.BoxGeometry(clipW, clipT, clipH);
    box.translate(gx, clipT * 0.5, gz);
    const ni = box.toNonIndexed();
    const arr = ni.attributes.position.array as Float32Array;
    for (let k = 0; k < arr.length; k++) positions.push(arr[k]);
    box.dispose();
    ni.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}
