import * as THREE from 'three';
import { random } from '../core/random.js';
import { SNOW_COLOR } from '../materials/materials.js';
import { BARK } from './colors.js';
import { snowHeightAt } from './ground.js';

// [x, z, height, lean along x]
const HARDWOODS = [
  [-3.6, -90.6, 9.5, 0.1],
  [11.2, -108.5, 12, -0.12],
  [9.2, -139, 11, 0.15],
  [23.4, -157.5, 12, -0.16],
  [1.6, -207, 10, -0.1],
  [22.2, -133.5, 10, 0],
];

const FULL_TURN = 6.28;
const GENERATIONS = 5; // how many times limbs fork

/**
 * The point `distance` along a limb, moved off its straight line by `offset`.
 */
const pointAlongLimb = (start, direction, distance, offset) =>
  start.clone().addScaledVector(direction, distance).add(offset);

function limbSides(radius) {
  if (radius > 0.09) {
    return 9;
  }
  return radius > 0.03 ? 6 : 3;
}

function addLimbSnow(batch, start, middle, end, radius, endRadius) {
  const snow = [
    [[start.x, start.y + radius * 0.75, start.z], radius * 0.55],
    [[middle.x, middle.y + radius * 0.85, middle.z], radius * 0.7],
    [[end.x, end.y + endRadius * 0.85, end.z], endRadius * 0.5],
  ];
  batch.loft('snow', SNOW_COLOR, snow, 4);
}

/**
 * Adds one limb, then the limbs that fork from it, until `generations` runs out.
 */
function growLimb(batch, start, direction, length, radius, generations) {
  const bend = new THREE.Vector3(
    random(-0.09, 0.09) * length,
    random(-0.04, 0.05) * length,
    random(-0.09, 0.09) * length,
  );
  const middle = pointAlongLimb(start, direction, length * 0.5, bend);
  const drift = new THREE.Vector3(
    random(-0.05, 0.05) * length,
    length * 0.07,
    random(-0.05, 0.05) * length,
  );
  const end = pointAlongLimb(start, direction, length, drift);
  const endRadius = radius * 0.64;
  const limb = [
    [start.toArray(), radius],
    [middle.toArray(), (radius + endRadius) / 2],
    [end.toArray(), endRadius],
  ];
  batch.loft('bark', BARK, limb, limbSides(radius));

  const isNearlyUpright = Math.abs(direction.y) >= 0.86;
  if (radius < 0.16 && radius > 0.008 && !isNearlyUpright) {
    addLimbSnow(batch, start, middle, end, radius, endRadius);
  }
  if (generations <= 0) {
    return;
  }

  const forks = generations > 4 ? 4 : 3;
  const firstAngle = random(FULL_TURN);
  for (let i = 0; i < forks; i++) {
    // the first fork carries on from the tip, the rest leave from the side
    const isLeader = i === 0;
    const angle = firstAngle + (i * FULL_TURN) / forks + random(-0.4, 0.4);
    const forkStart = isLeader ? end : start.clone().lerp(end, random(0.55, 0.95));
    const spread = random(0.45, 0.85);
    const outward = new THREE.Vector3(Math.cos(angle), 0.12, Math.sin(angle));
    const forkDirection = direction
      .clone()
      .multiplyScalar(Math.cos(spread))
      .add(outward.multiplyScalar(Math.sin(spread)))
      .normalize();
    const forkLength = length * random(0.6, 0.84);
    const forkRadius = endRadius * (isLeader ? 0.92 : random(0.45, 0.72));
    growLimb(batch, forkStart, forkDirection, forkLength, forkRadius, generations - 1);
  }
}

function addHardwood(kit, [x, z, height, lean]) {
  const y = snowHeightAt(x, z) - 0.3;
  const batch = kit.batchNear(z);
  const trunk = [
    [[x, y, z], height * 0.032],
    [[x, y + 0.5, z], height * 0.022],
    [[x, y + 1.2, z], height * 0.019],
  ];
  batch.loft('bark', BARK, trunk, 11);
  const start = new THREE.Vector3(x, y + 1.1, z);
  const direction = new THREE.Vector3(lean, 1, random(-0.08, 0.08)).normalize();
  growLimb(batch, start, direction, height * 0.25, height * 0.019, GENERATIONS);
}

/**
 * Plants the bare hardwoods, with snow lying along their limbs.
 */
export function buildHardwoods(kit) {
  for (const hardwood of HARDWOODS) {
    addHardwood(kit, hardwood);
  }
}
