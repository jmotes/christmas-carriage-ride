import * as THREE from 'three';
import { transform } from '../core/math.js';
import { random } from '../core/random.js';
import { roadHeight } from '../core/road.js';
import { gableGeometry } from '../geometry/shapes.js';
import {
  CABIN_DEPTH,
  CABIN_WIDTH,
  FLOOR_Y,
  LOG_COURSES,
  LOG_RADIUS,
  LOG_SPACING,
  WALL_TOP,
  addLog,
} from './cabinLogs.js';
import { addCabinPorch } from './cabinPorch.js';
import { addPorchThings } from './cabinPorchThings.js';
import { DARK_RED, DRESSED_STONE, IRON, OAK_TRIM } from './colors.js';
import { CABIN } from './places.js';

const HALF_WIDTH = CABIN_WIDTH / 2;
const HALF_DEPTH = CABIN_DEPTH / 2;
const LOG_OVERHANG = 0.34; // logs run past the corners by this much
const CHINKING = '#a99f8c';
const WINDOW_TRIM = '#cdbb98';

const RIDGE_RISE = 2.35;
const ROOF_PITCH = Math.atan2(RIDGE_RISE, HALF_DEPTH);
const ROOF_SLOPE = Math.hypot(RIDGE_RISE, HALF_DEPTH) + 0.62; // ridge to eave

// Gaps in the front wall, left to right, and the courses of logs they interrupt.
const LEFT_WINDOW = { left: -3.05, right: -1.45, firstLog: 3, lastLog: 7 };
const DOORWAY = { left: -0.55, right: 0.55, firstLog: 0, lastLog: 7 };
const RIGHT_WINDOW = { left: 1.45, right: 3.05, firstLog: 3, lastLog: 7 };
const FRONT_OPENINGS = [LEFT_WINDOW, DOORWAY, RIGHT_WINDOW];

// Trim around the small window in each gable: [x, y, width, height]
const GABLE_WINDOW_TRIM = [
  [0, 0.48, 0.9, 0.08],
  [0, 1.35, 0.9, 0.08],
  [-0.4, 0.5, 0.08, 0.9],
  [0.4, 0.5, 0.08, 0.9],
  [0, 0.5, 0.04, 0.9],
];

// The chimney from the ground up: how far each step stands out from the wall and how wide it is
const CHIMNEY_STEPS = [
  { fromY: -0.3, toY: 2.95, out: 1.2, wide: 2 },
  { fromY: 2.95, toY: 3.3, out: 1.1, wide: 1.55 },
  { fromY: 3.3, toY: 7.2, out: 0.95, wide: 1.1 },
];
const CHIMNEY_INSET = 0.05; // how far it reaches into the wall

// --- Walls ---

/**
 * One course of the front wall, broken where there are openings.
 */
function addFrontLogs(cabin, course, y) {
  let fromX = -HALF_WIDTH - LOG_OVERHANG;
  for (const { left, right, firstLog, lastLog } of FRONT_OPENINGS) {
    if (course >= firstLog && course <= lastLog) {
      addLog(cabin, fromX, left, y, -LOG_RADIUS);
      fromX = right;
    }
  }
  addLog(cabin, fromX, HALF_WIDTH + LOG_OVERHANG, y, -LOG_RADIUS);
}

/**
 * One course of a side wall, which has a window in the middle.
 */
function addSideLogs(wallFrame, course, y) {
  const end = HALF_DEPTH + LOG_OVERHANG;
  const besideWindow = course >= 3 && course <= 6;
  if (besideWindow) {
    addLog(wallFrame, -end, -0.6, y, 0);
    addLog(wallFrame, 0.6, end, y, 0);
  } else {
    addLog(wallFrame, -end, end, y, 0);
  }
}

