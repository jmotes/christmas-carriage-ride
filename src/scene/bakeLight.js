import * as THREE from 'three';
import { LIGHT_GRID, setLightGrid, uniforms } from '../core/uniforms.js';
import { POINT_VALUES, fillWalledInPoints, packGrid } from './bakeGrid.js';
import { prepareScene } from './bakeScene.js';
import { POINTS_PER_BATCH, createViewer } from './bakeViews.js';

const BATCHES_PER_PAUSE = 8;

/**
 * Works out the baked light grid, puts it to use and returns it as half floats, ready to save.
 *
 * Looks out from every grid point in six directions and records the light arriving there; each extra bounce does
 * so again with the scene lit by the grid from before. Takes a minute or two, so only the page in `tools/` runs it.
 * `lamps` are [x, y, z, strength?], `woods` are trees as { x, y, z, r, h }; `onStep(bounce, progress)` reports.
 */
export async function bakeLight(
  renderer,
  scene,
  sky,
  { bounces = 2, onStep, lamps = [], woods = [] } = {},
) {
  const restoreScene = prepareScene(scene, sky, lamps, woods);
  const restoreRenderer = prepareRenderer(renderer);
  const viewer = createViewer(renderer, scene, sky);
  const [countX, countY, countZ] = LIGHT_GRID.n;
  const pointCount = countX * countY * countZ;

  startFromDarkness();
  let grid;
  for (let bounce = 0; bounce < bounces; bounce++) {
    const points = new Float32Array(pointCount * POINT_VALUES);
    for (let start = 0; start < pointCount; start += POINTS_PER_BATCH) {
      viewer.measureBatch(points, start, Math.min(POINTS_PER_BATCH, pointCount - start));
      if (start % (POINTS_PER_BATCH * BATCHES_PER_PAUSE) === 0) {
        onStep?.(bounce, start / pointCount);
        // Lets the page draw its progress
        await new Promise((resolve) => setTimeout(resolve));
      }
    }
    fillWalledInPoints(points);
    grid = packGrid(points);
    setLightGrid(grid);
  }

  viewer.dispose();
  restoreRenderer();
  restoreScene();
  return grid;
}

/**
 * Empties the grid, so that only lamps and glowing things give light in the first bounce.
 */
function startFromDarkness() {
  for (const name of ['g0', 'gx', 'gy', 'gz']) {
    const black = new THREE.Data3DTexture(new Float32Array(4), 1, 1, 1);
    black.type = THREE.FloatType;
    black.needsUpdate = true;
    uniforms[name].value = black;
  }
}

/**
 * Makes the renderer record plain light values. Returns a function that sets it back.
 */
function prepareRenderer(renderer) {
  const { toneMapping, autoClear } = renderer;
  const { autoUpdate } = renderer.shadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.autoClear = false;
  renderer.shadowMap.autoUpdate = false;
  return () => {
    renderer.toneMapping = toneMapping;
    renderer.autoClear = autoClear;
    renderer.shadowMap.autoUpdate = autoUpdate;
    renderer.setRenderTarget(null);
  };
}
