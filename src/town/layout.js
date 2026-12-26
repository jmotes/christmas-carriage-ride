import * as THREE from 'three';

/**
 * Distance from the middle of the road to the shopfronts, on both sides.
 */
export const SHOPFRONT_X = 9.2;

/**
 * Distance from the middle of the road to the curb, on both sides.
 */
export const CURB_X = 4.55;

/**
 * How far the finely shaped strip of ground reaches to either side of the road.
 */
export const ROAD_STRIP_HALF_WIDTH = 9.45;

/**
 * The Christmas tree in the middle of the square.
 */
export const GREAT_TREE = { x: 0, z: -64, height: 14.5 };

/**
 * Where the carolers stand.
 */
export const CHOIR = new THREE.Vector3(-8.2, 0.2, -50.3);

export const QUARTER_TURN = Math.PI / 2;

const LAMP_ROW_Z = [18, 4, -10, -24, -38];

/**
 * [x, z] of every gas lamp in town. The right-hand row is offset so the lamps alternate.
 */
export const LAMP_POSITIONS = [
  ...LAMP_ROW_Z.map((z) => [-5.05, z]),
  ...LAMP_ROW_Z.map((z) => [5.05, z - 5]),
  [-9.5, -55],
  [9.5, -55],
];
