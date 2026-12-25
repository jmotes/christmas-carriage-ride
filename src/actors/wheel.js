import * as THREE from 'three';
import { transform } from '../core/math.js';
import { Batch } from '../geometry/Batch.js';
import { HALF_PI } from './vectors.js';

const RED_PAINT = '#5a1218';
const TIRE_IRON = '#2b2b2c';
const BRASS = '#d8a850';

// Turned profiles along the axle: [position, radius]
// prettier-ignore
const HUB = [[-0.1, 0.045], [-0.06, 0.075], [0.06, 0.075], [0.1, 0.05]];
// prettier-ignore
const HUB_CAPS = [
  [[-0.13, 0.02], [-0.125, 0.042], [-0.09, 0.046]],
  [[0.09, 0.046], [0.125, 0.042], [0.13, 0.02]],
];

/**
 * One spoke, thickest at the hub and swelling again where it meets the rim.
 */
function addSpoke(batch, angle, radius) {
  const x = Math.cos(angle);
  const y = Math.sin(angle);
  batch.loft(
    'paint',
    RED_PAINT,
    [
      [[x * 0.07, y * 0.07, 0], 0.021],
      [[x * radius * 0.5, y * radius * 0.5, 0], 0.014],
      [[x * (radius - 0.05), y * (radius - 0.05), 0], 0.017],
    ],
    7,
  );
}

/**
 * A spoked wheel turning about its x axis. Its radius is kept in `userData.r`.
 */
export function makeWheel(radius, spokeCount) {
  const batch = new Batch();
  // Modeled flat in the x-y plane with the axle along z, then turned to roll forward.
  batch.within(transform(0, 0, 0, HALF_PI), (wheel) => {
    wheel.torus('paint', RED_PAINT, radius - 0.035, 0.03, 0, 0, 0, 0, 0, 44);
    wheel.torus('iron', TIRE_IRON, radius - 0.008, 0.017, 0, 0, 0, 0, 0, 44);
    for (let i = 0; i < spokeCount; i++) {
      addSpoke(wheel, (i / spokeCount) * 2 * Math.PI, radius);
    }
    const alongAxle = transform(0, 0, 0, 0, HALF_PI);
    wheel.lathe('paint', RED_PAINT, HUB, 18, alongAxle);
    for (const cap of HUB_CAPS) {
      wheel.lathe('brass', BRASS, cap, 16, alongAxle);
    }
    for (const z of [0.05, -0.05]) {
      wheel.torus('brass', BRASS, 0.073, 0.006, 0, 0, z, 0, 0, 24);
    }
  });
  const group = new THREE.Group();
  batch.build(group);
  group.userData.r = radius;
  return group;
}
