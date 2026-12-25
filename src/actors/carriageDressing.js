/**
 * What the carriage carries: lamps, a wreath, parcels, and the rug over the driver's knees.
 */

import * as THREE from 'three';
import { lerp, transform } from '../core/math.js';
import { pick } from '../core/random.js';
import { geometryFrom } from '../geometry/shapes.js';
import { BRASS, IRON } from './carriageParts.js';

const LAMP = { x: 0.6, y: 1.16, z: -0.86 };
const FLAME_HEIGHT = 1.28;
const FLAME_GLOW = new THREE.Color(22, 12, 5); // far above 1, so that it blooms
const FLAME_HALO = '#ff9440';

// Turned profiles: [height, radius]
// prettier-ignore
const LAMP_CHIMNEY = [[0.26, 0.08], [0.31, 0.05], [0.33, 0.055], [0.37, 0.03], [0.4, 0.006]];
// prettier-ignore
const LAMP_SOCKET = [[-0.13, 0.012], [-0.05, 0.03], [0, 0.03]];

/**
 * The lamps on both sides of the driver. Returns the positions of their flames.
 */
export function addLamps(batch, bulbs) {
  return [-1, 1].map((side) => {
    batch.within(transform(side * LAMP.x, LAMP.y, LAMP.z), (lamp) => {
      lamp.box('brass', BRASS, 0.15, 0.02, 0.15, 0, 0, 0);
      lamp.box('brass', BRASS, 0.15, 0.02, 0.15, 0, 0.24, 0);
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) {
          lamp.box('brass', BRASS, 0.014, 0.24, 0.014, x * 0.068, 0.01, z * 0.068);
        }
      }
      lamp.lathe('brass', BRASS, LAMP_CHIMNEY, 12);
      lamp.lathe('brass', BRASS, LAMP_SOCKET, 10);
      const bracket = [
        [0, 0.1, 0],
        [-side * 0.12, 0.06, 0],
      ];
      lamp.tube('iron', IRON, bracket, 0.012);
      lamp.sphere('glow', FLAME_GLOW, 0.021, 0, 0.12, 0, 1.7);
    });
    bulbs.add(side * LAMP.x, FLAME_HEIGHT, LAMP.z, FLAME_HALO, 0.15, 0.15);
    return [side * LAMP.x, FLAME_HEIGHT, LAMP.z];
  });
}

const FIR_GREENS = ['#1c3320', '#26402a', '#16291b'];
const FIR_SPRIGS = 90;
const BOW_RED = '#9a1a22';
const BERRY_RED = '#a01820';

/**
 * Sprig number `i` of the wreath, with its angle, length and lean scattered by its number.
 */
function addSprig(batch, i) {
  const angle = i * 0.41;
  const radius = 0.185 + 0.045 * Math.sin(i * 7.3);
  const lean = angle + 1.4 + Math.sin(i * 3.1) * 0.8;
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius;
  batch.loft(
    'cloth',
    pick(FIR_GREENS),
    [
      [[x, y, 0.02 + 0.02 * Math.sin(i)], 0.012],
      [
        [x + Math.cos(lean) * 0.09, y + Math.sin(lean) * 0.09, 0.05 + 0.03 * Math.sin(i * 2.7)],
        0.003,
      ],
    ],
    5,
  );
}

/**
 * A fir wreath with a red bow and berries, hung on the back of the hull.
 */
export function addWreath(batch) {
  batch.within(transform(0, 1.27, 1.075), (wreath) => {
    for (let i = 0; i < FIR_SPRIGS; i++) {
      addSprig(wreath, i);
    }
    for (const side of [-1, 1]) {
      const loop = [
        [[0, -0.19, 0.06], 0.015, 0.03],
        [[side * 0.08, -0.14, 0.07], 0.028, 0.05],
        [[side * 0.15, -0.17, 0.06], 0.02, 0.045],
        [[side * 0.07, -0.21, 0.06], 0.01, 0.03],
        [[0, -0.19, 0.065], 0.015, 0.03],
      ];
      const tail = [
        [[0, -0.2, 0.06], 0.008, 0.025],
        [[side * 0.06, -0.34, 0.05], 0.006, 0.035],
      ];
      wreath.loft('cloth', BOW_RED, loop, 8);
      wreath.loft('cloth', BOW_RED, tail, 6);
    }
    for (let i = 0; i < 8; i++) {
      const angle = i * 0.8;
      wreath.sphere(
        'paint',
        BERRY_RED,
        0.016,
        Math.cos(angle) * 0.19,
        Math.sin(angle) * 0.19,
        0.07,
      );
    }
  });
}

