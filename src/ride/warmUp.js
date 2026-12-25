import { loadedTextures } from '../core/assets.js';
import { letPageDraw } from '../core/wait.js';

const LONGEST_STEP = 40; // milliseconds of work before the page gets a turn

/**
 * Hands every loaded picture to the graphics card, a few at a time. `onProgress` gets the share done, 0 to 1.
 */
export async function sendTexturesToGpu(renderer, onProgress) {
  const textures = loadedTextures();
  let stepStart = performance.now();
  for (const [i, texture] of textures.entries()) {
    renderer.initTexture(texture);
    if (performance.now() - stepStart > LONGEST_STEP) {
      onProgress((i + 1) / textures.length);
      await letPageDraw();
      stepStart = performance.now();
    }
  }
  onProgress(1);
}

/**
 * Compiles the shaders for everything in the scene without holding up the page.
 */
export async function compileShaders(renderer, finishPass, scene, camera) {
  // Shaders differ between drawing to the screen and to a texture, and the ride draws to a texture
  renderer.setRenderTarget(finishPass.sceneTarget);
  const compiled = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  await compiled;
}
