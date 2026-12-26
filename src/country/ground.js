import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/math.js';
import { openTrackUv, roadHeight, roadX } from '../core/road.js';
import { geometryFrom } from '../geometry/shapes.js';
import {
  BRIDGE,
  CABIN,
  CABIN_STEPS,
  CHURCHYARD_GATE,
  CHURCH_DOOR,
  YARD,
  creekZ,
  distanceToSegment,
} from './places.js';

const WHEEL_OFFSET = 0.82; // from the middle of the road to each wheel rut
const RUT_WIDTH = 0.17;
const CABIN_PATH_START = [YARD.x - 2, YARD.z - 1];
const FAR_AWAY = 99;

/**
 * Smooth, repeatable unevenness, roughly -1..1.
 */
const bumps = (x, z) =>
  Math.sin(x * 2.1 + z * 1.3) * 0.4 +
  Math.sin(x * 5.3 - z * 2.9 + 1) * 0.3 +
  Math.sin(z * 7.1 + x * 3.7) * 0.18 +
  Math.sin(z * 0.63 + 2) * 0.5;

/**
 * Signed distance from the middle of the road, measured square to the way it runs.
 */
const offsetFromRoad = (x, z) => {
  const slope = roadX(z + 0.5) - roadX(z - 0.5);
  return (x - roadX(z)) / Math.sqrt(1 + slope * slope);
};

/**
 * 1 in the bottom of a wheel rut, falling to 0 beside it.
 */
const rutDepth = (roadOffset, z) => {
  const wander = 0.09 * Math.sin(z * 0.23) + 0.05 * Math.sin(z * 0.61 + 1);
  const right = (roadOffset - WHEEL_OFFSET - wander) / RUT_WIDTH;
  const left = (roadOffset + WHEEL_OFFSET - wander) / RUT_WIDTH;
  return Math.max(Math.exp(-right * right), Math.exp(-left * left));
};

/**
 * Distance to the nearest shoveled footpath: gate to church door, or yard to cabin.
 */
const distanceToFootpath = (x, z) => {
  const toChurch = z > -100 ? distanceToSegment(x, z, CHURCHYARD_GATE, CHURCH_DOOR) : FAR_AWAY;
  const toCabin = z < -205 ? distanceToSegment(x, z, CABIN_PATH_START, CABIN_STEPS) : FAR_AWAY;
  return Math.min(toChurch, toCabin);
};

/**
 * Snow depth, leaving the creek out of account.
 */
function snowDepthAt(x, z, roadOffset) {
  const roadDistance = Math.abs(roadOffset);
  const yardDistance = Math.hypot(x - YARD.x, z - YARD.z);
  const roadEdge = roadDistance + 0.22 * bumps(x * 0.5, z * 0.5);

  const packed =
    0.085 +
    0.028 * bumps(x, z) -
    0.055 * rutDepth(roadOffset, z) +
    0.03 * smoothstep(0.45, 0, roadDistance);
  const untouched =
    0.25 +
    0.05 * bumps(x * 0.4, z * 0.4) +
    0.05 * bumps(x * 0.13, z * 0.11) +
    0.018 * bumps(x * 1.1, z * 0.9);
  const cleared = Math.max(
    smoothstep(2.7, 1.9, roadEdge),
    smoothstep(5.6, 4.4, yardDistance + 0.3 * bumps(x * 0.4, z * 0.4)) * 0.9,
  );
  // the ridge of snow pushed aside along the road
  const bank =
    0.15 *
    Math.exp(-(((roadEdge - 2.95) / 0.5) ** 2)) *
    (0.7 + 0.3 * bumps(z * 0.7, 2)) *
    (1 - smoothstep(8, 5.5, yardDistance));

  const depth = lerp(untouched, packed, cleared) + bank;
  const onFootpath = smoothstep(1.15, 0.7, distanceToFootpath(x, z));
  return lerp(depth, 0.06 + 0.02 * bumps(x, z), onFootpath);
}

