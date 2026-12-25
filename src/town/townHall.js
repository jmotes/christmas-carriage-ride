import * as THREE from 'three';
import { transform } from '../core/math.js';
import { gableGeometry } from '../geometry/shapes.js';
import { corniceProfile, wall } from './buildingParts.js';
import { QUARTER_TURN } from './layout.js';
import { WINDOW_CAP } from './sashWindow.js';

const STONE = '#a59b87';
const WINDOW_WIDTH = 1.2;
const WINDOW_HEIGHT = 2.4;
const WINDOW_COLUMNS_X = [-7.4, -4.9, 4.9, 7.4];
const WINDOW_SILLS_Y = [1.2, 5.2];

// [height, radius]
const COLUMN_PROFILE = [
  [0.5, 0.42],
  [0.7, 0.42],
  [0.75, 0.34],
  [4, 0.33],
  [7.4, 0.28],
  [7.5, 0.38],
  [7.8, 0.4],
];

/**
 * The town hall across the street behind the start, which closes the view that way.
 */
export const addTownHall = (kit) =>
  kit.placeAt(0, 37.5, Math.PI, (batch) => drawTownHall(batch, kit), 0.1);

function drawTownHall(batch, { sashWindow }) {
  const windows = WINDOW_SILLS_Y.flatMap((sill) => WINDOW_COLUMNS_X.map((x) => ({ x, sill })));
  const holes = windows.map(({ x, sill }) => [
    x - WINDOW_WIDTH / 2,
    x + WINDOW_WIDTH / 2,
    sill,
    sill + WINDOW_HEIGHT,
  ]);
  wall(batch, 'brickA', '#fff', -9.4, 9.4, 0, 9.6, holes);
  for (const { x, sill } of windows) {
    const options = { on: 1.1, cap: WINDOW_CAP.arched, stone: STONE };
    sashWindow(batch, x, sill, WINDOW_WIDTH, WINDOW_HEIGHT, options);
  }
  batch.moulding('stone', STONE, 18.9, corniceProfile(1.6, 1.6), 0, 9, 0);
  batch.snowDrift(18.8, 0.8, 0.3, 0, 9.7, 0.35);
  addPortico(batch);
  const doorLight = new THREE.Color(1.2, 0.4, 1);
  batch.panel('room', doorLight, 1.8, 3, 0, 0.6, 0.02, [-0.9, 0.1, 1.8, 3]);
}

/**
 * Four columns on a step, holding up a gable.
 */
function addPortico(batch) {
  batch.box('stone', STONE, 7, 0.5, 2.6, 0, 0, 1.2);
  for (let i = 0; i < 4; i++) {
    batch.lathe('stone', '#b5ab96', COLUMN_PROFILE, 18, transform(-2.7 + i * 1.8, 0, 2));
  }
  batch.box('stone', STONE, 6.6, 0.6, 1.2, 0, 7.8, 1.9);
  const gable = gableGeometry(1.3, 1.5, 6.8);
  batch.add('stone', gable, STONE, transform(0, 8.4, 1.9, QUARTER_TURN));
}
