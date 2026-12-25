import { transform } from '../core/math.js';
import { QUARTER_TURN, SHOPFRONT_X } from './layout.js';

const IRON = '#17191a';
const GOLD = '#d6a955';

// Tubes of the bracket: [points as [x, y, z], radius]. z runs out from the wall.
// prettier-ignore
const BRACKET_TUBES = [
  [[[0, 4.75, 0.05], [0, 4.75, 1.25]], 0.018],
  [[[0, 4.35, 0.05], [0, 4.45, 0.4], [0, 4.72, 0.75]], 0.012],
  [[[0, 4.75, 0.45], [0, 4.55, 0.45]], 0.006],
  [[[0, 4.75, 1], [0, 4.55, 1]], 0.006],
];

// [height, radius]
const BELL_PROFILE = [
  [-0.46, 0.05],
  [-0.44, 0.07],
  [-0.42, 0.02],
  [-0.36, 0.025],
  [-0.32, 0.1],
  [-0.24, 0.12],
  [-0.18, 0.12],
  [-0.18, 0.1],
];

/**
 * Round picture signs hanging over the pavement.
 */
export function addHangingSigns(kit) {
  addHangingSign(kit, -1, 15.5, drawTwoRingsSign);
  addHangingSign(kit, -1, -4.3, drawClockSign);
  addHangingSign(kit, 1, 14.2, drawBellSign);
  addHangingSign(kit, 1, -16, drawBootSign);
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
    batch.within(transform(0, 4.55, 0.72, QUARTER_TURN), drawSign);
  };
  placeAt(side * (SHOPFRONT_X - 0.05), z, -side * QUARTER_TURN, drawBracket, 0.2);
}

function drawTwoRingsSign(batch) {
  addRoundBoard(batch, '#4c1817');
  for (const z of [0.03, -0.03]) {
    batch.torus('brass', GOLD, 0.11, 0.04, -0.08, -0.3, z, 0, 0, 20);
    batch.torus('brass', GOLD, 0.11, 0.04, 0.08, -0.3, z, 0, 0, 20);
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

function drawBootSign(batch) {
  addRoundBoard(batch, '#22382d');
  for (const z of [0.035, -0.035]) {
    const boot = [
      [[-0.02, -0.16, z], 0.06, 0.02],
      [[-0.02, -0.36, z], 0.06, 0.02],
      [[0.04, -0.44, z], 0.06, 0.02],
      [[0.16, -0.47, z], 0.05, 0.02],
    ];
    batch.loft('brass', GOLD, boot, 10);
  }
}

function addRoundBoard(batch, tint) {
  batch.cylinder('paint', tint, 0.36, 0.36, 0.05, 0, -0.32, -0.025, 30, 0, QUARTER_TURN);
  batch.torus('brass', '#c79a48', 0.35, 0.018, 0, -0.32, 0);
}