// Parcels on the passenger seat: [position], [width, height, depth], paper, ribbon, turn
const PARCELS = [
  [[-0.27, 1.06, 0.52], [0.34, 0.2, 0.26], '#7a6a4a', '#8c1620', 0.2],
  [[-0.24, 1.265, 0.52], [0.22, 0.14, 0.18], '#22403a', '#c79a48', -0.3],
  [[0.12, 1.06, 0.56], [0.26, 0.28, 0.24], '#7d1a1f', '#d8cdb2', 0.35],
  [[0.36, 1.06, 0.46], [0.18, 0.13, 0.2], '#5b6b7a', '#d8cdb2', -0.15],
];

export function addParcels(batch) {
  for (const [position, [width, height, depth], paper, ribbon, turn] of PARCELS) {
    batch.within(transform(...position, turn), (parcel) => {
      parcel.box('cloth', paper, width, height, depth);
      parcel.box('cloth', ribbon, 0.03, height + 0.004, depth + 0.006);
      parcel.box('cloth', ribbon, width + 0.006, height + 0.004, 0.03);
      for (const side of [-1, 1]) {
        const bowLoop = [
          [[0, height, 0], 0.01, 0.015],
          [[side * 0.05, height + 0.045, 0], 0.012, 0.022],
          [[side * 0.08, height + 0.01, 0], 0.008, 0.015],
          [[0, height, 0], 0.01, 0.015],
        ];
        parcel.loft('cloth', ribbon, bowLoop, 6);
      }
    });
  }
}

const RUG_COLUMNS = 22; // across the knees
const RUG_ROWS = 16; // from the lap to the hem
const SQUARE_UVS = [0, 0, 1, 0, 1, 1, 0, 1];
const SQUARE_TRIANGLES = [0, 1, 2, 0, 2, 3];

function plaidColor(column, row) {
  if (column % 3 === 0) {
    return '#c0a468';
  }
  return row % 3 === 0 ? '#1c2a22' : '#6a1a1e';
}

/**
 * A point on the lap rug as `[x, y, z]`. `u` runs across from 0 to 1, and `v` from the lap (0) over
 * the knees (0.55) down to the hem (1).
 */
function lapRugPoint(u, v) {
  const x = (u - 0.5) * 0.92;
  const overTheSide = Math.max(0, Math.abs(u - 0.5) * 2 - 0.52) / 0.48;
  const pastTheKnee = Math.max(0, v - 0.55) / 0.45;
  const lapHeight = 1.6;
  const kneeBumps = 0.035 * Math.cos(u * 4 * Math.PI);
  const wrinkles = 0.01 * Math.sin(u * 31);
  return [
    0.06 + Math.sign(x) * Math.min(Math.abs(x), 0.27 + overTheSide * 0.05),
    lapHeight + 0.06 + kneeBumps - overTheSide * 0.3 - pastTheKnee * 0.56 - wrinkles,
    lerp(-0.98, -1.52, Math.min(1, v / 0.55)) -
      Math.sin(pastTheKnee * 2) * 0.02 -
      (pastTheKnee > 0 ? 0.035 : 0),
  ];
}

/**
 * The plaid rug over the driver's knees, one flat square for each square of the plaid.
 */
export function addLapRug(batch) {
  for (let column = 0; column < RUG_COLUMNS; column++) {
    for (let row = 0; row < RUG_ROWS; row++) {
      const left = column / RUG_COLUMNS;
      const right = (column + 1) / RUG_COLUMNS;
      const top = row / RUG_ROWS;
      const bottom = (row + 1) / RUG_ROWS;
      const corners = [
        ...lapRugPoint(left, top),
        ...lapRugPoint(right, top),
        ...lapRugPoint(right, bottom),
        ...lapRugPoint(left, bottom),
      ];
      batch.add(
        'cloth',
        geometryFrom(corners, null, SQUARE_UVS, SQUARE_TRIANGLES),
        plaidColor(column, row),
      );
    }
  }
}
