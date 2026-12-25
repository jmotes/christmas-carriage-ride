import { transform } from '../core/math.js';
import { random } from '../core/random.js';
import { FLOOR_Y } from './cabinLogs.js';
import { PORCH_FLOOR_Y } from './cabinPorch.js';
import { BARK, CUT_WOOD, OAK_TRIM } from './colors.js';

const BENCH_OAK = '#b08a62';

// [x, tilt]
const SNOWSHOES = [
  [-1.05, 0.08],
  [-1.3, -0.1],
];

function addWoodpile(cabin) {
  for (let i = 0; i < 9; i++) {
    const rows = i > 6 ? 5 - (i - 6) : 5; // the pile steps down at its right end
    for (let row = 0; row < rows; row++) {
      const radius = random(0.07, 0.095);
      const x = 2.0 + i * 0.19 + (row % 2) * 0.09;
      const y = PORCH_FLOOR_Y + 0.16 + row * 0.165;
      const cutRadius = radius * 0.93;
      cabin.cylinder('bark', BARK, radius, radius, 0.42, x, y, 0.2, 9, 0, Math.PI / 2);
      cabin.cylinder('oak', CUT_WOOD, cutRadius, cutRadius, 0.012, x, y, 0.615, 9, 0, Math.PI / 2);
    }
  }
}

/**
 * Teardrop frame of a snowshoe: round at the toe, drawn out at the heel.
 */
function snowshoeFrame() {
  const frame = [];
  for (let i = 0; i <= 20; i++) {
    const angle = (i / 20) * 6.283;
    const along = Math.cos(angle);
    const x = 0.11 * Math.sin(angle) * (1 - 0.25 * along);
    const y = along > 0 ? along * 0.3 : along * 0.45;
    frame.push([x, y, 0.02]);
  }
  return frame;
}

function addSnowshoe(cabin, x, tilt) {
  cabin.within(transform(x - 2.55, FLOOR_Y + 1.35, 0.1, 0, 0, tilt), (snowshoe) => {
    snowshoe.tube('oak', OAK_TRIM, snowshoeFrame(), 0.011, 5);
    for (let i = -4; i < 4; i++) {
      const slant = i % 2 ? 0.5 : -0.5;
      snowshoe.box('cloth', '#b59a66', 0.17, 0.006, 0.005, 0, i * 0.07, 0.02, 0, 0, slant);
    }
  });
}

function addBench(cabin) {
  cabin.within(transform(-3, PORCH_FLOOR_Y + 0.07, 0.55), (bench) => {
    bench.box('oak', BENCH_OAK, 1.4, 0.06, 0.38, 0, 0.42, 0);
    bench.box('oak', BENCH_OAK, 1.4, 0.3, 0.05, 0, 0.62, -0.2, 0, -0.12);
    for (const side of [-1, 1]) {
      bench.box('oak', '#8d6a4a', 0.07, 0.42, 0.34, side * 0.6, 0, 0);
    }
    // folded blanket
    bench.box('cloth', '#6d1c1c', 0.5, 0.03, 0.36, 0.3, 0.48, 0);
  });
}

/**
 * A chopping block beside the porch with an ax left in it.
 */
function addChoppingBlock(cabin) {
  cabin.within(transform(5.6, 0.1, 2.9), (block) => {
    block.cylinder('bark', BARK, 0.3, 0.34, 0.55, 0, -0.1, 0, 14);
    block.cylinder('oak', CUT_WOOD, 0.28, 0.28, 0.012, 0, 0.45, 0, 14);
    block.snowDrift(0.4, 0.3, 0.06, -0.06, 0.455, 0.08);
    block.within(transform(0.05, 0.5, -0.05, 0.4, 0, -0.5), (ax) => {
      ax.cylinder('oak', OAK_TRIM, 0.018, 0.022, 0.85, 0, 0.05, 0, 7);
      ax.box('iron', '#5a6066', 0.2, 0.12, 0.03, 0.05, 0, 0);
    });
  });
}

/**
 * Adds the things on and beside the cabin porch: woodpile, snowshoes, bench and chopping block.
 */
export function addPorchThings(cabin) {
  addWoodpile(cabin);
  for (const [x, tilt] of SNOWSHOES) {
    addSnowshoe(cabin, x, tilt);
  }
  addBench(cabin);
  addChoppingBlock(cabin);
}
