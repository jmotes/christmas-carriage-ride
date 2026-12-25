import * as THREE from 'three';
import { clamp } from '../core/math.js';

/**
 * Where the church stands. `ry` is its turn about the vertical axis, in radians.
 */
export const CHURCH = { x: -9.5, z: -92, ry: 0.28 };

/**
 * The church bell, which the ride's sound comes from.
 */
export const BELFRY = new THREE.Vector3(-9.6, 18, -92.6);

/**
 * The covered bridge. `half` is half its length along z, `deck` the height of its floor.
 */
export const BRIDGE = { x: 16, z: -147, half: 9, deck: 1.32 };

/**
 * Where the cabin stands, turned by `ry` radians.
 */
export const CABIN = { x: -12.6, z: -221.5, ry: 0.72 };

/**
 * Center of the cleared yard in front of the cabin, where the ride ends.
 */
export const YARD = { x: -4, z: -213.5 };

/**
 * Turns a point given in a building's own frame (its front faces +z) into world [x, z].
 */
export const toWorldXZ = (building, x, z) => [
  building.x + x * Math.cos(building.ry) + z * Math.sin(building.ry),
  building.z - x * Math.sin(building.ry) + z * Math.cos(building.ry),
];

export const CHURCHYARD_GATE = [-1.4, -86.4];
export const CHURCH_DOOR = toWorldXZ(CHURCH, 0, 3.4);
export const CABIN_STEPS = toWorldXZ(CABIN, 0, 3.4);

/**
 * Distance from (x, z) to the straight line between two [x, z] points.
 */
export const distanceToSegment = (x, z, from, to) => {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const t = clamp(((x - from[0]) * dx + (z - from[1]) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(x - from[0] - dx * t, z - from[1] - dz * t);
};

/**
 * Middle of the winding creek: its z at a given x.
 */
export const creekZ = (x) =>
  BRIDGE.z + 1.6 * Math.sin((x - BRIDGE.x) * 0.085) + 0.7 * Math.sin((x - BRIDGE.x) * 0.21);
