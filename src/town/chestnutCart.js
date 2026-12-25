import * as THREE from 'three';
import { transform } from '../core/math.js';
import { signPanel } from './buildingParts.js';
import { QUARTER_TURN } from './layout.js';
import { pileSpot } from './pile.js';
import { signIndex, signRow } from './signs.js';

const CART_RED = '#4c1817';
const DARK_OAK = '#7a4a30';
const BLACK_IRON = '#1a1a1a';
const EMBER_COLOR = new THREE.Color(3.2, 0.75, 0.12);

const ROOF_Y = 2.36;
const STRIPES = 14;
const STRIPE_WIDTH = 0.118;
const STRIPE_COLORS = ['#6d1c1c', '#b8ac90'];

// [height, radius]
const BRAZIER_PROFILE = [
  [1.14, 0.26],
  [1.18, 0.28],
  [1.36, 0.27],
  [1.4, 0.3],
  [1.42, 0.24],
];

/**
 * The hot chestnut cart near the square, with a glowing brazier under a striped roof.
 */
export function addChestnutCart(kit) {
  const drawCart = (batch) => {
    addBody(batch);
    addBrazier(batch);
    addStripedRoof(batch);
    const signUv = signRow(signIndex('Hot chestnuts'), 0.5);
    batch.panel('sign', '#fff', 1.3, 0.2, 0, 1.92, 0.37, signUv);
    addGlow(batch, kit);
  };
  kit.placeAt(6.7, -30.4, -QUARTER_TURN - 0.25, drawCart, 0.18);
}

function addBody(batch) {
  batch.box('paint', CART_RED, 1.5, 0.5, 0.75, 0, 0.6, 0);
  signPanel(batch, CART_RED, 1.3, 0.36, 0, 0.67, 0.37);
  batch.box('oak', '#a07850', 1.66, 0.05, 0.9, 0, 1.1, 0);
  for (const side of [-1, 1]) {
    batch.within(transform(side * 0.84, 0.42, 0, QUARTER_TURN), () => addWheel(batch));
    batch.cylinder('oak', DARK_OAK, 0.02, 0.022, 1.1, side * 0.5, 0.75, 0.4, 8, 0, 1.35); // handle
    for (const z of [-0.35, 0.35]) {
      batch.cylinder('oak', '#8d6a4a', 0.02, 0.02, 1.25, side * 0.74, 1.1, z, 8); // roof post
    }
  }
}

function addWheel(batch) {
  batch.torus('oak', DARK_OAK, 0.4, 0.026, 0, 0, 0, 0, 0, 32);
  batch.torus('iron', BLACK_IRON, 0.425, 0.01, 0, 0, 0, 0, 0, 32);
  for (let i = 0; i < 10; i++) {
    batch.cylinder('oak', DARK_OAK, 0.012, 0.014, 0.39, 0, 0, 0, 6, 0, 0, i * 0.628);
  }
  batch.cylinder('iron', BLACK_IRON, 0.05, 0.05, 0.1, 0, 0, -0.05, 12, 0, QUARTER_TURN);
}

function addBrazier(batch) {
  batch.lathe('iron', '#1a1817', BRAZIER_PROFILE, 24);
  batch.cylinder('glow', EMBER_COLOR, 0.23, 0.23, 0.01, 0, 1.4, 0, 20);
  for (let i = 0; i < 46; i++) {
    const [x, z] = pileSpot(i, 0.031);
    batch.sphere('goods', '#4a2412', 0.023, x, 1.42, z, 0.8, 1, 1, 8);
  }
}

function addStripedRoof(batch) {
  const stripeX = (i) => -0.77 + i * STRIPE_WIDTH;
  for (let i = 0; i < STRIPES; i++) {
    batch.box('cloth', STRIPE_COLORS[i % 2], STRIPE_WIDTH, 0.012, 1.0, stripeX(i), ROOF_Y, 0);
  }
  batch.snowDrift(1.66, 1.0, 0.12, 0, 2.37, 0);
  for (const z of [-0.5, 0.5]) {
    for (let i = 0; i < STRIPES; i++) {
      batch.box('cloth', STRIPE_COLORS[i % 2], STRIPE_WIDTH, 0.14, 0.01, stripeX(i), 2.23, z);
    }
  }
}

/**
 * Light and smoke from the brazier, and a lamp under the roof.
 */
function addGlow(batch, { bulbs, smokeSources, lamps }) {
  const fire = batch.toWorld(0, 1.5, 0);
  bulbs.add(fire.x, fire.y + 0.05, fire.z, '#ff5a20', 0.16, 0.8);
  smokeSources.push({ x: fire.x, y: fire.y + 0.1, z: fire.z, k: 0.26 });
  lamps.push([fire.x, fire.y + 0.35, fire.z, 0.16]);
  const lamp = batch.toWorld(-0.5, 2.1, 0.1);
  bulbs.add(lamp.x, lamp.y, lamp.z, '#ff9440', 0.1, 0.4);
}
