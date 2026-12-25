import * as THREE from 'three';
import { materials } from '../materials/materials.js';

const SEGMENTS = 24;
const CORNERS = 4;
const HALF_WIDTH = 0.007;
const LEATHER_SHADE = 0.035; // vertex color, nearly black

const SAG = 0.05; // how far a rein hangs between two of the places that hold it, per meter

// Corners of a rein's cross-section: [sideways, up]
const CROSS_SECTION = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

/**
 * The two leather straps from the driver's hands, through the rings on the harness, to the horse's bit. `update` hangs
 * them anew each frame.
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
  const point = new THREE.Vector3();

  function update(heading) {
    // Unit vector to the horse's right
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);
    for (const { mesh, side, hand } of reins) {
      const holders = [hand, ...horse.reinRings[side]].map((object) =>
        object.getWorldPosition(new THREE.Vector3()),
      );
      holders.push(horse.bitPosition(side));
      const { position, normal } = mesh.geometry.attributes;
      for (let i = 0; i <= SEGMENTS; i++) {
        const { x, y, z } = pointAlong(holders, i / SEGMENTS, point);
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

/**
 * A place on a strap that hangs from one holder to the next. `t` runs from 0 to 1, with equal shares between holders.
 */
function pointAlong(holders, t, out) {
  const spans = holders.length - 1;
  const span = Math.min(Math.floor(t * spans), spans - 1);
  const [from, to] = [holders[span], holders[span + 1]];
  const share = t * spans - span;
  out.lerpVectors(from, to, share);
  out.y -= Math.sin(share * Math.PI) * SAG * from.distanceTo(to);
  return out;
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
