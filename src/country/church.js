import { transform } from '../core/math.js';
import { gableGeometry } from '../geometry/shapes.js';
import { addChurchEntrance } from './churchEntrance.js';
import { addChurchTower } from './churchTower.js';
import { DRESSED_STONE, WHITE_CLAPBOARD, WHITE_TRIM } from './colors.js';
import { addLancetWindow } from './lancetWindow.js';
import { CHURCH } from './places.js';
import { CANDLE_WINDOW, STAR_WINDOW } from './stainedGlass.js';

// The nave is 10 m wide and 16 m long, its front at z = 0 and its ridge running back along z.
const WALL_BOTTOM = 0.6;
const WALL_TOP = 6.6;
const HALF_WIDTH = 5;
const HALF_LENGTH = 8;
const RIDGE_RISE = 5;
const ROOF_SLOPE_LENGTH = 7.75;

function addFoundation(church) {
  church.box('rubble', '#fff', 10.3, 0.75, 16.2, 0, -0.15, -HALF_LENGTH);
  church.box('stone', DRESSED_STONE, 10.44, 0.09, 16.34, 0, 0.58, -HALF_LENGTH);
}

/**
 * One long wall with its five windows, seen from outside with x running along the nave.
 */
function addSideWall(kit, wallFrame) {
  const { wall, corniceProfile, icicles } = kit;
  wall(wallFrame, 'clap', WHITE_CLAPBOARD, -HALF_LENGTH, HALF_LENGTH, WALL_BOTTOM, WALL_TOP);
  for (let i = -2; i <= 2; i++) {
    const picture = i % 2 === 0 ? STAR_WINDOW : CANDLE_WINDOW;
    addLancetWindow(wallFrame, { x: i * 3, y: 1.75, width: 1.05, height: 3.6, picture });
  }
  for (let i = 0; i < 6; i++) {
    const x = -7.5 + i * 3;
    wallFrame.box('paint', WHITE_TRIM, 0.3, WALL_TOP - 0.7, 0.09, x, 0.62, 0.03);
    wallFrame.box('paint', WHITE_TRIM, 0.4, 0.14, 0.16, x, WALL_TOP - 0.55, 0.04);
  }
  wallFrame.box('paint', WHITE_TRIM, 16, 0.5, 0.1, 0, WALL_TOP - 0.36, 0.03);
  const cornice = corniceProfile(0.9, 0.8);
  wallFrame.moulding('paint', WHITE_TRIM, 16.3, cornice, 0, WALL_TOP + 0.1, 0.05);
  icicles(wallFrame, -HALF_LENGTH, HALF_LENGTH, WALL_TOP + 0.14, 0.45, 0.5);
}

function addWalls(kit, church) {
  const { wall } = kit;
  const addEndWall = (z) =>
    wall(church, 'clap', WHITE_CLAPBOARD, -HALF_WIDTH, HALF_WIDTH, WALL_BOTTOM, WALL_TOP, [], z);
  addEndWall(0);
  addEndWall(-16);
  for (const side of [-1, 1]) {
    church.within(
      transform(side * HALF_WIDTH, 0, -HALF_LENGTH, side * (Math.PI / 2)),
      (wallFrame) => addSideWall(kit, wallFrame),
    );
  }
  for (const side of [-1, 1]) {
    church.box('paint', WHITE_TRIM, 0.42, WALL_TOP - 0.6, 0.1, side * 4.8, 0.62, 0.03);
  }
  church.box('paint', WHITE_TRIM, 10, 0.5, 0.1, 0, WALL_TOP - 0.36, 0.03);
}

function addRoof(church) {
  const gable = gableGeometry(16, RIDGE_RISE, 10);
  church.add('clap', gable, WHITE_CLAPBOARD, transform(0, WALL_TOP, -HALF_LENGTH, Math.PI / 2));

  const pitch = Math.atan2(RIDGE_RISE, HALF_WIDTH);
  const length = ROOF_SLOPE_LENGTH;
  for (const side of [-1, 1]) {
    church.within(transform(0, WALL_TOP + 5.05, -HALF_LENGTH, side * (Math.PI / 2)), (ridge) =>
      ridge.within(transform(0, 0, 0, 0, pitch), (slope) => {
        slope.box('slate', '#fff', 16.9, 0.12, length, 0, 0, length / 2);
        slope.box('paint', WHITE_TRIM, 0.12, 0.34, length, 8.48, -0.2, length / 2);
        slope.box('paint', WHITE_TRIM, 0.12, 0.34, length, -8.48, -0.2, length / 2);
        slope.snowDrift(17, length * 0.5, 0.34, 0, 0.1, length * 0.27);
        slope.snowDrift(16.8, length * 0.46, 0.3, 0.1, 0.1, length * 0.77);
      }),
    );
  }
}

/**
 * Builds the white clapboard church with its tower and lit windows.
 */
export function buildChurch(kit) {
  kit.placeAt(
    CHURCH.x,
    CHURCH.z,
    CHURCH.ry,
    (church) => {
      addFoundation(church);
      addWalls(kit, church);
      addRoof(church);
      const frontWindow = { y: 1.75, width: 1.05, height: 3.3 };
      addLancetWindow(church, { x: -3.35, picture: STAR_WINDOW, ...frontWindow });
      addLancetWindow(church, { x: 3.35, picture: CANDLE_WINDOW, ...frontWindow });
      // the tower stands a little forward of the nave
      church.within(transform(0, 0, 1.3), (tower) => {
        addChurchTower(kit, tower);
        addChurchEntrance(kit, tower);
      });
      kit.chimney(church, 3.4, WALL_TOP + 1.2, -14.2, 4.6);
    },
    0.12,
  );
}
