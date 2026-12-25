import { color, transform } from '../core/math.js';
import { random } from '../core/random.js';
import { CABIN_WIDTH, FLOOR_Y, WALL_TOP, addLog, randomLogColor } from './cabinLogs.js';
import { addLantern } from './lantern.js';

export const PORCH_FLOOR_Y = FLOOR_Y - 0.1;

const PORCH_DEPTH = 2.35;
const POST_Z = PORCH_DEPTH - 0.12;
const ROOF_PITCH = 0.2;
const ROOF_LENGTH = PORCH_DEPTH + 0.55;

const POST_XS = [-4.1, -1.2, 1.2, 4.1];
// between the outer posts on each side, leaving the steps open: [from x, to x]
const RAILINGS = [
  [-4.1, -1.2],
  [1.2, 4.1],
];

function addFloor(cabin) {
  for (let i = 0; i < 36; i++) {
    const tint = color('#c4b6a4').multiplyScalar(random(0.8, 1.1));
    const x = -4.2 + i * 0.24;
    cabin.box('plank', tint, 0.235, 0.07, PORCH_DEPTH, x, PORCH_FLOOR_Y, PORCH_DEPTH / 2);
  }
  const edgeY = PORCH_FLOOR_Y - 0.18;
  cabin.box('oak', '#b08a62', CABIN_WIDTH + 0.6, 0.18, 0.14, 0, edgeY, PORCH_DEPTH - 0.05);
}

function addPosts(cabin) {
  for (const x of POST_XS) {
    const post = [
      [[x, -0.2, POST_Z], 0.1],
      [[x, WALL_TOP - 0.5, POST_Z], 0.085],
    ];
    cabin.loft('oak', randomLogColor(), post, 9);
    cabin.snowDrift(0.4, 0.4, 0.1, x, PORCH_FLOOR_Y + 0.06, PORCH_DEPTH - 0.1);
  }
  addLog(cabin, -4.5, 4.5, WALL_TOP - 0.42, POST_Z);
}

function addPorchRoof(kit, cabin) {
  cabin.within(transform(0, WALL_TOP + 0.03, -0.05, 0, ROOF_PITCH), (roof) => {
    const middle = ROOF_LENGTH / 2;
    roof.box('plank', '#a89a88', CABIN_WIDTH + 1.2, 0.07, ROOF_LENGTH, 0, 0, middle);
    roof.snowDrift(CABIN_WIDTH + 1.26, ROOF_LENGTH + 0.06, 0.36, 0, 0.06, middle + 0.02);
    kit.icicles(roof, -4.5, 4.5, 0.02, ROOF_LENGTH + 0.02, 0.5);
  });
}

function addRailing(cabin, fromX, toX) {
  addLog(cabin, fromX, toX, PORCH_FLOOR_Y + 0.95, POST_Z);
  addLog(cabin, fromX, toX, PORCH_FLOOR_Y + 0.3, POST_Z);
  for (let x = fromX + 0.3; x < toX - 0.1; x += 0.36) {
    cabin.cylinder('oak', '#b98d66', 0.025, 0.025, 0.62, x, PORCH_FLOOR_Y + 0.32, POST_Z, 6);
  }
  const middle = (fromX + toX) / 2;
  cabin.snowDrift(toX - fromX - 0.2, 0.2, 0.09, middle, PORCH_FLOOR_Y + 1.08, POST_Z);
}

function addSteps(cabin) {
  for (let i = 0; i < 3; i++) {
    const y = PORCH_FLOOR_Y - 0.16 - i * 0.16;
    const z = PORCH_DEPTH + 0.15 + i * 0.34;
    cabin.box('plank', '#b9a896', 1.9, 0.09, 0.36, 0, y, z);
  }
}

/**
 * Adds the porch across the front of the cabin: floor, posts, roof, railings, steps and lanterns.
 */
export function addCabinPorch(kit, cabin) {
  addFloor(cabin);
  addPosts(cabin);
  addPorchRoof(kit, cabin);
  for (const [fromX, toX] of RAILINGS) {
    addRailing(cabin, fromX, toX);
  }
  kit.festoon(cabin, -4.1, 4.1, WALL_TOP - 0.5, PORCH_DEPTH - 0.02, 3, 0.3, 0.15);
  addSteps(cabin);
  for (const side of [-1, 1]) {
    addLantern(kit, cabin, side * 0.98, FLOOR_Y + 1.75, 0.28, 1.2, 0.55, 0.25);
  }
}
