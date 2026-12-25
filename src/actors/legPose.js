import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/math.js';
import { curveAt } from './gaitTiming.js';
import {
  BLADE_LEAN,
  distanceBetween,
  findFetlock,
  findShoulder,
  makeLegSolver,
  shoulderBladeTurn,
} from './legSolver.js';
import { toLocal } from './vectors.js';

// How each kind of leg swings. Each pair is [at a walk, at a trot].
//   hoofRise       meters the hoof is lifted
//   firstHeelLift  radians the heel tips up just after the hoof leaves the ground
//   lateHeelLift   radians it is still tipped as the hoof comes forward
const FORE_SWING = { hoofRise: [0.1, 0.17], firstHeelLift: [1.3, 1.6], lateHeelLift: 0.7 };
const HIND_SWING = { hoofRise: [0.075, 0.13], firstHeelLift: [1.0, 1.25], lateHeelLift: 0.4 };

// Curves over the swing: [progress, share of the full amount]
const HOOF_RISE_CURVE = [
  [0, 0],
  [0.36, 1],
  [0.7, 0.62],
  [1, 0],
];
const KNEE_FOLD_CURVE = [
  [0, 0],
  [0.18, 0.42],
  [0.44, 1],
  [0.74, 0.46],
  [0.93, 0.03],
  [1, 0],
];

const ROLL_STEP = 0.01; // radians
const MOST_ROLL_STEPS = 120;
const HEEL_ROLL_SPEED = 18; // radians per second

/**
 * Brings the fetlock within `longestReach` of the top of the leg by sliding it along z, which is
 * how the body carries the hoof along. Changes `fetlock` and returns the reach that is left.
 */
function limitReach(top, fetlock, longestReach) {
  const reach = distanceBetween(top, fetlock);
  if (reach <= longestReach) {
    return reach;
  }
  const drop = fetlock[1] - top[1];
  fetlock[0] =
    top[0] +
    Math.sign(fetlock[0] - top[0]) *
      Math.sqrt(Math.max(0, longestReach * longestReach - drop ** 2));
  return longestReach;
}

/**
 * Returns `poseLeg(leg, cycle, dt, report)`, which bends a leg so that its hoof is at
 * `leg.hoofAt`. `legs` and `motion` are the ones `makeGait` keeps up to date.
 */
export function makeLegPoser(horse, legs, motion) {
  const solver = makeLegSolver(horse, legs[0], legs[2]);
  const hoofLocal = new THREE.Vector3();
  const topJoint = new THREE.Vector3();

  /**
   * The hoof being posed: place of its tip, tip of its heel and give of its pastern.
   */
  const hoof = { z: 0, height: 0, heelLift: 0, sink: 0 };

  function tipSwingingHoof({ isHind, swingProgress, swingSize, heelLiftAtStart }) {
    const swing = isHind ? HIND_SWING : FORE_SWING;
    const [walkRise, trotRise] = swing.hoofRise;
    const [walkLift, trotLift] = swing.firstHeelLift;
    const highestLift = lerp(walkLift, trotLift, motion.trot) * swingSize;
    hoof.height =
      swingSize *
      lerp(walkRise, trotRise, motion.trot) *
      Math.max(0, curveAt(HOOF_RISE_CURVE, swingProgress));
    hoof.sink = 0;
    hoof.heelLift = curveAt(
      [
        [0, heelLiftAtStart],
        [0.27, Math.max(heelLiftAtStart, highestLift)],
        [0.62, swing.lateHeelLift * swingSize],
        [0.87, -0.1 * swingSize],
        [1, 0],
      ],
      swingProgress,
    );
  }

  function tipPlantedHoof(leg, cycle, dt) {
    const { moving, planted, trot, effort } = motion;
    // 0 as the hoof lands, 1 as it is due to leave
    const stance = moving && cycle < planted ? cycle / planted : 0;
    hoof.height = 0;
    // The pastern gives as the leg takes the horse's weight.
    hoof.sink =
      Math.sin(Math.PI * clamp(stance * 1.08, 0, 1)) ** 1.3 * lerp(0.24, 0.44, trot) * effort;
    hoof.heelLift = moving
      ? 0.95 * smoothstep(0.7, 1.1, stance) * effort
      : leg.heelLift * Math.exp(-dt * 6);
  }

  /**
   * Rolls a planted hoof up onto its toe when the leg is at full stretch behind the body.
   */
  function rollOntoToe(leg, top, fetlock, longestReach, dt) {
    const isBehind = hoof.z > top[0];
    for (
      let n = 0;
      distanceBetween(top, fetlock) > longestReach && isBehind && n < MOST_ROLL_STEPS;
      n++
    ) {
      hoof.heelLift += ROLL_STEP;
      fetlock = findFetlock(leg, hoof);
    }
    const highestLift = leg.heelLift + dt * HEEL_ROLL_SPEED;
    if (hoof.heelLift > highestLift) {
      hoof.heelLift = highestLift;
      fetlock = findFetlock(leg, hoof);
    }
    return fetlock;
  }

  /**
   * In the air the knee folds on its own curve, and the elbow and shoulder follow.
   */
  const kneeFold = ({ swinging, swingProgress, swingSize }) =>
    swinging
      ? Math.max(0, curveAt(KNEE_FOLD_CURVE, swingProgress)) *
        lerp(1.02, 1.5, motion.trot) *
        swingSize
      : 0;

  return function poseLeg(leg, cycle, dt, report) {
    toLocal(horse, leg.hoofAt, hoofLocal);
    toLocal(horse, leg.bones[0].getWorldPosition(topJoint), topJoint);
    hoof.z = hoofLocal.z;
    if (leg.swinging) {
      tipSwingingHoof(leg);
    } else {
      tipPlantedHoof(leg, cycle, dt);
    }

    // The leg bends between `top` and the fetlock: from the hip, or from the point of the shoulder.
    const { isHind } = leg;
    const bladeTurn = isHind ? 0 : shoulderBladeTurn(leg, hoof.z);
    const pivot = [topJoint.z, topJoint.y];
    const top = isHind ? pivot : findShoulder(leg, pivot, bladeTurn);
    const longestReach = isHind ? solver.hindReach : solver.foreReach;
    let fetlock = findFetlock(leg, hoof);
    if (!leg.swinging) {
      fetlock = rollOntoToe(leg, top, fetlock, longestReach, dt);
    }
    const reach = limitReach(top, fetlock, longestReach);
    leg.heelLift = hoof.heelLift;

    const sideways = hoofLocal.x - leg.home.x - (topJoint.x - leg.topJoint.x);
    // The shoulder blade leans less, so the rest of a foreleg makes up for it.
    const bladeHeight = pivot[1] - top[1];
    const lean = Math.atan2(sideways, topJoint.y - bladeHeight * (1 - BLADE_LEAN));
    if (isHind) {
      report.fold = solver.poseHindLeg(leg, top, fetlock, reach, lean);
    } else {
      report.knee = solver.poseForeleg(leg, top, fetlock, reach, bladeTurn, kneeFold(leg), lean);
    }
    solver.poseHoof(leg, fetlock[2], hoof.heelLift, lean);

    report.progress = cycle;
    report.swinging = leg.swinging;
    report.u = leg.swinging ? leg.swingProgress : 0;
    report.heel = hoof.heelLift;
    report.tz = hoof.z;
    report.ty = hoof.height;
  };
}
