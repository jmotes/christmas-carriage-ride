import * as THREE from 'three';
import { IS_OPEN, LIGHT_VALUES, POINT_VALUES, gridPointPosition } from './bakeGrid.js';

/**
 * How many grid points are drawn before their pictures are read back.
 */
export const POINTS_PER_BATCH = 60;

const FACE_PIXELS = 12;
const BRIGHTEST = 8; // caps single bright pixels, which would show up as blotches

// Share of the view that has to show the front of things for a point to count as in the open
const OPEN_SHARE = 0.74;

// The six ways to look, each with the direction that is up in its picture
const FACES = [
  { direction: [1, 0, 0], up: [0, 1, 0] },
  { direction: [-1, 0, 0], up: [0, 1, 0] },
  { direction: [0, 1, 0], up: [0, 0, 1] },
  { direction: [0, -1, 0], up: [0, 0, 1] },
  { direction: [0, 0, 1], up: [0, 1, 0] },
  { direction: [0, 0, -1], up: [0, 1, 0] },
];

// The pictures of one batch share a target: a column of six for each point
const TARGET_WIDTH = POINTS_PER_BATCH * FACE_PIXELS;
const TARGET_HEIGHT = FACES.length * FACE_PIXELS;

/**
 * Returns `measureBatch(points, start, count)`, which looks out from `count` grid points and writes the light
 * arriving at each into `points`, laid out as described in `bakeGrid.js`.
 */
export function createViewer(renderer, scene, sky) {
  const target = new THREE.WebGLRenderTarget(TARGET_WIDTH, TARGET_HEIGHT, {
    type: THREE.FloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  });
  const pixels = new Float32Array(TARGET_WIDTH * TARGET_HEIGHT * 4);
  const camera = new THREE.PerspectiveCamera(90, 1, 0.03, 1200);
  const rotations = FACES.map(({ direction, up }) => {
    camera.up.set(...up);
    camera.lookAt(...direction);
    return camera.quaternion.clone();
  });
  const rays = makeRays(rotations);

  function clearTarget() {
    target.viewport.set(0, 0, TARGET_WIDTH, TARGET_HEIGHT);
    target.scissorTest = false;
    renderer.setRenderTarget(target);
    renderer.clear();
  }

  function drawViews(position, column) {
    camera.position.copy(position);
    sky.position.copy(position);
    rotations.forEach((rotation, face) => {
      camera.quaternion.copy(rotation);
      target.viewport.set(column * FACE_PIXELS, face * FACE_PIXELS, FACE_PIXELS, FACE_PIXELS);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    });
  }

  function measureBatch(points, start, count) {
    clearTarget();
    for (let column = 0; column < count; column++) {
      const position = gridPointPosition(start + column);
      // Left black, a point counts as walled in
      if (!isDeepInsideHouses(position)) {
        drawViews(position, column);
      }
    }
    renderer.readRenderTargetPixels(target, 0, 0, TARGET_WIDTH, TARGET_HEIGHT, pixels);
    for (let column = 0; column < count; column++) {
      addUpLight(pixels, column, rays, points, (start + column) * POINT_VALUES);
    }
  }

  return { measureBatch, dispose: () => target.dispose() };
}

const isDeepInsideHouses = ({ x, y, z }) => Math.abs(x) > 9.6 && z > -42 && y < 10;

/**
 * Lists the pixels of a point's six pictures: where in the column each one is, which way it looks and how much of
 * the view it covers. Pixels near the corners of a picture cover less.
 */
function makeRays(rotations) {
  const list = [];
  let totalWeight = 0;
  rotations.forEach((rotation, face) => {
    for (let y = 0; y < FACE_PIXELS; y++) {
      for (let x = 0; x < FACE_PIXELS; x++) {
        const u = ((x + 0.5) / FACE_PIXELS) * 2 - 1;
        const v = ((y + 0.5) / FACE_PIXELS) * 2 - 1;
        const weight = Math.pow(1 + u * u + v * v, -1.5);
        const direction = new THREE.Vector3(u, v, -1).normalize().applyQuaternion(rotation);
        list.push({ x, y: face * FACE_PIXELS + y, weight, direction });
        totalWeight += weight;
      }
    }
  });
  return { list, totalWeight };
}

function addUpLight(pixels, column, rays, points, point) {
  let openWeight = 0;
  for (const { x, y, weight, direction } of rays.list) {
    const pixel = (y * TARGET_WIDTH + column * FACE_PIXELS + x) * 4;
    // The bake materials draw the back of a surface, seen only from inside a wall, with alpha 0
    const isFront = pixels[pixel + 3];
    if (!isFront) {
      continue;
    }
    openWeight += weight;
    for (let channel = 0; channel < 3; channel++) {
      const light = Math.min(pixels[pixel + channel], BRIGHTEST) * weight;
      points[point + channel] += light;
      points[point + 3 + channel] += light * direction.x;
      points[point + 6 + channel] += light * direction.y;
      points[point + 9 + channel] += light * direction.z;
    }
  }
  points[point + IS_OPEN] = openWeight / rays.totalWeight > OPEN_SHARE ? 1 : 0;
  for (let k = 0; k < LIGHT_VALUES; k++) {
    points[point + k] *= (k < 3 ? Math.PI : 2 * Math.PI) / rays.totalWeight;
  }
}
