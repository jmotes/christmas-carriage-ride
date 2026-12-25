import { canvasTexture } from '../core/assets.js';

// Every painted sign shares one tall texture, one row per sign.
// [name, small print, background color]. Rows with no small print and a year are carved stone.
// prettier-ignore
const SIGNS = [
  ['Hartwell & Sons', 'General merchandise · est. 1874', '#1d3329'],
  ['The Gilded Crust', 'Bakery and confections', '#4c1817'],
  ['Tinker & Thimble', 'Toys, dolls and novelties', '#1b2a42'],
  ['Marlowe & Finch', 'Booksellers and stationers', '#2c1c12'],
  ['Aldous Wren', 'Watchmaker · Clocks repaired', '#161a1c'],
  ['Fairweather', 'Hats, furs and woolens', '#4c1817'],
  ['Penrose', 'Apothecary · Prescriptions', '#1d3329'],
  ['Plum & Barley', 'Pies, puddings and buns', '#4c1817'],
  ['The Little Lantern', 'Games and picture books', '#1b2a42'],
  ['The Gazette', 'Printers and bookbinders', '#1b2a42'],
  ['Bell & Taper', 'Candles and lamp oil', '#1d3329'],
  ['Rowan & Daughters', 'Gloves, muffs and millinery', '#1b2a42'],
  ['The Copper Kettle', 'Tea room', '#2c1c12'],
  ['Oakes Hardware', 'Lamps, sleds and skates', '#1d3329'],
  ['Silas Thorne', 'Clocks, lockets and rings', '#4c1817'],
  ['Dunmore', 'Rocking horses and drums', '#161a1c'],
  ['Quill & Lark', 'Maps, prints and fine paper', '#1d3329'],
  ['Winter & Vale', 'Dressmakers', '#4c1817'],
  ['1874', '', '#8d8676'],
  ['1881', '', '#8d8676'],
  ['1868', '', '#8d8676'],
  ['Hot chestnuts', '', '#4c1817'],
  ['Walk your horses', 'Juniper Falls bridge · 1868', '#1d3329'],
];

const TEXTURE_WIDTH = 2048;
const ROW_HEIGHT = 128;

// Any angle past a full turn draws the whole ellipse.
const WHOLE_ELLIPSE = 7;

/**
 * Row number of a sign in the shared texture, by the name painted on it.
 */
export const signIndex = (name) => SIGNS.findIndex(([signName]) => signName === name);

/**
 * Texture rectangle of one sign as [u, v, width, height]. `widthShare` below 1 keeps only the
 * middle of the row, for boards narrower than the painting.
 */
export const signRow = (index, widthShare = 1) => [
  0.5 - widthShare / 2,
  1 - (index + 1) / SIGNS.length + 0.0015,
  widthShare,
  1 / SIGNS.length - 0.003,
];

/**
 * Paints the texture that holds every sign.
 */
export const makeSignTexture = () =>
  canvasTexture(TEXTURE_WIDTH, ROW_HEIGHT * SIGNS.length, paintSigns, false);

function paintSigns(context) {
  SIGNS.forEach(([name, smallPrint, background], index) => {
    const top = index * ROW_HEIGHT;
    context.save();
    context.beginPath();
    context.rect(0, top, TEXTURE_WIDTH, ROW_HEIGHT);
    context.clip();
    paintBoard(context, top, background);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const isCarvedYear = !smallPrint && /^\d/.test(name);
    if (isCarvedYear) {
      carveYear(context, top, name);
    } else {
      paintBorder(context, top);
      paintLettering(context, top, name, smallPrint);
      paintWornSpots(context, top, background);
    }
    context.restore();
  });
}

/**
 * Background color with streaks along the grain.
 */
function paintBoard(context, top, background) {
  context.fillStyle = background;
  context.fillRect(0, top, TEXTURE_WIDTH, ROW_HEIGHT);
  for (let i = 0; i < 500; i++) {
    context.fillStyle = Math.random() < 0.5 ? '#00000014' : '#ffffff0a';
    context.fillRect(
      Math.random() * TEXTURE_WIDTH,
      top + Math.random() * ROW_HEIGHT,
      30 + Math.random() * 260,
      1 + Math.random() * 2,
    );
  }
}

function carveYear(context, top, year) {
  context.font = signFont(104);
  context.fillStyle = '#00000066';
  context.fillText(year, TEXTURE_WIDTH / 2, top + 66);
  context.fillStyle = '#d8d0bf33';
  context.fillText(year, TEXTURE_WIDTH / 2 + 3, top + 70);
}

function paintBorder(context, top) {
  context.strokeStyle = '#b98d3f';
  context.lineWidth = 5;
  context.strokeRect(26, top + 13, TEXTURE_WIDTH - 52, ROW_HEIGHT - 26);
  context.lineWidth = 1.5;
  context.strokeRect(38, top + 23, TEXTURE_WIDTH - 76, ROW_HEIGHT - 46);
}

function paintLettering(context, top, name, smallPrint) {
  const middle = TEXTURE_WIDTH / 2;
  const maxWidth = TEXTURE_WIDTH - 200;
  const nameY = top + (smallPrint ? 52 : 64);

  context.font = signFont(smallPrint ? 78 : 92);
  context.fillStyle = '#0a0604';
  for (let shadow = 5; shadow > 0; shadow--) {
    context.fillText(name, middle + shadow, nameY + shadow, maxWidth);
  }
  context.fillStyle = gilding(context, nameY);
  context.fillText(name, middle, nameY, maxWidth);

  if (smallPrint) {
    context.font = signFont(33);
    context.fillStyle = '#d8b26a';
    context.fillText(smallPrint, middle, top + 100, maxWidth);
  }
}

/**
 * Specks of the background color over the lettering, as if the paint had flaked.
 */
function paintWornSpots(context, top, background) {
  context.fillStyle = background;
  context.globalAlpha = 0.55;
  for (let i = 0; i < 90; i++) {
    context.beginPath();
    context.ellipse(
      Math.random() * TEXTURE_WIDTH,
      top + Math.random() * ROW_HEIGHT,
      1 + Math.random() * 4,
      1 + Math.random() * 2,
      0,
      0,
      WHOLE_ELLIPSE,
    );
    context.fill();
  }
}

const signFont = (size) => `${size}px "Goudy Bookletter 1911",Georgia,serif`;

function gilding(context, y) {
  const gradient = context.createLinearGradient(0, y - 34, 0, y + 34);
  gradient.addColorStop(0, '#f3d692');
  gradient.addColorStop(0.5, '#cc9a45');
  gradient.addColorStop(0.55, '#a87527');
  gradient.addColorStop(1, '#e8c377');
  return gradient;
}
