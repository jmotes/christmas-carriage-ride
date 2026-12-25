import * as THREE from 'three';
import { color, transform } from '../core/math.js';
import { random } from '../core/random.js';
import { gableGeometry } from '../geometry/shapes.js';
import { QUARTER_TURN } from './layout.js';

/**
 * What sits above a window: `cap` in the window's options.
 */
export const WINDOW_CAP = { flat: 0, pointed: 1, arched: 2, wood: 3 };

/**
 * What decorates a window: `dress` in the window's options.
 */
export const WINDOW_DRESS = { none: 0, wreath: 1, candles: 2 };

const DEFAULT_OPTIONS = {
  trim: '#cfc4ab',
  stone: '#a59b87',
  cap: WINDOW_CAP.flat,
  dress: WINDOW_DRESS.none,
  on: 1, // brightness of the room behind, 0 when dark
  kind: 0, // which kind of room the glass shows
  z: 0, // face of the wall
  shut: undefined, // color of the shutters, if there are any
};

/**
 * Makes `sashWindow`, which draws a two-over-two window set back in the wall. `x` is its middle
 * and `y` its sill. See DEFAULT_OPTIONS for the options.
 */
export const makeSashWindow = ({ bulbs, wreath, litGarland }) =>
  function sashWindow(batch, x, y, width, height, options = {}) {
    const style = { ...DEFAULT_OPTIONS, ...options };
    const frame = { x, y, width, height, z: style.z, glassZ: style.z - 0.17 };
    addPane(batch, frame, style);
    addSashBars(batch, frame, style.trim);
    addSill(batch, frame, style.stone);
    addCap(batch, frame, style);
    if (style.shut) {
      addShutters(batch, frame, style.shut);
    }
    if (style.dress === WINDOW_DRESS.wreath) {
      wreath(batch, x, y + height * 0.5, style.z + 0.02, width * 0.2, false);
    }
    if (style.dress === WINDOW_DRESS.candles) {
      addCandles(batch, frame, bulbs);
      const garland = [
        [x - width / 2, y + 0.03, style.z + 0.06],
        [x, y, style.z + 0.1],
        [x + width / 2, y + 0.03, style.z + 0.06],
      ];
      litGarland(batch, garland, 0.09, 0);
    }
  };

/**
 * The room material reads its settings from the vertex color: brightness, variation, kind.
 */
function addPane(batch, { x, y, width, height, glassZ }, { on, kind }) {
  const brightness = on ? on * random(0.85, 1.35) : 0.012;
  const room = new THREE.Color(brightness, random(), kind);
  batch.panel('room', room, width, height, x, y, glassZ, [-width / 2, 0, width, height]);
}

function addSashBars(batch, { x, y, width, height, glassZ }, trim) {
  const bar = (barWidth, barHeight, offsetX, offsetY, depth = 0.05) =>
    batch.box('paint', trim, barWidth, barHeight, depth, x + offsetX, y + offsetY, glassZ + 0.03);
  for (const side of [-1, 1]) {
    bar(0.075, height, side * (width / 2 - 0.037), 0, 0.09);
  }
  bar(width, 0.09, 0, 0, 0.09);
  bar(width, 0.07, 0, height - 0.07, 0.09);
  bar(width, 0.055, 0, height * 0.49, 0.075);
  bar(0.028, height, 0, 0);
}

function addSill(batch, { x, y, width, z }, stone) {
  batch.box('stone', stone, width + 0.3, 0.1, 0.3, x, y - 0.1, z - 0.02);
  batch.snowDrift(width + 0.26, 0.24, random(0.05, 0.11), x, y - 0.005, z + 0.015);
}

function addCap(batch, frame, { cap, stone, trim }) {
  if (cap === WINDOW_CAP.flat) {
    addFlatCap(batch, frame, stone);
  } else if (cap === WINDOW_CAP.pointed) {
    addPointedCap(batch, frame, stone);
  } else if (cap === WINDOW_CAP.arched) {
    addArchedCap(batch, frame, stone);
  } else if (cap === WINDOW_CAP.wood) {
    addWoodCap(batch, frame, trim);
  }
}

