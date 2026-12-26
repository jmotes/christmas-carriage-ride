import * as THREE from 'three';
import { clamp, smoothstep } from '../core/math.js';
import { BELFRY, CABIN, creekZ } from '../country/country.js';
import { CHOIR } from '../town/town.js';
import { page } from './page.js';
import { insideBridge } from './roadSurface.js';
import { isDriving } from './state.js';

// Distances in meters, times in seconds
const CAROL_TITLE_DISTANCE = 42; // the title shows while the choir is this near
const BELL_MIN_CHOIR_DISTANCE = 30; // the church bell keeps quiet near the carolers
const BELL_MAX_DISTANCE = 130;
const BELL_INTERVAL = 26;
const BELL_STROKES = 4;
const BELL_STROKE_SPACING = 2600; // milliseconds
const FIRE_DISTANCE = 24;
const FIRE_CRACKLES_PER_SECOND = 5;

/**
 * Sets the volume and direction of every sound from where the camera is.
 */
export function createSoundscape({ ride, camera, carriage }) {
  const cameraDirection = new THREE.Vector3();
  const direction = new THREE.Vector3();
  let shownTitle = '';

  function update(dt) {
    const { sound } = ride;
    if (!sound) {
      return;
    }
    const choirDistance = camera.position.distanceTo(CHOIR);
    camera.getWorldDirection(cameraDirection);
    mixChoir(sound.choir, choirDistance);
    sound.harnessBells.setSpeed(isDriving(ride) ? Math.abs(ride.speed) : 0);
    mixWindAndCreek(sound.ambience);
    crackleFire(sound.ambience, dt);
    if (ride.playing && ride.time > ride.nextBellTime && choirDistance > BELL_MIN_CHOIR_DISTANCE) {
      ride.nextBellTime = ride.time + BELL_INTERVAL;
      ringChurchBell();
    }
    showCarolTitle(sound.choir, choirDistance);
  }

  function mixChoir(choir, distance) {
    direction.subVectors(CHOIR, camera.position).normalize();
    // At the cabin the carolers can still be heard from far away
    const minVolume = ride.ended ? 0.3 : 0.035;
    const minCutoff = ride.ended ? 2600 : 900;
    choir.mix(
      clamp(1.25 * Math.exp(-distance / 30), minVolume, 0.95),
      clamp(15000 * Math.exp(-distance / 24), minCutoff, 15000),
      panToward(direction) * smoothstep(2, 14, distance) * 0.75,
      0.16 + 0.3 * smoothstep(8, 50, distance),
    );
  }

  /**
   * Which side a direction lies on, from -1 (left) to 1 (right).
   */
  function panToward({ x, z }) {
    return clamp(cameraDirection.x * z - cameraDirection.z * x, -1, 1);
  }

  function mixWindAndCreek(ambience) {
    const { time } = ride;
    ambience.setWind(0.02 + 0.01 * Math.sin(time * 0.31), 380 + 130 * Math.sin(time * 0.23));
    const creekDistance = Math.abs(camera.position.z - creekZ(camera.position.x));
    ambience.setCreek(
      0.075 * Math.exp(-creekDistance / 9),
      1150 + 260 * Math.sin(time * 2.3) * Math.sin(time * 1.1),
    );
  }

  function crackleFire(ambience, dt) {
    const distance = Math.hypot(camera.position.x - CABIN.x, camera.position.z - CABIN.z);
    if (distance < FIRE_DISTANCE && Math.random() < dt * FIRE_CRACKLES_PER_SECOND) {
      ambience.crackle(0.05 * Math.exp(-distance / 9));
    }
  }

  function ringChurchBell() {
    const distance = direction.copy(BELFRY).sub(camera.position).length();
    direction.normalize();
    const pan = panToward(direction) * 0.5;
    if (distance >= BELL_MAX_DISTANCE) {
      return;
    }
    const volume = clamp(2.2 / (distance + 10), 0.02, 0.1);
    for (let i = 0; i < BELL_STROKES; i++) {
      setTimeout(() => ride.sound?.tollChurchBell(volume, pan), i * BELL_STROKE_SPACING);
    }
  }

  function showCarolTitle(choir, distance) {
    const isAudible = ride.playing && ride.soundOn && distance < CAROL_TITLE_DISTANCE;
    const title = isAudible ? choir.title : '';
    if (title === shownTitle) {
      return;
    }
    shownTitle = title;
    // The old title stays in place while it fades out
    if (title) {
      page.carolTitle.textContent = title;
    }
    page.carolTitle.style.opacity = title ? 1 : 0;
  }

  /**
   * The hollow roll of the wheels while the carriage is on the bridge.
   */
  function rumbleOnBridge() {
    const onBridge = insideBridge(carriage.group.position.x, carriage.group.position.z);
    const volume = onBridge * clamp(Math.abs(ride.speed) / 2.6, 0, 1.4) * 0.16;
    ride.sound?.hooves.setBridgeRumble(volume);
  }

  return { update, rumbleOnBridge };
}
