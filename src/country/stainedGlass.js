import { canvasTexture } from '../core/assets.js';
import { clamp, color } from '../core/math.js';
import { pick } from '../core/random.js';

// The texture holds two windows side by side. Lancet windows choose one by its place, 0 or 1.
export const STAR_WINDOW = 0;
export const CANDLE_WINDOW = 1;

const TEXTURE_SIZE = 1024; // pixels

const LEAD = '#120d0a';
const AMBER = '#d9b26a';
const AMBER_PANES = ['#e6c27c', '#dcae62', '#efd49a', '#cf9f58', '#c9b98a'];
const BORDER_PANES = ['#8c1620', '#1f4a7a', '#2d6a3e', '#8c1620', '#b9822a'];
const BORDER_WIDTH = 46;
const PALE_GOLD = '#fff0c0';
const LEAF_GREEN = '#2d6a3e';

/**
 * A CSS color with each channel nudged at random, as hand-made glass varies from pane to pane.
 */
const unevenColor = (base, spread = 26) => {
  const { r, g, b } = color(base);
  const channels = [r, g, b].map((linear) =>
    Math.round(clamp(Math.pow(linear, 0.4545) * 255 + (Math.random() - 0.5) * spread, 0, 255)),
  );
  return `rgb(${channels.join()})`;
};

/**
 * Fills the current path and outlines it in lead.
 */
const fillPane = (ctx, fill) => {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.stroke();
};

const fillRectPane = (ctx, fill, x, y, width, height) => {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, width, height);
  ctx.strokeRect(x, y, width, height);
};

function drawDiamondPanes(ctx) {
  ctx.lineWidth = 5;
  ctx.strokeStyle = LEAD;
  for (let row = -1; row < 18; row++) {
    for (let column = -1; column < 9; column++) {
      const x = column * 64 + (row % 2 ? 32 : 0);
      const y = row * 60;
      ctx.beginPath();
      ctx.moveTo(x, y - 60);
      ctx.lineTo(x + 32, y);
      ctx.lineTo(x, y + 60);
      ctx.lineTo(x - 32, y);
      ctx.closePath();
      fillPane(ctx, unevenColor(pick(AMBER_PANES)));
    }
  }
}

function drawBorder(ctx, width, height) {
  ctx.lineWidth = 7;
  for (let i = 0; i < 20; i++) {
    const y = (i * height) / 20;
    const left = unevenColor(BORDER_PANES[i % 5], 34);
    fillRectPane(ctx, left, 0, y, BORDER_WIDTH, height / 20);
    const right = unevenColor(BORDER_PANES[(i + 2) % 5], 34);
    fillRectPane(ctx, right, width - BORDER_WIDTH, y, BORDER_WIDTH, height / 20);
  }
  for (let i = 0; i < 9; i++) {
    const bottom = unevenColor(BORDER_PANES[(i * 2) % 5], 34);
    fillRectPane(ctx, bottom, (i * width) / 9, height - BORDER_WIDTH, width / 9, BORDER_WIDTH);
  }
}

/**
 * A round pane of twelve wedges in two alternating colors.
 */
function drawRoundel(ctx, x, y, radius, oddColor, evenColor) {
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, radius, (i * Math.PI) / 6, ((i + 1) * Math.PI) / 6);
    ctx.closePath();
    fillPane(ctx, unevenColor(i % 2 ? oddColor : evenColor, 30));
  }
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 7);
  ctx.strokeStyle = LEAD;
  ctx.stroke();
  ctx.lineWidth = 7;
}

function drawStar(ctx, x, y, radius, points) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const reach = i % 2 ? radius * 0.38 : radius;
    ctx.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
  }
  ctx.closePath();
  fillPane(ctx, PALE_GOLD);
}

function drawCandle(ctx, x, height) {
  fillRectPane(ctx, '#f3e6c4', x - 34, height * 0.55, 68, height * 0.3);
  // flame
  ctx.beginPath();
  ctx.moveTo(x, height * 0.44);
  ctx.quadraticCurveTo(x + 46, height * 0.52, x, height * 0.55);
  ctx.quadraticCurveTo(x - 46, height * 0.52, x, height * 0.44);
  fillPane(ctx, '#ffb545');
}

/**
 * Two sprays of leaves curving up from the foot of the candle.
 */
function drawLeaves(ctx, x, height) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(x + side * (70 + i * 26), height * 0.86 - i * 14);
      ctx.rotate(side * (0.5 + i * 0.2));
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 40, 0, 0, 7);
      fillPane(ctx, unevenColor(LEAF_GREEN, 30));
      ctx.restore();
    }
  }
}

function drawCrossbars(ctx, width, height) {
  ctx.lineWidth = 9;
  for (const y of [0.14, 0.48, 0.87]) {
    ctx.beginPath();
    ctx.moveTo(0, height * y);
    ctx.lineTo(width, height * y);
    ctx.stroke();
  }
}

function drawWindow(ctx, picture, width, height) {
  const middle = width / 2;
  ctx.fillStyle = AMBER;
  ctx.fillRect(0, 0, width, height);
  drawDiamondPanes(ctx);
  drawBorder(ctx, width, height);
  drawRoundel(ctx, middle, height * 0.3, 150, '#1b3f73', '#234f8a');
  if (picture === STAR_WINDOW) {
    drawStar(ctx, middle, height * 0.3, 128, 8);
    drawRoundel(ctx, middle, height * 0.68, 120, '#7d1420', '#96202a');
    drawStar(ctx, middle, height * 0.68, 84, 6);
  } else {
    drawStar(ctx, middle, height * 0.3, 90, 4);
    drawCandle(ctx, middle, height);
    drawLeaves(ctx, middle, height);
  }
  drawCrossbars(ctx, width, height);
}

/**
 * Draws the church's leaded glass, a star window beside a candle window, as one texture.
 */
export const stainedGlassTexture = () =>
  canvasTexture(
    TEXTURE_SIZE,
    TEXTURE_SIZE,
    (ctx, textureWidth, height) => {
      const width = textureWidth / 2;
      for (const picture of [STAR_WINDOW, CANDLE_WINDOW]) {
        ctx.save();
        ctx.translate(picture * width, 0);
        ctx.beginPath();
        ctx.rect(0, 0, width, height);
        ctx.clip();
        drawWindow(ctx, picture, width, height);
        ctx.restore();
      }
    },
    false,
  );
