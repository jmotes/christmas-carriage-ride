import * as THREE from 'three';
import { clamp } from '../core/math.js';
import { IS_LITE } from '../core/device.js';
import { uniforms } from '../core/uniforms.js';

/**
 * Draws the ride, one frame at a time. `advance` moves the horse and carriage and runs first in every frame.
 */
export function createFrameLoop({
  ride,
  stage: { scene, camera, sky, moon },
  town,
  renderer,
  finishPass,
  resolution,
  advance,
  cameras,
  performers,
  soundscape,
  tracks,
  routeMarker,
  lampLight,
  reflections,
}) {
  const cameraDirection = new THREE.Vector3();
  let lastTime = 0; // seconds

  /**
   * Draws the frame for a browser timestamp in milliseconds, and returns the seconds since the one before.
   */
  function drawFrame(timestamp) {
    const frameTime = timestamp / 1000 - lastTime;
    lastTime = timestamp / 1000;
    const dt = clamp(frameTime, 0.001, 0.05);
    ride.time += dt;
    // Wraps every hour, because shaders lose precision with large numbers
    uniforms.time.value = ride.time % 3600;

    advance(dt);
    cameras.update(dt);
    camera.updateMatrixWorld();
    performers.update(dt);
    soundscape.update(dt);
    tracks.press();
    routeMarker.update(ride.routeIndex);
    moveSurroundings();

    // Small devices redraw the shadows only every third frame
    if (!IS_LITE || resolution.framesSinceChange % 3 === 0) {
      renderer.shadowMap.needsUpdate = true;
    }
    finishPass.render(scene, camera);
    resolution.countFrame();
    return frameTime;
  }

  /**
   * Brings sky, moonlight, lamps and reflections along with the camera.
   */
  function moveSurroundings() {
    const { x, z } = camera.position;
    sky.position.copy(camera.position);
    camera.getWorldDirection(cameraDirection);
    moon.follow(x + cameraDirection.x * 12, z + cameraDirection.z * 12);
    lampLight.lightNear(x + cameraDirection.x * 14, z + cameraDirection.z * 14);
    town.cull(z);
    reflections.update(z);
    lampLight.lightSnowfall();
  }

  function animate(timestamp) {
    requestAnimationFrame(animate);
    resolution.adapt(drawFrame(timestamp));
  }

  /**
   * Draws every frame from now on.
   */
  function start() {
    requestAnimationFrame((timestamp) => {
      lastTime = timestamp / 1000;
      animate(timestamp);
    });
  }

  /**
   * Draws `count` frames of `dt` seconds at once, for debugging.
   */
  function step(count, dt = 1 / 60) {
    for (let i = 0; i < count; i++) {
      lastTime = 0;
      drawFrame(dt * 1000);
    }
  }

  return { drawFrame, start, step };
}
