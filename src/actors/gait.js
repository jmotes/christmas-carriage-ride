/**
 * Walks and trots the horse by deciding where each hoof is, then bending the leg to fit.
 *
 * 1. Timing. The stride is a loop from 0 to 1. Each leg runs through the same loop with its own
 *    offset, so its hoof lands at 0, stays planted for the first share of it ("planted share") and
 *    swings through the air for the rest. A walk lands left hind, left fore, right hind, right
 *    fore, evenly spaced. A trot lands diagonal pairs together.
 * 2. Hooves. A planted hoof keeps its place in the world while the horse moves on over it, so it
 *    never slides. A swinging hoof travels from where it was to where it will land next.
 * 3. Trunk. Withers and croup rise and dip twice per stride: over each standing leg at a walk, and
 *    in a spring off each diagonal pair at a trot.
 * 4. Legs. With the trunk and the hoof both known, `legSolver.js` finds the angles in between. It
 *    works in the body's side view, as `[z, y]` pairs, with the horse facing -z. `legPose.js` tips
 *    the hoof and pastern, and keeps the leg from being asked to reach further than it can.
 *
 * Legs are always in the order left fore, right fore, left hind, right hind.
 */

import * as THREE from 'three';
import { clamp, lerp } from '../core/math.js';
import { fraction, plantedShare, strideLength, trotAmount } from './gaitTiming.js';
import { makeLegPoser } from './legPose.js';
import { measureLeg } from './legSolver.js';
import { toLocal } from './vectors.js';

export { strideLength, trotAmount };

// When in the stride each hoof lands
const LANDING_TIMES = [
  { side: 'L', isHind: false, walk: 0.25, trot: 0.5 },
  { side: 'R', isHind: false, walk: 0.75, trot: 1 },
  { side: 'L', isHind: true, walk: 0, trot: 0 },
  { side: 'R', isHind: true, walk: 0.5, trot: 0.5 },
];

// How far short of the place that would center its stance a hoof lands, in meters
const LANDING_BEHIND = {
  fore: { walk: 0.05, trot: 0.115 },
  hind: { walk: 0.1, trot: 0.15 },
};

// The top of the shoulders, in meters
const WITHERS = { height: 1.15, aheadOfMiddle: 0.41, aheadOfCroup: 1.08 };

const JUMP_DISTANCE = 0.9; // moving further than this in one frame means the horse was placed anew
const MISPLACED_DISTANCE = 0.06; // a standing horse steps a hoof back when it is further out
const PAUSE_BETWEEN_SHUFFLES = 0.12; // seconds
const LATEST_START = 0.6; // share of the swing after which a hoof waits for the next one

const makeLeg = ({ side, isHind, walk, trot }, findBone, toeAhead) => ({
  ...measureLeg(findBone, side, isHind, isHind ? toeAhead.hind : toeAhead.fore),
  landsBehind: isHind ? LANDING_BEHIND.hind : LANDING_BEHIND.fore,
  landsAt: { walk, trot },
  // World positions of the hoof's tip: where it last stood, where this swing began, where it is now
  plantedAt: new THREE.Vector3(),
  swungFrom: new THREE.Vector3(),
  hoofAt: new THREE.Vector3(),
  swinging: false,
  /**
   * Goes false when a swing starts on time, so one stride never swings the leg twice.
   */
  readyToLift: true,
  swingProgress: 0,
  /**
   * Share of the swing time already gone when the hoof left the ground.
   */
  swingStartedAt: 0,
  /**
   * 0.3 to 1: short steps lift the hoof and bend the leg less.
   */
  swingSize: 1,
  heelLift: 0,
  heelLiftAtStart: 0,
});

/**
 * Sets up the gait. `horse` is the group placed in the world, `body` the group inside it that holds
 * the model, `findBone(name)` finds a bone, and `toeAhead` is how far the tip of a `fore` or `hind`
 * hoof lies ahead of its joint.
 */
