import * as THREE from 'three';
import { clamp, lerp } from '../core/math.js';
import { ROAD_END_Z, roadX } from '../core/road.js';
import { BRIDGE, creekZ } from '../country/country.js';
import { CURB_X } from '../town/town.js';
import { isAtBridge, surfaceHeight } from './roadSurface.js';

// The ground the carriage can reach, in square cells
const LEFT = -46;
const RIGHT = 62;
const NEAR = 40;
const FAR = ROAD_END_Z - 4;
const CELL = 0.3; // meters
const COLUMNS = Math.round((RIGHT - LEFT) / CELL);
const ROWS = Math.round((NEAR - FAR) / CELL);

// Where the carriage may not go, whether or not something stands there
const STREET_END_Z = -44.5; // up to here the curbs keep it on the road
const TOWN_HALL_STEP_Z = 34.8; // the street ends here on the other side
const FARTHEST_FROM_ROAD = 40;
const CREEK_BANK = 6.8;
const TURN_BACK_Z = ROAD_END_Z + 10;

// Heights above the snow, in meters: what the carriage bumps into, and what hides it from the camera
const LOW = [0.4, 2.3];
const TALL = [2.5, 4.4];
// Too thin to hide anything
const THIN_MATERIALS = /iron|brass|bark|oak|snow|ice|glow|cloth/;

const HEIGHT_SPACING = 2; // meters between the places where the height of the ground is looked up
const TRUNK_SHARE = 0.55; // how much of a fir's reach is too thick to push through
const BOUGH_SHARE = 1.05; // and to see through
const SMALL_FIR_REACH = 1; // the camera looks over these
const PERSON_RADIUS = 0.5;

const columnAt = (x) => (x - LEFT) / CELL;
const rowAt = (z) => (NEAR - z) / CELL;

/**
 * Finds everything a carriage could run into, by looking at what has been built.
 *
 * `clearance(x, z)` is the distance in meters to the nearest obstacle, and `slope(x, z)` the direction [x, z] away
 * from it. `isHidden(x, z)` tells whether something taller than the carriage stands there.
 */
export function findObstacles({ town, townsfolk }) {
  const low = new Uint8Array(COLUMNS * ROWS);
  const tall = new Uint8Array(COLUMNS * ROWS);
  markForbiddenGround(low);
  const groundBelow = sampleGround();
  town.town.traverse((mesh) => {
    if (mesh.isMesh) {
      markMesh(mesh.geometry, groundBelow, low, THIN_MATERIALS.test(mesh.name) ? null : tall);
    }
  });
  for (const { x, z, reach } of town.trees) {
    markCircle(low, x, z, reach * TRUNK_SHARE);
    if (reach > SMALL_FIR_REACH) {
      markCircle(tall, x, z, reach * BOUGH_SHARE);
    }
  }
  for (const model of town.models) {
    markModel(low, model);
  }
  for (const person of townsfolk.all) {
    if (!townsfolk.walkers.includes(person)) {
      const { x, z } = person.group.position;
      markCircle(low, x, z, PERSON_RADIUS);
    }
  }

  const distances = distancesToMarked(low);

  function clearance(x, z) {
    const column = clamp(columnAt(x) - 0.5, 0, COLUMNS - 1.001);
    const row = clamp(rowAt(z) - 0.5, 0, ROWS - 1.001);
    const [i, j] = [Math.floor(column), Math.floor(row)];
    const at = j * COLUMNS + i;
    return lerp(
      lerp(distances[at], distances[at + 1], column - i),
      lerp(distances[at + COLUMNS], distances[at + COLUMNS + 1], column - i),
      row - j,
    );
  }

  function slope(x, z) {
    const towardX = clearance(x + CELL, z) - clearance(x - CELL, z);
    const towardZ = clearance(x, z + CELL) - clearance(x, z - CELL);
    const length = Math.hypot(towardX, towardZ) || 1;
    return [towardX / length, towardZ / length];
  }

  function isHidden(x, z) {
    const [i, j] = [Math.floor(columnAt(x)), Math.floor(rowAt(z))];
    return i >= 0 && i < COLUMNS && j >= 0 && j < ROWS && tall[j * COLUMNS + i] === 1;
  }

  return { clearance, slope, isHidden };
}

function mark(cells, x, z) {
  const [i, j] = [Math.floor(columnAt(x)), Math.floor(rowAt(z))];
  if (i >= 0 && i < COLUMNS && j >= 0 && j < ROWS) {
    cells[j * COLUMNS + i] = 1;
  }
}

function markCircle(cells, x, z, radius) {
  for (let dz = -radius; dz <= radius; dz += CELL * 0.7) {
    const reach = Math.sqrt(radius * radius - dz * dz);
    for (let dx = -reach; dx <= reach; dx += CELL * 0.7) {
      mark(cells, x + dx, z + dz);
    }
  }
}

/**
 * The pavements, the town hall, the creek, and the far edges of the world.
 */
