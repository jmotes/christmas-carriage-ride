import { transform } from '../../core/math.js';
import { random } from '../../core/random.js';
import { wall } from '../buildingParts.js';
import { QUARTER_TURN } from '../layout.js';
import { WINDOW_CAP, WINDOW_DRESS } from '../sashWindow.js';
import { addAwning } from './awning.js';
import { addCorniceTop, addGableTop } from './shopTop.js';
import { FRONT_POST_WIDTH, addShopfront } from './shopfront.js';

const GROUND_FLOOR_HEIGHT = 3.95;
const UPPER_FLOOR_HEIGHT = 3.25;
const WINDOW_WIDTH = 1.0;

const DEFAULT_SHOP = {
  floors: 2,
  depth: 11,
  wallMaterial: 'brickA', // a brick, or 'clap' for clapboard siding
  wallColor: '#ffffff',
  trim: '#c8bb9c', // painted woodwork
  stone: '#a0957f', // sills, bands and corner stones
  paint: '#1d3329', // the shopfront
  door: '#5a1a1a',
  goods: 'general', // what is in the windows, see DISPLAYS
  windowCap: WINDOW_CAP.flat,
  top: 'cornice', // or 'gable'
  shutters: undefined, // color, if there are any
  awning: undefined, // stripe color, or a festoon of greenery if there is none
  year: undefined, // carved above the cornice
};

/**
 * Returns a function that draws a shop into a batch: front at z = 0, facing +z, centered on x.
 * `options` needs a `width` and the name on its `sign`; the rest is in DEFAULT_SHOP.
 */
export function makeShop(options, kit) {
  const shop = { ...DEFAULT_SHOP, ...options };
  shop.halfWidth = shop.width / 2;
  shop.roofY = GROUND_FLOOR_HEIGHT + (shop.floors - 1) * UPPER_FLOOR_HEIGHT;
  return (batch) => {
    const windows = upperWindows(shop);
    addShell(batch, shop, windows);
    addUpperWindows(batch, shop, windows, kit);
    if (shop.wallMaterial === 'clap') {
      addCornerBoards(batch, shop);
    } else {
      addStoneTrim(batch, shop);
    }
    addShopfront(batch, shop, kit);
    if (shop.awning) {
      addAwning(batch, shop);
    } else {
      const { halfWidth, width } = shop;
      const swags = Math.round(width / 2.2);
      kit.festoon(batch, -halfWidth + 0.25, halfWidth - 0.25, 3.92, 0.5, swags, 0.2, 0.11);
    }
    if (shop.top === 'cornice') {
      addCorniceTop(batch, shop);
    } else {
      addGableTop(batch, shop, kit);
    }
    addChimneys(batch, shop, kit);
  };
}

/**
 * The windows above the shopfront, row by row.
 */
function upperWindows({ width, floors }) {
  const windows = [];
  const columns = Math.max(2, Math.round(width / 2.35));
  for (let floor = 1; floor < floors; floor++) {
    for (let column = 0; column < columns; column++) {
      windows.push({
        x: ((column - (columns - 1) / 2) * (width - 0.9)) / columns,
        y: GROUND_FLOOR_HEIGHT + 0.55 + (floor - 1) * UPPER_FLOOR_HEIGHT,
        height: floor === 1 ? 1.95 : 1.75,
        floor,
        column,
      });
    }
  }
  return windows;
}

/**
 * Four walls, and a flat roof with snow on it.
 */
function addShell(batch, shop, windows) {
  const { width, halfWidth, depth, roofY, wallMaterial, wallColor } = shop;
  const holes = [
    [-halfWidth + FRONT_POST_WIDTH, halfWidth - FRONT_POST_WIDTH, 0, 3.12, 0.02],
    ...windows.map(({ x, y, height }) => [
      x - WINDOW_WIDTH / 2,
      x + WINDOW_WIDTH / 2,
      y,
      y + height,
    ]),
  ];
  wall(batch, wallMaterial, wallColor, -halfWidth, halfWidth, 0, roofY + 0.3, holes);
  for (const side of [-1, 1]) {
    batch.within(transform(side * halfWidth, 0, -depth / 2, side * QUARTER_TURN), () =>
      wall(batch, wallMaterial, wallColor, -depth / 2, depth / 2, 0, roofY + 0.3),
    );
  }
  batch.within(transform(0, 0, -depth, Math.PI), () =>
    wall(batch, wallMaterial, wallColor, -halfWidth, halfWidth, 0, roofY + 0.3),
  );
  batch.box('plank', '#6b6259', width - 0.1, 0.1, depth, 0, roofY - 0.1, -depth / 2);
  batch.snowDrift(width - 0.15, depth - 0.3, 0.32, 0, roofY, -depth / 2 - 0.1);
}

function addUpperWindows(batch, shop, windows, { sashWindow }) {
  const columns = windows.filter(({ floor }) => floor === 1).length;
  const isLitOnFirstFloor = Array.from({ length: columns }, () => random() < 0.62);
  for (const { x, y, height, floor, column } of windows) {
    const isFirstFloor = floor === 1;
    const isLit = isFirstFloor ? isLitOnFirstFloor[column] : random() < 0.5;
    const firstFloorDress = column % 2 ? WINDOW_DRESS.wreath : WINDOW_DRESS.candles;
    sashWindow(batch, x, y, WINDOW_WIDTH, height, {
      trim: shop.trim,
      stone: shop.stone,
      cap: shop.windowCap,
      on: isLit ? 1.15 : 0,
      kind: random() < 0.22 ? 0.5 : 0,
      shut: shop.shutters,
      dress: isFirstFloor ? firstFloorDress : WINDOW_DRESS.none,
    });
  }
}

/**
 * Bands of stone between the floors and alternating long and short stones up the corners.
 */
function addStoneTrim(batch, { width, halfWidth, floors, roofY, stone }) {
  for (let floor = 1; floor < floors; floor++) {
    const above = (floor - 1) * UPPER_FLOOR_HEIGHT;
    batch.box('stone', stone, width, 0.13, 0.09, 0, GROUND_FLOOR_HEIGHT + 0.3 + above, 0.02);
    const snowY = GROUND_FLOOR_HEIGHT + 0.425 + above;
    batch.snowDrift(width - 0.05, 0.08, 0.03, 0, snowY, 0.035);
  }
  for (const side of [-1, 1]) {
    let isShort = false;
    for (let y = 4.4; y < roofY - 0.4; y += 0.34) {
      const stoneWidth = isShort ? 0.3 : 0.42;
      const x = side * (halfWidth - (isShort ? 0.15 : 0.21));
      batch.box('stone', stone, stoneWidth, 0.32, 0.06, x, y, 0.012);
      isShort = !isShort;
    }
  }
}

function addCornerBoards(batch, { halfWidth, roofY, trim }) {
  for (const side of [-1, 1]) {
    batch.box('paint', trim, 0.16, roofY - 3.9, 0.06, side * (halfWidth - 0.08), 3.9, 0.02);
  }
}

function addChimneys(batch, { halfWidth, depth, roofY, wallMaterial }, { chimney }) {
  const brick = wallMaterial === 'clap' ? 'brickA' : wallMaterial;
  chimney(batch, halfWidth * 0.55, roofY, -depth * 0.3, 1.9, brick);
  chimney(batch, -halfWidth * 0.6, roofY, -depth * 0.75, 1.7);
}
