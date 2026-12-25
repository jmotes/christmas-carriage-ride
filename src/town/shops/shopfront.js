import * as THREE from 'three';
import { color, transform } from '../../core/math.js';
import { random } from '../../core/random.js';
import { corniceProfile, icicles, signPanel } from '../buildingParts.js';
import { DISPLAYS } from '../goods/goods.js';
import { QUARTER_TURN } from '../layout.js';
import { signIndex, signRow } from '../signs.js';

/**
 * Width of the painted posts at both ends of a shopfront.
 */
export const FRONT_POST_WIDTH = 0.42;

const DOORWAY_HALF_WIDTH = 0.82;
const DISPLAY_FLOOR_Y = 0.64;
const DISPLAY_WOOD = '#8a6a4c';
const DOOR_BRASS = '#d3a350';
const WINDOW_LAMP_COLOR = new THREE.Color(9, 5.2, 2.2);
const WHOLE_TEXTURE = [0, 0, 1, 1];

/**
 * The ground floor: two display windows either side of a recessed doorway, under a signboard.
 */
export function addShopfront(batch, shop, kit) {
  addEndPosts(batch, shop);
  const bayWidth = shop.halfWidth - FRONT_POST_WIDTH - DOORWAY_HALF_WIDTH;
  const bayX = (DOORWAY_HALF_WIDTH + (shop.halfWidth - FRONT_POST_WIDTH)) / 2;
  for (const side of [-1, 1]) {
    addDisplayBay(batch, shop, side * bayX, bayWidth, kit);
  }
  addDoorway(batch, shop);
  batch.within(transform(0, 0.1, -0.92), () => addDoor(batch, shop, kit));
  addSignboard(batch, shop);
}

function addEndPosts(batch, { halfWidth, paint, stone, trim }) {
  for (const side of [-1, 1]) {
    const x = side * (halfWidth - 0.22);
    batch.box('paint', paint, FRONT_POST_WIDTH, 3.15, 0.2, x, 0, 0.03);
    batch.box('stone', stone, 0.5, 0.28, 0.3, x, 0, 0.05);
    signPanel(batch, paint, 0.3, 2.3, x, 0.42, 0.135);
    batch.box('paint', trim, 0.48, 0.06, 0.3, x, 2.86, 0.05);
    batch.box('paint', trim, 0.52, 0.05, 0.34, x, 3.06, 0.06);
  }
}

/**
 * One display window with its goods, a row of small panes above and a garland across.
 */
function addDisplayBay(batch, shop, x, width, { bulbs, litGarland }) {
  addBayWoodwork(batch, shop, x, width);
  batch.panel('glass', '#ffffff', width - 0.1, 1.86, x, DISPLAY_FLOOR_Y, 0, WHOLE_TEXTURE);
  const roomAbove = new THREE.Color(0.85, random(), 1);
  const roomAboveUv = [-width / 2, 1.9, width, 0.5];
  batch.panel('room', roomAbove, width - 0.1, 0.5, x, 2.57, -0.045, roomAboveUv);
  batch.within(transform(x, DISPLAY_FLOOR_Y, 0), () => {
    addDisplayCase(batch, width);
    DISPLAYS[shop.goods](batch, width - 0.16);
    addWindowLamp(batch, bulbs);
  });
  const garland = [
    [x - width / 2, 2.46, 0.05],
    [x - width / 4, 2.36, 0.07],
    [x, 2.44, 0.06],
    [x + width / 4, 2.36, 0.07],
    [x + width / 2, 2.46, 0.05],
  ];
  litGarland(batch, garland, 0.085, 0.2);
}

function addBayWoodwork(batch, { paint, trim }, x, width) {
  batch.box('paint', paint, width, 0.58, 0.14, x, 0, -0.02);
  const panels = Math.max(1, Math.round(width / 0.9));
  for (let i = 0; i < panels; i++) {
    const panelX = x + ((i - (panels - 1) / 2) * width) / panels;
    signPanel(batch, paint, width / panels - 0.1, 0.4, panelX, 0.1, 0.055);
  }
  batch.box('paint', trim, width + 0.04, 0.06, 0.24, x, 0.58, 0);
  batch.snowDrift(width, 0.12, 0.045, x, 0.635, 0.06);
  batch.box('paint', trim, width, 0.08, 0.12, x, 2.5, -0.02);
  batch.box('paint', trim, width, 0.06, 0.12, x, 3.06, -0.02);
  for (const side of [-1, 1]) {
    batch.box('paint', trim, 0.06, 2.5, 0.1, x + side * (width / 2 - 0.03), 0.62, -0.02);
  }
  for (let i = 1; i < 6; i++) {
    batch.box('paint', trim, 0.022, 0.5, 0.04, x - width / 2 + (i * width) / 6, 2.58, -0.03);
  }
}

/**
 * The box behind the glass that the goods stand in, with the lit shop painted on its back.
 */
function addDisplayCase(batch, width) {
  batch.box('goodsOak', '#a58460', width, 0.02, 1.02, 0, -0.02, -0.53);
  const room = new THREE.Color(1.0, random(), 1);
  batch.panel('room', room, width, 1.9, 0, 0, -1.04, [-width / 2, 0.1, width, 1.9]);
  batch.box('goodsOak', DISPLAY_WOOD, width, 0.5, 0.03, 0, 0, -1.02);
  batch.box('goods', '#5a4a38', width, 0.03, 1.05, 0, 1.88, -0.53);
  for (const side of [-1, 1]) {
    batch.box('goodsOak', DISPLAY_WOOD, 0.03, 1.9, 1.02, (side * width) / 2, 0, -0.53);
  }
}

