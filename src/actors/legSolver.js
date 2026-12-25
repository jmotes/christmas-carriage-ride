/**
 * The bones of the horse's legs, and the geometry that finds their angles from a hoof position.
 *
 * Everything happens in the body's side view, where a point is a `[z, y]` pair: y is up and the
 * horse faces -z. An angle is 0 for a bone hanging straight down and grows as its lower end swings
 * forward. A "turn" is how far a bone has moved from its angle in the rest pose.
 */

import * as THREE from 'three';
import { clamp } from '../core/math.js';
import { worldPosition, worldRotation } from './vectors.js';

const FORELEG_BONES = ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger0', 'Finger01'];
const HIND_LEG_BONES = ['Thigh', 'Calf', 'Foot', 'Toe0', 'Toe01'];

const LEFT_RIGHT_AXIS = new THREE.Vector3(1, 0, 0);
const FRONT_BACK_AXIS = new THREE.Vector3(0, 0, 1);

// Fold of the hind leg in radians, from as straight as it goes to folded right up
const HIND_STRAIGHT = -0.36;
const HIND_FOLDED = 1.9;
const FOLD_SEARCH_STEPS = 22;

/**
 * How much the shoulder blade leans sideways, as a share of the leg below it.
 */
export const BLADE_LEAN = 0.3;

const angleOf = (z, y) => Math.atan2(-z, -y);

const offsetAt = (angle, length) => [-length * Math.sin(angle), -length * Math.cos(angle)];

const safeAcos = (x) => Math.acos(clamp(x, -1, 1));

const segmentBetween = (z, y) => ({ angle: angleOf(z, y), length: Math.hypot(z, y) });

export const distanceBetween = (from, to) => Math.hypot(to[0] - from[0], to[1] - from[1]);

/**
 * Measures one leg in its rest pose. `side` is 'L' or 'R'; `toeAhead` is how far the hoof's tip
 * lies ahead of its joint.
 */
export function measureLeg(findBone, side, isHind, toeAhead) {
  const bones = (isHind ? HIND_LEG_BONES : FORELEG_BONES).map((name) =>
    findBone(`${side}_${name}`),
  );
  const joints = bones.map(worldPosition);
  const hoofJoint = joints.at(-1);
  const toeZ = -toeAhead;
  return {
    isHind,
    bones,
    restRotations: bones.map(worldRotation),
    /**
     * Current rotation of each bone relative to the horse.
     */
    rotations: bones.map(() => new THREE.Quaternion()),
    /**
     * From each joint to the next, top to bottom.
     */
    segments: joints
      .slice(1)
      .map((joint, i) => segmentBetween(joint.z - joints[i].z, joint.y - joints[i].y)),
    /**
     * From the hoof's joint to its tip on the ground.
     */
    toe: segmentBetween(toeZ, -hoofJoint.y),
    topJoint: joints[0],
    /**
     * Where the tip of the hoof stands at rest.
     */
    home: { x: hoofJoint.x, z: hoofJoint.z + toeZ },
  };
}

/**
 * Finds the fetlock (the joint above the pastern) from the tip of the hoof: `[z, y, pasternTurn]`.
 * `z` and `height` place the tip, `heelLift` tips the hoof up onto its toe, and `sink` is how far
 * the pastern gives under weight.
 */
export function findFetlock(leg, { z, height, heelLift, sink }) {
  const pastern = leg.segments.at(-1);
  const toe = offsetAt(leg.toe.angle - heelLift, leg.toe.length);
  const pasternAngle = pastern.angle + sink - heelLift * 0.85;
  const pasternOffset = offsetAt(pasternAngle, pastern.length);
  return [
    z - toe[0] - pasternOffset[0],
    height - toe[1] - pasternOffset[1],
    pasternAngle - pastern.angle,
  ];
}

/**
 * How far the shoulder blade swings for a hoof at `hoofZ`: forward with it, and back again.
 */
export const shoulderBladeTurn = (leg, hoofZ) => clamp((leg.home.z - hoofZ) / 0.5, -1, 1) * 0.21;

/**
 * The point of the shoulder, at the lower end of the shoulder blade.
 */
export function findShoulder(leg, bladeTop, bladeTurn) {
  const blade = leg.segments[0];
  const offset = offsetAt(blade.angle + bladeTurn, blade.length);
  return [bladeTop[0] + offset[0], bladeTop[1] + offset[1]];
}

/**
 * Builds the functions that set leg bones from a fetlock position. `foreleg` and `hindLeg` are
 * measured legs that stand for both sides.
 */
