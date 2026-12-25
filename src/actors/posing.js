import * as THREE from 'three';
import { clamp } from '../core/math.js';
import { worldPosition, worldRotation } from './vectors.js';

/**
 * Matches the names of a person's arm bones, from collarbone to fingers.
 */
export const ARM_BONES = /Clavicle|UpperArm|Forearm|Hand|Finger/;

const turn = new THREE.Quaternion();
const localTurn = new THREE.Quaternion();

/**
 * All bones under `root`, keyed by name.
 */
export function bonesByName(root) {
  const bones = {};
  root.traverse((object) => {
    if (object.isBone) {
      bones[object.name] ??= object;
    }
  });
  return bones;
}

/**
 * Turns `bone` so that its child joint lies in a world `direction` from it.
 */
function aimBone(bone, child, direction) {
  bone.updateWorldMatrix(true, true);
  const current = worldPosition(child).sub(worldPosition(bone)).normalize();
  const parentRotation = worldRotation(bone.parent);
  turn.setFromUnitVectors(current, direction.clone().normalize());
  // The turn is in world space; the bone's own rotation is in its parent's.
  localTurn.copy(parentRotation).invert().multiply(turn).multiply(parentRotation);
  bone.quaternion.premultiply(localTurn);
  bone.updateWorldMatrix(false, true);
}

/**
 * Bends a two-bone limb so its end meets `target`; the middle joint bends towards `pole`.
 */
function bendLimb(upper, lower, end, target, pole) {
  upper.updateWorldMatrix(true, true);
  const root = worldPosition(upper);
  const middle = worldPosition(lower);
  const tip = worldPosition(end);
  const upperLength = root.distanceTo(middle);
  const lowerLength = middle.distanceTo(tip);

  const direction = target.clone().sub(root);
  const reach = clamp(
    direction.length(),
    Math.abs(upperLength - lowerLength) + 0.01,
    upperLength + lowerLength - 0.002,
  );
  direction.normalize();
  const bend = pole.clone().addScaledVector(direction, -pole.dot(direction)).normalize();

  // The three joints form a triangle: find the foot of its height, then the height itself.
  const along =
    (upperLength * upperLength - lowerLength * lowerLength + reach * reach) / (2 * reach);
  const height = Math.sqrt(Math.max(0, upperLength * upperLength - along * along));
  const elbow = root.clone().addScaledVector(direction, along).addScaledVector(bend, height);
  aimBone(upper, lower, elbow.clone().sub(root));
  aimBone(lower, end, root.clone().addScaledVector(direction, reach).sub(elbow));
}

/**
 * Puts a person's hand at a world position. `side` is 'L' or 'R'.
 */
export const bendArm = (bones, side, hand, elbowDirection) =>
  bendLimb(
    bones[`Bip01_${side}_UpperArm`],
    bones[`Bip01_${side}_Forearm`],
    bones[`Bip01_${side}_Hand`],
    hand,
    elbowDirection,
  );

/**
 * Puts a person's foot at a world position. `side` is 'L' or 'R'.
 */
export const bendLeg = (bones, side, foot, kneeDirection) =>
  bendLimb(
    bones[`Bip01_${side}_Thigh`],
    bones[`Bip01_${side}_Calf`],
    bones[`Bip01_${side}_Foot`],
    foot,
    kneeDirection,
  );
