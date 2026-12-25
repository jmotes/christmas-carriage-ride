import * as THREE from 'three';
import { roadHeight, roadX } from '../core/road.js';
import { LIGHT_GRID } from '../core/uniforms.js';

// While baking, each grid point has 13 numbers: rgb of the average light, rgb of its change along x, y and z,
// then 1 if the point is in the open or 0 if it is inside a wall
export const LIGHT_VALUES = 12;
export const IS_OPEN = 12;
export const POINT_VALUES = 13;

const FILL_PASSES = 5;
const HALF_FLOAT_ONE = 15360;

const [COUNT_X, COUNT_Y, COUNT_Z] = LIGHT_GRID.n;
const POINT_COUNT = COUNT_X * COUNT_Y * COUNT_Z;

// Steps along the grid to the six points next to one
// prettier-ignore
const NEIGHBORS = [
  [-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1],
];

const gridCoordinates = (index) => [
  index % COUNT_X,
  Math.floor(index / COUNT_X) % COUNT_Y,
  Math.floor(index / COUNT_X / COUNT_Y),
];

const isInGrid = (x, y, z) =>
  x >= 0 && y >= 0 && z >= 0 && x < COUNT_X && y < COUNT_Y && z < COUNT_Z;

/**
 * Where a grid point is in the world. The grid follows the bends and slopes of the road.
 */
export function gridPointPosition(index) {
  const [column, row, slice] = gridCoordinates(index);
  const { min, step } = LIGHT_GRID;
  const z = min.z + slice * step.z;
  return new THREE.Vector3(
    min.x + column * step.x + roadX(z),
    min.y + 0.3 + row * step.y + roadHeight(z),
    z,
  );
}

/**
 * Gives points inside walls the average light of their open neighbors, so walls don't look dark at the edges.
 * Each pass reaches one point deeper.
 */
export function fillWalledInPoints(points) {
  for (let pass = 0; pass < FILL_PASSES; pass++) {
    const filled = [];
    for (let index = 0; index < POINT_COUNT; index++) {
      const isOpen = points[index * POINT_VALUES + IS_OPEN];
      const light = isOpen ? null : averageOfOpenNeighbors(points, index);
      if (light) {
        filled.push([index, light]);
      }
    }
    // Written only after the whole pass, so the order of the points makes no difference
    for (const [index, light] of filled) {
      points.set(light, index * POINT_VALUES);
      points[index * POINT_VALUES + IS_OPEN] = 1;
    }
  }
}

function averageOfOpenNeighbors(points, index) {
  const [x, y, z] = gridCoordinates(index);
  const sum = new Float32Array(LIGHT_VALUES);
  let openCount = 0;
  for (const [stepX, stepY, stepZ] of NEIGHBORS) {
    if (!isInGrid(x + stepX, y + stepY, z + stepZ)) {
      continue;
    }
    const neighbor = (index + stepX + COUNT_X * (stepY + COUNT_Y * stepZ)) * POINT_VALUES;
    if (points[neighbor + IS_OPEN]) {
      openCount++;
      for (let k = 0; k < LIGHT_VALUES; k++) {
        sum[k] += points[neighbor + k];
      }
    }
  }
  return openCount ? sum.map((value) => value / openCount) : null;
}

/**
 * Packs the points as half floats in four blocks of rgba, one for each texture that `setLightGrid` fills: the
 * average light, then its change along x, y and z.
 */
export function packGrid(points) {
  const packed = new Uint16Array(POINT_COUNT * 16);
  for (let index = 0; index < POINT_COUNT; index++) {
    for (let block = 0; block < 4; block++) {
      const texel = (block * POINT_COUNT + index) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const value = points[index * POINT_VALUES + block * 3 + channel];
        packed[texel + channel] = THREE.DataUtils.toHalfFloat(value);
      }
      packed[texel + 3] = HALF_FLOAT_ONE;
    }
  }
  return packed;
}
