import * as THREE from 'three';
import { captureReflections } from '../scene/captureReflections.js';

const WOODS_START_Z = -76;

/**
 * What windows, brass and ice reflect: one look around from the middle of town, and one from the woods.
 */
export function createReflections({
  renderer,
  scene,
  sky,
  moon,
  town,
  horse,
  carriage,
  townsfolk,
  lampLight,
}) {
  // Whatever moves would leave a frozen copy of itself in the reflections
  const movingThings = [
    town.snowfall,
    horse.group,
    carriage.group,
    carriage.foreCarriage,
    ...townsfolk.all.map((person) => person.group),
  ];

  function capture(x, y, z, size) {
    moon.follow(x, z);
    lampLight.lightNear(x, z);
    town.cull(z);
    sky.position.set(x, 0, z);
    renderer.shadowMap.needsUpdate = true;
    return captureReflections(renderer, scene, movingThings, new THREE.Vector3(x, y, z), size);
  }

  const showTown = capture(0, 3.2, -8, 512);
  // The woods are captured with the town's reflections in place
  showTown();
  const showWoods = capture(12, 4.2, -122, 256);

  let isInWoods = null;

  /**
   * Switches between the two as the camera leaves or enters town.
   */
  function update(cameraZ) {
    const wasInWoods = isInWoods;
    isInWoods = cameraZ < WOODS_START_Z;
    if (isInWoods !== wasInWoods) {
      const show = isInWoods ? showWoods : showTown;
      show();
    }
  }

  return { update };
}
