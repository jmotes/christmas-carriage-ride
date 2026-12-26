import { strideLength, trotAmount } from '../actors/gait.js';
import { lerp, smoothstep } from '../core/math.js';
import { isOnBoards } from './roadSurface.js';

// A leg cannot sound twice within this many seconds of landing
const REPEAT_GUARD = 0.12;

/**
 * Sounds each foot of the horse as it lands, once per landing. Legs 0 and 1 are the forelegs.
 */
export function createHoofbeats(ride, horse) {
  // For each leg, the time until which its landing counts as already heard
  const heardUntil = [0, 0, 0, 0];

  function soundFoot(leg, secondsUntilLanding) {
    heardUntil[leg] = ride.time + secondsUntilLanding + REPEAT_GUARD;
    const { sound } = ride;
    if (!sound) {
      return;
    }
    const trot = trotAmount(ride.speed);
    const wait = secondsUntilLanding - sound.leadTime;
    const isForeleg = leg < 2;
    const volume = 0.85 * (0.13 + 0.07 * trot) * (isForeleg ? 1 : 0.8);
    const hardness = lerp(0.35, 1, smoothstep(-84, -70, ride.z));
    sound.hooves.step(volume, isOnBoards(ride.x, ride.z), leg, wait, hardness);
    if (isForeleg || trot < 0.5) {
      sound.harnessBells.jingle(isForeleg ? 0.4 : 0.2, wait);
    }
  }

  /**
   * Sounds a foot that has just landed, unless it was sounded ahead of time.
   */
  function onLanding(leg) {
    if (ride.time > heardUntil[leg]) {
      soundFoot(leg, 0);
    }
  }

  /**
   * Starts the sound of feet about to land, so that it arrives with them on slow speakers.
   */
  function soundUpcoming(dt) {
    const speed = Math.abs(ride.speed);
    if (!ride.sound || speed <= 0.1) {
      return;
    }
    const { legs, debug } = horse.gait;
    for (let leg = 0; leg < legs.length; leg++) {
      const secondsLeft = ((1 - debug[leg].progress) * strideLength(ride.speed)) / speed;
      const landsSoon = secondsLeft <= ride.sound.leadTime + dt;
      if (legs[leg].swinging && ride.time > heardUntil[leg] && landsSoon) {
        soundFoot(leg, secondsLeft);
      }
    }
  }

  return { onLanding, soundUpcoming };
}