/**
 * Height of the earth under the snow, leaving out the creek. Flat near town, road and cabin.
 */
function earthHeightAt(x, z, roadDistance) {
  const pastTown = smoothstep(104, 126, -z);
  const awayFromCabin = smoothstep(11, 20, Math.hypot(x - CABIN.x, z - CABIN.z));
  const awayFromRoad = smoothstep(6, 34, roadDistance);
  const rolling = 1.1 * Math.sin(x * 0.13 + z * 0.05) + 0.8 * Math.sin(z * 0.11 - x * 0.07 + 1);
  const farHills = 7 + 3 * Math.sin(x * 0.05 + z * 0.03);
  return (
    roadHeight(z) +
    pastTown * awayFromCabin * awayFromRoad * (rolling + 0.9) +
    pastTown * smoothstep(26, 95, roadDistance) * farHills +
    pastTown * 0.1 * bumps(x * 0.22, z * 0.2) * smoothstep(3, 8, roadDistance)
  );
}

/**
 * Ground beyond the square: [height of the snow surface, snow depth] at a world position.
 */
export function countryGroundAt(x, z) {
  const roadOffset = offsetFromRoad(x, z);
  let depth = snowDepthAt(x, z, roadOffset);
  let earth = earthHeightAt(x, z, Math.abs(roadOffset));

  const creekDistance = Math.abs(z - creekZ(x)) + 0.5 * bumps(x * 0.3, 1);
  const inCreekBed = smoothstep(8.4, 3.4, creekDistance);
  if (inCreekBed > 0) {
    earth = lerp(earth, -1.12 - 0.3 * smoothstep(2.7, 1.9, creekDistance), inCreekBed);
    depth = lerp(depth, 0.16 + 0.05 * bumps(x * 0.7, z * 0.7), inCreekBed);
    if (creekDistance < 2.7) {
      depth *= smoothstep(1.7, 2.6, creekDistance + 0.35 * bumps(x * 0.9, z));
    }
  }
  depth = Math.max(-0.004, depth);
  return [earth + depth, depth];
}

/**
 * Height of the snow surface beyond the square, for standing things on.
 */
export const snowHeightAt = (x, z) => countryGroundAt(x, z)[0];

const isOnBridge = (x, z) =>
  Math.abs(z - BRIDGE.z) < BRIDGE.half + 0.15 && Math.abs(x - BRIDGE.x) < 2.75;

const isOnCabinPorch = (x, z) => {
  const dx = x - CABIN.x;
  const dz = z - CABIN.z;
  const cos = Math.cos(CABIN.ry);
  const sin = Math.sin(CABIN.ry);
  const across = dx * cos - dz * sin;
  const forward = dx * sin + dz * cos;
  return Math.abs(across) < 4.3 && forward > 0 && forward < 2.4;
};

/**
 * Height that feet and wheels stand on: the bridge deck, the cabin porch or the snow.
 */
export function countryTreadHeight(x, z) {
  if (isOnBridge(x, z)) {
    return BRIDGE.deck;
  }
  if (isOnCabinPorch(x, z)) {
    return roadHeight(CABIN.z) + 0.62;
  }
  return snowHeightAt(x, z);
}

// --- Hills either side of the carriage track ---

const HILLS_START_Z = -74;
const HILLS_END_Z = -330;
const HILL_COLUMNS = 46;
const HILL_ROWS = 170;
const INNER_OFFSETS = [9, 9.45]; // the first column is tucked under the edge of the road mesh

/**
 * Distance from the road for a column of hill vertices. Columns spread out farther away.
 */
const hillColumnOffset = (column) =>
  column < 2 ? INNER_OFFSETS[column] : 9.45 + 125 * ((column - 1) / (HILL_COLUMNS - 1)) ** 1.7;

