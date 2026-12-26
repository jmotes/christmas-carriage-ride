import * as THREE from 'three';
import { insideBridge } from './roadSurface.js';
import { ROUTE } from './route.js';

const STEP_LENGTH = 0.66;
const HALF_STANCE = 0.13; // from the line of the walk to each foot
const TOE_OUT = 0.12; // radians

// The ground of Main Street comes with its own wheel ruts; beyond this z they have to be drawn
const RUTS_START_Z = -44;
const OTHER_LANE = 3.2; // meters to the left

// Where people walked before you came: [x, z] points of each walk
// prettier-ignore
const WALKS = [
  // Along the sidewalks
  [[-5.9, 30], [-6.4, 16], [-6.9, 0], [-6.2, -18], [-6.9, -34], [-6.8, -43], [-7.4, -48]],
  [[-7.4, 28], [-7, 10], [-7.6, -4], [-7.2, -30], [-8, -47]],
  [[6.2, 32], [6.8, 14], [6.3, -4], [7, -20], [5.9, -29]],
  [[7.3, 26], [6.6, 4], [7.5, -14], [6.7, -34], [9.3, -49]],
  // Across the street
  [[-5.9, 9.4], [-3, 8.8], [2, 9.6], [6.5, 7.8]],
  [[6, -34.2], [2, -36], [-3, -41], [-7.6, -47.6]],
  // Around the square and on to the church
  [[9.2, -49.6], [4, -54], [0, -57.4], [-5, -55], [-7.2, -51.8]],
  [[-7.8, -53], [-9.6, -62], [-7, -72], [-2.6, -79], [-1.6, -86.2], [-4.6, -87.2], [-8.4, -88.9]],
  [[2, -84], [-1.2, -86.6], [-5, -88], [-8.2, -88.6]],
  [[-1.6, -87], [-1.8, -93], [-2.2, -99.4]],
  // In the yard of the cabin
  [[-4.6, -213], [-7.4, -215.6], [-10, -218.4]],
  [[-10.2, -218], [-8, -214.5], [-7.4, -219], [-8.4, -223]],
];

/**
 * Presses the tracks of everyone who passed before the ride began.
 */
export function pressEarlierTracks(tracks) {
  for (const walk of WALKS) {
    addWalk(tracks, walk);
  }
  addEarlierCarriages(tracks);
  tracks.press();
}

function addWalk(tracks, points) {
  const path = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const stepCount = Math.round(path.getLength() / STEP_LENGTH);
  for (let i = 0; i <= stepCount; i++) {
    const position = path.getPointAt(i / stepCount);
    const direction = path.getTangentAt(i / stepCount);
    const isRightFoot = i % 2 === 1;
    const side = isRightFoot ? HALF_STANCE : -HALF_STANCE;
    tracks.addBootprint(
      position.x - direction.z * side + Math.random() * 0.08,
      position.z + direction.x * side + Math.random() * 0.08,
      Math.atan2(-direction.x, -direction.z) + (isRightFoot ? -TOE_OUT : TOE_OUT),
    );
  }
}

function addEarlierCarriages(tracks) {
  for (let i = 40; i < ROUTE.length - 1; i++) {
    const { x, z, heading } = ROUTE[i];
    if (insideBridge(x, z) > 0.5) {
      continue;
    }
    if (z < RUTS_START_Z) {
      for (const side of [-0.8, 0.8]) {
        tracks.addWheelTrack(
          x + Math.cos(heading) * side,
          z - Math.sin(heading) * side,
          heading,
          0.26,
        );
      }
    }
    if (i % 4 === 0) {
      // In town every other pair of prints belongs to a horse going the other way
      const laneShift = z > RUTS_START_Z && i % 8 !== 0 ? OTHER_LANE : 0;
      for (const side of [-0.12, 0.14]) {
        tracks.addHoofprint(
          x + side + (Math.random() - 0.5) * 0.2 - laneShift,
          z + Math.random() * 0.5,
          heading + (Math.random() - 0.5) * 0.3,
        );
      }
    }
  }
}