function addFlatCap(batch, { x, y, width, height, z }, stone) {
  const top = y + height;
  batch.box('stone', stone, width + 0.34, 0.24, 0.1, x, top, z + 0.03);
  batch.box('stone', stone, width + 0.44, 0.07, 0.17, x, top + 0.24, z + 0.05);
  batch.snowDrift(width + 0.42, 0.17, 0.07, x, top + 0.3, z + 0.06);
}

function addPointedCap(batch, { x, y, width, height, z }, stone) {
  const top = y + height;
  const span = width + 0.5;
  const rise = 0.24;
  batch.box('stone', stone, width + 0.3, 0.16, 0.1, x, top, z + 0.03);
  batch.add(
    'stone',
    gableGeometry(0.16, rise, span),
    stone,
    transform(x, top + 0.16, z + 0.05, QUARTER_TURN),
  );
  for (const side of [-1, 1]) {
    const tilt = -side * Math.atan(rise / (span / 2));
    batch.within(transform(x + (side * span) / 4, top + 0.3, z + 0.06, 0, 0, tilt), () =>
      batch.snowDrift(span / 2 + 0.04, 0.19, 0.07, 0, 0, 0),
    );
  }
}

function addArchedCap(batch, { x, y, width, height, z }, stone) {
  const top = y + height;
  const radius = width / 2 + 0.13;
  const arch = [];
  for (let i = 0; i <= 12; i++) {
    const angle = (Math.PI * i) / 12;
    const archX = x - Math.cos(angle) * radius;
    const archY = top - 0.02 + Math.sin(angle) * 0.36;
    arch.push([[archX, archY, z + 0.045], 0.07, 0.075]);
  }
  batch.loft('stone', stone, arch, 8);
  batch.box('stone', stone, 0.2, 0.3, 0.2, x, top + 0.22, z + 0.06);
  for (const side of [-1, 1]) {
    batch.box('stone', stone, 0.18, 0.16, 0.16, x + side * radius, top - 0.14, z + 0.05);
  }
  batch.snowDrift(width * 0.8, 0.16, 0.07, x, top + 0.39, z + 0.05);
}

function addWoodCap(batch, { x, y, width, height, z }, trim) {
  const top = y + height;
  batch.box('paint', trim, width + 0.24, 0.14, 0.06, x, top, z + 0.02);
  batch.box('paint', trim, width + 0.34, 0.05, 0.13, x, top + 0.14, z + 0.05);
  batch.snowDrift(width + 0.3, 0.13, 0.05, x, top + 0.185, z + 0.055);
  for (const side of [-1, 1]) {
    const casingX = x + side * (width / 2 + 0.05);
    batch.box('paint', trim, 0.1, height + 0.02, 0.045, casingX, y - 0.01, z + 0.015);
  }
}

function addShutters(batch, { x, y, width, height, z }, tint) {
  const slats = 16;
  for (const side of [-1, 1]) {
    const shutterX = x + side * (width * 0.75 + 0.13);
    batch.box('paint', tint, width * 0.48, height, 0.045, shutterX, y, z + 0.03);
    for (let i = 0; i < slats; i++) {
      batch.box(
        'paint',
        color(tint).multiplyScalar(0.8),
        width * 0.37,
        height * 0.045,
        0.018,
        shutterX,
        y + 0.08 + (i * (height - 0.16)) / slats,
        z + 0.054,
        0,
        0.5,
      );
    }
  }
}

function addCandles(batch, { x, y, glassZ }, bulbs) {
  for (const offset of [-0.22, 0, 0.22]) {
    batch.cylinder('goods', '#e8dcc0', 0.011, 0.012, 0.14, x + offset, y + 0.1, glassZ + 0.07, 8);
    const flame = batch.toWorld(x + offset, y + 0.26, glassZ + 0.08);
    bulbs.add(flame.x, flame.y, flame.z, '#ffb45e', 0.034, 1);
  }
}
