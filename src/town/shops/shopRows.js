import { QUARTER_TURN, SHOPFRONT_X } from '../layout.js';
import { WINDOW_CAP } from '../sashWindow.js';
import { makeShop } from './shop.js';

const FIRST_SHOP_Z = 34;
const GAP = 0.02;

const BOTTLE_GREEN = '#1d3329';
const FOREST_GREEN = '#22382d';
const BURGUNDY = '#4c1817';
const AWNING_RED = '#6d1c1c';
const NAVY = '#1b2a42';
const UMBER = '#2c1c12';
const CHARCOAL = '#161a1c';

// Both rows run from the start of the ride toward the square. Anything left out comes from
// DEFAULT_SHOP. Signs and years must be painted in signs.js.
const LEFT_SHOPS = [
  {
    sign: 'Hartwell & Sons',
    goods: 'general',
    width: 7.6,
    wallMaterial: 'brickC',
    paint: BOTTLE_GREEN,
    year: '1874',
  },
  {
    sign: 'The Gilded Crust',
    goods: 'bakery',
    width: 7.2,
    floors: 3,
    wallMaterial: 'brickB',
    paint: BURGUNDY,
    windowCap: WINDOW_CAP.arched,
    awning: AWNING_RED,
    door: BOTTLE_GREEN,
    trim: '#cbbd99',
  },
  {
    sign: 'Tinker & Thimble',
    goods: 'toys',
    width: 7.0,
    wallMaterial: 'clap',
    wallColor: '#b9aa84',
    paint: NAVY,
    top: 'gable',
    windowCap: WINDOW_CAP.wood,
    trim: '#ddd3bb',
    shutters: FOREST_GREEN,
  },
  {
    sign: 'Marlowe & Finch',
    goods: 'books',
    width: 8.2,
    floors: 3,
    paint: UMBER,
    windowCap: WINDOW_CAP.pointed,
    trim: '#c3b592',
    year: '1881',
  },
  {
    sign: 'Aldous Wren',
    goods: 'clocks',
    width: 7.4,
    wallMaterial: 'brickC',
    paint: CHARCOAL,
    windowCap: WINDOW_CAP.arched,
    door: FOREST_GREEN,
    trim: '#b59c66',
  },
  {
    sign: 'Fairweather',
    goods: 'hats',
    width: 7.2,
    wallMaterial: 'clap',
    wallColor: '#6d7f78',
    paint: BURGUNDY,
    windowCap: WINDOW_CAP.wood,
    trim: '#d8cdb2',
    awning: FOREST_GREEN,
  },
  {
    sign: 'Penrose',
    goods: 'general',
    width: 8.4,
    floors: 3,
    wallMaterial: 'brickB',
    paint: BOTTLE_GREEN,
    windowCap: WINDOW_CAP.pointed,
    year: '1868',
  },
  {
    sign: 'Plum & Barley',
    goods: 'bakery',
    width: 7.2,
    paint: BURGUNDY,
  },
  {
    sign: 'The Little Lantern',
    goods: 'toys',
    width: 7.4,
    wallMaterial: 'clap',
    wallColor: '#7d3b32',
    paint: '#c1b18c',
    windowCap: WINDOW_CAP.wood,
    top: 'gable',
    trim: '#d8cdb2',
    door: FOREST_GREEN,
    shutters: '#1f2a26',
  },
];

const RIGHT_SHOPS = [
  {
    sign: 'The Gazette',
    goods: 'books',
    width: 7.0,
    paint: NAVY,
  },
  {
    sign: 'Bell & Taper',
    goods: 'general',
    width: 7.8,
    floors: 3,
    wallMaterial: 'clap',
    wallColor: '#a39674',
    paint: BOTTLE_GREEN,
    windowCap: WINDOW_CAP.wood,
    trim: '#ded5bf',
    awning: FOREST_GREEN,
    shutters: FOREST_GREEN,
  },
  {
    sign: 'Rowan & Daughters',
    goods: 'hats',
    width: 8.0,
    wallMaterial: 'brickB',
    paint: NAVY,
    windowCap: WINDOW_CAP.arched,
    year: '1881',
  },
  {
    sign: 'The Copper Kettle',
    goods: 'bakery',
    width: 7.2,
    floors: 3,
    wallMaterial: 'brickC',
    paint: UMBER,
    windowCap: WINDOW_CAP.pointed,
    awning: AWNING_RED,
  },
  {
    sign: 'Oakes Hardware',
    goods: 'general',
    width: 7.2,
    wallMaterial: 'clap',
    wallColor: '#d0c7ae',
    paint: FOREST_GREEN,
    windowCap: WINDOW_CAP.wood,
    top: 'gable',
    trim: '#e2dac6',
    shutters: BURGUNDY,
    door: BURGUNDY,
  },
  {
    sign: 'Silas Thorne',
    goods: 'clocks',
    width: 8.6,
    floors: 3,
    paint: BURGUNDY,
    windowCap: WINDOW_CAP.arched,
    year: '1874',
  },
  {
    sign: 'Dunmore',
    goods: 'toys',
    width: 7.0,
    wallMaterial: 'brickB',
    paint: CHARCOAL,
    windowCap: WINDOW_CAP.pointed,
  },
  {
    sign: 'Quill & Lark',
    goods: 'books',
    width: 7.6,
    floors: 3,
    wallMaterial: 'brickC',
    paint: BOTTLE_GREEN,
    trim: '#b9a67a',
    year: '1868',
  },
  {
    sign: 'Winter & Vale',
    goods: 'hats',
    width: 7.2,
    wallMaterial: 'clap',
    wallColor: '#5d6d7d',
    paint: BURGUNDY,
    windowCap: WINDOW_CAP.wood,
    top: 'gable',
    trim: '#ded5bf',
  },
];

/**
 * Gives each shop of a row its `side`, -1 for the left of the street and 1 for the right, and the
 * `middleZ` of its front.
 */
function placeRow(side, shops) {
  let z = FIRST_SHOP_Z;
  return shops.map((shop) => {
    const middleZ = z - shop.width / 2;
    z -= shop.width + GAP;
    return { ...shop, side, middleZ };
  });
}

const SHOPS = [...placeRow(-1, LEFT_SHOPS), ...placeRow(1, RIGHT_SHOPS)];

/**
 * Builds the shops along both sides of the street.
 */
export function addShopRows(kit) {
  for (const { side, middleZ, ...shop } of SHOPS) {
    kit.placeAt(side * SHOPFRONT_X, middleZ, -side * QUARTER_TURN, makeShop(shop, kit), 0.2);
  }
}

/**
 * The `side` and `middleZ` of the shop with this name on its sign.
 */
export const findShop = (sign) => SHOPS.find((shop) => shop.sign === sign);
