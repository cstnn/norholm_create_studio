/**
 * utils/amsSplit.ts
 * Pure CAD geometry utilities for:
 * 1. Exact horizontal planar watertight splitting (`splitWatertightGeometryAtY`)
 *    converting any closed 2-manifold Three.js BufferGeometry into independently
 *    watertight Lower Base and Upper Relief bodies for 2-tone AMS printing.
 * 2. Bulletproof watertight square-tile heightfield builder (`buildWatertightHeightfieldTile`)
 *    with optional 4-sided centered Dual Ducktail (|><|) female pockets,
 *    strict 0 T-junction boundary edges, and native Unified Solid / Base+Relief AMS split.
 */

import * as THREE from 'three';
import { createBauhausBaseSlabGeometry } from '../systems/bauhaus/generator';

function pushTriChecked(
  positions: number[],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  dir: [number, number, number]
) {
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
}

function makePt2D(x: number, y: number, z: number): [number, number, number] {
  return [x, y, z];
}

function pointInPolygon2D(px: number, pz: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect =
      zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-18) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function polygonSignedAreaXZ(poly: Array<[number, number]>): number {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area * 0.5;
}

/**
 * Slices any closed, watertight 2-manifold BufferGeometry cleanly along horizontal plane Y = targetY,
 * returning two closed, watertight 2-manifold geometries (`lower` for y <= splitY, `upper` for y >= splitY)
 * with exact vertex-matched caps along the cut loops (0 T-junctions, 0 non-manifold edges).
 */
