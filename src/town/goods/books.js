import { transform } from '../../core/math.js';
import { pick, random } from '../../core/random.js';
import { BRASS, addShelf } from './shelf.js';

const COVER_COLORS = ['#5a1a1d', '#1d3a4d', '#24452f', '#6d4a1f', '#33264a', '#7a6a4a', '#2a1a12'];

// [height of the books' feet, z]
const SHELVES = [
  [0.55, -0.82],
  [0.95, -0.86],
];

// [x as a share of the window's width, turn]
const STACKS = [
  [-0.3, 0.3],
  [0.1, -0.2],
  [0.36, 0.5],
];

/**
 * Two full shelves, three stacks lying flat and a globe.
 */
export function displayBooks(batch, width) {
  for (const [y, z] of SHELVES) {
    addShelf(batch, width, y - 0.03, z);
    fillShelf(batch, width, y, z);
  }
  for (const [share, turn] of STACKS) {
    addStack(batch, width * share, turn);
  }
  batch.within(transform(-width * 0.08, 0, -0.42), () => addGlobe(batch));
}

function fillShelf(batch, width, y, z) {
  let x = -width * 0.46;
  while (x < width * 0.45) {
    const thickness = random(0.022, 0.055);
    const height = random(0.17, 0.27);
    const isGap = random() >= 0.93;
    if (!isGap) {
      const middle = x + thickness / 2;
      batch.box('goods', pick(COVER_COLORS), thickness * 0.94, height, 0.15, middle, y, z, 0);
      batch.box('goods', '#b98d3f', thickness * 0.95, 0.008, 0.152, middle, y + height * 0.8, z);
    }
    x += thickness;
  }
}

function addStack(batch, x, turn) {
  let y = 0;
  for (let i = 0; i < 5; i++) {
    const height = random(0.03, 0.055);
    const cover = pick(COVER_COLORS);
    batch.box('goods', cover, 0.2, height, 0.27, x, y, -0.38, turn + random(-0.25, 0.25));
    const pagesY = y + height * 0.15;
    batch.box('goods', '#d9ccac', 0.19, height * 0.7, 0.262, x + 0.008, pagesY, -0.375, turn);
    y += height;
  }
}

function addGlobe(batch) {
  batch.cylinder('brass', BRASS, 0.02, 0.08, 0.1, 0, 0, 0, 14);
  batch.sphere('goods', '#48606a', 0.12, 0, 0.25, 0, 1, 1, 1, 20);
  batch.torus('brass', BRASS, 0.14, 0.008, 0, 0.25, 0, 0, 0.4);
}
