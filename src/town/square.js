import * as THREE from 'three';
import { transform } from '../core/math.js';
import { addGreatTree } from './greatTree.js';
import { addSnowman } from './snowman.js';

const LANTERN_IRON = '#1a1c1c';
const LANTERN_FLAME_COLOR = new THREE.Color(20, 11, 4.4);

// [x, z] of the lantern poles beside the carolers
const CAROLERS_LANTERNS = [
  [-6.4, -51.7],
  [-8.9, -48.1],
];

// [x, z, turn, width, siding, trim, shutters]
// prettier-ignore
const HOUSES = [
  [-20, -52, 0.75, 9, '#b8a67e', '#ded5bf', '#22382d'],
  [20.5, -50, -0.8, 9, '#6b3a34', '#d8cdb2', undefined],
  [-24, -68, 1.25, 8.6, '#76867e', '#e2dac6', '#4c1817'],
  [25, -66, -1.2, 9, '#cfc6ad', '#e2dac6', '#22382d'],
];

// [x, z, height] of the firs around the square and behind the houses
// prettier-ignore
const FIRS = [
  [-14, -48, 9], [14.5, -47.5, 10.5], [-30, -58, 12], [31, -56, 13], [-20, -79, 12],
  [13, -82, 13], [20, -83, 12], [31, -80, 15], [-28, -86, 14], [12.5, -90, 11],
  [-24, -100, 15], [34, -98, 15], [-36, -98, 16], [-8, -118, 15], [-18, -116, 17],
  [40, -76, 16], [-42, -74, 16], [44, -58, 14], [-44, -54, 15],
];

/**
 * The square at the end of the street: carolers' lanterns, great tree, snowman, houses, firs.
 */
export function addSquare(kit) {
  for (const [x, z] of CAROLERS_LANTERNS) {
    kit.placeAt(x, z, 0.3, (batch) => drawLanternPole(batch, kit), 0.3);
  }
  addGreatTree(kit);
  addSnowman(kit);
  for (const [x, z, turn, width, siding, trim, shut] of HOUSES) {
    kit.placeAt(x, z, turn, kit.house(width, siding, trim, { shut }), 0.2);
  }
  addFirs(kit);
}

function addFirs({ greenery, batchNear }) {
  for (const [x, z, height] of FIRS) {
    const density = z > -60 ? 1.1 : 0.7;
    greenery.tree(x, 0.1, z, height, 0.27, density);
    batchNear(z).cylinder('bark', '#8a7a6c', 0.12, 0.22, height * 0.2, x, 0, z, 9);
  }
}

/**
 * A pole stuck in the snow with a lantern hanging from a hook at the top.
 */
function drawLanternPole(batch, { bulbs, lamps }) {
  const hook = [
    [0, 2.45, 0],
    [0.12, 2.56, 0],
    [0.24, 2.45, 0],
  ];
  batch.cylinder('oak', '#8d6a4a', 0.018, 0.022, 2.5, 0, 0, 0, 8);
  batch.tube('iron', '#17191a', hook, 0.009);
  batch.within(transform(0.24, 2.06, 0), () => {
    addLantern(batch);
    const light = batch.toWorld(0, 0.13, 0);
    bulbs.add(light.x, light.y, light.z, '#ff9440', 0.16, 0.3);
    lamps.push([light.x, light.y, light.z, 0.3]);
  });
  batch.snowDrift(0.5, 0.5, 0.14, 0, 0, 0);
}

function addLantern(batch) {
  const roof = [
    [[0, 0.29, 0], 0.12],
    [[0, 0.37, 0], 0.03],
    [[0, 0.39, 0], 0.01],
  ];
  for (const y of [0, 0.27]) {
    batch.box('iron', LANTERN_IRON, 0.17, 0.02, 0.17, 0, y, 0);
  }
  for (const sideX of [-1, 1]) {
    for (const sideZ of [-1, 1]) {
      const [x, z] = [sideX * 0.076, sideZ * 0.076];
      batch.box('iron', LANTERN_IRON, 0.012, 0.27, 0.012, x, 0.01, z);
    }
  }
  batch.loft('iron', LANTERN_IRON, roof, 4);
  batch.sphere('glow', LANTERN_FLAME_COLOR, 0.024, 0, 0.12, 0, 1.8);
}