export function makeGait(horse, body, findBone, toeAhead) {
  horse.updateMatrixWorld(true);
  const legs = LANDING_TIMES.map((timing) => makeLeg(timing, findBone, toeAhead));
  const debug = legs.map(() => ({}));

  const hoofTarget = new THREE.Vector3();
  const hoofLocal = new THREE.Vector3();

  /**
   * This frame's pace, shared by all the steps below.
   */
  const motion = {
    phase: 0,
    direction: 1, // -1 when backing up
    trot: 0,
    stride: 1,
    planted: 0.6, // share of the stride a hoof is on the ground
    moving: false,
    effort: 0, // 0 standing still, 1 from a slow walk upwards
    /**
     * A wave from -1 to 1 that peaks twice in every stride, first at `offset`.
     */
    twicePerStride: (offset) => Math.cos(4 * Math.PI * (motion.phase - offset)),
  };

  const lastPosition = new THREE.Vector3(Infinity, 0, 0); // far off, so the first step plants
  const poseLeg = makeLegPoser(horse, legs, motion);
  let lastTime = 0;
  let shufflePause = 0;

  const toWorld = (x, z, out) =>
    out.set(x, 0, z).applyQuaternion(horse.quaternion).add(horse.position);

  function updateMotion(phase, speed) {
    const pace = Math.abs(speed);
    motion.phase = phase;
    motion.direction = speed < -0.02 ? -1 : 1;
    motion.trot = trotAmount(pace);
    motion.stride = strideLength(speed);
    motion.planted = clamp(plantedShare(pace) * (motion.direction < 0 ? 0.9 : 1), 0.3, 0.9);
    motion.moving = pace > 0.1;
    motion.effort = clamp(pace / 1.1, 0, 1);
  }

  /**
   * Where a leg is in its own loop: 0 as the hoof lands, up to 1.
   */
  const cycleOf = (leg) =>
    fraction(motion.phase - lerp(leg.landsAt.walk, leg.landsAt.trot, motion.trot));

  /**
   * Where a hoof lands, in z from its rest place: ahead by half of what it will travel back.
   */
  function landingOffset(leg) {
    const { direction, planted, stride, trot, effort, moving } = motion;
    return moving
      ? lerp(leg.landsBehind.walk, leg.landsBehind.trot, trot) * effort -
          direction * planted * stride * 0.5
      : 0;
  }

  const landingZ = (leg) => leg.home.z + landingOffset(leg);

  /**
   * Stands every hoof where it would be at this point of the stride.
   */
  function plantAllHooves() {
    const { direction, planted, stride, moving } = motion;
    for (const leg of legs) {
      const travel = moving ? direction * stride * Math.min(cycleOf(leg), planted) : 0;
      leg.swinging = false;
      leg.heelLift = 0;
      toWorld(leg.home.x, leg.home.z + (landingOffset(leg) + travel), leg.plantedAt);
      leg.hoofAt.copy(leg.plantedAt);
    }
  }

  function poseTrunk() {
    const { phase, planted, trot, effort, twicePerStride } = motion;
    const withersHeight =
      lerp(
        0.016 * twicePerStride(0.25 + planted / 2) - 0.024,
        -0.028 * twicePerStride(planted / 2) - 0.036,
        trot,
      ) * effort;
    const croupHeight =
      lerp(
        0.02 * twicePerStride(planted / 2) - 0.03,
        -0.03 * twicePerStride(planted / 2 + 0.015) - 0.042,
        trot,
      ) * effort;
    const pitch = (withersHeight - croupHeight) / WITHERS.aheadOfCroup;
    const roll = Math.sin(2 * Math.PI * (phase - 0.1)) * lerp(0.02, 0.008, trot) * effort;
    // The rotation is about the ground under the horse. Shifting the body makes it pitch about the
    // withers instead, so they end up at the height worked out above.
    body.position.set(
      -roll * 0.5,
      withersHeight - WITHERS.aheadOfMiddle * pitch,
      -WITHERS.height * pitch,
    );
    body.rotation.set(pitch, Math.PI, -roll);
  }

  function startSwing(leg, startedAt) {
    leg.swinging = true;
    leg.swingProgress = 0;
    leg.swingStartedAt = startedAt;
    leg.swungFrom.copy(leg.plantedAt);
    leg.heelLiftAtStart = leg.heelLift;
  }

  /**
   * Standing still: steps the worst placed hoof back under the body, one at a time.
   */
  function shuffleHooves(dt) {
    shufflePause -= dt;
    if (motion.moving || shufflePause > 0 || legs.some((leg) => leg.swinging)) {
      return;
    }
    let furthest = MISPLACED_DISTANCE;
    let misplaced = null;
    for (const leg of legs) {
      toLocal(horse, leg.plantedAt, hoofLocal);
      const distance = Math.hypot(hoofLocal.x - leg.home.x, hoofLocal.z - leg.home.z);
      if (distance > furthest) {
        furthest = distance;
        misplaced = leg;
      }
    }
    if (misplaced) {
      startSwing(misplaced, 0);
    }
  }

  /**
   * Lifts a planted hoof on the beat, or early if a change of pace has left it too far behind.
   */
  function liftWhenDue(leg, cycle, airborne) {
    const { direction, planted, stride } = motion;
    const onBeat = cycle >= planted && airborne < LATEST_START;
    toLocal(horse, leg.plantedAt, hoofLocal);
    const behind = direction * (hoofLocal.z - landingZ(leg)) - planted * stride;
    const leftBehind =
      (behind > 0.1 || leg.heelLift > 0.55) &&
      cycle < planted * 0.92 &&
      legs.filter((other) => other.swinging).length < 2;
    if (onBeat && leg.readyToLift) {
      startSwing(leg, airborne);
      leg.readyToLift = false;
    } else if (leftBehind) {
      startSwing(leg, 0);
    }
  }

  /**
   * Moves a swinging hoof towards its landing place. Returns true when it lands.
   */
  function advanceSwing(leg, cycle, airborne, dt) {
    const { direction, planted, stride, moving, effort } = motion;
    const onBeat = moving && cycle >= planted;
    let travel; // from the landing place, as a share of the stride
    if (onBeat) {
      const due = (airborne - leg.swingStartedAt) / (1 - leg.swingStartedAt);
      leg.swingProgress = Math.min(leg.swingProgress + dt * 4.6, Math.max(leg.swingProgress, due));
      // The horse still has this far to go before the hoof comes down.
      travel = -(1 - airborne) * (1 - planted);
    } else {
      leg.swingProgress += dt * (moving ? 3.8 : 2.4);
      travel = moving ? Math.min(cycle, planted * 0.5) : 0;
    }
    const narrowedX = leg.home.x * lerp(1, 0.82, effort);
    toWorld(narrowedX, landingZ(leg) + direction * stride * travel, hoofTarget);

    const stepLength = hoofTarget.distanceTo(leg.swungFrom);
    leg.swingSize = Math.max(
      leg.swingProgress < 0.1 ? 0 : leg.swingSize,
      clamp(stepLength / 0.7, 0.3, 1),
    );

    if (leg.swingProgress >= 1 || (moving && cycle < planted && leg.swingProgress > 0.93)) {
      leg.swinging = false;
      leg.plantedAt.copy(hoofTarget);
      leg.hoofAt.copy(hoofTarget);
      leg.heelLift = 0;
      shufflePause = PAUSE_BETWEEN_SHUFFLES;
      return true;
    }
    // Ease in and out, leaving the ground a little faster than it comes down.
    const eased = leg.swingProgress ** 0.86;
    leg.hoofAt.lerpVectors(
      leg.swungFrom,
      hoofTarget,
      eased - Math.sin(2 * Math.PI * eased) / (2 * Math.PI),
    );
    return false;
  }

  /**
   * Starts, continues or ends a leg's swing. Returns true when the hoof lands.
   */
  function moveHoof(leg, cycle, dt) {
    const { planted, moving } = motion;
    const airborne = (cycle - planted) / (1 - planted); // 0 to 1 through the time in the air
    if (cycle < planted) {
      leg.readyToLift = true;
    }
    if (moving && !leg.swinging) {
      liftWhenDue(leg, cycle, airborne);
    }
    if (leg.swinging) {
      return advanceSwing(leg, cycle, airborne, dt);
    }
    leg.hoofAt.copy(leg.plantedAt);
    return false;
  }

  /**
   * Moves the horse's trunk and legs on to a new moment. `phase` counts whole strides and `time` is
   * in seconds. `poseBody(motion)` poses the rest of the body once the trunk is in place. Returns
   * the hooves that landed, as `{ x, z, leg }` with `leg` an index into `legs`.
   */
  function step(phase, speed, time, poseBody) {
    const dt = clamp(time - lastTime, 0, 0.1);
    lastTime = time;
    updateMotion(phase, speed);
    if (lastPosition.distanceTo(horse.position) > JUMP_DISTANCE) {
      plantAllHooves();
    }
    lastPosition.copy(horse.position);

    poseTrunk();
    poseBody(motion);
    horse.updateMatrixWorld(true);

    shuffleHooves(dt);
    const landings = [];
    legs.forEach((leg, i) => {
      const cycle = cycleOf(leg);
      if (moveHoof(leg, cycle, dt)) {
        landings.push({ x: leg.plantedAt.x, z: leg.plantedAt.z, leg: i });
      }
      poseLeg(leg, cycle, dt, debug[i]);
    });
    horse.updateMatrixWorld(true);
    return landings;
  }

  return { legs, debug, step };
}
