import { transform } from '../../core/math.js';
import { QUARTER_TURN } from '../layout.js';
import { BRASS, RED } from './shelf.js';

const STAND_WOOD = '#8d5a38';
const HAT_COLORS = ['#17151a', '#4c1a1c', '#3a2f22', '#1f2f45', '#5b4a36'];
const SCARF_COLORS = ['#6d1a20', '#2c4a3a', '#b59a66', '#26374f'];

// [height above the stand, radius]
const BONNET_PROFILE = [
  [0, 0.19],
  [0.012, 0.19],
  [0.018, 0.1],
  [0.1, 0.095],
  [0.14, 0.06],
  [0.145, 0],
];
const TOP_HAT_PROFILE = [
  [0, 0.155],
  [0.01, 0.155],
  [0.015, 0.09],
  [0.17, 0.097],
  [0.172, 0],
];

/**
 * Top hats and feathered bonnets on stands, with scarves hanging from a brass rail behind.
 */
export function displayHats(batch, width) {
  HAT_COLORS.forEach((tint, i) => {
    const x = -width * 0.38 + i * width * 0.19;
    const standHeight = 0.16 + (i % 3) * 0.16;
    const isBonnet = i % 2 === 1;
    batch.within(transform(x, 0, -0.4 - (i % 2) * 0.22), () =>
      addHat(batch, tint, standHeight, isBonnet),
    );
  });
  // Lying on its side, it runs from its right end toward -x.
  const rail = transform(width * 0.45, 1.18, -0.75, 0, 0, QUARTER_TURN);
  batch.within(rail, () => batch.cylinder('brass', BRASS, 0.012, 0.012, width * 0.9, 0, 0, 0, 8));
  for (let i = 0; i < 6; i++) {
    const x = -width * 0.38 + i * width * 0.15;
    const scarf = [
      [[x, 1.2, -0.75], 0.085, 0.018],
      [[x, 0.9, -0.74], 0.09, 0.012],
      [[x, 0.66, -0.74], 0.095, 0.01],
    ];
    batch.loft('goods', SCARF_COLORS[i % 4], scarf, 8);
  }
}

function addHat(batch, tint, standHeight, isBonnet) {
  const profile = isBonnet ? BONNET_PROFILE : TOP_HAT_PROFILE;
  const raised = profile.map(([y, radius]) => [standHeight + y, radius]);
  batch.cylinder('goodsOak', STAND_WOOD, 0.013, 0.013, standHeight, 0, 0, 0, 8);
  batch.cylinder('goodsOak', STAND_WOOD, 0.05, 0.07, 0.02, 0, 0, 0, 14);
  batch.lathe('goods', tint, raised, 22);
  batch.torus('goods', RED, 0.094, 0.009, 0, standHeight + 0.032, 0, QUARTER_TURN);
  if (isBonnet) {
    const feather = [
      [[0.08, standHeight + 0.03, 0], 0.006],
      [[0.13, standHeight + 0.14, -0.02], 0.02, 0.006],
      [[0.06, standHeight + 0.23, -0.05], 0.012, 0.004],
    ];
    batch.loft('goods', '#c9b48c', feather, 6);
  }
}