function addWindowLamp(batch, bulbs) {
  batch.cylinder('goods', '#1a1512', 0.004, 0.004, 0.26, 0, 1.62, -0.45, 5);
  batch.cylinder('goods', '#2f5a46', 0.03, 0.13, 0.08, 0, 1.55, -0.45, 18);
  batch.sphere('glow', WINDOW_LAMP_COLOR, 0.035, 0, 1.54, -0.45);
  const glow = batch.toWorld(0, 1.52, -0.42);
  bulbs.add(glow.x, glow.y, glow.z, '#ff9d45', 0.06, 0.1);
}

/**
 * The recess the door stands in: a step, two glazed sides and a ceiling.
 */
function addDoorway(batch, { paint }) {
  const width = DOORWAY_HALF_WIDTH * 2;
  batch.box('stone', '#8a867c', width, 0.1, 1.05, 0, 0, -0.42);
  batch.snowDrift(DOORWAY_HALF_WIDTH * 1.5, 0.22, 0.06, 0, 0.1, 0.02);
  for (const side of [-1, 1]) {
    batch.box('paint', paint, 0.06, 3.1, 0.95, side * DOORWAY_HALF_WIDTH, 0, -0.5);
    const sideX = side * (DOORWAY_HALF_WIDTH - 0.035);
    batch.within(transform(sideX, 0.7, -0.5, -side * QUARTER_TURN), () => {
      const room = new THREE.Color(0.8, 0.4, 1);
      batch.panel('glass', '#fff', 0.7, 1.75, 0, 0, 0, WHOLE_TEXTURE);
      batch.panel('room', room, 0.7, 1.75, 0, 0, -0.012, [-0.35, 0.2, 0.7, 1.75]);
    });
  }
  const ceilingColor = color(paint).multiplyScalar(0.7);
  batch.box('paint', ceilingColor, width, 0.06, 1, 0, 3.06, -0.45);
}

function addDoor(batch, { door, trim }, { wreath }) {
  for (const side of [-1, 1]) {
    batch.box('paint', trim, 0.09, 2.35, 0.12, side * 0.56, 0, 0);
    batch.box('paint', trim, 0.24, 2.95, 0.06, side * 0.7, 0, -0.02);
  }
  batch.box('paint', trim, 1.4, 0.1, 0.12, 0, 2.25, 0);
  batch.box('paint', door, 1.04, 0.78, 0.06, 0, 0, -0.02);
  signPanel(batch, door, 0.42, 0.56, -0.25, 0.1, 0.015);
  signPanel(batch, door, 0.42, 0.56, 0.25, 0.1, 0.015);
  for (const side of [-1, 1]) {
    batch.box('paint', door, 0.11, 2.25, 0.06, side * 0.465, 0, -0.02);
  }
  batch.box('paint', door, 1.04, 0.14, 0.06, 0, 2.11, -0.02);
  const room = new THREE.Color(1, 0.3, 1);
  batch.panel('room', room, 0.84, 1.34, 0, 0.78, -0.015, [-0.42, 0.5, 0.84, 1.34]);
  batch.panel('room', room, 1.1, 0.52, 0, 2.36, -0.015, [-0.55, 2, 1.1, 0.52]);
  batch.sphere('brass', DOOR_BRASS, 0.035, 0.43, 1.0, 0.05); // knob
  batch.box('brass', DOOR_BRASS, 0.3, 0.05, 0.012, 0, 0.74, 0.015); // letterbox
  wreath(batch, 0, 1.55, 0.04, 0.21);
}

/**
 * The painted sign across the whole front, under a snowy cornice on two brackets.
 */
function addSignboard(batch, { width, halfWidth, paint, trim, sign }) {
  const signWidth = width - 0.7;
  const signHeight = 0.62;
  // A row of the sign texture is 16 times as wide as it is high.
  const widthShare = Math.min(1, signWidth / signHeight / 16) * 0.95;
  const signUv = signRow(signIndex(sign), widthShare);
  batch.box('paint', paint, width - 0.06, 0.74, 0.16, 0, 3.12, 0.06);
  batch.panel('sign', '#ffffff', signWidth, signHeight, 0, 3.18, 0.146, signUv);
  batch.moulding('paint', trim, width + 0.1, corniceProfile(1.05, 0.8), 0, 3.84, 0.08);
  batch.snowDrift(width + 0.04, 0.46, random(0.12, 0.18), 0, 4.18, 0.32);
  icicles(batch, -halfWidth + 0.1, halfWidth - 0.1, 4.04, 0.59, 0.35);
  for (const side of [-1, 1]) {
    const x = side * (halfWidth - 0.2);
    const bracket = [
      [[x, 3.18, 0.15], 0.07, 0.03],
      [[x, 3.4, 0.2], 0.08, 0.07],
      [[x, 3.66, 0.36], 0.08, 0.1],
      [[x, 3.88, 0.42], 0.09, 0.13],
    ];
    batch.loft('paint', trim, bracket, 8);
  }
}