export function splitWatertightGeometryAtY(
  inputGeometry: THREE.BufferGeometry,
  targetY: number
): { lower: THREE.BufferGeometry; upper: THREE.BufferGeometry; splitY: number } {
  const posAttr = inputGeometry.getAttribute('position');
  if (!posAttr || posAttr.count === 0) {
    return {
      lower: inputGeometry.clone(),
      upper: new THREE.BufferGeometry(),
      splitY: targetY,
    };
  }

  // 1. Extract and weld vertices at 1e-4 precision
  const invTol = 10000;
  const verts: THREE.Vector3[] = [];
  const keyToId = new Map<string, number>();

  const getVertId = (x: number, y: number, z: number): number => {
    const k = `${Math.round(x * invTol)},${Math.round(y * invTol)},${Math.round(z * invTol)}`;
    const found = keyToId.get(k);
    if (found !== undefined) return found;
    const id = verts.length;
    verts.push(new THREE.Vector3(x, y, z));
    keyToId.set(k, id);
    return id;
  };

  const rawTris: Array<[number, number, number]> = [];
  const idx = inputGeometry.getIndex();
  const pushRaw = (ia: number, ib: number, ic: number) => {
    const a = getVertId(posAttr.getX(ia), posAttr.getY(ia), posAttr.getZ(ia));
    const b = getVertId(posAttr.getX(ib), posAttr.getY(ib), posAttr.getZ(ib));
    const c = getVertId(posAttr.getX(ic), posAttr.getY(ic), posAttr.getZ(ic));
    if (a !== b && b !== c && a !== c) rawTris.push([a, b, c]);
  };

  if (idx) {
    for (let i = 0; i < idx.count; i += 3) {
      pushRaw(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
    }
  } else {
    for (let i = 0; i < posAttr.count; i += 3) {
      pushRaw(i, i + 1, i + 2);
    }
  }

  // 1b. Harmonize connected-shell triangle winding consistently outward so cut open edges always chain into closed loops
  if (rawTris.length > 0) {
    const edgeAdj = new Map<string, Array<{ ti: number; forward: boolean; u: number; v: number }>>();
    const uEdgeKey = (u: number, v: number) => (u < v ? `${u}_${v}` : `${v}_${u}`);
    for (let ti = 0; ti < rawTris.length; ti++) {
      const t = rawTris[ti];
      for (let e = 0; e < 3; e++) {
        const a = t[e];
        const b = t[(e + 1) % 3];
        const k = uEdgeKey(a, b);
        if (!edgeAdj.has(k)) edgeAdj.set(k, []);
        edgeAdj.get(k)!.push({ ti, forward: a < b, u: a, v: b });
      }
    }

    const visited = new Uint8Array(rawTris.length);
    for (let seed = 0; seed < rawTris.length; seed++) {
      if (visited[seed]) continue;
      visited[seed] = 1;
      const comp: number[] = [seed];
      const queue: number[] = [seed];
      while (queue.length > 0) {
        const cur = queue.pop()!;
        const t = rawTris[cur];
        for (let e = 0; e < 3; e++) {
          const a = t[e];
          const b = t[(e + 1) % 3];
          const curForward = a < b;
          const adj = edgeAdj.get(uEdgeKey(a, b));
          if (!adj || adj.length !== 2) continue;
          const other = adj[0].ti === cur ? adj[1] : adj[0];
          if (visited[other.ti]) continue;
          // Wait: other's stored 'forward' might have been before or after a flip; recompute directly on rawTris[other.ti]
          const ot = rawTris[other.ti];
          let otherForward = false;
          for (let oe = 0; oe < 3; oe++) {
            const oa = ot[oe];
            const ob = ot[(oe + 1) % 3];
            if ((oa === a && ob === b) || (oa === b && ob === a)) {
              otherForward = oa < ob;
              break;
            }
          }
          if (otherForward === curForward) {
            rawTris[other.ti] = [ot[0], ot[2], ot[1]];
          }
          visited[other.ti] = 1;
          queue.push(other.ti);
          comp.push(other.ti);
        }
      }

      // Ensure positive signed volume (outward normals) for this closed component
      let vol6 = 0;
      for (const ti of comp) {
        const [i0, i1, i2] = rawTris[ti];
        const v0 = verts[i0];
        const v1 = verts[i1];
        const v2 = verts[i2];
        vol6 +=
          v0.x * (v1.y * v2.z - v1.z * v2.y) -
          v0.y * (v1.x * v2.z - v1.z * v2.x) +
          v0.z * (v1.x * v2.y - v1.y * v2.x);
      }
      if (vol6 < 0) {
        for (const ti of comp) {
          const t = rawTris[ti];
          rawTris[ti] = [t[0], t[2], t[1]];
        }
      }
    }
  }

  // Compute Y bounds and pick a safe splitY strictly avoiding any existing vertex Y
  let minY = Infinity;
  let maxY = -Infinity;
  for (const v of verts) {
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
  }

  let splitY = Math.max(minY + 0.25, Math.min(maxY - 0.25, targetY));
  for (let step = 0; step < 60; step++) {
    const delta = step === 0 ? 0 : (step % 2 === 1 ? 1 : -1) * Math.ceil(step / 2) * 0.017;
    const candidate = Math.max(minY + 0.15, Math.min(maxY - 0.15, targetY + delta));
    let clear = true;
    for (const v of verts) {
      if (Math.abs(v.y - candidate) < 0.004) {
        clear = false;
        break;
      }
    }
    if (clear) {
      splitY = candidate;
      break;
    }
  }

  const above = verts.map((v) => v.y > splitY);
  const cutCache = new Map<string, number>();

  const getCutVertex = (u: number, v: number): number => {
    const a = Math.min(u, v);
    const b = Math.max(u, v);
    const key = `${a}_${b}`;
    const existing = cutCache.get(key);
    if (existing !== undefined) return existing;
    const va = verts[a];
    const vb = verts[b];
    const t = (splitY - va.y) / (vb.y - va.y);
    const cx = va.x + (vb.x - va.x) * t;
    const cz = va.z + (vb.z - va.z) * t;
    const id = verts.length;
    verts.push(new THREE.Vector3(cx, splitY, cz));
    cutCache.set(key, id);
    return id;
  };

  const lowerTris: Array<[number, number, number]> = [];
  const upperTris: Array<[number, number, number]> = [];
  // Directed boundary edges left open on Lower mesh at y = splitY (u -> v)
  const lowerOpenEdges: Array<[number, number]> = [];

  for (const [i0, i1, i2] of rawTris) {
    const a0 = above[i0];
    const a1 = above[i1];
    const a2 = above[i2];
    const sum = (a0 ? 1 : 0) + (a1 ? 1 : 0) + (a2 ? 1 : 0);

    if (sum === 0) {
      lowerTris.push([i0, i1, i2]);
    } else if (sum === 3) {
      upperTris.push([i0, i1, i2]);
    } else {
      // Rotate cyclic order so v0 is the lone vertex on its side
      let v0 = i0;
      let v1 = i1;
      let v2 = i2;
      if (sum === 1) {
        if (a1) {
          v0 = i1;
          v1 = i2;
          v2 = i0;
        } else if (a2) {
          v0 = i2;
          v1 = i0;
          v2 = i1;
        }
        // v0 is ABOVE; v1, v2 are BELOW
        const c01 = getCutVertex(v0, v1);
        const c02 = getCutVertex(v0, v2);
        upperTris.push([v0, c01, c02]);
        lowerTris.push([c01, v1, v2]);
        lowerTris.push([c01, v2, c02]);
        // Lower open edge on splitY is c02 -> c01
        lowerOpenEdges.push([c02, c01]);
      } else {
        // sum === 2: find the lone BELOW vertex
        if (!a1) {
          v0 = i1;
          v1 = i2;
          v2 = i0;
        } else if (!a2) {
          v0 = i2;
          v1 = i0;
          v2 = i1;
        }
        // v0 is BELOW; v1, v2 are ABOVE
        const c01 = getCutVertex(v0, v1);
        const c02 = getCutVertex(v0, v2);
        lowerTris.push([v0, c01, c02]);
        upperTris.push([c01, v1, v2]);
        upperTris.push([c01, v2, c02]);
        // Lower open edge on splitY is c01 -> c02
        lowerOpenEdges.push([c01, c02]);
      }
    }
  }

  // Chain open edges into closed 2D loops on Y = splitY
  const nextEdgeMap = new Map<number, number[]>();
  for (const [u, v] of lowerOpenEdges) {
    if (!nextEdgeMap.has(u)) nextEdgeMap.set(u, []);
    nextEdgeMap.get(u)!.push(v);
  }

  const loops: Array<{ vertIds: number[]; pts2: Array<[number, number]>; area: number }> = [];
  const usedEdges = new Set<string>();

  for (const [startU, startV] of lowerOpenEdges) {
    const firstKey = `${startU}->${startV}`;
    if (usedEdges.has(firstKey)) continue;
    const loopIds: number[] = [startU];
    usedEdges.add(firstKey);
    let curr = startV;
    let guard = 0;
    while (curr !== startU && guard < lowerOpenEdges.length + 4) {
      guard++;
      loopIds.push(curr);
      const candidates = nextEdgeMap.get(curr) || [];
      let picked = -1;
      for (const nxt of candidates) {
        const ek = `${curr}->${nxt}`;
        if (!usedEdges.has(ek)) {
          usedEdges.add(ek);
          picked = nxt;
          break;
        }
      }
      if (picked === -1) break;
      curr = picked;
    }

    if (loopIds.length >= 3) {
      const pts2 = loopIds.map((vid): [number, number] => [verts[vid].x, verts[vid].z]);
      const area = polygonSignedAreaXZ(pts2);
      if (Math.abs(area) > 1e-6) {
        loops.push({ vertIds: loopIds, pts2, area });
      }
    }
  }

  // Group loops into outer contours and enclosed holes via nesting depth parity
  // Note: for Lower mesh (+Y cap), outer boundary loops viewed from +Y with CCW boundary edges
  // have a consistent sign; classify purely by containment parity (even depth = outer, odd = hole)
  const nestingDepth = loops.map((loopA, idxA) => {
    const testPt = loopA.pts2[0];
    let depth = 0;
    for (let idxB = 0; idxB < loops.length; idxB++) {
      if (idxA === idxB) continue;
      if (
        Math.abs(loops[idxB].area) > Math.abs(loopA.area) &&
        pointInPolygon2D(testPt[0], testPt[1], loops[idxB].pts2)
      ) {
        depth++;
      }
    }
    return depth;
  });

  const outers = loops
    .map((l, i) => ({ ...l, i, depth: nestingDepth[i] }))
    .filter((x) => x.depth % 2 === 0);
  const holes = loops
    .map((l, i) => ({ ...l, i, depth: nestingDepth[i] }))
    .filter((x) => x.depth % 2 === 1);

  for (const outer of outers) {
    // Holes directly inside this outer loop (depth === outer.depth + 1 and point inside outer)
    const directHoles = holes.filter(
      (h) =>
        h.depth === outer.depth + 1 &&
        pointInPolygon2D(h.pts2[0][0], h.pts2[0][1], outer.pts2)
    );

    const contourIds = [...outer.vertIds];
    const contourVec = outer.pts2.map((p) => new THREE.Vector2(p[0], p[1]));
    if (THREE.ShapeUtils.isClockWise(contourVec)) {
      contourVec.reverse();
      contourIds.reverse();
    }

    const holeVecs: THREE.Vector2[][] = [];
    const combinedIds: number[] = [...contourIds];
    for (const h of directHoles) {
      const hv = h.pts2.map((p) => new THREE.Vector2(p[0], p[1]));
      const hIds = [...h.vertIds];
      if (!THREE.ShapeUtils.isClockWise(hv)) {
        hv.reverse();
        hIds.reverse();
      }
      holeVecs.push(hv);
      combinedIds.push(...hIds);
    }

    // Pass fresh cloned arrays so Three.js cannot mutate our indexed buffers
    const faces = THREE.ShapeUtils.triangulateShape(
      contourVec.map((v) => v.clone()),
      holeVecs.map((hv) => hv.map((v) => v.clone()))
    );

    const capTris: Array<[number, number, number]> = faces.map(
      (f) => [combinedIds[f[0]], combinedIds[f[1]], combinedIds[f[2]]] as [number, number, number]
    );

    const triAreaXZ2 = (t: [number, number, number]) => {
      const p0 = verts[t[0]];
      const p1 = verts[t[1]];
      const p2 = verts[t[2]];
      return Math.abs((p1.x - p0.x) * (p2.z - p0.z) - (p2.x - p0.x) * (p1.z - p0.z));
    };

    const triAltitudeXZ = (t: [number, number, number]) => {
      const p0 = verts[t[0]];
      const p1 = verts[t[1]];
      const p2 = verts[t[2]];
      const e01 = Math.hypot(p1.x - p0.x, p1.z - p0.z);
      const e12 = Math.hypot(p2.x - p1.x, p2.z - p1.z);
      const e20 = Math.hypot(p0.x - p2.x, p0.z - p2.z);
      const maxE = Math.max(e01, e12, e20, 1e-9);
      return triAreaXZ2(t) / maxE;
    };

    // 1. Resolve any near-collinear degenerate triangles emitted by Earcut without ping-ponging or creating holes
    const ALT_THRESH = 1e-4;
    for (let pass = 0; pass < 256; pass++) {
      let bestDegenIdx = -1;
      let bestEndA = -1;
      let bestEndB = -1;
      let bestMid = -1;
      let bestNeighborIdx = -1;
      let bestOpp = -1;
      let bestScore = -1;

      for (let ti = 0; ti < capTris.length; ti++) {
        const t = capTris[ti];
        const curAlt = triAltitudeXZ(t);
        if (curAlt >= ALT_THRESH) continue;

        const [i0, i1, i2] = t;
        const d01 = verts[i0].distanceToSquared(verts[i1]);
        const d12 = verts[i1].distanceToSquared(verts[i2]);
        const d20 = verts[i2].distanceToSquared(verts[i0]);

        let endA = i0;
        let endB = i1;
        let mid = i2;
        if (d12 >= d01 && d12 >= d20) {
          endA = i1;
          endB = i2;
          mid = i0;
        } else if (d20 >= d01 && d20 >= d12) {
          endA = i2;
          endB = i0;
          mid = i1;
        }
        if (mid === endA || mid === endB) continue;

        for (let ni = 0; ni < capTris.length; ni++) {
          if (ni === ti) continue;
          const nt = capTris[ni];
          const idxA = nt.indexOf(endA);
          const idxB = nt.indexOf(endB);
          if (idxA !== -1 && idxB !== -1) {
            const opp = nt[3 - idxA - idxB];
            if (opp === mid) continue;
            const alt1 = triAltitudeXZ([endA, mid, opp]);
            const alt2 = triAltitudeXZ([mid, endB, opp]);
            const minNewAlt = Math.min(alt1, alt2);
            if (minNewAlt > curAlt + 1e-8 && minNewAlt > bestScore) {
              bestScore = minNewAlt;
              bestDegenIdx = ti;
              bestEndA = endA;
              bestEndB = endB;
              bestMid = mid;
              bestNeighborIdx = ni;
              bestOpp = opp;
            }
          }
        }
      }

      if (bestDegenIdx === -1 || bestNeighborIdx === -1) break;

      // Replace the neighbor across (endA, endB) first (if its index > degenIdx, splice higher index first)
      if (bestNeighborIdx > bestDegenIdx) {
        capTris.splice(bestNeighborIdx, 1, [bestEndA, bestMid, bestOpp], [bestMid, bestEndB, bestOpp]);
        capTris.splice(bestDegenIdx, 1);
      } else {
        capTris.splice(bestDegenIdx, 1);
        capTris.splice(bestNeighborIdx, 1, [bestEndA, bestMid, bestOpp], [bestMid, bestEndB, bestOpp]);
      }
    }

    // 2. Stitch any collinear loop vertices skipped by Earcut's filterPoints() back into cap boundary edges
    const ek = (u: number, v: number) => (u < v ? `${u}_${v}` : `${v}_${u}`);
    let stitched = true;
    for (let guard = 0; guard < combinedIds.length * 4 && stitched; guard++) {
      stitched = false;
      const edgeFreq = new Map<string, number>();
      for (const t of capTris) {
        for (let e = 0; e < 3; e++) {
          const k = ek(t[e], t[(e + 1) % 3]);
          edgeFreq.set(k, (edgeFreq.get(k) ?? 0) + 1);
        }
      }
      for (let ti = 0; ti < capTris.length; ti++) {
        const t = capTris[ti];
        let didSplit = false;
        for (let e = 0; e < 3; e++) {
          const idA = t[e];
          const idB = t[(e + 1) % 3];
          if ((edgeFreq.get(ek(idA, idB)) ?? 0) !== 1) continue;
          const idOpp = t[(e + 2) % 3];
          const pA = verts[idA];
          const pB = verts[idB];
          const abx = pB.x - pA.x;
          const abz = pB.z - pA.z;
          const abLenSq = abx * abx + abz * abz;
          if (abLenSq < 1e-10) continue;
          const abLen = Math.sqrt(abLenSq);

          for (const idM of combinedIds) {
            if (idM === idA || idM === idB || idM === idOpp) continue;
            const pM = verts[idM];
            const amx = pM.x - pA.x;
            const amz = pM.z - pA.z;
            const proj = (amx * abx + amz * abz) / abLenSq;
            if (proj <= 1e-5 || proj >= 1 - 1e-5) continue;
            const perp = Math.abs(amx * abz - amz * abx) / abLen;
            if (perp < 1e-3 && pM.distanceToSquared(pA) > 1e-8 && pM.distanceToSquared(pB) > 1e-8) {
              capTris.splice(ti, 1, [idA, idM, idOpp], [idM, idB, idOpp]);
              stitched = true;
              didSplit = true;
              break;
            }
          }
          if (didSplit) break;
        }
        if (didSplit) break;
      }
    }

    for (const [idA, idB, idC] of capTris) {
      if (triAreaXZ2([idA, idB, idC]) < 1e-7) continue;
      const pA = verts[idA];
      const pB = verts[idB];
      const pC = verts[idC];
      const ny = (pB.z - pA.z) * (pC.x - pA.x) - (pB.x - pA.x) * (pC.z - pA.z);
      if (ny >= 0) {
        lowerTris.push([idA, idB, idC]);
        upperTris.push([idA, idC, idB]);
      } else {
        lowerTris.push([idA, idC, idB]);
        upperTris.push([idA, idB, idC]);
      }
    }
  }

  const trisToGeom = (tris: Array<[number, number, number]>): THREE.BufferGeometry => {
    const arr = new Float32Array(tris.length * 9);
    let ptr = 0;
    for (const [a, b, c] of tris) {
      const va = verts[a];
      const vb = verts[b];
      const vc = verts[c];
      arr[ptr++] = va.x;
      arr[ptr++] = va.y;
      arr[ptr++] = va.z;
      arr[ptr++] = vb.x;
      arr[ptr++] = vb.y;
      arr[ptr++] = vb.z;
      arr[ptr++] = vc.x;
      arr[ptr++] = vc.y;
      arr[ptr++] = vc.z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    g.computeVertexNormals();
    return g;
  };

  return {
    lower: trisToGeom(lowerTris),
    upper: trisToGeom(upperTris),
    splitY,
  };
}

export interface HeightfieldTileOptions {
  tileSize: number;
  baseThickness: number;
  gridDivisions: number;
  sampleHeight: (x: number, z: number) => number; // Height ABOVE floor y=0 (must be >= 0.4mm everywhere)
  hasConnector: boolean;
  cDepth: number;
  cNeck: number;
  cWidth: number;
  cHeight: number;
  splitMode: 'unified' | 'elevation';
  /**
   * For Elevation (Base + Relief) split mode:
   * - If splitLevel is provided, Base covers [0..splitLevel] and Relief covers [splitLevel..sampleHeight].
   *   Wait: for standard raised reliefs, splitLevel === baseThickness uses a super-fast exact
   *   Base Slab + flat-bottomed Relief Cap at y = baseThickness!
   * - If carved grooves dip below baseThickness, pass custom splitLevel <= min(sampleHeight) - 0.1
   *   OR let heightfield build both parts cleanly!
   */
  splitBaseHeight?: number;
  /** Flip quad split diagonal on alternating cells for isotropic faceted terrains */
  alternateDiagonals?: boolean;
  /** Optional XY jitter applied ONLY to strictly interior vertices (0 < ix < N, 0 < iz < N) */
  jitterInterior?: (ix: number, iz: number, N: number, x: number, z: number) => [number, number];
}

interface Pt2 {
  x: number;
  z: number;
}

/**
 * Watertight 2-manifold Square Tile Heightfield Builder with zero T-junctions
 * and optional centered 4-sided Dual Ducktail (|><|) pockets.
 * Returns either `unifiedGeom` OR `{ baseGeom, reliefGeom }`.
 */
export function buildWatertightHeightfieldTile(
  opts: HeightfieldTileOptions
): {
  unifiedGeom?: THREE.BufferGeometry;
  baseGeom?: THREE.BufferGeometry;
  reliefGeom?: THREE.BufferGeometry;
} {
  const {
    tileSize,
    baseThickness,
    gridDivisions,
    sampleHeight,
    hasConnector,
    cDepth,
    cNeck,
    cWidth,
    cHeight,
    splitMode,
    splitBaseHeight,
  } = opts;

  const hs = tileSize * 0.5;
  const N = Math.max(16, Math.round(gridDivisions));

  if (splitMode === 'elevation') {
    const baseH = Math.max(2.0, splitBaseHeight ?? baseThickness);
    const baseGeom = createBauhausBaseSlabGeometry(
      tileSize,
      baseH,
      hasConnector,
      cDepth,
      cNeck,
      cWidth,
      cHeight
    );

    const { alternateDiagonals = false, jitterInterior } = opts;

    // Build flat-bottomed watertight Relief Cap seated at y = baseH (minimum 0.2mm relief thickness)
    const xGrid: number[][] = [];
    const zGrid: number[][] = [];
    const reliefGrid: number[][] = [];
    for (let iz = 0; iz <= N; iz++) {
      const bz = -hs + (iz / N) * tileSize;
      const xRow: number[] = [];
      const zRow: number[] = [];
      const yRow: number[] = [];
      for (let ix = 0; ix <= N; ix++) {
        const bx = -hs + (ix / N) * tileSize;
        const isInterior = ix > 0 && ix < N && iz > 0 && iz < N;
        const [px, pz] = isInterior && jitterInterior ? jitterInterior(ix, iz, N, bx, bz) : [bx, bz];
        xRow.push(px);
        zRow.push(pz);
        yRow.push(Math.max(baseH + 0.2, sampleHeight(px, pz)));
      }
      xGrid.push(xRow);
      zGrid.push(zRow);
      reliefGrid.push(yRow);
    }

    const pos: number[] = [];
    // Top relief triangles (+Y)
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        const x00 = xGrid[iz][ix];
        const z00 = zGrid[iz][ix];
        const y00 = reliefGrid[iz][ix];
        const x10 = xGrid[iz][ix + 1];
        const z10 = zGrid[iz][ix + 1];
        const y10 = reliefGrid[iz][ix + 1];
        const x01 = xGrid[iz + 1][ix];
        const z01 = zGrid[iz + 1][ix];
        const y01 = reliefGrid[iz + 1][ix];
        const x11 = xGrid[iz + 1][ix + 1];
        const z11 = zGrid[iz + 1][ix + 1];
        const y11 = reliefGrid[iz + 1][ix + 1];
        if (alternateDiagonals && (ix + iz) % 2 === 1) {
          pushTriChecked(pos, makePt2D(x00, y00, z00), makePt2D(x01, y01, z01), makePt2D(x10, y10, z10), [0, 1, 0]);
          pushTriChecked(pos, makePt2D(x10, y10, z10), makePt2D(x01, y01, z01), makePt2D(x11, y11, z11), [0, 1, 0]);
        } else {
          pushTriChecked(pos, makePt2D(x00, y00, z00), makePt2D(x11, y11, z11), makePt2D(x10, y10, z10), [0, 1, 0]);
          pushTriChecked(pos, makePt2D(x00, y00, z00), makePt2D(x01, y01, z01), makePt2D(x11, y11, z11), [0, 1, 0]);
        }
      }
    }

    // Bottom cap at y = baseH (-Y), sharing the EXACT perimeter vertices (ix=0, ix=N, iz=0, iz=N)
    for (let iz = 0; iz < N; iz++) {
      const z0 = -hs + (iz / N) * tileSize;
      const z1 = -hs + ((iz + 1) / N) * tileSize;
      for (let ix = 0; ix < N; ix++) {
        const x0 = -hs + (ix / N) * tileSize;
        const x1 = -hs + ((ix + 1) / N) * tileSize;
        pushTriChecked(
          pos,
          makePt2D(x0, baseH, z0),
          makePt2D(x1, baseH, z0),
          makePt2D(x1, baseH, z1),
          [0, -1, 0]
        );
        pushTriChecked(
          pos,
          makePt2D(x0, baseH, z0),
          makePt2D(x1, baseH, z1),
          makePt2D(x0, baseH, z1),
          [0, -1, 0]
        );
      }
    }

    // Side skirts (North, South, West, East) matching exact perimeter vertices
    for (let ix = 0; ix < N; ix++) {
      const x0 = -hs + (ix / N) * tileSize;
      const x1 = -hs + ((ix + 1) / N) * tileSize;
      // North z = -hs
      const ny0 = reliefGrid[0][ix];
      const ny1 = reliefGrid[0][ix + 1];
      pushTriChecked(pos, makePt2D(x0, baseH, -hs), makePt2D(x1, ny1, -hs), makePt2D(x1, baseH, -hs), [0, 0, -1]);
      pushTriChecked(pos, makePt2D(x0, baseH, -hs), makePt2D(x0, ny0, -hs), makePt2D(x1, ny1, -hs), [0, 0, -1]);
      // South z = +hs
      const sy0 = reliefGrid[N][ix];
      const sy1 = reliefGrid[N][ix + 1];
      pushTriChecked(pos, makePt2D(x0, baseH, hs), makePt2D(x1, baseH, hs), makePt2D(x1, sy1, hs), [0, 0, 1]);
      pushTriChecked(pos, makePt2D(x0, baseH, hs), makePt2D(x1, sy1, hs), makePt2D(x0, sy0, hs), [0, 0, 1]);
    }
    for (let iz = 0; iz < N; iz++) {
      const z0 = -hs + (iz / N) * tileSize;
      const z1 = -hs + ((iz + 1) / N) * tileSize;
      // West x = -hs
      const wy0 = reliefGrid[iz][0];
      const wy1 = reliefGrid[iz + 1][0];
      pushTriChecked(pos, makePt2D(-hs, baseH, z0), makePt2D(-hs, baseH, z1), makePt2D(-hs, wy1, z1), [-1, 0, 0]);
      pushTriChecked(pos, makePt2D(-hs, baseH, z0), makePt2D(-hs, wy1, z1), makePt2D(-hs, wy0, z0), [-1, 0, 0]);
      // East x = +hs
      const ey0 = reliefGrid[iz][N];
      const ey1 = reliefGrid[iz + 1][N];
      pushTriChecked(pos, makePt2D(hs, baseH, z0), makePt2D(hs, ey1, z1), makePt2D(hs, baseH, z1), [1, 0, 0]);
      pushTriChecked(pos, makePt2D(hs, baseH, z0), makePt2D(hs, ey0, z0), makePt2D(hs, ey1, z1), [1, 0, 0]);
    }

    const reliefGeom = new THREE.BufferGeometry();
    reliefGeom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    reliefGeom.computeVertexNormals();
    return { baseGeom, reliefGeom };
  }

  const { alternateDiagonals = false, jitterInterior } = opts;

  // Unified Solid Tile (with optional centered Dual Ducktail |><| female pockets cut cleanly)
  const uxGrid: number[][] = [];
  const uzGrid: number[][] = [];
  const hGrid: number[][] = [];
  for (let iz = 0; iz <= N; iz++) {
    const bz = -hs + (iz / N) * tileSize;
    const xRow: number[] = [];
    const zRow: number[] = [];
    const yRow: number[] = [];
    for (let ix = 0; ix <= N; ix++) {
      const bx = -hs + (ix / N) * tileSize;
      const isInterior = ix > 0 && ix < N && iz > 0 && iz < N;
      const [px, pz] = isInterior && jitterInterior ? jitterInterior(ix, iz, N, bx, bz) : [bx, bz];
      xRow.push(px);
      zRow.push(pz);
      yRow.push(Math.max(hasConnector ? cHeight + 1.0 : 0.6, sampleHeight(px, pz)));
    }
    uxGrid.push(xRow);
    uzGrid.push(zRow);
    hGrid.push(yRow);
  }

  const pos: number[] = [];
  // Top surface (+Y)
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const x00 = uxGrid[iz][ix];
      const z00 = uzGrid[iz][ix];
      const y00 = hGrid[iz][ix];
      const x10 = uxGrid[iz][ix + 1];
      const z10 = uzGrid[iz][ix + 1];
      const y10 = hGrid[iz][ix + 1];
      const x01 = uxGrid[iz + 1][ix];
      const z01 = uzGrid[iz + 1][ix];
      const y01 = hGrid[iz + 1][ix];
      const x11 = uxGrid[iz + 1][ix + 1];
      const z11 = uzGrid[iz + 1][ix + 1];
      const y11 = hGrid[iz + 1][ix + 1];
      if (alternateDiagonals && (ix + iz) % 2 === 1) {
        pushTriChecked(pos, makePt2D(x00, y00, z00), makePt2D(x01, y01, z01), makePt2D(x10, y10, z10), [0, 1, 0]);
        pushTriChecked(pos, makePt2D(x10, y10, z10), makePt2D(x01, y01, z01), makePt2D(x11, y11, z11), [0, 1, 0]);
      } else {
        pushTriChecked(pos, makePt2D(x00, y00, z00), makePt2D(x11, y11, z11), makePt2D(x10, y10, z10), [0, 1, 0]);
        pushTriChecked(pos, makePt2D(x00, y00, z00), makePt2D(x01, y01, z01), makePt2D(x11, y11, z11), [0, 1, 0]);
      }
    }
  }

  // Build exact bottom polygon loop (with centered |><| bowtie pockets if hasConnector)
  const hn = cWidth > 0 ? cNeck * 0.5 : 0;
  const hb = cBaseWidth(cWidth);
  const dP = cDepth;

  // For clean pocket-aligned outer skirt, build ordered CCW boundary points matching grid perimeter samples
  const outerRing: Array<{ x: number; z: number; topY: number; nx: number; nz: number }> = [];
  for (let ix = 0; ix < N; ix++) {
    outerRing.push({ x: -hs + (ix / N) * tileSize, z: -hs, topY: hGrid[0][ix], nx: 0, nz: -1 });
  }
  for (let iz = 0; iz < N; iz++) {
    outerRing.push({ x: hs, z: -hs + (iz / N) * tileSize, topY: hGrid[iz][N], nx: 1, nz: 0 });
  }
  for (let ix = N; ix > 0; ix--) {
    outerRing.push({ x: -hs + (ix / N) * tileSize, z: hs, topY: hGrid[N][ix], nx: 0, nz: 1 });
  }
  for (let iz = N; iz > 0; iz--) {
    outerRing.push({ x: -hs, z: -hs + (iz / N) * tileSize, topY: hGrid[iz][0], nx: -1, nz: 0 });
  }

  if (!hasConnector) {
    // Simple zero-T-junction bottom cap using exact boundary points around center
    for (let i = 0; i < outerRing.length; i++) {
      const a = outerRing[i];
      const b = outerRing[(i + 1) % outerRing.length];
      pushTriChecked(pos, [0, 0, 0], [a.x, 0, a.z], [b.x, 0, b.z], [0, -1, 0]);
      pushTriChecked(
        pos,
        [a.x, 0, a.z],
        [b.x, 0, b.z],
        [b.x, b.topY, b.z],
        [a.nx + b.nx, 0, a.nz + b.nz]
      );
      pushTriChecked(
        pos,
        [a.x, 0, a.z],
        [b.x, b.topY, b.z],
        [a.x, a.topY, a.z],
        [a.nx + b.nx, 0, a.nz + b.nz]
      );
    }
  } else {
    // Build exact 4-sided Dual Ducktail pocket walls from y=0..cHeight + upper skirt from cHeight..topY
    const hSlot = cHeight;
    // Grid sample points on each of the 4 edges (split symmetrically around pocket mouth [-hn .. +hn])
    const gridCoords = Array.from({ length: N + 1 }, (_, i) => -hs + (i / N) * tileSize);
    const sampleSideY = (side: 'N' | 'E' | 'S' | 'W', u: number): number => {
      const t = Math.max(0, Math.min(1, (u + hs) / tileSize)) * N;
      const i0 = Math.min(N - 1, Math.floor(t));
      const f = t - i0;
      if (side === 'N') return hGrid[0][i0] * (1 - f) + hGrid[0][i0 + 1] * f;
      if (side === 'S') return hGrid[N][i0] * (1 - f) + hGrid[N][i0 + 1] * f;
      if (side === 'W') return hGrid[i0][0] * (1 - f) + hGrid[i0 + 1][0] * f;
      return hGrid[i0][N] * (1 - f) + hGrid[i0 + 1][N] * f;
    };

    const buildEdgeWithPocket = (
      side: 'N' | 'E' | 'S' | 'W',
      isReverse: boolean
    ): Array<{ x: number; z: number; topY: number; isPocket: boolean; nx: number; nz: number }> => {
      const toWorld = (u: number, d: number): Pt2 => {
        if (side === 'N') return { x: u, z: -hs + d };
        if (side === 'S') return { x: u, z: hs - d };
        if (side === 'W') return { x: -hs + d, z: u };
        return { x: hs - d, z: u };
      };
      const outN: [number, number] =
        side === 'N' ? [0, -1] : side === 'S' ? [0, 1] : side === 'W' ? [-1, 0] : [1, 0];

      const us = isReverse ? [...gridCoords].reverse() : gridCoords;
      const pts: Array<{ x: number; z: number; topY: number; isPocket: boolean; nx: number; nz: number }> = [];

      const uEntryRaw = isReverse ? hn : -hn;
      const uExitRaw = isReverse ? -hn : hn;
      const snappedEntry = us.find((u) => Math.abs(u - uEntryRaw) <= 1e-4);
      const snappedExit = us.find((u) => Math.abs(u - uExitRaw) <= 1e-4);
      const uEntry = snappedEntry !== undefined ? snappedEntry : uEntryRaw;
      const uExit = snappedExit !== undefined ? snappedExit : uExitRaw;

      // Collect boundary vertices before mouth, pocket k0->k3->k2->k1, and after mouth
      const beforeUs = us.filter((u) => (isReverse ? u > uEntry + 1e-4 : u < uEntry - 1e-4));
      const afterUs = us.filter((u) => (isReverse ? u < uExit - 1e-4 : u > uExit + 1e-4));

      for (const u of beforeUs) {
        const p = toWorld(u, 0);
        pts.push({ x: p.x, z: p.z, topY: sampleSideY(side, u), isPocket: false, nx: outN[0], nz: outN[1] });
      }

      const wEntry = isReverse ? hb : -hb;
      const wExit = isReverse ? -hb : hb;

      const k0 = toWorld(uEntry, 0);
      const k3 = toWorld(wEntry, dP);
      const k2 = toWorld(wExit, dP);
      const k1 = toWorld(uExit, 0);

      pts.push({ x: k0.x, z: k0.z, topY: sampleSideY(side, uEntry), isPocket: false, nx: outN[0], nz: outN[1] });
      pts.push({ x: k3.x, z: k3.z, topY: hSlot, isPocket: true, nx: outN[0], nz: outN[1] });
      pts.push({ x: k2.x, z: k2.z, topY: hSlot, isPocket: true, nx: outN[0], nz: outN[1] });
      pts.push({ x: k1.x, z: k1.z, topY: sampleSideY(side, uExit), isPocket: false, nx: outN[0], nz: outN[1] });

      // Re-add interior afterUs excluding end corner (handled by next edge start corner)
      const afterInterior = afterUs.slice(0, -1);
      for (const u of afterInterior) {
        const p = toWorld(u, 0);
        pts.push({ x: p.x, z: p.z, topY: sampleSideY(side, u), isPocket: false, nx: outN[0], nz: outN[1] });
      }

      return pts;
    };

    const lowerPts: Pt2[] = [];
    const nEdge = buildEdgeWithPocket('N', false);
    const eEdge = buildEdgeWithPocket('E', false);
    const sEdge = buildEdgeWithPocket('S', true);
    const wEdge = buildEdgeWithPocket('W', true);
    const allLower = [...nEdge, ...eEdge, ...sEdge, ...wEdge];
    for (const p of allLower) lowerPts.push({ x: p.x, z: p.z });

    // Bottom cap (y = 0, -Y normal) using ShapeGeometry / triangulateShape
    const botShape = new THREE.Shape(lowerPts.map((p) => new THREE.Vector2(p.x, p.z)));
    const botFaces = THREE.ShapeUtils.triangulateShape(botShape.getPoints(), []);
    for (const [f0, f1, f2] of botFaces) {
      const a = lowerPts[f0];
      const b = lowerPts[f1];
      const c = lowerPts[f2];
      pushTriChecked(pos, [a.x, 0, a.z], [b.x, 0, b.z], [c.x, 0, c.z], [0, -1, 0]);
    }

    // Build vertical walls 0..hSlot along allLower
    for (let i = 0; i < allLower.length; i++) {
      const a = allLower[i];
      const b = allLower[(i + 1) % allLower.length];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const wallDir: [number, number, number] = [dz, 0, -dx];
      pushTriChecked(pos, [a.x, 0, a.z], [b.x, 0, b.z], [b.x, hSlot, b.z], wallDir);
      pushTriChecked(pos, [a.x, 0, a.z], [b.x, hSlot, b.z], [a.x, hSlot, a.z], wallDir);
    }

    // Build upper skirt & pocket roof ceiling for each of the 4 sides with ZERO T-junctions
    const emitSideUpperAndRoof = (side: 'N' | 'E' | 'S' | 'W', isReverse: boolean) => {
      const toWorld = (u: number, d: number): Pt2 => {
        if (side === 'N') return { x: u, z: -hs + d };
        if (side === 'S') return { x: u, z: hs - d };
        if (side === 'W') return { x: -hs + d, z: u };
        return { x: hs - d, z: u };
      };
      const outN: [number, number, number] =
        side === 'N' ? [0, 0, -1] : side === 'S' ? [0, 0, 1] : side === 'W' ? [-1, 0, 0] : [1, 0, 0];

      const us = isReverse ? [...gridCoords].reverse() : gridCoords;
      const uEntryRaw = isReverse ? hn : -hn;
      const uExitRaw = isReverse ? -hn : hn;
      const snappedEntry = us.find((u) => Math.abs(u - uEntryRaw) <= 1e-4);
      const snappedExit = us.find((u) => Math.abs(u - uExitRaw) <= 1e-4);
      const uEntry = snappedEntry !== undefined ? snappedEntry : uEntryRaw;
      const uExit = snappedExit !== undefined ? snappedExit : uExitRaw;
      const wEntry = isReverse ? hb : -hb;
      const wExit = isReverse ? -hb : hb;

      const k0 = toWorld(uEntry, 0);
      const k3 = toWorld(wEntry, dP);
      const k2 = toWorld(wExit, dP);
      const k1 = toWorld(uExit, 0);

      const insideUs = us.filter((u) =>
        isReverse
          ? u < uEntry - 1e-4 && u > uExit + 1e-4
          : u > uEntry + 1e-4 && u < uExit - 1e-4
      );
      const mouthNodes: Array<{ u: number; p: Pt2; topY: number }> = [
        { u: uEntry, p: k0, topY: sampleSideY(side, uEntry) },
        ...insideUs.map((u) => ({ u, p: toWorld(u, 0), topY: sampleSideY(side, u) })),
        { u: uExit, p: k1, topY: sampleSideY(side, uExit) },
      ];

      // Pocket ceiling fan at y = hSlot (-Y normal) from k3 & k2 to all mouthNodes so mouthNodes[i]->mouthNodes[i+1] has 0 T-junctions!
      const midIdx = Math.floor(mouthNodes.length / 2);
      for (let m = 0; m < midIdx; m++) {
        const ma = mouthNodes[m].p;
        const mb = mouthNodes[m + 1].p;
        pushTriChecked(pos, [k3.x, hSlot, k3.z], [ma.x, hSlot, ma.z], [mb.x, hSlot, mb.z], [0, -1, 0]);
      }
      pushTriChecked(
        pos,
        [k3.x, hSlot, k3.z],
        [mouthNodes[midIdx].p.x, hSlot, mouthNodes[midIdx].p.z],
        [k2.x, hSlot, k2.z],
        [0, -1, 0]
      );
      for (let m = midIdx; m < mouthNodes.length - 1; m++) {
        const ma = mouthNodes[m].p;
        const mb = mouthNodes[m + 1].p;
        pushTriChecked(pos, [k2.x, hSlot, k2.z], [ma.x, hSlot, ma.z], [mb.x, hSlot, mb.z], [0, -1, 0]);
      }

      // Upper vertical wall skirt: top edge strictly connects gridCoords (matching +Y heightfield),
      // while bottom edge at y = hSlot cleanly splits ONLY around k0 and k1 where they fall inside a grid interval.
      const toT = (u: number) => (isReverse ? -u : u);
      const tEntry = toT(uEntry);
      const tExit = toT(uExit);

      for (let i = 0; i < us.length - 1; i++) {
        const uA = us[i];
        const uB = us[i + 1];
        const tA = toT(uA);
        const tB = toT(uB);
        const pA = toWorld(uA, 0);
        const pB = toWorld(uB, 0);
        const topYA = sampleSideY(side, uA);
        const topYB = sampleSideY(side, uB);

        const hasEntry = tEntry > tA + 1e-4 && tEntry < tB - 1e-4;
        const hasExit = tExit > tA + 1e-4 && tExit < tB - 1e-4;

        if (!hasEntry && !hasExit) {
          pushTriChecked(pos, [pA.x, hSlot, pA.z], [pB.x, hSlot, pB.z], [pB.x, topYB, pB.z], outN);
          pushTriChecked(pos, [pA.x, hSlot, pA.z], [pB.x, topYB, pB.z], [pA.x, topYA, pA.z], outN);
        } else if (hasEntry && hasExit) {
          pushTriChecked(pos, [pA.x, hSlot, pA.z], [k0.x, hSlot, k0.z], [pA.x, topYA, pA.z], outN);
          pushTriChecked(pos, [k0.x, hSlot, k0.z], [k1.x, hSlot, k1.z], [pA.x, topYA, pA.z], outN);
          pushTriChecked(pos, [k1.x, hSlot, k1.z], [pB.x, topYB, pB.z], [pA.x, topYA, pA.z], outN);
          pushTriChecked(pos, [k1.x, hSlot, k1.z], [pB.x, hSlot, pB.z], [pB.x, topYB, pB.z], outN);
        } else {
          const kMid = hasEntry ? k0 : k1;
          pushTriChecked(pos, [pA.x, hSlot, pA.z], [kMid.x, hSlot, kMid.z], [pA.x, topYA, pA.z], outN);
          pushTriChecked(pos, [kMid.x, hSlot, kMid.z], [pB.x, topYB, pB.z], [pA.x, topYA, pA.z], outN);
          pushTriChecked(pos, [kMid.x, hSlot, kMid.z], [pB.x, hSlot, pB.z], [pB.x, topYB, pB.z], outN);
        }
      }
    };

    emitSideUpperAndRoof('N', false);
    emitSideUpperAndRoof('E', false);
    emitSideUpperAndRoof('S', true);
    emitSideUpperAndRoof('W', true);
  }

  const unifiedGeom = new THREE.BufferGeometry();
  unifiedGeom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  unifiedGeom.computeVertexNormals();
  return { unifiedGeom };
}

