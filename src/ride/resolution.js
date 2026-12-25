import { lerp } from '../core/math.js';
import { IS_LITE } from '../core/device.js';
import { uniforms } from '../core/uniforms.js';

const MAX_PIXEL_RATIO = IS_LITE ? 1.3 : 1.6;
const MIN_SCALE = 0.55;
const SCALE_STEP = 0.15;

// Seconds per frame
const SLOW_FRAME = 0.0205;
const INTERRUPTED_FRAME = 0.25; // the tab was in the background, so the time says nothing

// Frames drawn after each change before the average counts
const FRAMES_TO_SETTLE = 100;

/**
 * Fits the picture to the window, and lowers its resolution on devices that cannot keep up.
 */
export function createResolution({ renderer, finishPass, camera }) {
  let scale = 1;
  let previousScale = 1;
  let averageFrameTime = 0.016;
  let averageBeforeDrop = 0; // 0 when the last check did not lower the resolution
  let isSettled = false;
  let framesSinceChange = 0;

  function fitToWindow() {
    const width = innerWidth;
    const height = innerHeight;
    if (!width || !height) {
      return;
    }
    const pixelRatio = Math.min(devicePixelRatio || 1, MAX_PIXEL_RATIO) * scale;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    finishPass.resize(width, height, pixelRatio);
    camera.aspect = width / height;
    camera.fov = width < height ? 62 : 48;
    camera.updateProjectionMatrix();
    // How many pixels one meter covers, one meter away; sizes snowflakes and candle flames
    uniforms.px.value = (height * pixelRatio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }

  /**
   * Lowers the resolution, but only while doing so helps: a browser that caps its refresh rate gains nothing from it.
   */
  function adapt(frameTime) {
    if (isSettled || frameTime >= INTERRUPTED_FRAME) {
      return;
    }
    averageFrameTime = lerp(averageFrameTime, frameTime, framesSinceChange < 40 ? 0.2 : 0.04);
    if (framesSinceChange <= FRAMES_TO_SETTLE) {
      return;
    }
    if (averageBeforeDrop && averageFrameTime > averageBeforeDrop * 0.93) {
      // The last step made no real difference, so take it back and stop trying
      scale = previousScale;
      fitToWindow();
      isSettled = true;
    } else if (averageFrameTime > SLOW_FRAME && scale > MIN_SCALE) {
      averageBeforeDrop = averageFrameTime;
      previousScale = scale;
      scale = Math.max(MIN_SCALE, scale - SCALE_STEP);
      fitToWindow();
      framesSinceChange = 0;
    } else {
      averageBeforeDrop = 0;
    }
  }

  addEventListener('resize', fitToWindow);
  fitToWindow();

  return {
    adapt,
    countFrame: () => framesSinceChange++,
    get framesSinceChange() {
      return framesSinceChange;
    },
    get scale() {
      return scale;
    },
    get averageFrameTime() {
      return averageFrameTime;
    },
  };
}
