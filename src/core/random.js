// A repeatable sequence (Lehmer generator), so the town is built the same way on every visit.
const MULTIPLIER = 16807;
const MODULUS = 2147483647;

let seed = 1887;

/**
 * Restarts the sequence from a given whole number.
 */
export const setSeed = (newSeed) => {
  seed = newSeed;
};

/**
 * Next number of the sequence: `random()` is 0..1, `random(max)` is 0..max, `random(min, max)` lies between them.
 */
export const random = (minOrMax = 1, max) => {
  seed = (seed * MULTIPLIER) % MODULUS;
  const unit = seed / MODULUS;
  return max === undefined ? unit * minOrMax : minOrMax + unit * (max - minOrMax);
};

/**
 * Runs `build` with a sequence of its own, so that everything built after it stays the way it was.
 */
export function withOwnRandom(ownSeed, build) {
  const seedBefore = seed;
  seed = ownSeed;
  build();
  seed = seedBefore;
}

/**
 * One item of a list, chosen with `random`.
 */
export const pick = (list) => list[Math.floor(random(list.length))];
