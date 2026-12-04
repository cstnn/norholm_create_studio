/**
 * Client-Side Binary STL Exporter
 * Generates watertight 3D print files from Three.js BufferGeometry or Object3D hierarchies.
 */

import * as THREE from 'three';
import { triggerBinaryDownload } from './browserDownload';

export function buildStlBinaryBytes(objects: THREE.Object3D[]): Uint8Array | null {
  // Extract all triangles from meshes
  const triangles: { normal: THREE.Vector3; a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3 }[] = [];
  const _vA = new THREE.Vector3();
  const _vB = new THREE.Vector3();
  const _vC = new THREE.Vector3();
  const _cb = new THREE.Vector3();
  const _ab = new THREE.Vector3();

  for (const obj of objects) {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const geom = mesh.geometry;
        if (!geom) return;

        mesh.updateWorldMatrix(true, false);
        const worldMatrix = mesh.matrixWorld;

        const positionAttr = geom.getAttribute('position');
        if (!positionAttr) return;

        const index = geom.getIndex();

        if (index) {
          for (let i = 0; i < index.count; i += 3) {
            const iA = index.getX(i);
            const iB = index.getX(i + 1);
            const iC = index.getX(i + 2);

            _vA.fromBufferAttribute(positionAttr, iA).applyMatrix4(worldMatrix);
            _vB.fromBufferAttribute(positionAttr, iB).applyMatrix4(worldMatrix);
            _vC.fromBufferAttribute(positionAttr, iC).applyMatrix4(worldMatrix);

            _cb.subVectors(_vC, _vB);
            _ab.subVectors(_vA, _vB);
            _cb.cross(_ab).normalize();

            triangles.push({
              normal: _cb.clone(),
              a: _vA.clone(),
              b: _vB.clone(),
              c: _vC.clone(),
            });
          }
        } else {
          for (let i = 0; i < positionAttr.count; i += 3) {
            _vA.fromBufferAttribute(positionAttr, i).applyMatrix4(worldMatrix);
            _vB.fromBufferAttribute(positionAttr, i + 1).applyMatrix4(worldMatrix);
            _vC.fromBufferAttribute(positionAttr, i + 2).applyMatrix4(worldMatrix);

            _cb.subVectors(_vC, _vB);
            _ab.subVectors(_vA, _vB);
            _cb.cross(_ab).normalize();

            triangles.push({
              normal: _cb.clone(),
              a: _vA.clone(),
              b: _vB.clone(),
              c: _vC.clone(),
            });
          }
        }
      }
    });
  }

  if (triangles.length === 0) {
    return null;
  }

  // Calculate buffer size: 80 bytes header + 4 bytes triangle count + 50 bytes per triangle
  const bufferSize = 84 + triangles.length * 50;
  const bytes = new Uint8Array(bufferSize);
  const dataView = new DataView(bytes.buffer);

  // Write 80 byte ASCII header
  const headerText = 'NORHOLM Modular Grid - Binary STL - Exported Client-Side';
  for (let i = 0; i < 80; i++) {
    dataView.setUint8(i, i < headerText.length ? headerText.charCodeAt(i) : 32);
  }

  // Write triangle count (little endian uint32)
  dataView.setUint32(80, triangles.length, true);

  // Write triangles
  let offset = 84;
  for (let i = 0; i < triangles.length; i++) {
    const tri = triangles[i];

    // Normal
    dataView.setFloat32(offset, tri.normal.x, true);
    dataView.setFloat32(offset + 4, tri.normal.y, true);
    dataView.setFloat32(offset + 8, tri.normal.z, true);
    offset += 12;

    // Vertex 1
    dataView.setFloat32(offset, tri.a.x, true);
    dataView.setFloat32(offset + 4, tri.a.y, true);
    dataView.setFloat32(offset + 8, tri.a.z, true);
    offset += 12;

    // Vertex 2
    dataView.setFloat32(offset, tri.b.x, true);
    dataView.setFloat32(offset + 4, tri.b.y, true);
    dataView.setFloat32(offset + 8, tri.b.z, true);
    offset += 12;

    // Vertex 3
    dataView.setFloat32(offset, tri.c.x, true);
    dataView.setFloat32(offset + 4, tri.c.y, true);
    dataView.setFloat32(offset + 8, tri.c.z, true);
    offset += 12;

    // Attribute byte count (uint16)
    dataView.setUint16(offset, 0, true);
    offset += 2;
  }

  return bytes;
}

export function exportToStlBinary(objects: THREE.Object3D[], filename: string = 'grid_model.stl'): void {
  const bytes = buildStlBinaryBytes(objects);
  if (!bytes) {
    console.warn('No triangles found for STL export');
    return;
  }
  triggerBinaryDownload(bytes, filename, 'application/octet-stream');
}
