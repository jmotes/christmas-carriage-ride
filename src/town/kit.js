import { transform } from '../core/math.js';
import { Batch } from '../geometry/Batch.js';
import { Boughs } from '../geometry/Boughs.js';
import { Bulbs } from '../effects/Bulbs.js';
import { corniceProfile, icicles, makeChimney, signPanel, wall } from './buildingParts.js';
import { bow, makeDecorations } from './decorations.js';
import { groundHeight } from './ground.js';
import { makeHouse } from './house.js';
import { makeLampPost } from './lampPost.js';
import { makeSashWindow } from './sashWindow.js';
import { signRow } from './signs.js';

/**
 * The town is built in stretches this long, so the ones out of sight can be left out.
 */
export const STRETCH_LENGTH = 26;

/**
 * Where stretch 0 begins; later stretches follow toward -z.
 */
export const STRETCHES_START_Z = 40;

/**
 * Everything the town and the country are built with: the lists that things are collected in, and
 * the functions that add to them.
 *
 * Returns the `kit` that is passed around, plus what the last step needs to build the meshes:
 * `batches` by stretch number and `propPlacements`, a list of matrices for each model name.
 */
export function makeKit(scene) {
  const batches = {};
  const propPlacements = {};
  const bulbs = new Bulbs();
  const greenery = new Boughs();
  const lamps = []; // [x, y, z, strength?] of everything that lights its surroundings
  const smokeSources = [];

  const batchNear = (z) =>
    (batches[Math.floor((STRETCHES_START_Z - z) / STRETCH_LENGTH)] ??= new Batch());

  /**
   * Runs `draw(batch)` in a frame at the given spot, turned by `turn` radians.
   */
  const placeAt = (x, z, turn, draw, y = 0) => batchNear(z).within(transform(x, y, z, turn), draw);

  /**
   * Places a copy of the model `prop/<name>.json`.
   */
  const placeProp = (name, x, z, turn = 0, y = groundHeight(x, z) - 0.02, scale = 1, tilt = 0) =>
    (propPlacements[name] ??= []).push(transform(x, y, z, turn, tilt, 0, scale));

  const chimney = makeChimney(smokeSources);
  const { wreath, litGarland, festoon } = makeDecorations({ greenery, bulbs });
  const sashWindow = makeSashWindow({ bulbs, wreath, litGarland });

  const kit = {
    scene,
    placeAt,
    batchNear,
    placeProp,
    greenery,
    bulbs,
    lamps,
    smokeSources,
    wall,
    corniceProfile,
    icicles,
    signPanel,
    signRow,
    chimney,
    bow,
    wreath,
    litGarland,
    festoon,
    sashWindow,
    house: makeHouse({ sashWindow, wreath, festoon, chimney }),
    lampPost: makeLampPost({ placeAt, bulbs, greenery, lamps }),
  };
  return { kit, batches, propPlacements };
}
