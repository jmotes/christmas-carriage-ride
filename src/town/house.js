import * as THREE from 'three';
import { transform } from '../core/math.js';
import { random, withOwnRandom } from '../core/random.js';
import { gableGeometry } from '../geometry/shapes.js';
import { icicles, wall } from './buildingParts.js';
import { QUARTER_TURN } from './layout.js';
import { WINDOW_CAP, WINDOW_DRESS } from './sashWindow.js';

// Every house has the same height and depth; only the width varies.
const EAVES_Y = 5.6;
const DEPTH = 8;
const ROOF_RISE = 3.2;
const WINDOW_WIDTH = 0.9;
const WINDOW_HEIGHT = 1.65;
const GROUND_FLOOR_SILL = 0.95;
const UPPER_FLOOR_SILL = 3.55;
const WINDOWS_ACROSS = 4;
const DOOR_COLUMN = 1; // the door takes the place of this window

// Openings in the side walls: [x0, x1, y0, y1].
const SIDE_WINDOWS = [
  [-1.9, -1, 0.95, 2.6],
  [1, 1.9, 3.55, 5.2],
  [-1.9, -1, 3.55, 5.2],
];

// Openings in the back wall, and which of their rooms are lit.
const BACK_WINDOWS = [
  { x: -0.28, sill: UPPER_FLOOR_SILL, isLit: true },
  { x: 0.28, sill: UPPER_FLOOR_SILL, isLit: false },
  { x: -0.28, sill: GROUND_FLOOR_SILL, isLit: false },
  { x: 0.2, sill: GROUND_FLOOR_SILL, isLit: true },
]; // x is a share of the width

/**
 * Makes `house(width, siding, trim, options)`, which returns a function that draws a clapboard
 * house with a porch into a batch. `options.shut` is the color of the shutters, if there are any.
 */
export const makeHouse = (parts) =>
  function house(width, siding, trim, options = {}) {
    const style = { width, siding, trim, shut: options.shut };
    return (batch) => {
      const windows = frontWindows(width);
      addWalls(batch, style, windows, parts);
      addFrontWindows(batch, style, windows, parts);
      withOwnRandom(Math.round(width * 100), () => addBackWall(batch, style, parts));
      addRoof(batch, style);
      addPorch(batch, style, parts);
      parts.chimney(batch, width * 0.3, EAVES_Y + 1.4, -DEPTH / 2, 2.8);
    };
  };

/**
 * [x, sill height] of each window on the front.
 */
function frontWindows(width) {
  const windows = [];
  for (const sill of [GROUND_FLOOR_SILL, UPPER_FLOOR_SILL]) {
    for (let i = 0; i < WINDOWS_ACROSS; i++) {
      if (sill === GROUND_FLOOR_SILL && i === DOOR_COLUMN) {
        continue;
      }
      windows.push([((i - 1.5) * width) / 4.2, sill]);
    }
  }
  return windows;
}

function addWalls(batch, { width, siding, trim }, windows, { sashWindow }) {
  const frontHoles = windows.map(([x, sill]) => [
    x - WINDOW_WIDTH / 2,
    x + WINDOW_WIDTH / 2,
    sill,
    sill + WINDOW_HEIGHT,
  ]);
  batch.box('rubble', '#fff', width + 0.1, 0.5, DEPTH + 0.1, 0, -0.1, -DEPTH / 2);
  wall(batch, 'clap', siding, -width / 2, width / 2, 0.4, EAVES_Y, frontHoles);
  for (const side of [-1, 1]) {
    const sideFrame = transform((side * width) / 2, 0, -DEPTH / 2, side * QUARTER_TURN);
    batch.within(sideFrame, () => {
      wall(batch, 'clap', siding, -DEPTH / 2, DEPTH / 2, 0.4, EAVES_Y, SIDE_WINDOWS);
      for (const [left, right, sill] of SIDE_WINDOWS) {
        sashWindow(batch, (left + right) / 2, sill, WINDOW_WIDTH, WINDOW_HEIGHT, {
          trim,
          cap: WINDOW_CAP.wood,
          on: random() < 0.7 ? 1.2 : 0,
        });
      }
    });
  }
}

