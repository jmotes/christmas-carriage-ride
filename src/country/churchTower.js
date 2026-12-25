import * as THREE from 'three';
import { transform } from '../core/math.js';
import { SNOW_COLOR } from '../materials/materials.js';
import { BRASS, WHITE_CLAPBOARD, WHITE_TRIM } from './colors.js';
import { addLancetWindow } from './lancetWindow.js';
import { STAR_WINDOW } from './stainedGlass.js';

const HALF_WIDTH = 1.95;
const CENTER_Z = -HALF_WIDTH; // the front face is at z = 0
const BELFRY_HALF_WIDTH = 1.45;
const BELFRY_FLOOR = 15.1;

const CLOCK_HEIGHT = 12.4;
const CLOCK_BLACK = '#14100c';

// `turn` faces each wall outward. The back wall looks onto the nave roof, so it has no clock.
const TOWER_WALLS = [
  { x: 0, z: 0, turn: 0, hasClock: true, hasWindow: false },
  { x: HALF_WIDTH, z: CENTER_Z, turn: Math.PI / 2, hasClock: true, hasWindow: true },
  { x: -HALF_WIDTH, z: CENTER_Z, turn: -Math.PI / 2, hasClock: true, hasWindow: true },
  { x: 0, z: CENTER_Z * 2, turn: Math.PI, hasClock: false, hasWindow: false },
];

const BELFRY_WALLS = [
  { x: 0, z: CENTER_Z + BELFRY_HALF_WIDTH, turn: 0 },
  { x: BELFRY_HALF_WIDTH, z: CENTER_Z, turn: Math.PI / 2 },
  { x: -BELFRY_HALF_WIDTH, z: CENTER_Z, turn: -Math.PI / 2 },
  { x: 0, z: CENTER_Z - BELFRY_HALF_WIDTH, turn: Math.PI },
];

// [height, radius] from the crown down to the lip and just inside it
// prettier-ignore
const BELL_PROFILE = [
  [17.95, 0.02], [17.93, 0.14], [17.8, 0.2], [17.3, 0.27], [16.95, 0.4], [16.9, 0.44], [16.92, 0.4],
];

const SPIRE = [
  [[0, 18.9, CENTER_Z], 1.95],
  [[0, 19.5, CENTER_Z], 1.5],
  [[0, 20.6, CENTER_Z], 1.14],
  [[0, 29.5, CENTER_Z], 0.06],
];

const SPIRE_SNOW = [
  [[-0.02, 18.95, CENTER_Z + 0.02], 1.99],
  [[-0.03, 19.45, CENTER_Z + 0.04], 1.56],
  [[-0.02, 19.7, CENTER_Z + 0.03], 1.38],
];

function addClockHand(face, z, turn, width, length) {
  face.within(transform(0, CLOCK_HEIGHT, z, 0, 0, turn), (hand) =>
    hand.box('goods', CLOCK_BLACK, width, length, 0.012),
  );
}

function addClock(face) {
  const y = CLOCK_HEIGHT;
  face.cylinder('paint', WHITE_TRIM, 1.02, 1.02, 0.1, 0, y, 0, 40, 0, Math.PI / 2);
  face.cylinder('goods', '#efe6d0', 0.88, 0.88, 0.03, 0, y, 0.09, 40, 0, Math.PI / 2);
  face.torus('brass', '#c79a48', 0.9, 0.035, 0, y, 0.12, 0, 0, 40);
  for (let hour = 0; hour < 12; hour++) {
    const angle = (hour * Math.PI) / 6;
    const isQuarter = hour % 3 === 0;
    const markLength = isQuarter ? 0.22 : 0.14;
    const markX = Math.sin(angle) * 0.72;
    const markY = y + Math.cos(angle) * 0.72 - (isQuarter ? 0.11 : 0.07);
    face.box('goods', CLOCK_BLACK, 0.045, markLength, 0.012, markX, markY, 0.125);
  }
  addClockHand(face, 0.135, 0.62, 0.05, 0.5);
  addClockHand(face, 0.15, -1.3, 0.035, 0.72);
}

