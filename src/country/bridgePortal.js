import { transform } from '../core/math.js';
import { random } from '../core/random.js';
import {
  EAVE_HEIGHT,
  HALF_ROOF_WIDTH,
  RIDGE_RISE,
  ROOF_PITCH,
  ROOF_SLOPE,
  barnRed,
} from './bridgeShape.js';
import { DRESSED_STONE } from './colors.js';

const TRIM = '#e6e0d2';
const SIGN_ROW = 22; // "Walk your horses" in the town's sheet of signs

// the arched opening
const OPENING_HALF_WIDTH = 2.08;
const SPRING_LINE = 2.75; // where the straight sides end
const ARCH_RISE = 0.95;

// [x, y, z]
const SIGN_GARLAND = [
  [-2.0, 3.5 - 0.12, 0.2],
  [-1.2, 3.82 - 0.12, 0.22],
  [0, 3.95 - 0.12, 0.22],
  [1.2, 3.82 - 0.12, 0.22],
  [2.0, 3.5 - 0.12, 0.2],
];

/**
 * Height of the opening's edge at x, or below the deck beside the opening.
 */
const openingTop = (x) =>
  Math.abs(x) < OPENING_HALF_WIDTH
    ? SPRING_LINE + ARCH_RISE * Math.sqrt(1 - (x / OPENING_HALF_WIDTH) ** 2)
    : -0.5;

/**
 * Upright red boards that fill the gable around the opening.
 */
function addBoards(portal) {
  for (let x = -2.72; x <= 2.73; x += 0.2473) {
    const bottom = openingTop(x);
    const top = EAVE_HEIGHT + RIDGE_RISE * (1 - Math.abs(x) / HALF_ROOF_WIDTH) - 0.08;
    const height = Math.max(0.1, top - bottom);
    portal.box('plank', barnRed(random(0.82, 1.15)), 0.242, height, 0.045, x, bottom, 0.06);
  }
}

function openingOutline() {
  const outline = [
    [-OPENING_HALF_WIDTH, -0.1],
    [-OPENING_HALF_WIDTH, 1.4],
    [-OPENING_HALF_WIDTH, SPRING_LINE - 0.1],
  ];
  for (let i = 1; i < 14; i++) {
    const angle = Math.PI - (i * Math.PI) / 14;
    outline.push([Math.cos(angle) * OPENING_HALF_WIDTH, SPRING_LINE + Math.sin(angle) * ARCH_RISE]);
  }
  outline.push(
    [OPENING_HALF_WIDTH, SPRING_LINE - 0.1],
    [OPENING_HALF_WIDTH, 1.4],
    [OPENING_HALF_WIDTH, -0.1],
  );
  return outline;
}

function addTrim(portal) {
  portal.loft(
    'paint',
    TRIM,
    openingOutline().map(([x, y]) => [[x, y, 0.1], 0.1]),
    8,
  );
  for (const side of [-1, 1]) {
    portal.box('paint', TRIM, 0.2, 4.5, 0.09, side * 2.74, -0.45, 0.08);
    portal.within(
      transform(0, EAVE_HEIGHT + RIDGE_RISE + 0.02, 0.95, 0, 0, side * -ROOF_PITCH),
      (gableEdge) =>
        gableEdge.box('paint', TRIM, ROOF_SLOPE, 0.22, 0.06, (side * ROOF_SLOPE) / 2, -0.2, 0),
    );
  }
}

function addSignAndGreenery(kit, portal) {
  const { litGarland, signRow, wreath } = kit;
  portal.box('paint', '#1d3329', 2.9, 0.5, 0.06, 0, 3.98, 0.1);
  portal.panel('sign', '#fff', 2.8, 0.42, 0, 4.02, 0.135, signRow(SIGN_ROW, 0.42));
  litGarland(portal, SIGN_GARLAND, 0.15, 0.24);
  wreath(portal, 0, 4.9, 0.12, 0.3);
  for (const side of [-1, 1]) {
    const sideGarland = [
      [side * OPENING_HALF_WIDTH, 3.35, 0.22],
      [side * (OPENING_HALF_WIDTH + 0.03), 2.2, 0.24],
      [side * OPENING_HALF_WIDTH, 0.9, 0.22],
    ];
    litGarland(portal, sideGarland, 0.12, 0.3);
  }
}

/**
 * The stone footing the bridge rests on, with a wing wall splayed out on each side.
 */
function addAbutment(portal) {
  portal.box('rubble', '#fff', 6, 2.7, 1.8, 0, -2.75, -1.1);
  for (const side of [-1, 1]) {
    portal.within(transform(side * 2.95, -2.75, -0.6, side * -0.7), (wingWall) => {
      wingWall.box('rubble', '#fff', 0.6, 2.95, 3.4, 0, 0, 1.4);
      wingWall.box('stone', DRESSED_STONE, 0.74, 0.1, 3.5, 0, 2.95, 1.4);
      wingWall.snowDrift(0.72, 3.45, 0.2, 0, 3.04, 1.4);
    });
  }
}

/**
 * Adds one end of the covered bridge, facing +z with the deck at y = 0.
 */
export function addBridgePortal(kit, portal) {
  addBoards(portal);
  addTrim(portal);
  addSignAndGreenery(kit, portal);
  portal.snowDrift(4.6, 1.5, 0.1, 0, -0.04, 0.3);
  addAbutment(portal);
}
