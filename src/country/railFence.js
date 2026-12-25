import { lerp } from '../core/math.js';
import { random } from '../core/random.js';
import { roadX } from '../core/road.js';
import { SNOW_COLOR } from '../materials/materials.js';
import { PEELED_POLE } from './colors.js';
import { snowHeightAt } from './ground.js';
import { BRIDGE, YARD } from './places.js';

const POST_SPACING = 2.6;
const RAIL_HEIGHTS = [0.42, 0.85];

// [from, to] as [x, z] points
const YARD_FENCES = [
  [
    [YARD.x + 5.6, -202],
    [roadX(-222) + 4.6, -222],
  ],
  [
    [roadX(-196) - 4.4, -196],
    [-10.6, -204],
  ],
];

// Beside the road beyond the cabin: [side of the road, from z, to z]
const FAR_FENCES = [
  [1, -222, -243],
  [-1, -234, -250],
];

function addPost(batch, [x, y, z]) {
  const post = [
    [[x, y - 0.3, z], 0.085],
    [[x + random(-0.03, 0.03), y + 1.1, z], 0.07],
  ];
  batch.loft('bark', '#d8c8b4', post, 7);
  batch.snowDrift(0.2, 0.2, 0.11, x, y + 1.08, z);
}

/**
 * A rough rail between two posts, a little out of level and sagging in the middle, with snow on it.
 */
function addRail(batch, from, to, height) {
  const [fromX, fromY, fromZ] = from;
  const [toX, toY, toZ] = to;
  const middleX = (toX + fromX) / 2;
  const middleY = (toY + fromY) / 2;
  const middleZ = (toZ + fromZ) / 2;
  const tilt = random(-0.05, 0.05);
  const rail = [
    [[fromX, fromY + height + tilt, fromZ], 0.05],
    [[middleX, middleY + height + random(-0.03, 0.02), middleZ], 0.058],
    [[toX, toY + height - tilt, toZ], 0.045],
  ];
  batch.loft('bark', PEELED_POLE, rail, 6);
  const snow = [
    [[fromX, fromY + height + tilt + 0.045, fromZ], 0.035],
    [[middleX, middleY + height + 0.055, middleZ], 0.05],
    [[toX, toY + height - tilt + 0.045, toZ], 0.035],
  ];
  batch.loft('snow', SNOW_COLOR, snow, 5);
}

/**
 * A split-rail fence along the ground between two [x, z] points.
 */
function addRailFence(kit, from, to) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const spans = Math.max(1, Math.round(length / POST_SPACING));
  let previous;
  for (let i = 0; i <= spans; i++) {
    const x = lerp(from[0], to[0], i / spans);
    const z = lerp(from[1], to[1], i / spans);
    const foot = [x, snowHeightAt(x, z), z];
    const batch = kit.batchNear(z);
    addPost(batch, foot);
    if (previous) {
      for (const height of RAIL_HEIGHTS) {
        addRail(batch, previous, foot, height);
      }
    }
    previous = foot;
  }
}

/**
 * Adds the four fences that lead the road onto and off the covered bridge.
 */
export function buildBridgeFences(kit) {
  for (const end of [1, -1]) {
    for (const side of [-1, 1]) {
      const z = BRIDGE.z + end * (BRIDGE.half + 2.4);
      // on the town side the road is still bending, so the fence bends with it
      const bend = end > 0 ? roadX(z + 9) - BRIDGE.x : 0;
      const from = [BRIDGE.x + side * 3.3, z];
      const to = [BRIDGE.x + side * 3.5 + bend, z + end * 9];
      addRailFence(kit, from, to);
    }
  }
}

/**
 * Adds the fences that follow the road around the bend beyond the cabin.
 */
export function buildFarFences(kit) {
  for (const [side, fromZ, toZ] of FAR_FENCES) {
    const beside = (z) => [roadX(z) + side * 4.6, z];
    for (let z = fromZ; z > toZ; z -= POST_SPACING) {
      addRailFence(kit, beside(z), beside(z - POST_SPACING));
    }
  }
}

/**
 * Adds the fences beside the cabin yard.
 */
export function buildYardFences(kit) {
  for (const [from, to] of YARD_FENCES) {
    addRailFence(kit, from, to);
  }
}
