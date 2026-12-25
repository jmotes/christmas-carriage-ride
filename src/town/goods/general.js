import { transform } from '../../core/math.js';
import { random } from '../../core/random.js';
import { pileSpot } from '../pile.js';
import { BRASS, addShelf } from './shelf.js';

const JAR_COLORS = ['#7a8f80', '#8d6a3a', '#93a5a5', '#a7462a'];
const PACKET_COLORS = ['#7d2620', '#b79a58'];
const TIN_COLORS = ['#b79a58', '#7d2620', '#33503c', '#8a7a5c'];
const PARCEL_COLORS = ['#a5905e', '#7d2620', '#a5905e'];

// Bowls of fruit: [x as a share of the window's width, color].
const FRUIT_BOWLS = [
  [-0.3, '#8c1a16'],
  [0.28, '#b5762a'],
];

// [height, radius]
const BOWL_PROFILE = [
  [0, 0.1],
  [0.1, 0.16],
  [0.12, 0.165],
  [0.12, 0.15],
];
const KETTLE_PROFILE = [
  [0, 0.06],
  [0.04, 0.1],
  [0.12, 0.1],
  [0.15, 0.05],
  [0.17, 0.05],
  [0.2, 0.012],
];

/**
 * Jars, packets and tins on two shelves, with fruit, parcels and a kettle in front.
 */
export function displayGeneralGoods(batch, width) {
  addShelf(batch, width, 0.52, -0.82, 0.26);
  addShelf(batch, width, 0.9, -0.86, 0.22);
  for (let i = 0; i < Math.floor(width / 0.14); i++) {
    const x = -width * 0.45 + i * 0.14;
    if (i % 3) {
      batch.cylinder('goods', JAR_COLORS[i % 4], 0.046, 0.046, 0.14, x, 0.55, -0.8, 14);
      batch.cylinder('brass', BRASS, 0.04, 0.044, 0.02, x, 0.69, -0.8, 12);
    } else {
      const turn = random(-0.15, 0.15);
      batch.box('goods', PACKET_COLORS[i % 2], 0.1, 0.19, 0.07, x, 0.55, -0.8, turn);
    }
    batch.box('goods', TIN_COLORS[i % 4], 0.1, 0.13, 0.1, x, 0.93, -0.85);
  }
  for (const [share, tint] of FRUIT_BOWLS) {
    addFruitBowl(batch, width * share, tint);
  }
  PARCEL_COLORS.forEach((tint, i) => {
    batch.box('goods', tint, 0.26 - i * 0.05, 0.12, 0.2, 0, i * 0.12, -0.45, i * 0.3);
  });
  batch.lathe('brass', '#b98d4a', KETTLE_PROFILE, 18, transform(width * 0.08, 0, -0.22));
}

function addFruitBowl(batch, x, tint) {
  batch.lathe('goodsOak', '#b08a62', BOWL_PROFILE, 18, transform(x, 0, -0.42));
  for (let i = 0; i < 16; i++) {
    const [offsetX, offsetZ, fromMiddle] = pileSpot(i, 0.032);
    const y = 0.15 - fromMiddle * 0.25;
    batch.sphere('goods', tint, 0.038, x + offsetX, y, -0.42 + offsetZ, 0.92, 1, 1, 10);
  }
}