export function makeLegSolver(horse, foreleg, hindLeg) {
  const [, humerus, forearm, foreCannon] = foreleg.segments;
  const [femur, tibia, hindCannon] = hindLeg.segments;

  const parentRotation = new THREE.Quaternion();
  const boneParentRotation = new THREE.Quaternion();
  const forwardTurn = new THREE.Quaternion();

  /**
   * Turns bone `i` of a leg from its rest pose. Set bones from the top down.
   */
  function turnBone(leg, i, turn, lean) {
    const bone = leg.bones[i];
    const parent =
      i > 0
        ? leg.rotations[i - 1]
        : parentRotation
            .copy(horse.quaternion)
            .invert()
            .multiply(bone.parent.getWorldQuaternion(boneParentRotation));
    leg.rotations[i]
      .setFromAxisAngle(FRONT_BACK_AXIS, lean)
      .multiply(forwardTurn.setFromAxisAngle(LEFT_RIGHT_AXIS, turn))
      .multiply(leg.restRotations[i]);
    bone.quaternion.copy(parent).invert().multiply(leg.rotations[i]);
  }

  /**
   * The line from elbow to fetlock, with the knee bent by `kneeFold`.
   */
  function lowerForeleg(kneeFold) {
    const upper = offsetAt(forearm.angle, forearm.length);
    const lower = offsetAt(foreCannon.angle - kneeFold, foreCannon.length);
    return segmentBetween(upper[0] + lower[0], upper[1] + lower[1]);
  }

  /**
   * The line from hip to fetlock with the thigh hanging straight down. The stifle and hock fold
   * together, as the horse's tendons make them.
   */
  function foldedHindLeg(fold) {
    const tibiaAngle = tibia.angle - femur.angle - fold;
    const cannonAngle = tibiaAngle + hindCannon.angle - tibia.angle + fold * 0.92;
    const thigh = offsetAt(0, femur.length);
    const shin = offsetAt(tibiaAngle, tibia.length);
    const cannon = offsetAt(cannonAngle, hindCannon.length);
    const z = thigh[0] + shin[0] + cannon[0];
    const y = thigh[1] + shin[1] + cannon[1];
    return { length: Math.hypot(z, y), angle: angleOf(z, y), tibiaAngle, cannonAngle };
  }

  /**
   * Sets shoulder blade to cannon bone, and returns the bend of the knee.
   */
  function poseForeleg(leg, shoulder, fetlock, reach, bladeTurn, kneeFold, lean) {
    const lower = lowerForeleg(kneeFold);
    const span = Math.min(reach, (humerus.length + lower.length) * 0.996);
    const angleToFetlock = angleOf(fetlock[0] - shoulder[0], fetlock[1] - shoulder[1]);
    // Shoulder, elbow and fetlock form a triangle whose three sides are known.
    const humerusAngle =
      angleToFetlock -
      safeAcos(
        (humerus.length ** 2 + span * span - lower.length * lower.length) /
          (2 * humerus.length * span),
      );
    const elbow = offsetAt(humerusAngle, humerus.length);
    const forearmTurn =
      angleOf(fetlock[0] - shoulder[0] - elbow[0], fetlock[1] - shoulder[1] - elbow[1]) -
      lower.angle;
    const cannonTurn = forearmTurn - kneeFold;
    turnBone(leg, 0, bladeTurn, lean * BLADE_LEAN);
    turnBone(leg, 1, humerusAngle - humerus.angle, lean);
    turnBone(leg, 2, forearmTurn, lean);
    turnBone(leg, 3, cannonTurn, lean);
    return forearmTurn - cannonTurn;
  }

  /**
   * Sets thigh to cannon bone, and returns how far the leg is folded.
   */
  function poseHindLeg(leg, hip, fetlock, reach, lean) {
    // More fold always means a shorter leg, so halve the range until the length fits.
    let low = HIND_STRAIGHT;
    let high = HIND_FOLDED;
    for (let n = 0; n < FOLD_SEARCH_STEPS; n++) {
      const middle = (low + high) / 2;
      if (foldedHindLeg(middle).length > reach) {
        low = middle;
      } else {
        high = middle;
      }
    }
    const fold = (low + high) / 2;
    const folded = foldedHindLeg(fold);
    const femurAngle = angleOf(fetlock[0] - hip[0], fetlock[1] - hip[1]) - folded.angle;
    turnBone(leg, 0, femurAngle - femur.angle, lean);
    turnBone(leg, 1, femurAngle + folded.tibiaAngle - tibia.angle, lean);
    turnBone(leg, 2, femurAngle + folded.cannonAngle - hindCannon.angle, lean);
    return fold;
  }

  /**
   * Sets the two lowest bones: the pastern and the hoof.
   */
  function poseHoof(leg, pasternTurn, heelLift, lean) {
    const hoof = leg.bones.length - 1;
    turnBone(leg, hoof - 1, pasternTurn, lean);
    turnBone(leg, hoof, -heelLift, lean);
  }

  return {
    poseForeleg,
    poseHindLeg,
    poseHoof,
    /**
     * Longest distance from shoulder to fetlock, with the knee locked.
     */
    foreReach: (humerus.length + lowerForeleg(0).length) * 0.992,
    /**
     * Longest distance from hip to fetlock.
     */
    hindReach: foldedHindLeg(HIND_STRAIGHT).length,
  };
}
