import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/** Fit all eight world-space corners in both screen axes, with room for preview controls. */
export function fitPerspectiveBounds(
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  bounds: THREE.Box3,
  viewport: { width: number; height: number },
  options: { padding?: number; bottomReservePx?: number; minDistance?: number } = {},
) {
  if (bounds.isEmpty()) return;
  const center = bounds.getCenter(new THREE.Vector3());
  const direction = camera.position.clone().sub(controls.target).normalize();
  if (direction.lengthSq() < 0.5) direction.set(0.7, 0.9, 1).normalize();
  camera.position.copy(center).add(direction);
  camera.lookAt(center);
  camera.updateMatrixWorld(true);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const tanH = tanV * Math.max(0.1, viewport.width / Math.max(1, viewport.height));
  const padding = options.padding ?? 0.12;
  const usableX = Math.max(0.45, 1 - padding * 2);
  const usableY = Math.max(0.42, 1 - padding * 2 - (options.bottomReservePx ?? 0) / Math.max(1, viewport.height));
  let distance = options.minDistance ?? 80;
  for (const x of [bounds.min.x, bounds.max.x])
    for (const y of [bounds.min.y, bounds.max.y])
      for (const z of [bounds.min.z, bounds.max.z]) {
        const offset = new THREE.Vector3(x, y, z).sub(center);
        const towardCamera = offset.dot(direction);
        distance = Math.max(
          distance,
          towardCamera + Math.abs(offset.dot(right)) / (tanH * usableX),
          towardCamera + Math.abs(offset.dot(up)) / (tanV * usableY),
        );
      }
  controls.target.copy(center);
  camera.position.copy(center).addScaledVector(direction, distance);
  camera.updateProjectionMatrix();
  controls.update();
}