function hillIndices(side) {
  const indices = [];
  for (let row = 0; row < HILL_ROWS; row++) {
    for (let column = 0; column < HILL_COLUMNS; column++) {
      const a = row * (HILL_COLUMNS + 1) + column;
      const b = a + HILL_COLUMNS + 1;
      // the left side is mirrored, so its triangles wind the other way to keep facing up
      if (side > 0) {
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      } else {
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  return indices;
}

const hillRowZ = (row) => lerp(HILLS_START_Z, HILLS_END_Z, row / HILL_ROWS);

/**
 * [height of the snow, its depth, how far out of town] at a point of the hills.
 */
function hillVertex(x, z) {
  const [height, depth] = countryGroundAt(x, z);
  const inCountry = smoothstep(-74, -86, z);
  const townHeight = 0.2 + 0.03 * bumps(x * 0.5, z * 0.5);
  return [lerp(townHeight, height, inCountry), lerp(0.2, depth, inCountry), inCountry];
}

/**
 * Height of the hills as they are drawn: straight between the points of their grid.
 */
export function hillHeightAt(x, z) {
  const row = clamp(
    ((z - HILLS_START_Z) / (HILLS_END_Z - HILLS_START_Z)) * HILL_ROWS,
    0,
    HILL_ROWS - 0.001,
  );
  const nearRow = Math.floor(row);
  const nearX = roadX(hillRowZ(nearRow));
  const farX = roadX(hillRowZ(nearRow + 1));
  const offset = x - lerp(nearX, farX, row - nearRow);
  const side = Math.sign(offset);
  let column = 1;
  while (column < HILL_COLUMNS - 1 && hillColumnOffset(column + 1) < Math.abs(offset)) {
    column++;
  }
  const inner = hillColumnOffset(column);
  const outer = hillColumnOffset(column + 1);
  const outward = clamp((Math.abs(offset) - inner) / (outer - inner), 0, 1);
  const heightInRow = (middleX, z) =>
    lerp(
      hillVertex(middleX + side * inner, z)[0],
      hillVertex(middleX + side * outer, z)[0],
      outward,
    );
  return lerp(
    heightInRow(nearX, hillRowZ(nearRow)),
    heightInRow(farX, hillRowZ(nearRow + 1)),
    row - nearRow,
  );
}

/**
 * One side's hills. `side` is -1 for left of the road, 1 for right.
 */
function hillGeometry(side) {
  const positions = [];
  const snow = [];
  const trackUvs = [];
  for (let row = 0; row <= HILL_ROWS; row++) {
    const z = hillRowZ(row);
    for (let column = 0; column <= HILL_COLUMNS; column++) {
      const offset = side * hillColumnOffset(column);
      const x = roadX(z) + offset;
      const [height, depth, inCountry] = hillVertex(x, z);
      const tuck = column ? 0 : 0.08;
      positions.push(x, height - tuck, z);
      snow.push(depth, 0, 1 - inCountry);
      trackUvs.push(...openTrackUv(x, z));
    }
  }
  const uvs = new Array((positions.length / 3) * 2).fill(0);
  const geometry = geometryFrom(positions, null, uvs, hillIndices(side));
  // Read by the ground shader in town.js. aS: snow depth, sidewalk (0..1), paved (1) or dirt (0).
  // aT: place in the texture of tracks on open ground.
  geometry.setAttribute('aS', new THREE.Float32BufferAttribute(snow, 3));
  geometry.setAttribute('aT', new THREE.Float32BufferAttribute(trackUvs, 2));
  return geometry;
}

/**
 * Adds the snowy hills on both sides of the road, using the town's ground material.
 */
export function addCountryGround(scene, groundMaterial) {
  for (const side of [-1, 1]) {
    const hills = new THREE.Mesh(hillGeometry(side), groundMaterial);
    hills.receiveShadow = true;
    hills.name = 'ground';
    hills.userData.z0 = HILLS_START_Z;
    hills.userData.z1 = HILLS_END_Z;
    scene.add(hills);
  }
}
