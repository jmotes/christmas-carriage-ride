import { transform } from '../../core/math.js';
import { random } from '../../core/random.js';
import { QUARTER_TURN } from '../layout.js';
import { BRASS, RED, addShelf } from './shelf.js';

const BUN_COLORS = ['#a5642c', '#8d4f20', '#c08038'];
const LOAF_COLORS = ['#9a5a26', '#b06f30', '#7d441a'];

/**
 * Three stands, a cake between two piles of buns, with loaves on the shelf and rolls in front.
 */
export function displayBakery(batch, width) {
  for (let i = 0; i < 3; i++) {
    batch.within(transform((i - 1) * width * 0.31, 0, -0.42 - (i % 2) * 0.16), () => {
      batch.cylinder('goods', '#d8d0c0', 0.15, 0.05, 0.03, 0, 0.12, 0, 20);
      batch.cylinder('brass', BRASS, 0.015, 0.05, 0.12, 0, 0, 0, 12);
      if (i === 1) {
        addCake(batch);
      } else {
        addBuns(batch);
      }
    });
  }
  addShelf(batch, width, 0.52, -0.82);
  for (let i = 0; i < Math.floor(width / 0.2); i++) {
    const tint = LOAF_COLORS[i % 3];
    batch.within(transform(-width * 0.44 + i * 0.2, 0.55, -0.8, random(-0.3, 0.3)), () =>
      batch.sphere('goods', tint, 0.085, 0, 0.05, 0, 0.7, 0.95, 1.35, 12),
    );
  }
  for (let i = 0; i < 6; i++) {
    const x = -width * 0.4 + i * 0.075;
    batch.sphere('goods', '#9a5a26', 0.05, x, 0.045, -0.18, 0.7, 1.5, 1, 10);
  }
}

function addCake(batch) {
  for (let tier = 0; tier < 3; tier++) {
    const radius = 0.14 - tier * 0.04;
    batch.cylinder('goods', '#eadfcb', radius, radius, 0.08, 0, 0.15 + tier * 0.08, 0, 22);
    batch.torus('goods', RED, radius, 0.008, 0, 0.16 + tier * 0.08, 0, QUARTER_TURN);
  }
}

/**
 * A ring of seven buns with two more on top.
 */
function addBuns(batch) {
  for (let i = 0; i < 9; i++) {
    const isInRing = i < 7;
    const radius = isInRing ? 0.095 : 0.02;
    const x = Math.cos(i * 0.8) * radius;
    const z = Math.sin(i * 0.8) * radius;
    const y = isInRing ? 0.18 : 0.235;
    batch.sphere('goods', BUN_COLORS[i % 3], 0.046, x, y, z, 0.75, 1.2, 1, 10);
  }
}
