import * as THREE from 'three';
import { lerp } from '../core/math.js';
import { pick, random } from '../core/random.js';
import { IRON } from './colors.js';
import { snowHeightAt } from './ground.js';
import { addLantern } from './lantern.js';
import { CABIN, toWorldXZ } from './places.js';

// --- Lanterns beside the path ---

// In the cabin's frame: [x, z, turn]. The second is turned about so both hang over the path.
const PATH_LANTERNS = [
  [-2.1, 5.2, 0],
  [2.0, 6.6, Math.PI],
];
const POLE = [
  [[0, -0.3, 0], 0.06],
  [[0, 1.75, 0], 0.05],
];
const LANTERN_ARM = [
  [0, 1.55, 0],
  [0.16, 1.74, 0],
  [0.32, 1.64, 0],
];

function addPathLantern(kit, [cabinX, cabinZ, turn]) {
  const [x, z] = toWorldXZ(CABIN, cabinX, cabinZ);
  kit.placeAt(
    x,
    z,
    CABIN.ry + turn,
    (post) => {
      post.loft('bark', '#cbbba8', POLE, 8);
      post.tube('iron', IRON, LANTERN_ARM, 0.012);
      addLantern(kit, post, 0.32, 1.2, 0, 1.15, 0.3);
      post.snowDrift(0.15, 0.15, 0.09, 0, 1.73, 0);
      post.snowDrift(0.6, 0.6, 0.18, 0, 0, 0);
    },
    snowHeightAt(x, z),
  );
}

// --- The cabin's own Christmas tree ---

const TREE_SPOT = [6.9, 0.2]; // in the cabin's frame: beside it, clear of the road
const TREE_HEIGHT = 5.2;
const TREE_SPREAD = 0.34; // radius at the foot as a share of the height
const TREE_LIGHTS = 150;

/**
 * Adds one candle light on the outside of the tree and, on every fourth, an ornament under it.
 */
function addTreeLight(kit, x, y, z, index) {
  const t = Math.pow(random(), 1.4) * 0.93; // 0 at the foot, 1 at the tip
  const radius = TREE_HEIGHT * TREE_SPREAD * Math.pow(1 - t, 0.86) * random(0.88, 1.04) + 0.1;
  const angle = random(6.283);
  const lightY = y + TREE_HEIGHT * (0.07 + t * 0.87) + radius * lerp(-0.3, 0.3, t);
  const lightColor = random() < 0.85 ? '#ffa04a' : '#ff6a3a';
  const lightX = x + Math.cos(angle) * radius;
  const lightZ = z + Math.sin(angle) * radius;
  kit.bulbs.add(lightX, lightY, lightZ, lightColor, random(0.03, 0.05), 0.8);
  if (index % 4 === 0) {
    const material = random() < 0.4 ? 'brass' : 'paint';
    const tint = pick(['#8c1620', '#c79a48', '#d9d4c8']);
    const ornamentX = x + Math.cos(angle) * radius * 0.97;
    const ornamentZ = z + Math.sin(angle) * radius * 0.97;
    kit.batchNear(z).sphere(material, tint, 0.055, ornamentX, lightY - 0.08, ornamentZ);
  }
}

function addChristmasTree(kit) {
  const [x, z] = toWorldXZ(CABIN, ...TREE_SPOT);
  const y = snowHeightAt(x, z);
  kit.greenery.tree(x, y, z, TREE_HEIGHT, TREE_SPREAD, 2.2);
  for (let i = 0; i < TREE_LIGHTS; i++) {
    addTreeLight(kit, x, y, z, i);
  }
  kit.bulbs.add(x, y + TREE_HEIGHT + 0.1, z, '#ffc070', 0.22, 0.2);
  const star = new THREE.Color(9, 5.4, 2.2);
  kit.batchNear(z).sphere('glow', star, 0.07, x, y + TREE_HEIGHT + 0.06, z);
  kit.lamps.push([x + 1.7, y + 1.4, z + 1.7, 0.12]);
}

/**
 * Adds the lanterns along the cabin path and the lit tree beside the cabin.
 */
export function buildCabinYard(kit) {
  for (const pathLantern of PATH_LANTERNS) {
    addPathLantern(kit, pathLantern);
  }
  addChristmasTree(kit);
}
