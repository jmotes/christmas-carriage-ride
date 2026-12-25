import * as THREE from 'three';
import { walk } from './walk.js';

const LEG_NAMES = ['left fore', 'right fore', 'left hind', 'right hind'];
const HOOF_BONES = ['L_Finger01', 'R_Finger01', 'L_Toe01', 'R_Toe01'];
const SETTLING_STRIDES = 2;
const MEASURED_STRIDES = 4;

/**
 * Reports how fast planted feet slide and which foot lands when.
 */
export function measureGait(horse, speed) {
  const hooves = HOOF_BONES.map((name) => findBone(horse.group, name));
  const previous = LEG_NAMES.map(() => ({ position: new THREE.Vector3(), planted: false }));
  const position = new THREE.Vector3();
  const landings = [];
  let slip = 0;

  walk(horse, speed, SETTLING_STRIDES + MEASURED_STRIDES, (phase, stepsPerSecond) => {
    const settled = phase > SETTLING_STRIDES;
    horse.gait.debug.forEach((leg, i) => {
      hooves[i].getWorldPosition(position);
      const before = previous[i];
      // Once the heel lifts the hoof rolls over its toe, so its bone is meant to move
      const planted = !leg.swinging && leg.heel < 0.01;
      if (settled) {
        if (planted && before.planted) {
          slip = Math.max(slip, position.distanceTo(before.position) * stepsPerSecond);
        }
        const landed = before.swinging && !leg.swinging;
        if (landed && landings.length < LEG_NAMES.length) landings.push(LEG_NAMES[i]);
      }
      before.position.copy(position);
      before.planted = planted;
      before.swinging = leg.swinging;
    });
  });
  return { slip, landings };
}

function findBone(group, name) {
  let found;
  group.traverse((node) => {
    if (node.isBone && node.name.replace('horse_', '') === name) found ??= node;
  });
  return found;
}
