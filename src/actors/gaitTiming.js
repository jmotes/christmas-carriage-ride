/**
 * How the horse's pace sets its stride. Speeds are in m/s, lengths in meters.
 */

import { clamp, lerp, smoothstep } from '../core/math.js';

/**
 * 0 at a walk, 1 at a trot, blending between 2 and 2.8 m/s.
 */
export const trotAmount = (speed) => smoothstep(2.0, 2.8, Math.abs(speed));

/**
 * How far the horse travels in one full stride of all four legs. Negative speeds back up.
 */
export function strideLength(speed) {
  if (speed < 0) {
    return 0.55 - 0.3 * speed;
  }
  // Below a steady walk the steps shorten, or the hooves would have to land out of reach.
  const shortened = 0.3 * (1 - smoothstep(0, 1.1, speed));
  return lerp(0.93 + 0.37 * speed, 0.98 + 0.37 * speed, trotAmount(speed)) - shortened;
}

/**
 * The share of the stride each hoof spends on the ground. `speed` is not negative.
 */
export function plantedShare(speed) {
  const pace = Math.max(0.05, speed);
  const airTime = 0.4; // seconds a hoof is off the ground at a walk
  const walking = clamp(1 - (airTime * pace) / strideLength(pace), 0.59, 0.9);
  const trotting = clamp(0.53 - 0.045 * pace, 0.315, 0.45);
  return lerp(walking, trotting, trotAmount(pace));
}

/**
 * The part of a number after the decimal point, counted up from the whole number below it.
 */
export const fraction = (x) => ((x % 1) + 1) % 1;

/**
 * The value at `u` on a smooth curve through `[position, value]` keys, in rising position.
 */
export function curveAt(keys, u) {
  let i = 0;
  while (i < keys.length - 2 && u > keys[i + 1][0]) {
    i++;
  }
  const [startPosition, startValue] = keys[i];
  const [endPosition, endValue] = keys[i + 1];
  const span = endPosition - startPosition;
  const t = clamp((u - startPosition) / span, 0, 1);

  // Cubic Hermite: the slope at a key is the slope of the line between its two neighbors.
  const startSlope = slopeAtKey(keys, i) * span;
  const endSlope = slopeAtKey(keys, i + 1) * span;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * startValue +
    (t3 - 2 * t2 + t) * startSlope +
    (3 * t2 - 2 * t3) * endValue +
    (t3 - t2) * endSlope
  );
}

function slopeAtKey(keys, i) {
  const before = keys[Math.max(0, i - 1)];
  const after = keys[Math.min(keys.length - 1, i + 1)];
  return (after[1] - before[1]) / (after[0] - before[0]);
}