function markForbiddenGround(cells) {
  for (let j = 0; j < ROWS; j++) {
    const z = NEAR - (j + 0.5) * CELL;
    for (let i = 0; i < COLUMNS; i++) {
      const x = LEFT + (i + 0.5) * CELL;
      const isPavement = z > STREET_END_Z && Math.abs(x) > CURB_X - 0.2;
      const isInCreek = Math.abs(z - creekZ(x)) < CREEK_BANK && !isAtBridge(x);
      const isTooFar = Math.abs(x - roadX(z)) > FARTHEST_FROM_ROAD || z < TURN_BACK_Z;
      const isTownHall = z > TOWN_HALL_STEP_Z;
      if (isPavement || isTownHall || isInCreek || isTooFar) {
        cells[j * COLUMNS + i] = 1;
      }
    }
  }
}

/**
 * Makes `groundBelow(x, z)`, a quick and rough height of the snow.
 */
function sampleGround() {
  const columns = Math.ceil((RIGHT - LEFT) / HEIGHT_SPACING) + 1;
  const rows = Math.ceil((NEAR - FAR) / HEIGHT_SPACING) + 1;
  const heights = new Float32Array(columns * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      heights[j * columns + i] = surfaceHeight(
        LEFT + i * HEIGHT_SPACING,
        NEAR - j * HEIGHT_SPACING,
      );
    }
  }
  return (x, z) => {
    if (isAtBridge(x) && Math.abs(z - BRIDGE.z) < BRIDGE.half + 0.5) {
      return BRIDGE.deck;
    }
    const i = Math.round((x - LEFT) / HEIGHT_SPACING);
    const j = Math.round((NEAR - z) / HEIGHT_SPACING);
    return heights[j * columns + i];
  };
}

/**
 * Marks the cells under every triangle at the height of the carriage, and just above it.
 */
function markMesh(geometry, groundBelow, low, tall) {
  const positions = geometry.attributes.position.array;
  const indices = geometry.index.array;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3;
    const b = indices[i + 1] * 3;
    const c = indices[i + 2] * 3;
    const [ax, az] = [positions[a], positions[a + 2]];
    if (ax <= LEFT || ax >= RIGHT || az >= STREET_END_Z || az <= FAR) {
      continue;
    }
    const ground = groundBelow(ax, az);
    const [ay, by, cy] = [positions[a + 1], positions[b + 1], positions[c + 1]];
    const bottom = Math.min(ay, by, cy) - ground;
    const top = Math.max(ay, by, cy) - ground;
    const isLow = bottom < LOW[1] && top > LOW[0];
    const isTall = tall && bottom < TALL[1] && top > TALL[0];
    if (isLow) {
      markTriangle(low, positions, a, b, c, ground + LOW[0], ground + LOW[1]);
    }
    if (isTall) {
      markTriangle(tall, positions, a, b, c, ground + TALL[0], ground + TALL[1]);
    }
  }
}

function markTriangle(cells, positions, a, b, c, bottom, top) {
  const [ax, ay, az] = [positions[a], positions[a + 1], positions[a + 2]];
  const [ux, uy, uz] = [positions[b] - ax, positions[b + 1] - ay, positions[b + 2] - az];
  const [vx, vy, vz] = [positions[c] - ax, positions[c + 1] - ay, positions[c + 2] - az];
  const size = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz));
  const steps = Math.ceil(size / (CELL * 0.8));
  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j <= steps - i; j++) {
      const [u, v] = [i / steps, j / steps];
      const y = ay + uy * u + vy * v;
      if (y >= bottom && y <= top) {
        mark(cells, ax + ux * u + vx * v, az + uz * u + vz * v);
      }
    }
  }
}

function markModel(cells, model) {
  model.geometry.computeBoundingBox();
  const box = new THREE.Box3();
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < model.count; i++) {
    model.getMatrixAt(i, matrix);
    box.copy(model.geometry.boundingBox).applyMatrix4(matrix);
    for (let z = box.min.z; z <= box.max.z; z += CELL * 0.8) {
      for (let x = box.min.x; x <= box.max.x; x += CELL * 0.8) {
        mark(cells, x, z);
      }
    }
  }
}

/**
 * For every cell, the distance in meters to the nearest marked one. Two sweeps, each passing distances on to
 * the neighbors ahead.
 */
function distancesToMarked(cells) {
  const distances = new Float32Array(cells.length);
  for (let i = 0; i < cells.length; i++) {
    distances[i] = cells[i] ? 0 : 1e3;
  }
  const straight = CELL;
  const diagonal = CELL * Math.SQRT2;
  const sweep = (step) => {
    const first = step > 0 ? COLUMNS + 1 : cells.length - COLUMNS - 2;
    for (let i = first; i >= COLUMNS && i < cells.length - COLUMNS; i += step) {
      distances[i] = Math.min(
        distances[i],
        distances[i - step] + straight,
        distances[i - step * COLUMNS] + straight,
        distances[i - step * (COLUMNS + 1)] + diagonal,
        distances[i - step * (COLUMNS - 1)] + diagonal,
      );
    }
  };
  sweep(1);
  sweep(-1);
  return distances;
}
