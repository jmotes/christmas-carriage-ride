import { smoothstep } from './math.js';

// The road runs straight through town along -z, then bends and climbs. The baked light grid bends with it,
// so `roadOffset` in materials/glsl.js repeats these two functions and has to change with them.

/**
 * Sideways position of the middle of the road at a given z.
 */
export const roadX = (z) =>
  5 * smoothstep(74, 98, -z) + 11 * smoothstep(104, 134, -z) - 20 * smoothstep(160, 200, -z);

/**
 * How far the road has climbed above street level at a given z.
 */
export const roadHeight = (z) => 1.2 * smoothstep(108, 134, -z) + 1.3 * smoothstep(162, 196, -z);

/**
 * The strip of ground covered by the wheel-track picture: it starts at z = `top` and runs `len` meters along -z.
 */
export const TRACK_MAP = { top: 40, len: 276, wide: 20 };
