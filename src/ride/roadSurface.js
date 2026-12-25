import { smoothstep } from '../core/math.js';
import { BRIDGE, countryTreadHeight } from '../country/country.js';
import { groundAt } from '../town/town.js';

/**
 * 1 inside the covered bridge, 0 in the open, and in between at its two ends.
 */
export const insideBridge = (z) =>
  smoothstep(BRIDGE.half + 2, BRIDGE.half - 0.3, Math.abs(z - BRIDGE.z));

/**
 * Whether hooves at `z` land on the boards of the bridge instead of snow.
 */
export const isOnBoards = (z) => insideBridge(z) > 0.6;

const treadHeight = (x, z) => (z < -80 ? countryTreadHeight(x, z) : groundAt(x, z)[0]);

/**
 * Height a hoof or wheel rests at. Averages the snow half a meter around, so small bumps do not shake the carriage.
 */
export function roadSurfaceHeight(x, z) {
  if (Math.abs(z - BRIDGE.z) < BRIDGE.half) {
    return BRIDGE.deck + 0.02;
  }
  const sum =
    treadHeight(x - 0.5, z) +
    treadHeight(x + 0.5, z) +
    treadHeight(x, z + 0.5) +
    treadHeight(x, z - 0.5);
  return sum / 4 - 0.012;
}
