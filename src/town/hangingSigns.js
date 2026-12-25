import { transform } from '../core/math.js';
import { QUARTER_TURN, SHOPFRONT_X } from './layout.js';
import { findShop } from './shops/shopRows.js';

const IRON = '#17191a';
const GOLD = '#d6a955';

// Tubes of the bracket: [points as [x, y, z], radius]. z runs out from the wall.
// prettier-ignore
const BRACKET_TUBES = [
  [[[0, 4.75, 0.05], [0, 4.75, 1.3]], 0.018],
  [[[0, 4.35, 0.05], [0, 4.45, 0.4], [0, 4.72, 0.75]], 0.012],
  [[[0, 4.75, 0.63], [0, 4.55, 0.63]], 0.006],
  [[[0, 4.75, 1.17], [0, 4.55, 1.17]], 0.006],
];

// [height, radius]
const BELL_PROFILE = [
  [-0.49, 0.01],
  [-0.48, 0.035],
  [-0.45, 0.035],
  [-0.43, 0.015],
  [-0.43, 0.165],
  [-0.41, 0.17],
  [-0.34, 0.12],
  [-0.24, 0.1],
  [-0.18, 0.065],
  [-0.16, 0.02],
];

// `offset` is from the middle of the shop, to put the bracket on the wall between two windows.
const HANGING_SIGNS = [
  { shop: 'Tinker & Thimble', offset: 1.05, drawSign: drawDrumSign },
  { shop: 'Aldous Wren', offset: 1.05, drawSign: drawClockSign },
  { shop: 'Bell & Taper', offset: 1.05, drawSign: drawBellSign },
  { shop: 'Silas Thorne', offset: 0, drawSign: drawTwoRingsSign },
];

/**
 * Round picture signs hanging over the pavement, each showing what its shop sells.
 */
export function addHangingSigns(kit) {
  for (const { shop, offset, drawSign } of HANGING_SIGNS) {
    const { side, middleZ } = findShop(shop);
    addHangingSign(kit, side, middleZ + offset, drawSign);
  }
}

/**
 * An iron bracket on the left (-1) or right (1) shopfront with a sign under it. `drawSign` works
 * in a frame that faces along the street, with y = 0 at the hooks.
 */
function addHangingSign({ placeAt }, side, z, drawSign) {
  const drawBracket = (batch) => {
    for (const [points, radius] of BRACKET_TUBES) {
      batch.tube('iron', IRON, points, radius);
    }
    batch.snowDrift(0.06, 1.1, 0.04, 0, 4.765, 0.7);
    batch.within(transform(0, 4.55, 0.9, QUARTER_TURN), drawSign);
  };
  placeAt(side * (SHOPFRONT_X - 0.05), z, -side * QUARTER_TURN, drawBracket, 0.2);
}

function drawDrumSign(batch) {
  addRoundBoard(batch, '#1b2a42');
  for (const face of [1, -1]) {
    const z = face * 0.03;
    batch.box('paint', '#8a2a22', 0.32, 0.2, 0.03, 0, -0.46, z);
    batch.box('brass', GOLD, 0.35, 0.03, 0.045, 0, -0.26, z);
    batch.box('brass', GOLD, 0.35, 0.03, 0.045, 0, -0.475, z);
    const cord = [-0.15, -0.075, 0, 0.075, 0.15].map((x, i) => [
      x,
      i % 2 ? -0.44 : -0.28,
      face * 0.05,
    ]);
    batch.tube('brass', GOLD, cord, 0.007);
    for (const side of [-1, 1]) {
      const stick = [
        [side * 0.12, -0.225, z],
        [side * -0.12, -0.1, z],
      ];
      batch.tube('brass', GOLD, stick, 0.01);
      batch.sphere('brass', GOLD, 0.02, side * -0.12, -0.1, z);
    }
  }
}

function drawClockSign(batch) {
  batch.cylinder('paint', '#161a1c', 0.34, 0.34, 0.12, 0, -0.34, -0.06, 30, 0, QUARTER_TURN);
  for (const face of [1, -1]) {
    const dialZ = face * 0.062;
    const tilt = QUARTER_TURN * face;
    batch.cylinder('goods', '#e6dcc4', 0.29, 0.29, 0.01, 0, -0.34, dialZ, 30, 0, tilt);
    batch.box('goods', '#0e0b09', 0.014, 0.22, 0.008, 0, -0.34, face * 0.072);
    batch.box('goods', '#0e0b09', 0.014, 0.16, 0.008, 0, -0.34, face * 0.072, 0, 0, -1.9);
  }
}

function drawBellSign(batch) {
  addRoundBoard(batch, '#1b2a42');
  for (const z of [0.035, -0.035]) {
    batch.lathe('brass', GOLD, BELL_PROFILE, 14, transform(0, 0, z, 0, 0, 0, 1, 1, 0.3));
  }
}

function drawTwoRingsSign(batch) {
  addRoundBoard(batch, '#4c1817');
  for (const z of [0.03, -0.03]) {
    batch.torus('brass', GOLD, 0.11, 0.04, -0.08, -0.3, z, 0, 0, 20);
    batch.torus('brass', GOLD, 0.11, 0.04, 0.08, -0.3, z, 0, 0, 20);
  }
}

function addRoundBoard(batch, tint) {
  batch.cylinder('paint', tint, 0.36, 0.36, 0.05, 0, -0.32, -0.025, 30, 0, QUARTER_TURN);
  batch.torus('brass', '#c79a48', 0.35, 0.018, 0, -0.32, 0);
}