function addBackWall(batch, { width, siding, trim }, { sashWindow }) {
  const holes = BACK_WINDOWS.map(({ x, sill }) => [
    x * width - WINDOW_WIDTH / 2,
    x * width + WINDOW_WIDTH / 2,
    sill,
    sill + WINDOW_HEIGHT,
  ]);
  batch.within(transform(0, 0, -DEPTH, Math.PI), () => {
    wall(batch, 'clap', siding, -width / 2, width / 2, 0.4, EAVES_Y, holes);
    for (const { x, sill, isLit } of BACK_WINDOWS) {
      sashWindow(batch, x * width, sill, WINDOW_WIDTH, WINDOW_HEIGHT, {
        trim,
        cap: WINDOW_CAP.wood,
        on: isLit ? 1.2 : 0,
      });
    }
  });
}

function addFrontWindows(batch, { trim, shut }, windows, { sashWindow }) {
  for (const [x, sill] of windows) {
    const isUpstairs = sill === UPPER_FLOOR_SILL;
    sashWindow(batch, x, sill, WINDOW_WIDTH, WINDOW_HEIGHT, {
      trim,
      cap: WINDOW_CAP.wood,
      on: random() < 0.8 ? 1.25 : 0,
      kind: !isUpstairs && x > 0 ? 0.5 : 0,
      dress: isUpstairs ? WINDOW_DRESS.wreath : WINDOW_DRESS.none,
      shut,
    });
  }
}

function addRoof(batch, { width, siding, trim }) {
  const gable = gableGeometry(width - 0.02, ROOF_RISE, DEPTH);
  batch.add('clap', gable, siding, transform(0, EAVES_Y, -DEPTH / 2));

  const slopeAngle = Math.atan2(ROOF_RISE, DEPTH / 2);
  const slopeLength = Math.hypot(ROOF_RISE, DEPTH / 2) + 0.5;
  for (const turn of [0, Math.PI]) {
    batch.within(transform(0, EAVES_Y + ROOF_RISE, -DEPTH / 2, turn), () =>
      // In this frame z runs down the slope from the ridge.
      batch.within(transform(0, 0, 0, 0, slopeAngle), () => {
        batch.box('slate', '#fff', width + 0.9, 0.1, slopeLength, 0, -0.02, slopeLength / 2);
        batch.snowDrift(width + 0.95, slopeLength + 0.1, 0.3, 0, 0.07, slopeLength / 2);
      }),
    );
  }
  batch.box('paint', trim, width + 0.9, 0.2, 0.1, 0, EAVES_Y - 0.22, 0.32);
  icicles(batch, -width / 2 - 0.4, width / 2 + 0.4, EAVES_Y - 0.2, 0.38, 0.4);
}

/**
 * The front door with a wreath, under a small roof on two posts.
 */
function addPorch(batch, { width, trim }, { wreath, festoon }) {
  const doorX = -width / 4.2 / 2;
  const doorLight = new THREE.Color(1, 0.3, 1);
  batch.box('paint', '#4c1817', 0.95, 2.1, 0.06, doorX, 0.45, 0.02);
  batch.panel('room', doorLight, 0.5, 0.5, doorX, 1.75, 0.055, [-0.25, 0.5, 0.5, 0.5]);
  wreath(batch, doorX, 1.5, 0.08, 0.2);
  for (const side of [-1, 1]) {
    batch.box('paint', trim, 0.13, 2.3, 0.13, doorX + side * 0.9, 0.4, 1.3);
  }
  batch.box('plank', '#9a8f80', 2.2, 0.12, 1.4, doorX, 0.3, 0.7);
  batch.within(transform(doorX, 2.75, 0.7), () => {
    batch.box('slate', '#fff', 2.3, 0.08, 1.5, 0, 0, 0);
    batch.snowDrift(2.32, 1.5, 0.2, 0, 0.07, 0);
  });
  festoon(batch, doorX - 1.05, doorX + 1.05, 2.74, 1.44, 1, 0.16, 0.1);
}