function addLogWalls(cabin) {
  for (let course = 0; course < LOG_COURSES; course++) {
    const y = FLOOR_Y + LOG_SPACING * (course + 0.5);
    addFrontLogs(cabin, course, y);
    const end = HALF_WIDTH + LOG_OVERHANG;
    addLog(cabin, -end, end, y, -CABIN_DEPTH + LOG_RADIUS);
    for (const side of [-1, 1]) {
      cabin.within(
        transform(side * (HALF_WIDTH - LOG_RADIUS), 0, -HALF_DEPTH, Math.PI / 2),
        // side logs sit half a course higher, so the corners interlock
        (wallFrame) => addSideLogs(wallFrame, course, y + LOG_SPACING / 2),
      );
    }
  }
}

function addSideWindows(kit, cabin) {
  const wallHeight = WALL_TOP - FLOOR_Y;
  for (const side of [-1, 1]) {
    const chinkingX = side * (HALF_WIDTH - LOG_RADIUS);
    const chinkingLength = CABIN_DEPTH - 0.2;
    cabin.box('stone', CHINKING, 0.16, wallHeight, chinkingLength, chinkingX, FLOOR_Y, -HALF_DEPTH);
    cabin.within(
      transform(side * (HALF_WIDTH - 0.12), 0, -HALF_DEPTH, side * (Math.PI / 2)),
      (wallFrame) => {
        const sillY = FLOOR_Y + LOG_SPACING * 3.1;
        kit.sashWindow(wallFrame, 0, sillY, 1.16, LOG_SPACING * 4 - 0.02, {
          trim: WINDOW_TRIM,
          cap: 3,
          on: 1.5,
          kind: 0,
          z: 0.26,
        });
      },
    );
  }
}

function addFrontWindows(kit, cabin) {
  for (const opening of [LEFT_WINDOW, RIGHT_WINDOW]) {
    const x = (opening.left + opening.right) / 2;
    kit.sashWindow(cabin, x, FLOOR_Y + LOG_SPACING * 2.55, 1.56, LOG_SPACING * 5 - 0.1, {
      trim: WINDOW_TRIM,
      cap: 3,
      on: 1.6,
      kind: opening === RIGHT_WINDOW ? 0.5 : 0, // a parlor with a tree on the right
      dress: 2,
      shut: DARK_RED,
      z: 0.16,
    });
    kit.wreath(cabin, x, FLOOR_Y + LOG_SPACING * 5.2, 0.16, 0.2);
  }
}

function addDoor(kit, cabin) {
  cabin.within(transform(0, FLOOR_Y, 0), (door) => {
    for (let i = 0; i < 5; i++) {
      const tint = new THREE.Color(1.25, 0.3, 0.24).multiplyScalar(random(0.85, 1.1));
      door.box('plank', tint, 0.2, 2.02, 0.06, -0.42 + i * 0.21, 0.02, -0.1);
    }
    for (const strapY of [0.3, 1.55]) {
      door.box('iron', IRON, 0.85, 0.06, 0.02, -0.05, strapY, -0.03);
    }
    door.box('iron', IRON, 0.04, 0.2, 0.05, 0.4, 0.95, -0.03);
    for (const side of [-1, 1]) {
      door.box('oak', OAK_TRIM, 0.13, 2.14, 0.34, side * 0.6, 0, -0.04);
    }
    door.box('oak', OAK_TRIM, 1.36, 0.15, 0.36, 0, 2.06, -0.03);
    kit.wreath(door, 0, 1.45, 0, 0.24);
  });
}

// --- Roof and chimney ---

function addGables(cabin) {
  cabin.add(
    'plank',
    gableGeometry(CABIN_WIDTH - 0.1, RIDGE_RISE, CABIN_DEPTH - 0.2),
    new THREE.Color(1.1, 0.8, 0.58),
    transform(0, WALL_TOP, -HALF_DEPTH),
  );
  for (const side of [-1, 1]) {
    cabin.within(
      transform(side * (HALF_WIDTH - 0.02), WALL_TOP, -HALF_DEPTH, side * (Math.PI / 2)),
      (gable) => {
        const litRoom = new THREE.Color(1.3, 0.6, 0);
        gable.panel('room', litRoom, 0.7, 0.8, 0, 0.55, 0.03, [-0.35, 0, 0.7, 0.8]);
        for (const [x, y, width, height] of GABLE_WINDOW_TRIM) {
          gable.box('paint', WINDOW_TRIM, width, height, 0.06, x, y, 0.05);
        }
      },
    );
  }
}

