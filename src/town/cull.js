import { IS_LITE } from '../core/device.js';
import { lerp, smoothstep } from '../core/math.js';

const HAZE_DISTANCE = 175;
const MODELS_END_Z = -110;

/**
 * Makes `cull(cameraZ)`, which leaves out what the haze hides and thins distant woods. With
 * `null` it shows everything.
 *
 * Each of the `stretches` has `userData` with `z0` and `z1`, its near and far end. Stretches of
 * woods also have `wild: true` and `n`, their full number of boughs.
 */
export const makeCull = (stretches, models) =>
  function cull(cameraZ) {
    for (const stretch of stretches) {
      if (cameraZ === null) {
        stretch.visible = true;
        continue;
      }
      const { z0, z1, wild, n } = stretch.userData;
      const distance = Math.max(0, cameraZ - z0, z1 - cameraZ);
      stretch.visible = distance < HAZE_DISTANCE;
      if (wild) {
        const share = lerp(1, 0.24, smoothstep(18, 95, distance));
        stretch.count = Math.ceil(n * share * (IS_LITE ? 0.8 : 1));
      }
    }
    for (const model of models) {
      model.visible = cameraZ === null || cameraZ > MODELS_END_Z;
    }
  };
