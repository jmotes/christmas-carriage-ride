import { transform } from '../../core/math.js';
import { random } from '../../core/random.js';
import { QUARTER_TURN } from '../layout.js';
import { RED, addShelf } from './shelf.js';

const BLOCK_COLORS = [RED, '#24415f', '#b98d3f'];
const SOOT = '#15110d';
const CARRIAGE_COLORS = ['#1f3a2e', RED, '#24415f'];

/**
 * Teddy bears, blocks and a drum, with tin soldiers and a train on the shelf.
 */
export function displayToys(batch, width) {
  addBear(batch, -width * 0.32, 0, -0.3, 1.15);
  addBear(batch, -width * 0.12, 0, -0.62, 0.9, '#b0824a');
  addBlocks(batch, width);
  batch.within(transform(width * 0.3, 0, -0.45, -0.4), () => addDrum(batch));
  for (let i = 0; i < 4; i++) {
    batch.within(transform(-width * 0.02 + i * 0.17, 0.55, -0.78), () => addSoldier(batch));
  }
  addShelf(batch, width, 0.52, -0.82);
  batch.within(transform(-width * 0.36, 0.55, -0.8), () => addTrain(batch));
}

function addBear(batch, x, y, z, scale, fur = '#8a5a30') {
  batch.within(transform(x, y, z, 0, 0, 0, scale), () => {
    batch.sphere('goods', fur, 0.11, 0, 0.11, 0, 1.15);
    batch.sphere('goods', fur, 0.08, 0, 0.29, 0.01);
    for (const side of [-1, 1]) {
      batch.sphere('goods', fur, 0.032, side * 0.06, 0.36, 0); // ear
      batch.sphere('goods', fur, 0.045, side * 0.1, 0.17, 0.04, 0.9, 1, 1.6); // arm
      batch.sphere('goods', fur, 0.05, side * 0.07, 0.04, 0.1, 0.9, 1, 1.7); // leg
      batch.sphere('goods', '#120c08', 0.009, side * 0.028, 0.305, 0.078); // eye
    }
    batch.sphere('goods', '#c49a68', 0.036, 0, 0.275, 0.065, 0.8); // muzzle
    batch.sphere('goods', '#120c08', 0.012, 0, 0.285, 0.1); // nose
    batch.torus('goods', RED, 0.06, 0.013, 0, 0.22, 0, QUARTER_TURN); // collar
  });
}

/**
 * Three blocks in a row with two more on top.
 */
function addBlocks(batch, width) {
  const size = 0.075;
  for (let i = 0; i < 5; i++) {
    const isOnTop = i > 2;
    const x = width * 0.04 + i * 0.085 + (isOnTop ? -0.21 : 0);
    const y = isOnTop ? 0.076 : 0;
    const tint = BLOCK_COLORS[i % 3];
    batch.box('goods', tint, size, size, size, x, y, -0.22, random(-0.3, 0.3));
  }
}

function addDrum(batch) {
  batch.cylinder('goods', RED, 0.14, 0.14, 0.2, 0, 0, 0, 20);
  for (const y of [0, 0.18]) {
    batch.torus('goods', '#c8a050', 0.142, 0.012, 0, y + 0.01, 0, QUARTER_TURN);
  }
  batch.cylinder('goods', '#e6dcc4', 0.135, 0.135, 0.006, 0, 0.2, 0, 20);
}

function addSoldier(batch) {
  batch.cylinder('goods', '#22365a', 0.028, 0.036, 0.13, 0, 0, 0, 8); // legs
  batch.cylinder('goods', RED, 0.042, 0.036, 0.12, 0, 0.13, 0, 8); // coat
  batch.sphere('goods', '#dcae8c', 0.032, 0, 0.285, 0); // head
  batch.cylinder('goods', '#14110f', 0.03, 0.034, 0.07, 0, 0.305, 0, 8); // hat
}

function addTrain(batch) {
  CARRIAGE_COLORS.forEach((tint, i) => {
    const x = i * 0.18;
    batch.box('goods', tint, 0.15, 0.09, 0.09, x, 0.04, 0);
    for (const axle of [-0.05, 0.05]) {
      const wheelX = x + axle;
      batch.cylinder('goods', SOOT, 0.03, 0.03, 0.1, wheelX, 0.03, -0.05, 10, 0, QUARTER_TURN);
    }
  });
  batch.cylinder('goods', SOOT, 0.016, 0.02, 0.07, 0, 0.13, 0, 8); // funnel
}
