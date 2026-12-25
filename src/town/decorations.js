import { lerp, transform } from '../core/math.js';
import { random } from '../core/random.js';

const RIBBON_RED = '#7d1319';
const CANDLE_BULB = '#ff9d45';

// One half of a bow, mirrored with `side`. Rows are [[x, y, z], radius, second radius].
const bowLoop = (side) => [
  [[0, 0, 0], 0.02, 0.035],
  [[side * 0.09, 0.05, 0.015], 0.03, 0.06],
  [[side * 0.17, 0.045, 0.01], 0.034, 0.065],
  [[side * 0.185, 0, 0], 0.02, 0.05],
  [[side * 0.1, -0.02, 0.005], 0.015, 0.04],
  [[0, 0, 0.01], 0.02, 0.03],
];
const bowTail = (side) => [
  [[0, 0, 0], 0.012, 0.03],
  [[side * 0.05, -0.14, 0.015], 0.008, 0.045],
  [[side * 0.1, -0.3, 0], 0.008, 0.055],
];

/**
 * A ribbon bow, about 0.4 m wide at scale 1, with its knot at the given point.
 */
export function bow(batch, x, y, z, scale = 1, tint = RIBBON_RED) {
  batch.within(transform(x, y, z, 0, 0, 0, scale), () => {
    for (const side of [-1, 1]) {
      batch.loft('cloth', tint, bowLoop(side), 8);
      batch.loft('cloth', tint, bowTail(side), 6);
    }
    batch.sphere('cloth', tint, 0.035, 0, 0, 0.02);
  });
}

/**
 * Makes the decorations built from evergreen boughs and light bulbs. Positions are in the batch's
 * current frame; the boughs and bulbs themselves are placed in the world.
 */
export function makeDecorations({ greenery, bulbs }) {
  /**
   * A wreath facing +z with a bow, and red berries unless `hasBerries` is false.
   */
  function wreath(batch, x, y, z, radius, hasBerries = true) {
    const center = batch.toWorld(x, y, z);
    const facing = batch.toWorld(x, y, z + 1).sub(center);
    greenery.wreath(center, facing, radius);
    bow(batch, x, y - radius * 0.85, z + 0.1, radius * 1.9);
    if (hasBerries) {
      addBerries(batch, x, y, z + 0.1, radius);
    }
  }

  /**
   * Greenery along `points`, with a bulb every `bulbSpacing` meters (0 for none).
   */
  function litGarland(batch, points, radius = 0.13, bulbSpacing = 0.34) {
    const curve = greenery.garland(
      points.map((point) => batch.toWorld(...point)),
      radius,
    );
    if (!bulbSpacing) {
      return;
    }
    const length = curve.getLength();
    for (let along = bulbSpacing / 2; along < length; along += bulbSpacing) {
      const point = curve.getPointAt(along / length);
      bulbs.add(
        point.x + random(-0.03, 0.03),
        point.y - 0.05 + random(-0.04, 0.03),
        point.z + random(-0.03, 0.03),
        CANDLE_BULB,
        0.017,
        0.4,
      );
    }
  }

  /**
   * A row of `count` garland swags between x0 and x1, each hanging `sag` meters.
   */
  function festoon(batch, x0, x1, y, z, count, sag, radius) {
    for (let i = 0; i < count; i++) {
      const left = lerp(x0, x1, i / count);
      const right = lerp(x0, x1, (i + 1) / count);
      const swag = [0, 0.25, 0.5, 0.75, 1].map((t) => [
        lerp(left, right, t),
        y - sag * 4 * t * (1 - t),
        z + 0.04 * Math.sin(t * 3.14),
      ]);
      litGarland(batch, swag, radius);
    }
  }

  return { wreath, litGarland, festoon };
}

function addBerries(batch, x, y, z, radius) {
  for (let i = 0; i < 9; i++) {
    const angle = i * 0.698 + 0.2;
    const berryX = x + Math.cos(angle) * radius + random(-0.03, 0.03);
    const berryY = y + Math.sin(angle) * radius + random(-0.03, 0.03);
    batch.sphere('goods', '#7d1016', 0.017, berryX, berryY, z, 1, 1, 1, 8);
  }
}
