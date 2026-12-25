import { transform } from '../../core/math.js';
import { icicles } from '../buildingParts.js';

const TOP_Y = 3.12;
const SLOPE = 0.5; // radians below level
const LENGTH = 1.55; // down the slope
const DROP = Math.sin(SLOPE) * LENGTH;
const REACH = Math.cos(SLOPE) * LENGTH;
const PALE_STRIPE = '#b8ac90';

/**
 * A striped canvas awning over the whole shopfront, with a hanging edge and snow on top.
 */
export function addAwning(batch, { width, awning }) {
  addStripes(batch, width - 0.9, awning);

  const snowY = TOP_Y + 0.02 - Math.sin(SLOPE) * LENGTH * 0.44;
  const snowZ = 0.16 + Math.cos(SLOPE) * LENGTH * 0.44;
  batch.within(transform(0, snowY, snowZ, 0, SLOPE), () =>
    batch.snowDrift(width - 1, LENGTH * 0.84, 0.12, 0, 0, 0),
  );
  icicles(batch, -(width - 1) / 2, (width - 1) / 2, TOP_Y - DROP, 0.17 + REACH, 0.2);

  for (const side of [-1, 1]) {
    const x = side * (width / 2 - 0.5);
    const arm = [
      [x, 2.4, 0.1],
      [x, 2.37, 1.48],
    ];
    batch.tube('iron', '#17191a', arm, 0.012);
  }
}

function addStripes(batch, width, tint) {
  const stripes = Math.round(width / 0.22);
  const stripeWidth = width / stripes;
  const edgeY = TOP_Y - DROP - 0.16;
  const edgeZ = 0.15 + REACH;
  for (let i = 0; i < stripes; i++) {
    const x = -width / 2 + (i + 0.5) * stripeWidth;
    const stripeColor = i % 2 ? PALE_STRIPE : tint;
    batch.box(
      'cloth',
      stripeColor,
      stripeWidth * 1.01,
      0.015,
      LENGTH,
      x,
      TOP_Y - DROP / 2,
      0.15 + REACH / 2,
      0,
      SLOPE,
    );
    const edgeHeight = 0.17 + (i % 2) * 0.02;
    batch.box('cloth', stripeColor, stripeWidth, edgeHeight, 0.012, x, edgeY, edgeZ);
  }
}
