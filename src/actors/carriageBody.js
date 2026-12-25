/**
 * The body of an open victoria: a boat-shaped hull with a passenger seat and folded hood behind,
 * and the driver's box in front. The carriage faces -z, with y measured from the road.
 */

import { lerp, transform } from '../core/math.js';
import { geometryFrom } from '../geometry/shapes.js';
import {
  BRASS,
  DARK_PAINT,
  GREEN_PAINT,
  IRON,
  OAK,
  RED_LEATHER,
  addSpring,
} from './carriageParts.js';
import { gridTriangles } from './gridTriangles.js';
import { HALF_PI } from './vectors.js';

const HOOD_LEATHER = '#1d1613';
const DASH_LEATHER = '#120e0d';

// Cross-sections of the hull from front to back: [z, bottom, top, half width]
const HULL_STATIONS = [
  [-0.62, 0.66, 0.98, 0.5],
  [-0.5, 0.56, 1.0, 0.53],
  [-0.3, 0.52, 0.98, 0.55],
  [0, 0.52, 0.96, 0.56],
  [0.25, 0.55, 1.02, 0.58],
  [0.5, 0.62, 1.2, 0.6],
  [0.75, 0.74, 1.42, 0.6],
  [0.92, 0.88, 1.52, 0.585],
  [1.02, 1.02, 1.54, 0.56],
];
const HULL_STEPS_PER_SIDE = 9;

/**
 * A point on the hull's cross-section, as `[x, y]`. `t` runs from -1 at the left rim, under the
 * keel at 0, to 1 at the right rim: a rounded floor for the inner half, then a side wall.
 */
function hullSection(t, bottom, top, halfWidth) {
  const out = Math.abs(t);
  if (out < 0.5) {
    const along = out / 0.5;
    return [Math.sign(t) * (along ** 0.7 * (halfWidth - 0.07)), bottom + along ** 3 * 0.1];
  }
  const up = (out - 0.5) / 0.5;
  return [
    Math.sign(t) * (halfWidth - 0.07 + 0.07 * Math.sin(up * HALF_PI)),
    lerp(bottom + 0.1, top, up),
  ];
}

/**
 * The hull's skin. `inset` shrinks it to make the lining, and `flipped` faces it inwards.
 */
function hullGeometry(inset, flipped) {
  const positions = [];
  const uvs = [];
  for (const [z, bottom, top, halfWidth] of HULL_STATIONS) {
    for (let i = 0; i <= HULL_STEPS_PER_SIDE * 2; i++) {
      const [x, y] = hullSection(i / HULL_STEPS_PER_SIDE - 1, bottom, top, halfWidth);
      positions.push(x * (1 - inset * 0.9), y + inset * 0.5, z * (1 - inset * 0.3));
      uvs.push(x, z);
    }
  }
  const triangles = gridTriangles(HULL_STATIONS.length - 1, HULL_STEPS_PER_SIDE * 2, flipped);
  return geometryFrom(positions, null, uvs, triangles);
}

/**
 * The flat panel closing the back of the hull, framed with brass lines.
 */
function addBackPanel(batch) {
  const [z, bottom, top, halfWidth] = HULL_STATIONS.at(-1);
  batch.box(
    'paint',
    GREEN_PAINT,
    halfWidth * 2 - 0.02,
    top - bottom - 0.02,
    0.04,
    0,
    bottom + 0.02,
    z,
  );
  batch.loft(
    'paint',
    DARK_PAINT,
    [
      [[-halfWidth, top, z], 0.025],
      [[0, top + 0.015, z + 0.02], 0.028],
      [[halfWidth, top, z], 0.025],
    ],
    8,
  );
  const lineX = halfWidth - 0.07;
  const lowLine = bottom + 0.08;
  const highLine = top - 0.07;
  const lineZ = z + 0.043;
  for (const side of [-1, 1]) {
    const ends = [
      [side * lineX, lowLine, lineZ],
      [side * lineX, highLine, lineZ],
    ];
    batch.tube('brass', BRASS, ends, 0.005, 5);
  }
  for (const y of [lowLine, highLine]) {
    const ends = [
      [-lineX, y, lineZ],
      [lineX, y, lineZ],
    ];
    batch.tube('brass', BRASS, ends, 0.005, 5);
  }
}

