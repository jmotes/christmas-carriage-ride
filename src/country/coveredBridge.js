import * as THREE from 'three';
import { color, transform } from '../core/math.js';
import { random } from '../core/random.js';
import { addBridgePortal } from './bridgePortal.js';
import {
  EAVE_HEIGHT,
  HALF_WIDTH,
  RIDGE_RISE,
  ROOF_PITCH,
  ROOF_SLOPE,
  barnRed,
} from './bridgeShape.js';
import { IRON } from './colors.js';
import { addLantern } from './lantern.js';
import { BRIDGE } from './places.js';

const LENGTH = BRIDGE.half * 2;
const DECK_Y = BRIDGE.deck;
const EAVE_Y = DECK_Y + EAVE_HEIGHT;
const TIMBER = new THREE.Color(1.25, 1.02, 0.8);

function addDeck(bridge) {
  for (let i = 0; i < 65; i++) {
    const tint = color('#8f8272').multiplyScalar(random(0.75, 1.1));
    const y = DECK_Y - 0.09 - random(0.006);
    const z = -BRIDGE.half + 0.14 + i * 0.2775;
    bridge.box('plank', tint, 5, 0.09, 0.265, 0, y, z, 0, 0, random(-0.002, 0.002));
  }
  // boards laid lengthwise for the wheels
  for (const x of [-0.82, 0.82]) {
    bridge.box('plank', '#a39584', 0.62, 0.035, LENGTH, x, DECK_Y - 0.006, 0);
  }
}

/**
 * The crossed planks that carry the bridge, seen from inside.
 */
function addLattice(bridge, side) {
  const length = 5.1;
  for (let i = 0; i < 17; i++) {
    for (const slant of [-1, 1]) {
      const x = side * (HALF_WIDTH + (slant > 0 ? 0.03 : -0.05));
      const z = -BRIDGE.half + 1.05 + (i * (LENGTH - 2.1)) / 16;
      bridge.within(transform(x, DECK_Y - 0.2 + 2.05, z, Math.PI / 2, 0, slant * 0.72), (plank) => {
        const tint = TIMBER.clone().multiplyScalar(random(0.8, 1.05));
        plank.box('plank', tint, 0.2, length, 0.07, 0, -length / 2, 0);
      });
    }
  }
}

function addSide(bridge, side) {
  bridge.box('plank', TIMBER, 0.36, 0.42, LENGTH, side * HALF_WIDTH, DECK_Y - 0.52, 0);
  bridge.box('plank', TIMBER, 0.3, 0.3, LENGTH + 0.4, side * HALF_WIDTH, EAVE_Y - 0.3, 0);
  // red boards, open above for light
  for (let i = 0; i < 72; i++) {
    const tint = barnRed(random(0.8, 1.15));
    const height = 2.95 + random(0.02);
    const z = -BRIDGE.half + 0.13 + i * 0.2505;
    bridge.box('plank', tint, 0.035, height, 0.243, side * (HALF_WIDTH + 0.19), DECK_Y - 0.55, z);
  }
  bridge.box('plank', TIMBER, 0.12, 0.12, LENGTH, side * (HALF_WIDTH + 0.1), DECK_Y + 2.25, 0);
  const capX = side * (HALF_WIDTH + 0.22);
  bridge.box('plank', barnRed(1.1), 0.12, 0.1, LENGTH, capX, DECK_Y + 2.38, 0);
  bridge.snowDrift(0.16, LENGTH, 0.06, side * (HALF_WIDTH + 0.23), DECK_Y + 2.47, 0);
  addLattice(bridge, side);
}

/**
 * The frames overhead: a beam across, a brace in each corner and a pair of rafters.
 */
function addRoofFrames(bridge) {
  for (let i = 0; i <= 8; i++) {
    const z = -BRIDGE.half + 0.15 + (i * (LENGTH - 0.3)) / 8;
    bridge.box('plank', TIMBER, HALF_WIDTH * 2 + 0.1, 0.24, 0.2, 0, EAVE_Y - 0.3, z);
    for (const side of [-1, 1]) {
      bridge.within(
        transform(side * (HALF_WIDTH - 0.55), EAVE_Y - 0.86, z, 0, 0, side * -0.785),
        (brace) => brace.box('plank', TIMBER, 0.14, 1.35, 0.14, 0, -0.2, 0),
      );
      bridge.within(
        transform(0, EAVE_Y + RIDGE_RISE, z, 0, 0, side * (Math.PI / 2 + ROOF_PITCH)),
        (rafter) => rafter.box('plank', TIMBER, 0.13, 3.5, 0.1, 0, 0, 0),
      );
    }
  }
}

function addRoof(kit, bridge) {
  const ridgeY = EAVE_Y + RIDGE_RISE + 0.06;
  for (const side of [-1, 1]) {
    bridge.within(transform(0, ridgeY, 0, side * (Math.PI / 2)), (ridge) =>
      ridge.within(transform(0, 0, 0, 0, ROOF_PITCH), (slope) => {
        slope.box('plank', '#b9a896', LENGTH + 1.9, 0.06, ROOF_SLOPE, 0, 0, ROOF_SLOPE / 2);
        slope.box('slate', '#fff', LENGTH + 2, 0.05, ROOF_SLOPE + 0.06, 0, 0.06, ROOF_SLOPE / 2);
        const snowDepth = ROOF_SLOPE + 0.16;
        slope.snowDrift(LENGTH + 2.04, snowDepth, 0.34, 0, 0.1, ROOF_SLOPE / 2 + 0.02);
        const eaveZ = ROOF_SLOPE + 0.06;
        kit.icicles(slope, -BRIDGE.half - 0.8, BRIDGE.half + 0.8, 0.02, eaveZ, 0.45);
      }),
    );
  }
}

function addLanterns(kit, bridge) {
  for (const z of [-4.8, 4.8]) {
    const rod = [
      [0, EAVE_Y - 0.28, z],
      [0, DECK_Y + 3.42, z],
    ];
    bridge.tube('iron', IRON, rod, 0.008);
    addLantern(kit, bridge, 0, DECK_Y + 3.0, z, 1.25, 0.36, 0.3);
  }
  // either side of the way in from town
  for (const side of [-1, 1]) {
    addLantern(kit, bridge, side * 2.62, DECK_Y + 2.95, BRIDGE.half + 0.55, 1.3, 0.26, 0.25);
  }
}

/**
 * Builds the red covered bridge over the creek. It runs along z, centered on BRIDGE.
 */
export function buildCoveredBridge(kit) {
  kit.placeAt(
    BRIDGE.x,
    BRIDGE.z,
    0,
    (bridge) => {
      addDeck(bridge);
      for (const side of [-1, 1]) {
        addSide(bridge, side);
      }
      addRoofFrames(bridge);
      addRoof(kit, bridge);
      for (const end of [-1, 1]) {
        bridge.within(
          transform(0, DECK_Y, end * (BRIDGE.half + 0.1), end > 0 ? 0 : Math.PI),
          (portal) => addBridgePortal(kit, portal),
        );
      }
      addLanterns(kit, bridge);
    },
    0,
  );
}
