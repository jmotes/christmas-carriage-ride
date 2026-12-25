import { transform } from '../../core/math.js';
import { gableGeometry } from '../../geometry/shapes.js';
import { QUARTER_TURN } from '../layout.js';
import { BRASS, NEAR_BLACK } from './shelf.js';

const CASE_WOOD = '#8d5a38';
const DIAL = '#eee4cc';

/**
 * Mantel clocks, every other one tall with a pendulum, and round clocks on the back wall.
 */
export function displayClocks(batch, width) {
  for (let i = 0; i < 4; i++) {
    const isTall = i % 2 === 1;
    const x = -width * 0.36 + i * width * 0.24;
    const z = -0.45 - (isTall ? 0.2 : 0);
    batch.within(transform(x, 0, z, 0, 0, 0, 1.05), () => addMantelClock(batch, isTall));
  }
  for (let i = 0; i < 5; i++) {
    addWallClock(batch, -width * 0.4 + i * width * 0.2, i);
  }
}

function addMantelClock(batch, isTall) {
  const caseHeight = isTall ? 0.52 : 0.3;
  const roofY = isTall ? 0.57 : 0.35;
  const dialY = isTall ? 0.42 : 0.2;
  const hourHandY = isTall ? 0.415 : 0.195;
  const roof = gableGeometry(0.14, 0.1, 0.3);
  batch.box('goodsOak', CASE_WOOD, 0.3, 0.05, 0.16, 0, 0, 0);
  batch.box('goodsOak', CASE_WOOD, 0.24, caseHeight, 0.13, 0, 0.05, 0);
  batch.add('goodsOak', roof, CASE_WOOD, transform(0, roofY, 0, QUARTER_TURN));
  batch.cylinder('goods', DIAL, 0.085, 0.085, 0.01, 0, dialY, 0.065, 24, 0, QUARTER_TURN);
  batch.torus('brass', BRASS, 0.088, 0.009, 0, dialY, 0.072);
  batch.box('goods', NEAR_BLACK, 0.006, 0.06, 0.004, 0, dialY, 0.077);
  batch.box('goods', NEAR_BLACK, 0.005, 0.045, 0.004, 0.016, hourHandY, 0.077, 0, 0, -1.2);
  if (isTall) {
    batch.cylinder('brass', BRASS, 0.035, 0.035, 0.01, 0, 0.17, 0.067, 18, 0, QUARTER_TURN);
  }
}

function addWallClock(batch, x, handAngle) {
  batch.cylinder('goodsOak', '#7a4a2c', 0.13, 0.13, 0.05, x, 0.98, -0.93, 28, 0, QUARTER_TURN);
  batch.cylinder('goods', DIAL, 0.105, 0.105, 0.01, x, 0.98, -0.88, 28, 0, QUARTER_TURN);
  batch.box('goods', NEAR_BLACK, 0.007, 0.07, 0.004, x, 0.98, -0.865, 0, 0, handAngle);
}
