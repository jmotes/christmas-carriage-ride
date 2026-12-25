import { lerp, smoothstep } from '../core/math.js';
import { roadX } from '../core/road.js';
import { countryGroundAt, countryTreadHeight } from '../country/country.js';
import { CURB_X, GREAT_TREE, SHOPFRONT_X } from './layout.js';

// Distances from the middle of the road.
const WHEEL_RUTS_X = [0.86, 2.36, -0.86, -2.36];
const HOOF_PATH_X = 1.61;

/**
 * Uneven snow, from a sum of sine waves. Roughly -1.4 to 1.4.
 */
export const unevenness = (x, z) =>
  Math.sin(x * 2.1 + z * 1.3) * 0.4 +
  Math.sin(x * 5.3 - z * 2.9 + 1) * 0.3 +
  Math.sin(z * 7.1 + x * 3.7) * 0.18 +
  Math.sin(z * 0.63 + 2) * 0.5;

/**
 * 0 on the street, 1 on the square, where the pavements and curbs end.
 */
export const squareAmount = (z) => smoothstep(-43, -47, z);

/**
 * 1 in town, falling to 0 where the country road takes over.
 */
export const townAmount = (z) => 1 - countryAmount(z);

const countryAmount = (z) => smoothstep(74, 84, -z);

/**
 * Height of the ground and depth of the snow on it at a point, as [height, snowDepth].
 */
export function groundAt(x, z) {
  if (z >= -74) {
    return townGroundAt(x, z);
  }
  const country = countryGroundAt(x, z);
  const blend = countryAmount(z);
  if (blend >= 1) {
    return country;
  }
  const town = townGroundAt(x, z);
  return [lerp(town[0], country[0], blend), lerp(town[1], country[1], blend)];
}

function townGroundAt(x, z) {
  const fromCenter = Math.abs(x);
  const square = squareAmount(z);
  const pavement = smoothstep(CURB_X - 0.03, CURB_X + 0.03, fromCenter) * (1 - square);
  // The road is highest in the middle so that water runs off, and the pavement is a step up.
  const stoneHeight = 0.07 * (1 - Math.min(1, fromCenter / 4.4) ** 2) + pavement * 0.15;

  let depth =
    lerp(roadSnowDepth(x, z), pavementSnowDepth(x, z), pavement) +
    curbSnowDepth(x, z) * (1 - square);
  if (square > 0) {
    depth = lerp(depth, squareSnowDepth(x, z), square);
  }
  depth = Math.max(-0.004, depth);
  return [stoneHeight * (1 - square * 0.4) + depth, depth];
}

/**
 * Snow on the road, pressed into ruts by wheels and broken up along the hoof path.
 */
function roadSnowDepth(x, z) {
  const wander = 0.1 * Math.sin(z * 0.21) + 0.05 * Math.sin(z * 0.57 + 1);
  let rut = 0;
  for (const rutX of WHEEL_RUTS_X) {
    const offset = (x - rutX - wander) / 0.13;
    rut = Math.max(rut, Math.exp(-offset * offset));
  }
  const fromHoofPath = Math.abs(Math.abs(x) - HOOF_PATH_X);
  const hoofPrint = Math.sin(z * 3.1 + x) > 0 ? 1 : 0.4;
  return (
    0.075 +
    0.03 * unevenness(x, z) -
    0.085 * rut +
    0.03 * smoothstep(0.35, 0, fromHoofPath) -
    0.03 * smoothstep(0.5, 0, fromHoofPath) * hoofPrint
  );
}

/**
 * Swept pavement: a thin layer that thickens against the shops and near the curb.
 */
function pavementSnowDepth(x, z) {
  const fromCenter = Math.abs(x);
  return (
    0.012 +
    0.05 * Math.max(0, unevenness(x * 0.7, z * 0.6)) +
    0.11 * smoothstep(1.1, 0.1, SHOPFRONT_X - fromCenter) * (0.7 + 0.4 * unevenness(z, 1)) +
    0.05 * smoothstep(6.2, 5.2, fromCenter)
  );
}

/**
 * The bank shoveled up along the curb, with gaps where people cross.
 */
function curbSnowDepth(x, z) {
  const crossing = Math.max(
    smoothstep(1.2, 0.5, Math.abs(z - 9 + Math.sign(x) * 3)),
    smoothstep(1.2, 0.5, Math.abs(z + 16 - Math.sign(x) * 4)),
    smoothstep(1.3, 0.6, Math.abs(z + 34)),
  );
  return (
    Math.exp(-Math.pow((Math.abs(x) - 4.6 - 0.12 * unevenness(z, x)) / 0.52, 4)) *
    (0.34 + 0.13 * unevenness(x * 0.5, z * 0.8) + 0.07 * unevenness(x * 2.4, z * 2.1)) *
    (1 - crossing * 0.85)
  );
}

/**
 * Deep snow on the square, packed down where carriages come in, circle the tree and leave.
 */
function squareSnowDepth(x, z) {
  const fromTree = Math.hypot(x - GREAT_TREE.x, z - GREAT_TREE.z);
  const fromRoad = Math.abs(x - roadX(z));
  const circle = smoothstep(9.3, 8.5, fromTree) * smoothstep(5.9, 6.6, fromTree);
  const wayIn = smoothstep(3.6, 2.6, Math.abs(x)) * smoothstep(-58, -54, z);
  const wayOut = smoothstep(3, 2.2, fromRoad) * smoothstep(-70, -73, z);

  const untouched = 0.2 + 0.05 * unevenness(x * 0.4, z * 0.4);
  const driven = 0.06 + 0.02 * unevenness(x, z);
  let depth = lerp(untouched, driven, Math.max(circle, wayIn, wayOut));
  depth = Math.max(depth, 0) + 0.1 * smoothstep(6.4, 3, fromTree);
  const edge = 0.2 + 0.03 * unevenness(x * 0.5, z * 0.5);
  return lerp(depth, edge, smoothstep(8.3, 9.3, fromRoad));
}

/**
 * Height to stand something on at a point, on the road, the pavement or in the country.
 */
export function groundHeight(x, z) {
  const fromCenter = Math.abs(x);
  if (z < -80) {
    return countryTreadHeight(x, z);
  }
  if (z > 40 || fromCenter > 24) {
    return 0.25;
  }
  const isUnderShops = fromCenter > SHOPFRONT_X + 0.2 && z > -43;
  return isUnderShops ? 0.2 : groundAt(x, z)[0];
}
