import { uniforms } from '../core/uniforms.js';

// The shaders light the scene with a fixed list of lamps. The street gets all but the last one,
// which belongs to the carriage.
const STREET_LAMP_COUNT = 17;
const CARRIAGE_LAMP = 17;
const SNOWFALL_LAMP_COUNT = 4;

const STREET_LAMP_POWER = 30;
const CARRIAGE_LAMP_POWER = 4.6;

/**
 * Chooses which lamps light the scene: always the ones nearest to where you are looking.
 *
 * Each street lamp is `[x, y, z, brightness]`, with brightness 1 when left out.
 */
export function createLampLight({ ride, camera, carriage, streetLamps, snowfall }) {
  const nearestFirst = streetLamps.slice();
  let sortedForX = 1e9;
  let sortedForZ = 0;

  function lightNear(x, z) {
    if (Math.hypot(x - sortedForX, z - sortedForZ) < 1.5) {
      return;
    }
    sortedForX = x;
    sortedForZ = z;
    nearestFirst.sort((a, b) => Math.hypot(a[0] - x, a[2] - z) - Math.hypot(b[0] - x, b[2] - z));
    for (let i = 0; i < STREET_LAMP_COUNT; i++) {
      const slot = uniforms.lamps.value[i];
      const lamp = nearestFirst[i];
      if (lamp) {
        const [lampX, lampY, lampZ, brightness = 1] = lamp;
        slot.set(lampX, lampY, lampZ, STREET_LAMP_POWER * brightness);
      } else {
        slot.w = 0;
      }
    }
  }

  /**
   * Moves the flickering light of the carriage lamps along with the carriage.
   */
  function carryCarriageLamp() {
    const { x, z } = carriage.group.position;
    const heading = ride.carriageHeading;
    const flicker = 1 + 0.04 * Math.sin(ride.time * 13) + 0.03 * Math.sin(ride.time * 7.3);
    uniforms.lamps.value[CARRIAGE_LAMP].set(
      x - Math.sin(heading) * 1.25,
      1.55,
      z - Math.cos(heading) * 1.25,
      CARRIAGE_LAMP_POWER * flicker,
    );
  }

  /**
   * Lets the few bright lamps nearest the camera shine on the falling snow.
   */
  function lightSnowfall() {
    const { x, z } = camera.position;
    const nearest = uniforms.lamps.value
      .filter((lamp) => lamp.w > 5)
      .sort((a, b) => (a.x - x) ** 2 + (a.z - z) ** 2 - (b.x - x) ** 2 - (b.z - z) ** 2);
    const slots = snowfall.material.uniforms.lamps.value;
    for (let i = 0; i < SNOWFALL_LAMP_COUNT; i++) {
      slots[i].copy(nearest[i]);
    }
  }

  return { lightNear, carryCarriageLamp, lightSnowfall };
}
