import * as THREE from 'three';
import { transform } from '../core/math.js';
import { random } from '../core/random.js';
import { groundHeight } from './ground.js';
import { QUARTER_TURN } from './layout.js';
import { pileSpot } from './pile.js';

// Positions are in the town: x across the street, z along it.

// prettier-ignore
const BARRELS = [ // [x, z]
  [-8.55, 28.2], [-8.0, 28.5], [8.5, 9.0], [8.45, 8.1], [-8.5, -17.6], [8.5, -26.8], [-8.45, -31.2],
];
// prettier-ignore
const CRATES = [ // [x, z, turn]
  [-8.4, 27.2, 0.2], [8.4, 7.1, 1.4], [-8.35, -18.9, 1.7], [8.45, -28, 0.1], [8.5, 20.4, 1.5],
];
// prettier-ignore
const APPLE_BASKETS = [ // [x, z, y], on top of the crates
  [8.4, 7.0, 1.02], [-8.35, -18.9, 0.64], [-8.4, 27.2, 0.64],
];
// prettier-ignore
const BENCHES = [ // [x, z, which way it faces: 1 toward +x, -1 toward -x]
  [-8.7, -1.4, 1], [8.7, -7.4, -1], [-8.7, -26, 1], [8.7, 25, -1],
];
// prettier-ignore
const LANTERNS = [ // [x, z]
  [-8.6, 21.6], [8.65, 16.2], [-8.6, 6.4], [8.6, -20.8], [-7.5, -44.4],
];
// prettier-ignore
const POTTED_FIRS = [ // [x, z], in pairs at doorways
  [-8.55, 12.4], [-8.55, 9.4], [8.6, 4.4], [8.6, 1.2],
  [-8.6, -8.5], [-8.6, -12], [8.6, -34], [8.6, -37.4],
];
// prettier-ignore
const HITCHING_POSTS = [ // [x, z]
  [-4.95, 10.6], [-4.95, 8.8], [4.95, -2.6], [4.95, -4.4], [-4.95, -14.5], [4.95, -21],
];

const LANTERN_FLAME_COLOR = new THREE.Color(12, 6.4, 2.4);

// [height, radius]
const HITCHING_POST_PROFILE = [
  [0, 0.07],
  [0.05, 0.07],
  [0.08, 0.045],
  [0.9, 0.035],
  [0.95, 0.055],
  [1.02, 0.06],
  [1.1, 0.035],
  [1.12, 0],
];

/**
 * Everything standing on the pavements.
 */
export function addPavementProps(kit) {
  addBarrels(kit);
  addCrates(kit);
  addAppleBaskets(kit);
  addBenches(kit);
  addLanterns(kit);
  addTreesForSale(kit);
  addPottedFirs(kit);
  addHitchingPosts(kit);
  kit.placeAt(-8.85, 1.7, QUARTER_TURN, drawSled, 0.2);
  kit.placeAt(8.95, -1.2, -QUARTER_TURN, drawShovel, 0.2);
}

function addBarrels({ placeProp, batchNear }) {
  for (const [x, z] of BARRELS) {
    placeProp('wine_barrel_01', x, z, random(6));
    batchNear(z).snowDrift(0.6, 0.6, 0.1, x, groundHeight(x, z) + 0.85, z);
  }
}

function addCrates({ placeProp, batchNear }) {
  for (const [x, z, turn] of CRATES) {
    placeProp('wooden_crate_02', x, z, turn);
    batchNear(z).snowDrift(0.46, 1.0, 0.06, x, groundHeight(x, z) + 0.42, z, turn);
  }
  // A smaller one stacked on the second crate
  placeProp('wooden_crate_02', 8.4, 7.1, 1.1, 0.22 + 0.44, 0.82);
}

function addAppleBaskets({ placeProp, batchNear }) {
  for (const [x, z, y] of APPLE_BASKETS) {
    placeProp('wicker_basket_01', x, z, random(3), y);
    for (let i = 0; i < 14; i++) {
      const [offsetX, offsetZ] = pileSpot(i, 0.032);
      const appleX = x + offsetX;
      const appleZ = z + offsetZ * 0.8;
      batchNear(z).sphere('stone', '#7d1712', 0.036, appleX, y + 0.1, appleZ, 0.9, 1, 1, 10);
    }
  }
}

