import { smoothstep } from '../core/math.js';
import { roadX } from '../core/road.js';
import { BRIDGE, countryTreadHeight, hillHeightAt } from '../country/country.js';
import { ROAD_STRIP_HALF_WIDTH, fieldHeightAt, groundAt } from '../town/town.js';

const COUNTRY_START_Z = -74;

// How far hooves and wheels sink into snow nobody has driven on
const DEEP_SNOW_SINK = 0.08;

/**
 * Whether `x` is between the walls of the covered bridge.
 */
export const isAtBridge = (x) => Math.abs(x - BRIDGE.x) < 2.8;

/**
 * 1 inside the covered bridge, 0 in the open, and in between at its two ends.
 */
export const insideBridge = (x, z) =>
  isAtBridge(x) ? smoothstep(BRIDGE.half + 2, BRIDGE.half - 0.3, Math.abs(z - BRIDGE.z)) : 0;

/**
 * Whether hooves land on the boards of the bridge instead of snow.
 */
export const isOnBoards = (x, z) => insideBridge(x, z) > 0.6;

/**
 * Whether a place is beside the finely shaped strip of ground along the road.
 */
export const isOpenGround = (x, z) => Math.abs(x - roadX(z)) > ROAD_STRIP_HALF_WIDTH;

/**
 * Height of the snow, as it is drawn: on the road strip, the fields or the hills.
 */
export function surfaceHeight(x, z) {
  if (isOpenGround(x, z)) {
    return z > COUNTRY_START_Z ? fieldHeightAt(x, z) : hillHeightAt(x, z);
  }
  return z < -80 ? countryTreadHeight(x, z) : groundAt(x, z)[0];
}

function treadHeight(x, z) {
  const sink = isOpenGround(x, z) ? 1 : smoothstep(0.13, 0.24, groundAt(x, z)[1]);
  return surfaceHeight(x, z) - sink * DEEP_SNOW_SINK;
}

/**
 * Height a hoof or wheel rests at. Averages the snow half a meter around, so small bumps do not shake the carriage.
 */
export function roadSurfaceHeight(x, z) {
  if (isAtBridge(x) && Math.abs(z - BRIDGE.z) < BRIDGE.half) {
    return BRIDGE.deck + 0.02;
  }
  const sum =
    treadHeight(x - 0.5, z) +
    treadHeight(x + 0.5, z) +
    treadHeight(x, z + 0.5) +
    treadHeight(x, z - 0.5);
  return sum / 4 - 0.012;
}
