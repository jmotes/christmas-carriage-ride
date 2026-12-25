import * as THREE from 'three';

export const HALF_PI = Math.PI / 2;

export const vec3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const worldPosition = (object) => object.getWorldPosition(new THREE.Vector3());

export const worldRotation = (object) => object.getWorldQuaternion(new THREE.Quaternion());

const inverseRotation = new THREE.Quaternion();

/**
 * Turns a world position into one relative to an unscaled `group` that stands in the scene.
 */
export const toLocal = (group, point, out) =>
  out
    .copy(point)
    .sub(group.position)
    .applyQuaternion(inverseRotation.copy(group.quaternion).invert());
