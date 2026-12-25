import { roadX } from '../core/road.js';
import { IRON, PEELED_POLE } from './colors.js';
import { snowHeightAt } from './ground.js';
import { addLantern } from './lantern.js';

// [z, side of the road: -1 left, 1 right]
const LANTERN_POSTS = [
  [-117, -1],
  [-131, 1],
  [-166, -1],
  [-178, 1],
  [-190, -1],
  [-201, 1],
];

const POLE = [
  [[0, -0.3, 0], 0.085],
  [[0, 2.55, 0], 0.065],
];
const LANTERN_ARM = [
  [0, 2.3, 0],
  [0.22, 2.52, 0],
  [0.45, 2.42, 0],
];

function addPostWreath(kit, post) {
  const center = post.toWorld(0, 1.75, 0.07);
  const facing = post.toWorld(0, 1.75, 1).sub(post.toWorld(0, 1.75, 0));
  kit.greenery.wreath(center, facing, 0.15);
  kit.bow(post, 0, 1.6, 0.13, 0.5);
}

/**
 * Sets out the lantern posts along the road through the woods, each lantern hanging over the road.
 */
export function buildLanternPosts(kit) {
  for (const [z, side] of LANTERN_POSTS) {
    const x = roadX(z) + side * 3.5;
    kit.placeAt(
      x,
      z,
      side > 0 ? Math.PI : 0,
      (post) => {
        post.loft('bark', PEELED_POLE, POLE, 8);
        post.tube('iron', IRON, LANTERN_ARM, 0.014);
        addLantern(kit, post, 0.45, 1.96, 0, 1.25, 0.42);
        post.snowDrift(0.2, 0.2, 0.12, 0, 2.53, 0);
        post.snowDrift(0.7, 0.7, 0.2, 0, 0, 0);
        addPostWreath(kit, post);
      },
      snowHeightAt(x, z),
    );
  }
}
