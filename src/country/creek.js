import * as THREE from 'three';
import { color, transform } from '../core/math.js';
import { random } from '../core/random.js';
import { geometryFrom } from '../geometry/shapes.js';
import { materials } from '../materials/materials.js';
import { BRIDGE, creekZ } from './places.js';

const WATER_LEVEL = -1.2;
const HALF_WIDTH = 3.1;
const WATER_COLOR = [0.012, 0.018, 0.024]; // nearly black, linear RGB
const STONE_COUNT = 54;

/**
 * A ribbon of water that follows the creek from one side of the scene to the other.
 */
function waterGeometry() {
  const positions = [];
  const colors = [];
  const indices = [];
  let crossings = 0;
  for (let x = -100; x <= 130; x += 2.3) {
    const z = creekZ(x);
    for (const bank of [-1, 1]) {
      positions.push(x, WATER_LEVEL, z + bank * HALF_WIDTH);
      colors.push(...WATER_COLOR);
    }
    if (crossings > 0) {
      const a = (crossings - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    crossings++;
  }
  const uvs = new Array((positions.length / 3) * 2).fill(0);
  const geometry = geometryFrom(positions, null, uvs, indices);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function addStone(kit, x, z, size) {
  const batch = kit.batchNear(z);
  const tint = color('#d8d6d0').multiplyScalar(random(0.6, 1));
  const turn = random(6);
  const tilt = random(0.4);
  batch.add(
    'rubble',
    new THREE.IcosahedronGeometry(1, 2),
    tint,
    transform(x, WATER_LEVEL, z, turn, tilt, 0, size * 1.25, size * 0.8, size),
  );
  const snowY = -1.24 + size * 0.55;
  batch.snowDrift(size * 2.1, size * 1.7, size * 0.62, x, snowY, z, random(3));
}

/**
 * Builds the creek: black water, and snow-capped stones to either side of the bridge.
 */
export function buildCreek(kit) {
  const water = new THREE.Mesh(waterGeometry(), materials.water);
  water.receiveShadow = true;
  water.name = 'water';
  kit.scene.add(water);
  for (let i = 0; i < STONE_COUNT; i++) {
    const x = BRIDGE.x + random(-34, 34);
    const z = creekZ(x) + random(-3.4, 3.4);
    const size = random(0.16, 0.55);
    const isUnderBridge = Math.abs(x - BRIDGE.x) < 2.2;
    if (!isUnderBridge) {
      addStone(kit, x, z, size);
    }
  }
}
