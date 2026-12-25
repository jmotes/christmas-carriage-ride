import * as THREE from 'three';
import { transform } from '../core/math.js';
import { DRESSED_STONE, IRON, WHITE_TRIM } from './colors.js';
import { addLancetWindow, archPane, pointedArch } from './lancetWindow.js';
import { addLantern } from './lantern.js';
import { CANDLE_WINDOW, STAR_WINDOW } from './stainedGlass.js';

const DOOR_RED = '#5a161a';
const DOOR_Z = 0.04;
const DOORSTEP_Y = 0.72;

// [x, y, z] up one side of the doorway, over the point and down the other
const DOOR_GARLAND = [
  [-1.3, 0.95, 0.2],
  [-1.32, 2.4, 0.22],
  [-1.25, 3.6, 0.22],
  [-0.75, 4.6, 0.22],
  [0, 5.35, 0.24],
  [0.75, 4.6, 0.22],
  [1.25, 3.6, 0.22],
  [1.32, 2.4, 0.22],
  [1.3, 0.95, 0.2],
];

/**
 * The pair of doors under a pointed fanlight.
 */
function addDoors(kit, tower) {
  const { signPanel, wreath } = kit;
  const frame = pointedArch(2.3, 4.35);
  tower.loft(
    'paint',
    WHITE_TRIM,
    frame.map(([x, y]) => [[x, DOORSTEP_Y + y, DOOR_Z + 0.06], 0.13]),
    8,
  );
  const fanlight = archPane(2.1, 4.2, CANDLE_WINDOW);
  const glow = new THREE.Color(1.5, 1.5, 1.5);
  tower.add('stain', fanlight, glow, transform(0, DOORSTEP_Y, DOOR_Z));
  tower.box('paint', WHITE_TRIM, 2.2, 0.14, 0.2, 0, 3.24, DOOR_Z + 0.04);
  for (const side of [-1, 1]) {
    const doorX = side * 0.53;
    tower.box('paint', DOOR_RED, 1.02, 2.5, 0.09, doorX, 0.74, DOOR_Z + 0.03);
    signPanel(tower, DOOR_RED, 0.74, 0.7, doorX, 0.9, DOOR_Z + 0.08);
    signPanel(tower, DOOR_RED, 0.74, 1.3, doorX, 1.75, DOOR_Z + 0.08);
    tower.sphere('brass', '#d8a850', 0.045, side * 0.13, 1.72, DOOR_Z + 0.15);
    wreath(tower, doorX, 2.45, DOOR_Z + 0.14, 0.23);
    for (const hingeY of [1.0, 2.9]) {
      tower.box('iron', IRON, 0.6, 0.05, 0.02, side * 0.72, hingeY, DOOR_Z + 0.085);
    }
  }
}

function addSteps(tower) {
  // [y, depth, width]
  for (const [y, depth, width] of [
    [0, 2.1, 4.2],
    [0.2, 1.6, 3.8],
    [0.4, 1.1, 3.4],
  ]) {
    tower.box('stone', DRESSED_STONE, width, 0.24, depth, 0, y, depth / 2);
  }
  tower.snowDrift(1, 0.9, 0.1, -1.15, 0.64, 0.7);
  tower.snowDrift(0.9, 0.8, 0.1, 1.2, 0.64, 0.6);
  tower.snowDrift(3.3, 0.3, 0.07, 0, 0.24, 1.85);
}

/**
 * The handrail on one side of the steps and the lantern hanging above it.
 */
function addRailingAndLantern(kit, tower, side) {
  const handrail = [
    [side * 1.55, 0.6, 0.1],
    [side * 1.55, 1.55, 0.15],
    [side * 1.6, 1.5, 1.1],
    [side * 1.85, 1.0, 2.05],
    [side * 1.85, 0.1, 2.08],
  ];
  tower.tube('iron', IRON, handrail, 0.022);
  addLantern(kit, tower, side * 1.62, 2.75, 0.3, 1.35, 0.42, 0.2);
  const lanternHook = [
    [side * 1.62, 3.35, 0.02],
    [side * 1.62, 3.42, 0.15],
    [side * 1.62, 3.34, 0.3],
  ];
  tower.tube('iron', IRON, lanternHook, 0.012);
}

/**
 * Adds the doors, steps and lanterns at the foot of the church tower, and the window above them.
 */
export function addChurchEntrance(kit, tower) {
  addDoors(kit, tower);
  kit.litGarland(tower, DOOR_GARLAND, 0.14, 0.28);
  addLancetWindow(tower, {
    x: 0,
    y: 7.2,
    width: 0.9,
    height: 2.6,
    picture: STAR_WINDOW,
    brightness: 1.4,
  });
  addSteps(tower);
  for (const side of [-1, 1]) {
    addRailingAndLantern(kit, tower, side);
  }
}