function cBaseWidth(cWidth: number): number {
  return Math.max(0, cWidth * 0.5);
}

/**
 * Watertight 2-manifold Polygon Prism with optional Top Bevel Chamfer.
 * Sits cleanly from y = yBottom to y = yTop (flat bottom, optional tilted top plane).
 */
export function buildWatertightPolygonColumnGeometry(
  polyXZ: Array<[number, number]>,
  yBottom: number,
  topHeightAt: (x: number, z: number) => number,
  bevelSize: number = 0
): THREE.BufferGeometry {
  if (polyXZ.length < 3) return new THREE.BufferGeometry();

  // Ensure CCW order in XZ (positive signed area in X,Z)
  let ring = polyXZ;
  if (polygonSignedAreaXZ(ring) < 0) {
    ring = [...ring].reverse();
  }

  const n = ring.length;
  const pos: number[] = [];

  // Centroid for bevel inset and flat cap fan
  let cx = 0;
  let cz = 0;
  for (const p of ring) {
    cx += p[0];
    cz += p[1];
  }
  cx /= n;
  cz /= n;

  // Bottom cap (y = yBottom, -Y normal) using triangulateShape (handles slightly concave clipped shapes safely!)
  const botVecs = ring.map((p) => new THREE.Vector2(p[0], p[1]));
  const capFaces = THREE.ShapeUtils.triangulateShape(botVecs, []);
  for (const [f0, f1, f2] of capFaces) {
    const a = ring[f0];
    const b = ring[f1];
    const c = ring[f2];
    pushTriChecked(pos, [a[0], yBottom, a[1]], [b[0], yBottom, b[1]], [c[0], yBottom, c[1]], [0, -1, 0]);
  }

  const hasBevel = bevelSize > 0.05;
  const minEdge = ring.reduce((acc, p, i) => {
    const q = ring[(i + 1) % n];
    return Math.min(acc, Math.hypot(q[0] - p[0], q[1] - p[1]));
  }, Infinity);
  const safeBevel = hasBevel ? Math.min(bevelSize, minEdge * 0.25) : 0;

  if (safeBevel > 0.05) {
    const innerRing: Array<[number, number]> = ring.map((p) => {
      const dx = p[0] - cx;
      const dz = p[1] - cz;
      const len = Math.hypot(dx, dz) || 1;
      const f = Math.max(0.25, (len - safeBevel) / len);
      return [cx + dx * f, cz + dz * f];
    });

    // Side walls yBottom .. (topY - safeBevel)
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      const a = ring[i];
      const b = ring[next];
      const ya = Math.max(yBottom + 0.2, topHeightAt(a[0], a[1]) - safeBevel);
      const yb = Math.max(yBottom + 0.2, topHeightAt(b[0], b[1]) - safeBevel);
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const edgeLen = Math.hypot(dx, dz);
      const outN: [number, number, number] = [dz, 0, -dx];
      pushTriChecked(pos, [a[0], yBottom, a[1]], [b[0], yBottom, b[1]], [b[0], yb, b[1]], outN);
      pushTriChecked(pos, [a[0], yBottom, a[1]], [b[0], yb, b[1]], [a[0], ya, a[1]], outN);

      const ia = innerRing[i];
      const ib = innerRing[next];
      const tya = Math.max(ya + 0.05, topHeightAt(ia[0], ia[1]));
      const tyb = Math.max(yb + 0.05, topHeightAt(ib[0], ib[1]));
      const bevN: [number, number, number] = [dz, edgeLen * 0.5, -dx];
      pushTriChecked(pos, [a[0], ya, a[1]], [b[0], yb, b[1]], [ib[0], tyb, ib[1]], bevN);
      pushTriChecked(pos, [a[0], ya, a[1]], [ib[0], tyb, ib[1]], [ia[0], tya, ia[1]], bevN);
    }

    // Top inner cap (+Y)
    const topVecs = innerRing.map((p) => new THREE.Vector2(p[0], p[1]));
    const topFaces = THREE.ShapeUtils.triangulateShape(topVecs, []);
    for (const [f0, f1, f2] of topFaces) {
      const a = innerRing[f0];
      const b = innerRing[f1];
      const c = innerRing[f2];
      const ya = Math.max(yBottom + 0.25, topHeightAt(a[0], a[1]));
      const yb = Math.max(yBottom + 0.25, topHeightAt(b[0], b[1]));
      const yc = Math.max(yBottom + 0.25, topHeightAt(c[0], c[1]));
      pushTriChecked(pos, [a[0], ya, a[1]], [b[0], yb, b[1]], [c[0], yc, c[1]], [0, 1, 0]);
    }
  } else {
    // Crisp sharp edges: side walls + top cap
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      const a = ring[i];
      const b = ring[next];
      const ya = Math.max(yBottom + 0.2, topHeightAt(a[0], a[1]));
      const yb = Math.max(yBottom + 0.2, topHeightAt(b[0], b[1]));
      const outN: [number, number, number] = [b[1] - a[1], 0, -(b[0] - a[0])];
      pushTriChecked(pos, [a[0], yBottom, a[1]], [b[0], yBottom, b[1]], [b[0], yb, b[1]], outN);
      pushTriChecked(pos, [a[0], yBottom, a[1]], [b[0], yb, b[1]], [a[0], ya, a[1]], outN);
    }
    for (const [f0, f1, f2] of capFaces) {
      const a = ring[f0];
      const b = ring[f1];
      const c = ring[f2];
      const ya = Math.max(yBottom + 0.2, topHeightAt(a[0], a[1]));
      const yb = Math.max(yBottom + 0.2, topHeightAt(b[0], b[1]));
      const yc = Math.max(yBottom + 0.2, topHeightAt(c[0], c[1]));
      pushTriChecked(pos, [a[0], ya, a[1]], [b[0], yb, b[1]], [c[0], yc, c[1]], [0, 1, 0]);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Sutherland-Hodgman clip of a 2D polygon in XZ against axis-aligned rectangle [minX, maxX] × [minZ, maxZ].
 */
export function clipPolygonToRectXZ(
  poly: Array<[number, number]>,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): Array<[number, number]> {
  let output = poly;
  const clipEdge = (
    pts: Array<[number, number]>,
    inside: (p: [number, number]) => boolean,
    intersect: (a: [number, number], b: [number, number]) => [number, number]
  ) => {
    const res: Array<[number, number]> = [];
    if (pts.length === 0) return res;
    let S = pts[pts.length - 1];
    for (const E of pts) {
      if (inside(E)) {
        if (!inside(S)) res.push(intersect(S, E));
        res.push(E);
      } else if (inside(S)) {
        res.push(intersect(S, E));
      }
      S = E;
    }
    return res;
  };

  output = clipEdge(
    output,
    (p) => p[0] >= minX,
    (a, b) => {
      const t = (minX - a[0]) / (b[0] - a[0] + 1e-18);
      return [minX, a[1] + (b[1] - a[1]) * t];
    }
  );
  output = clipEdge(
    output,
    (p) => p[0] <= maxX,
    (a, b) => {
      const t = (maxX - a[0]) / (b[0] - a[0] + 1e-18);
      return [maxX, a[1] + (b[1] - a[1]) * t];
    }
  );
  output = clipEdge(
    output,
    (p) => p[1] >= minZ,
    (a, b) => {
      const t = (minZ - a[1]) / (b[1] - a[1] + 1e-18);
      return [a[0] + (b[0] - a[0]) * t, minZ];
    }
  );
  output = clipEdge(
    output,
    (p) => p[1] <= maxZ,
    (a, b) => {
      const t = (maxZ - a[1]) / (b[1] - a[1] + 1e-18);
      return [a[0] + (b[0] - a[0]) * t, maxZ];
    }
  );

  // Deduplicate near-identical adjacent vertices
  const cleaned: Array<[number, number]> = [];
  for (const p of output) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 1e-4) {
      cleaned.push(p);
    }
  }
  if (
    cleaned.length > 2 &&
    Math.hypot(cleaned[0][0] - cleaned[cleaned.length - 1][0], cleaned[0][1] - cleaned[cleaned.length - 1][1]) < 1e-4
  ) {
    cleaned.pop();
  }
  return cleaned;
}
