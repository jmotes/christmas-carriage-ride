import { SNOW_COLOR } from '../materials/materials.js';
import { QUARTER_TURN } from './layout.js';

const COAL = '#0c0b0a';
const SCARF_RED = '#6d1c1c';

// [height, radius]
const HAT_PROFILE = [
  [1.82, 0.27],
  [1.835, 0.27],
  [1.84, 0.17],
  [2.1, 0.18],
  [2.105, 0],
];

// Rows are [[x, y, z], radius, second radius].
const SCARF_END = [
  [[0.1, 1.4, 0.2], 0.05, 0.02],
  [[0.14, 1.1, 0.36], 0.06, 0.015],
  [[0.13, 0.9, 0.37], 0.06, 0.012],
];

/**
 * The snowman at the edge of the square.
 */
export const addSnowman = ({ placeAt }) => placeAt(10.4, -51.2, -0.5, drawSnowman);

function drawSnowman(batch) {
  batch.sphere('snow', SNOW_COLOR, 0.52, 0, 0.42, 0, 0.92);
  batch.sphere('snow', SNOW_COLOR, 0.37, 0.02, 1.12, 0, 0.94);
  batch.sphere('snow', SNOW_COLOR, 0.26, 0, 1.63, 0.01);
  batch.lathe('cloth', '#17151a', HAT_PROFILE, 22);
  batch.cylinder('stone', '#b3521c', 0.005, 0.028, 0.2, 0, 1.62, 0.25, 8, 0, QUARTER_TURN); // nose
  for (const side of [-1, 1]) {
    const arm = [
      [side * 0.3, 1.2, 0],
      [side * 0.62, 1.42, 0.06],
      [side * 0.85, 1.62, 0.04],
    ];
    batch.sphere('iron', COAL, 0.02, side * 0.085, 1.7, 0.23); // eye
    batch.tube('bark', '#6d5a4c', arm, 0.014);
  }
  for (const y of [1.0, 1.15, 1.3]) {
    batch.sphere('iron', COAL, 0.022, 0, y, 0.35 - Math.abs(y - 1.12) * 0.1); // button
  }
  batch.torus('cloth', SCARF_RED, 0.2, 0.05, 0, 1.42, 0, QUARTER_TURN, 0, 22);
  batch.loft('cloth', SCARF_RED, SCARF_END, 8);
}