function addFrontPanel(batch) {
  const [z, bottom, top, halfWidth] = HULL_STATIONS[0];
  batch.box('paint', GREEN_PAINT, halfWidth * 2 - 0.02, top - bottom, 0.05, 0, bottom, z);
}

export function addHull(batch) {
  batch.add('paint', hullGeometry(0), GREEN_PAINT);
  batch.add('cloth', hullGeometry(0.05, true), RED_LEATHER);
  for (const side of [-1, 1]) {
    const rim = HULL_STATIONS.map(([z, , top, halfWidth]) => [
      [side * halfWidth, top, z],
      0.022,
      0.02,
    ]);
    batch.loft('paint', DARK_PAINT, rim, 8);
    const upperLine = HULL_STATIONS.map(([z, bottom, top, halfWidth]) => [
      side * (halfWidth + 0.004 - 0.012),
      lerp(bottom + 0.1, top, 0.72),
      z,
    ]);
    batch.tube('brass', BRASS, upperLine, 0.005, 5);
    const lowerLine = HULL_STATIONS.map(([z, bottom, , halfWidth]) => [
      side * (halfWidth - 0.05),
      bottom + 0.12,
      z,
    ]);
    batch.tube('brass', BRASS, lowerLine, 0.005, 5);
  }
  addBackPanel(batch);
  addFrontPanel(batch);
}

/**
 * A buttoned leather cushion standing `height` tall from (x, y, z), leaned back by `tilt`: a grid
 * of overlapping flattened balls, with brass buttons in the dips.
 */
function addButtonedCushion(batch, x, y, z, width, height, tilt) {
  const columns = 6;
  const rows = Math.max(2, Math.round(height / 0.17));
  batch.within(transform(x, y, z, 0, tilt), (cushion) => {
    for (let i = 0; i < columns; i++) {
      for (let j = 0; j < rows; j++) {
        cushion.sphere(
          'leather',
          RED_LEATHER,
          0.5,
          ((i - (columns - 1) / 2) * width) / columns,
          (height * (j + 0.5)) / rows,
          0,
          (height / rows) * 1.18,
          (width / columns) * 1.18,
          0.13,
          12,
        );
      }
    }
    for (let i = 1; i < columns; i++) {
      for (let j = 1; j < rows; j++) {
        const buttonX = ((i - columns / 2) * width) / columns;
        cushion.sphere('brass', BRASS, 0.009, buttonX, (height * j) / rows, 0.045, 1, 1, 1, 8);
      }
    }
  });
}

const HOOD_FOLDS = 5;

/**
 * The hood, folded down behind the seat, with snow lying on it.
 */
function addFoldedHood(batch) {
  for (let i = 0; i < HOOD_FOLDS; i++) {
    const fold = [
      [[-0.6, 1.36 + i * 0.02, 0.8 + i * 0.035], 0.03, 0.05],
      [[-0.57, 1.56 + i * 0.035, 1.0 + i * 0.05], 0.032, 0.05],
      [[0, 1.6 + i * 0.04, 1.05 + i * 0.052], 0.034, 0.055],
      [[0.57, 1.56 + i * 0.035, 1.0 + i * 0.05], 0.032, 0.05],
      [[0.6, 1.36 + i * 0.02, 0.8 + i * 0.035], 0.03, 0.05],
    ];
    batch.loft('leather', HOOD_LEATHER, fold, 10);
  }
  batch.snowDrift(1.12, 0.26, 0.09, 0, 1.76, 1.17);
}

