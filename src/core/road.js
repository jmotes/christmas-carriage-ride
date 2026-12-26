import { smoothstep } from './math.js';

// The road runs straight through town along -z, then bends and climbs. Past the cabin it bends out of sight. The baked light grid bends with it,
// so `roadOffset` in materials/glsl.js repeats these two functions and has to change with them.

/**
 * Sideways position of the middle of the road at a given z.
 */
export const roadX = (z) =>
  5 * smoothstep(74, 98, -z) +
  11 * smoothstep(104, 134, -z) -
  20 * smoothstep(160, 200, -z) +
  20 * smoothstep(216, 268, -z);

/**
 * How far the road has climbed above street level at a given z.
 */
export const roadHeight = (z) => 1.2 * smoothstep(108, 134, -z) + 1.3 * smoothstep(162, 196, -z);

/**
 * Where the road stops, deep in the woods beyond the cabin where nobody can see it.
 */
export const ROAD_END_Z = -276;

/**
 * The strip of ground covered by the wheel-track picture: it starts at z = `top` and runs `len` meters along -z.
 */
export const TRACK_MAP = { top: 40, len: 40 - ROAD_END_Z, wide: 20 };

/**
 * The open ground beside the road whose tracks fit in a second texture, seen straight from above.
 */
export const OPEN_TRACK_MAP = { left: -48, wide: 112, top: -40, len: 240 };

/**
 * Where a place lies in the texture of tracks on open ground.
 */
export const openTrackUv = (x, z) => [
  (x - OPEN_TRACK_MAP.left) / OPEN_TRACK_MAP.wide,
  (OPEN_TRACK_MAP.top - z) / OPEN_TRACK_MAP.len,
];
