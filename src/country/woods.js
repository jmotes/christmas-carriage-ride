import { lerp } from '../core/math.js';
import { random } from '../core/random.js';
import { ROAD_END_Z, roadX } from '../core/road.js';
import { snowHeightAt } from './ground.js';
import { BRIDGE, CABIN, YARD, creekZ, distanceToSegment } from './places.js';

// Trees are scattered between two z values on either side of the road. Nearest and farthest are
// distances from it. Density scales the number of boughs, thinner for woods seen from afar.
// [count, from z, to z, nearest, farthest, min height, max height, density]
const STANDS = [
  [16, -103, -138, 5, 15, 7, 13, 0.74],
  [46, -157, -232, 4.4, 14, 7, 15, 0.74],
  [16, -160, -208, 4, 9, 1.6, 4, 1.2],
  [18, -96, -140, 15, 42, 9, 16, 0.5],
  [56, -156, -240, 13, 40, 10, 18, 0.42],
  [30, -228, -244, 0, 30, 10, 15, 0.5],
  [26, -240, -266, 0, 40, 13, 19, 0.42],
  [26, -262, -292, 0, 36, 13, 19, 0.42],
  [22, -110, -150, 26, 62, 11, 17, 0.3],
];
const TRIES_PER_TREE = 14;

// Lines of sight to the cabin that stay open: [from, to, clearance]
const CABIN_VIEWS = [
  [[YARD.x, YARD.z], [CABIN.x + 3, CABIN.z], 5],
  [[-8.6, -203], [CABIN.x + 3, CABIN.z], 2.6],
  [[YARD.x + 2, YARD.z + 14], [CABIN.x + 1, CABIN.z + 1], 1.5],
];

// In these checks `radius` is the reach of the tree's lowest boughs.

const isOnRoad = (x, z, radius) => {
  const roadDistance = Math.abs(x - roadX(z));
  const isBeforeRoadEnd = z > ROAD_END_Z + 2;
  const isBeforeBridge = z > -138;
  return (
    (isBeforeRoadEnd && roadDistance < 3.7 + radius * 0.75) ||
    (isBeforeBridge && roadDistance < 4.8 + radius * 0.9)
  );
};

const isAtCreekOrBridge = (x, z, radius) =>
  Math.abs(z - creekZ(x)) < 6.5 ||
  (Math.abs(x - BRIDGE.x) < 6 + radius && Math.abs(z - BRIDGE.z) < 15);

const isAtCabin = (x, z, radius) =>
  Math.hypot(x - CABIN.x, z - CABIN.z) < 8.5 + radius ||
  Math.hypot(x - YARD.x, z - YARD.z) < 7 + radius ||
  CABIN_VIEWS.some(
    ([from, to, clearance]) => distanceToSegment(x, z, from, to) < clearance + radius,
  );

const isAtChurchOrHouse = (x, z) => {
  const isAtChurch = z > -114 && x < 1.5 && x > -21;
  const isAtHouse = z > -108 && Math.abs(x - 21) < 9;
  return isAtChurch || isAtHouse;
};

const isCrowded = (trees, x, z, radius) =>
  trees.some((tree) => Math.hypot(tree.x - x, tree.z - z) <= (tree.r + radius) * 0.62);

const canGrowAt = (trees, x, z, radius) =>
  !isOnRoad(x, z, radius) &&
  !isAtCreekOrBridge(x, z, radius) &&
  !isAtCabin(x, z, radius) &&
  !isAtChurchOrHouse(x, z) &&
  !isCrowded(trees, x, z, radius);

/**
 * Tries one random spot in a stand. Returns whether a tree was planted there.
 */
function tryPlanting(kit, trees, stand) {
  const [, fromZ, toZ, nearest, farthest, minHeight, maxHeight, density] = stand;
  const z = random(fromZ, toZ);
  const side = random() < 0.5 ? -1 : 1;
  const x = roadX(z) + side * lerp(nearest, farthest, Math.pow(random(), 1.3));
  const height = random(minHeight, maxHeight);
  const spread = random(0.22, 0.29);
  const radius = height * spread;
  if (!canGrowAt(trees, x, z, radius)) {
    return false;
  }
  const y = snowHeightAt(x, z) - 0.15;
  trees.push({ x, y, z, h: height, r: radius });
  kit.greenery.tree(x, y, z, height, spread, density);
  const topRadius = 0.05 + height * 0.006;
  const footRadius = 0.1 + height * 0.016;
  kit
    .batchNear(z)
    .cylinder('bark', '#8a7a6c', topRadius, footRadius, height * 0.3, x, y - 0.2, z, 9);
  return true;
}

/**
 * Plants the evergreen woods, keeping clear of the road, creek and buildings.
 * Returns the trees as { x, y, z, h: height, r: radius }.
 */
export function plantWoods(kit) {
  const trees = [];
  for (const stand of STANDS) {
    const [count] = stand;
    let planted = 0;
    for (let tries = 0; planted < count && tries < count * TRIES_PER_TREE; tries++) {
      if (tryPlanting(kit, trees, stand)) {
        planted++;
      }
    }
  }
  return trees;
}
