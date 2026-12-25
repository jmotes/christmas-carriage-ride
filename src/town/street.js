import { color, lerp } from '../core/math.js';
import { random } from '../core/random.js';
import { CURB_X, SHOPFRONT_X } from './layout.js';

const CURB_STONE_SPACING = 1.55;

const POLE_X = -5.3;
const POLES_Z = [27, 0, -27];
const CROSSARMS_Y = [8.4, 8.95];
const INSULATORS_X = [-0.75, -0.4, 0.4, 0.75];
const WIRES_Y = [8.55, 9.1];

// [from z, to z] of each length of wire. The first and last run out of sight.
const WIRE_SPANS = [
  [40, 27],
  [27, 0],
  [0, -27],
  [-27, -52],
];

// The wires cross the whole street, so they go in a stretch that is never left out of the picture.
const ALWAYS_VISIBLE_Z = -90;

/**
 * The curb stones along both pavements, slightly uneven.
 */
export function addCurbs({ placeAt }) {
  for (const side of [-1, 1]) {
    for (let z = 34; z > -43; z -= CURB_STONE_SPACING) {
      placeAt(side * (CURB_X + 0.07), z - 0.77, 0, (batch) => {
        const tint = color('#8b8880').multiplyScalar(random(0.75, 1.05));
        batch.box('stone', tint, 0.17, 0.26, 1.52, 0, -0.11, 0, random(-0.006, 0.006));
      });
    }
  }
}

/**
 * Telegraph poles along the left curb, and the wires between them.
 */
export function addTelegraph({ placeAt, batchNear }) {
  for (const z of POLES_Z) {
    placeAt(POLE_X, z, 0, drawTelegraphPole, 0.15);
  }
  for (const y of WIRES_Y) {
    for (const x of INSULATORS_X) {
      for (const [fromZ, toZ] of WIRE_SPANS) {
        const wire = saggingWire(POLE_X + x, y + 0.15, fromZ, toZ);
        batchNear(ALWAYS_VISIBLE_Z).tube('iron', '#20242a', wire, 0.009, 4);
      }
    }
  }
}

function drawTelegraphPole(batch) {
  batch.cylinder('bark', '#a99888', 0.11, 0.15, 9.4, 0, 0, 0, 12);
  for (const y of CROSSARMS_Y) {
    batch.box('plank', '#8c7f72', 1.7, 0.1, 0.1, 0, y, 0.1);
    batch.snowDrift(1.68, 0.1, 0.05, 0, y + 0.095, 0.1);
    for (const x of INSULATORS_X) {
      batch.cylinder('ice', '#7fb0a0', 0.025, 0.035, 0.09, x, y + 0.1, 0.1, 8);
    }
  }
}

/**
 * Points along a wire that hangs 0.42 m in the middle of a 27 m span, less on shorter ones.
 */
function saggingWire(x, y, fromZ, toZ) {
  const points = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const sag = (4 * 0.42 * t * (1 - t) * Math.abs(fromZ - toZ)) / 27;
    points.push([x, y - sag, lerp(fromZ, toZ, t) + 0.1]);
  }
  return points;
}

/**
 * Lit garlands hung across the road between the shops, each with a wreath in the middle.
 */
export function addRoadGarlands({ placeAt, litGarland, wreath }) {
  const endX = SHOPFRONT_X - 0.1;
  const endY = 6.6;
  const garland = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    return [lerp(-endX, endX, t), endY - 1.35 * 4 * t * (1 - t) * 0.8, 0];
  });
  for (const z of [12, -9, -31]) {
    placeAt(0, z, 0, (batch) => {
      litGarland(batch, garland, 0.19, 0.3);
      wreath(batch, 0, endY - 1.75, 0.02, 0.46);
    });
  }
}