function addMainRoof(kit, cabin) {
  for (const turn of [0, Math.PI]) {
    cabin.within(transform(0, WALL_TOP + RIDGE_RISE + 0.04, -HALF_DEPTH, turn), (ridge) =>
      ridge.within(transform(0, 0, 0, 0, ROOF_PITCH), (slope) => {
        const middle = ROOF_SLOPE / 2;
        slope.box('plank', '#a89a88', CABIN_WIDTH + 1.4, 0.09, ROOF_SLOPE, 0, 0, middle);
        slope.snowDrift(CABIN_WIDTH + 1.5, ROOF_SLOPE + 0.16, 0.42, 0, 0.07, middle + 0.02);
        for (const side of [-1, 1]) {
          const edgeX = side * (HALF_WIDTH + 0.7);
          slope.box('oak', OAK_TRIM, 0.1, 0.22, ROOF_SLOPE, edgeX, -0.1, middle);
        }
      }),
    );
  }
  kit.icicles(cabin, -HALF_WIDTH - 0.6, HALF_WIDTH + 0.6, WALL_TOP - 0.45, 0.52, 0.4);
}

/**
 * The fieldstone chimney, flat against the middle of the left end, with smoke from the fire below.
 * It steps in twice on its way up and passes through the edge of the roof.
 */
function addStoneChimney(kit, cabin) {
  cabin.within(transform(-HALF_WIDTH, 0, -HALF_DEPTH), (chimney) => {
    for (const { fromY, toY, out, wide } of CHIMNEY_STEPS) {
      const depth = out + CHIMNEY_INSET;
      const x = CHIMNEY_INSET - depth / 2;
      chimney.box('rubble', '#fff', depth, toY - fromY, wide, x, fromY, 0);
    }
    CHIMNEY_STEPS.slice(0, -1).forEach((step, i) => {
      const ledge = (step.wide - CHIMNEY_STEPS[i + 1].wide) / 2;
      for (const side of [-1, 1]) {
        const z = side * (step.wide / 2 - ledge / 2);
        chimney.snowDrift(step.out, ledge + 0.06, 0.12, -step.out / 2, step.toY - 0.01, z);
      }
    });
    const { toY: top, out, wide } = CHIMNEY_STEPS.at(-1);
    const middleX = -out / 2;
    chimney.box('stone', DRESSED_STONE, out + 0.3, 0.14, wide + 0.26, middleX, top - 0.02, 0);
    chimney.snowDrift(out + 0.24, wide + 0.2, 0.2, middleX, top + 0.11, 0);
    const { x, y, z } = chimney.toWorld(middleX, top + 0.4, 0);
    kit.smokeSources.push({ x, y, z, k: 1.25 });
  });
}

/**
 * Builds the log cabin where the ride ends, with its porch and what stands on it.
 */
export function buildCabin(kit) {
  kit.placeAt(
    CABIN.x,
    CABIN.z,
    CABIN.ry,
    (cabin) => {
      cabin.box(
        'rubble',
        '#fff',
        CABIN_WIDTH + 0.3,
        0.85,
        CABIN_DEPTH + 0.3,
        0,
        -0.25,
        -HALF_DEPTH,
      );
      const wallHeight = WALL_TOP - FLOOR_Y;
      cabin.box('stone', CHINKING, CABIN_WIDTH - 0.12, wallHeight, 0.16, 0, FLOOR_Y, -LOG_RADIUS);
      addLogWalls(cabin);
      addSideWindows(kit, cabin);
      addFrontWindows(kit, cabin);
      addDoor(kit, cabin);
      addGables(cabin);
      addMainRoof(kit, cabin);
      addCabinPorch(kit, cabin);
      addStoneChimney(kit, cabin);
      addPorchThings(cabin);
    },
    roadHeight(CABIN.z),
  );
}