function addBenches({ placeProp, batchNear }) {
  for (const [x, z, facing] of BENCHES) {
    placeProp('painted_wooden_bench', x, z, facing * QUARTER_TURN, undefined, 1.1);
    const groundY = groundHeight(x, z);
    batchNear(z).snowDrift(0.42, 1.22, 0.07, x + facing * 0.06, groundY + 0.47, z); // seat
    batchNear(z).snowDrift(0.09, 1.25, 0.05, x - facing * 0.22, groundY + 0.95, z); // back
  }
}

function addLanterns({ placeProp, batchNear, bulbs }) {
  for (const [x, z] of LANTERNS) {
    placeProp('wooden_lantern_01', x, z, random(3), undefined, 1.15);
    const groundY = groundHeight(x, z);
    bulbs.add(x, groundY + 0.2, z, '#ff9440', 0.07, 1);
    batchNear(z).sphere('glow', LANTERN_FLAME_COLOR, 0.017, x, groundY + 0.18, z, 1.8);
  }
}

/**
 * Cut trees for sale, standing in a row against the shops.
 */
function addTreesForSale({ greenery }) {
  for (let i = 0; i < 5; i++) {
    const height = random(1.7, 2.5);
    greenery.tree(8.35 + (i % 2) * 0.25, 0.25, -10.4 - i * 0.72, height, 0.23, 1.2);
  }
}

function addPottedFirs({ batchNear, greenery, bulbs }) {
  for (const [x, z] of POTTED_FIRS) {
    batchNear(z).cylinder('stone', '#7a4632', 0.19, 0.14, 0.3, x, 0.2, z, 16);
    greenery.tree(x, 0.4, z, 1.35, 0.24, 1.5);
    for (let i = 0; i < 14; i++) {
      const t = random(0.1, 0.85); // share of the way up the tree
      const angle = random(6.28);
      const radius = 0.36 * (1 - t) + 0.04;
      const bulbX = x + Math.cos(angle) * radius;
      const bulbZ = z + Math.sin(angle) * radius;
      bulbs.add(bulbX, 0.5 + t * 1.1, bulbZ, '#ff9d45', 0.015, 0.5);
    }
  }
}

/**
 * Iron posts at the curb, each with a ring on the road side to tie a horse to.
 */
function addHitchingPosts({ placeAt }) {
  for (const [x, z] of HITCHING_POSTS) {
    const drawPost = (batch) => {
      batch.lathe('iron', '#15201c', HITCHING_POST_PROFILE, 12);
      batch.torus('iron', '#15201c', 0.06, 0.009, Math.sign(-x) * 0.06, 0.9, 0, 0, 0);
      batch.snowDrift(0.12, 0.12, 0.07, 0, 1.09, 0);
      batch.snowDrift(0.5, 0.5, 0.16, 0, 0, 0);
    };
    placeAt(x, z, 0, drawPost, 0.2);
  }
}

/**
 * A sled stood on end, leaning against the wall.
 */
function drawSled(batch) {
  batch.within(transform(0, 0.02, 0.1, 0, -0.22), () => {
    for (const side of [-1, 1]) {
      const runner = [
        [side * 0.17, 0, 0],
        [side * 0.17, 0.9, 0],
        [side * 0.17, 1.12, 0.06],
        [side * 0.15, 1.2, 0.18],
      ];
      batch.tube('iron', '#5a1a1a', runner, 0.012);
    }
    for (let i = 0; i < 3; i++) {
      batch.box('oak', '#c9a27a', 0.1, 0.86, 0.02, (i - 1) * 0.12, 0.12, 0.06);
    }
    for (const y of [0.25, 0.75]) {
      batch.box('oak', '#a07850', 0.4, 0.05, 0.04, 0, y, 0.03);
    }
  });
}

function drawShovel(batch) {
  batch.within(transform(0, 0, 0.16, 0, -0.12, 0.1), () => {
    batch.cylinder('oak', '#b08a62', 0.016, 0.016, 1.2, 0, 0.3, 0, 8);
    batch.box('oak', '#8d6a4a', 0.34, 0.38, 0.02, 0, 0, 0);
  });
}
