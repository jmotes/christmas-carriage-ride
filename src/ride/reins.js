import * as THREE from 'three';
import { lerp, smoothstep } from '../core/math.js';
import { materials } from '../materials/materials.js';

const SEGMENTS = 14;
const CORNERS = 4;
const HALF_WIDTH = 0.007;
const LEATHER_SHADE = 0.035; // vertex color, nearly black

const SAG = 0.1; // how far a rein hangs in the middle
const SPREAD = 0.14; // how far the two reins bow apart, so they clear the horse's back
const BACK_LIFT = 0.1; // rises again where it lies over the horse's back

// Corners of a rein's cross-section: [sideways, up]
const CROSS_SECTION = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

/**
 * The two leather straps from the driver's hands to the horse's bit. `update` hangs them anew each frame.
 */
export function createReins(scene, horse, carriage) {
  // The left hand comes first in `carriage.hands`; the bit counts its left side as -1
  const reins = [-1, 1].map((side, i) => {
    const mesh = new THREE.Mesh(createReinGeometry(), materials.leather);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    scene.add(mesh);
    return { mesh, side, hand: carriage.hands[i] };
  });
  const handPosition = new THREE.Vector3();

  function update(heading) {
    // Unit vector to the horse's right
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);
    for (const { mesh, side, hand } of reins) {
      hand.getWorldPosition(handPosition);
      const bitPosition = horse.bitPosition(side);
      const { position, normal } = mesh.geometry.attributes;
      for (let i = 0; i <= SEGMENTS; i++) {
        const t = i / SEGMENTS;
        const slack = Math.sin(t * Math.PI);
        const lift = smoothstep(0.35, 0.75, t) * smoothstep(1, 0.8, t) * BACK_LIFT;
        const x = lerp(handPosition.x, bitPosition.x, t) + rightX * side * slack * SPREAD;
        const y = lerp(handPosition.y, bitPosition.y, t) - slack * SAG + lift;
        const z = lerp(handPosition.z, bitPosition.z, t) + rightZ * side * slack * SPREAD;
        for (let corner = 0; corner < CORNERS; corner++) {
          const [sideways, up] = CROSS_SECTION[corner];
          const vertex = i * CORNERS + corner;
          position.setXYZ(
            vertex,
            x + rightX * sideways * HALF_WIDTH,
            y + up * HALF_WIDTH * 1.6,
            z + rightZ * sideways * HALF_WIDTH,
          );
          normal.setXYZ(vertex, rightX * sideways, up, rightZ * sideways);
        }
      }
      position.needsUpdate = true;
      normal.needsUpdate = true;
    }
  }

  return { update };
}

function createReinGeometry() {
  const geometry = new THREE.BufferGeometry();
  const indices = [];
  for (let i = 0; i < SEGMENTS; i++) {
    for (let corner = 0; corner < CORNERS; corner++) {
      const a = i * CORNERS + corner;
      const b = i * CORNERS + ((corner + 1) % CORNERS);
      indices.push(a, a + CORNERS, b, b, a + CORNERS, b + CORNERS);
    }
  }
  geometry.setIndex(indices);
  for (const name of ['position', 'normal', 'color']) {
    const values = new Float32Array((SEGMENTS + 1) * CORNERS * 3);
    if (name === 'color') {
      values.fill(LEATHER_SHADE);
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(values, 3));
  }
  return geometry;
}