function addTowerWall(kit, face, { hasClock, hasWindow }) {
  const { wall, corniceProfile, icicles } = kit;
  wall(face, 'clap', WHITE_CLAPBOARD, -HALF_WIDTH, HALF_WIDTH, 0.6, 15);
  for (const side of [-1, 1]) {
    face.box('paint', WHITE_TRIM, 0.34, 14.4, 0.09, side * 1.8, 0.62, 0.03);
  }
  for (const bandY of [6.3, 10.4]) {
    face.box('paint', WHITE_TRIM, 3.9, 0.34, 0.1, 0, bandY, 0.03);
    face.moulding('paint', WHITE_TRIM, 4.1, corniceProfile(0.6, 0.6), 0, bandY + 0.32, 0.05);
    face.snowDrift(4.1, 0.3, 0.1, 0, bandY + 0.57, 0.2);
  }
  face.moulding('paint', WHITE_TRIM, 4.3, corniceProfile(1.15, 1.2), 0, 14.7, 0.02);
  face.snowDrift(4.5, 0.55, 0.2, 0, 15.2, 0.28);
  icicles(face, -2.1, 2.1, 14.85, 0.5, 0.6);
  if (hasClock) {
    addClock(face);
  }
  if (hasWindow) {
    addLancetWindow(face, {
      x: 0,
      y: 7.2,
      width: 0.7,
      height: 2.3,
      picture: STAR_WINDOW,
      brightness: 1.1,
    });
  }
}

/**
 * One side of the belfry: a wall with a louvered opening.
 */
function addBelfryWall(kit, face) {
  const { wall, corniceProfile } = kit;
  const opening = [-0.72, 0.72, 0.7, 3, 0.3]; // left, right, bottom, top, depth
  const halfWidth = BELFRY_HALF_WIDTH;
  wall(face, 'clap', WHITE_CLAPBOARD, -halfWidth, halfWidth, 0, 3.5, [opening]);
  for (const side of [-1, 1]) {
    face.box('paint', WHITE_TRIM, 0.26, 3.5, 0.1, side * 1.34, 0, 0.02);
    face.box('paint', WHITE_TRIM, 0.1, 2.35, 0.1, side * 0.76, 0.68, 0.03);
  }
  for (let i = 0; i < 3; i++) {
    face.box('paint', '#cfc8ba', 1.44, 0.05, 0.14, 0, 0.85 + i * 0.16, -0.1, 0, 0.6);
  }
  face.box('paint', WHITE_TRIM, 1.7, 0.1, 0.18, 0, 0.6, 0.05);
  face.snowDrift(1.6, 0.2, 0.08, 0, 0.69, 0.06);
  face.box('paint', WHITE_TRIM, 1.62, 0.12, 0.12, 0, 3, 0.03);
  face.moulding('paint', WHITE_TRIM, 3.2, corniceProfile(0.85, 0.9), 0, 3.45, 0.02);
}

function addBell(tower) {
  tower.lathe('brass', '#b08440', BELL_PROFILE, 24, transform(0, 0, CENTER_Z));
  tower.box('oak', '#7a5a3c', 2.6, 0.16, 0.16, 0, 17.95, CENTER_Z);
  tower.sphere('glow', new THREE.Color(5, 2.8, 1.1), 0.05, 0.5, 17.5, CENTER_Z);
}

function addSpire(tower) {
  tower.box('slate', '#fff', 3.1, 0.1, 3.1, 0, 18.82, CENTER_Z);
  tower.loft('slate', '#fff', SPIRE, 8);
  tower.loft('snow', SNOW_COLOR, SPIRE_SNOW, 8);
  // cross
  tower.box('brass', BRASS, 0.08, 1.5, 0.08, 0, 29.4, CENTER_Z);
  tower.box('brass', BRASS, 0.72, 0.08, 0.08, 0, 30.3, CENTER_Z);
  tower.sphere('brass', BRASS, 0.13, 0, 29.5, CENTER_Z);
}

/**
 * Adds the square clock tower, the belfry on top of it and the spire. The front face is at z = 0.
 */
export function addChurchTower(kit, tower) {
  for (const towerWall of TOWER_WALLS) {
    const { x, z, turn } = towerWall;
    tower.within(transform(x, 0, z, turn), (face) => addTowerWall(kit, face, towerWall));
  }
  tower.box('slate', '#fff', 3.9, 0.1, 3.9, 0, 15, CENTER_Z);
  tower.snowDrift(3.9, 3.9, 0.24, 0, 15.1, CENTER_Z);
  for (const { x, z, turn } of BELFRY_WALLS) {
    tower.within(transform(x, BELFRY_FLOOR, z, turn), (face) => addBelfryWall(kit, face));
  }
  addBell(tower);
  addSpire(tower);
}