export function addPassengerSeat(batch) {
  batch.box('leather', RED_LEATHER, 1.0, 0.3, 0.52, 0, 0.68, 0.55);
  addButtonedCushion(batch, 0, 0.99, 0.3, 1.02, 0.5, HALF_PI);
  addButtonedCushion(batch, 0, 0.98, 0.84, 1.0, 0.56, 0.16);
  batch.box('oak', OAK, 0.9, 0.03, 0.8, 0, 0.58, -0.1); // floor
  addFoldedHood(batch);
}

// The low iron rail round the back of the driver's seat
const SEAT_RAIL = [
  [-0.5, 1.44, -0.64],
  [-0.5, 1.66, -0.62],
  [0, 1.7, -0.6],
  [0.5, 1.66, -0.62],
  [0.5, 1.44, -0.64],
];

export function addDriversBox(batch) {
  batch.box('paint', GREEN_PAINT, 0.92, 0.62, 0.42, 0, 0.78, -0.86);
  batch.box('paint', DARK_PAINT, 1.0, 0.05, 0.5, 0, 1.4, -0.86);
  addButtonedCushion(batch, 0, 1.47, -1.08, 0.96, 0.42, HALF_PI);
  batch.tube('iron', IRON, SEAT_RAIL, 0.013);
  // Footboard and dash
  batch.box('oak', OAK, 0.92, 0.035, 0.52, 0, 0.92, -1.34, 0, 0.16);
  batch.box('paint', DASH_LEATHER, 0.92, 0.5, 0.03, 0, 0.96, -1.62, 0, -0.32);
  for (const side of [-1, 1]) {
    const dashEdge = [
      [side * 0.47, 1.42, -1.75],
      [side * 0.47, 0.98, -1.6],
    ];
    batch.tube('brass', BRASS, dashEdge, 0.01);
    const footboardBracket = [
      [[side * 0.42, 0.5, -0.95], 0.03],
      [[side * 0.44, 0.8, -1.1], 0.025],
      [[side * 0.44, 0.92, -1.36], 0.02],
    ];
    batch.loft('iron', IRON, footboardBracket, 8);
  }
}

// Wings over the wheels: arcs of `radius` around (x, y, z) in the side view, from one angle to
// another, where 0 points back and a quarter turn points up
const REAR_WING = { x: 0.82, y: 0.58, z: 0.86, radius: 0.7, from: 0.25, to: 2.75, halfWidth: 0.13 };
const FRONT_WING = { x: 0.8, y: 0.44, z: -1.0, radius: 0.54, from: 0.35, to: 2.5, halfWidth: 0.12 };

function addWing(batch, side, { x, y, z, radius, from, to, halfWidth }, segments) {
  const sections = Array.from({ length: segments + 1 }, (_, i) => {
    const angle = lerp(from, to, i / segments);
    return [
      [side * x, y + Math.sin(angle) * radius, z + Math.cos(angle) * radius],
      halfWidth,
      0.011,
    ];
  });
  batch.loft('paint', DARK_PAINT, sections, 8);
}

/**
 * Wings, the steps between them, the rear springs and axle, and the iron perch below the hull.
 */
export function addRunningGear(batch) {
  for (const side of [-1, 1]) {
    addWing(batch, side, REAR_WING, 12);
    addWing(batch, side, FRONT_WING, 9);
    batch.box('iron', IRON, 0.26, 0.02, 0.3, side * 0.73, 0.44, -0.12);
    const stepBracket = [
      [side * 0.55, 0.66, -0.12],
      [side * 0.7, 0.6, -0.12],
      [side * 0.73, 0.45, -0.12],
    ];
    batch.tube('iron', IRON, stepBracket, 0.014);
  }
  addSpring(batch, 0.5, 0.6, 0.86, 0.8, 0.09);
  addSpring(batch, -0.5, 0.6, 0.86, 0.8, 0.09);
  batch.cylinder('iron', IRON, 0.028, 0.028, 1.5, 0.75, 0.58, 0.86, 10, 0, 0, HALF_PI);
  const perch = [
    [0, 0.56, 0.86],
    [0, 0.44, 0],
    [0, 0.52, -0.95],
  ];
  batch.tube('iron', IRON, perch, 0.035, 8);
}
