import * as THREE from 'three';
import { lerp, transform } from '../core/math.js';
import { pick, random } from '../core/random.js';
import { GREAT_TREE } from './layout.js';

const { x: TREE_X, z: TREE_Z, height: TREE_HEIGHT } = GREAT_TREE;
const TREE_SPREAD = 0.33; // radius at the bottom, as a share of the height
const LIGHTS = 560;
const ORNAMENT_COLORS = ['#8c1620', '#c79a48', '#d9d4c8', '#8c1620'];

const FENCE_POSTS = 28;
const FENCE_RADIUS = 5.4;
const FENCE_OAK = '#8d6a4a';

/**
 * The Christmas tree in the square, with lights, ornaments, a star and a fence around it.
 */
export function addGreatTree(kit) {
  const { greenery, batchNear, placeAt, bulbs, lamps } = kit;
  greenery.tree(TREE_X, 0.2, TREE_Z, TREE_HEIGHT, TREE_SPREAD, 3.1);
  batchNear(TREE_Z).cylinder('bark', '#9a8878', 0.22, 0.34, 2.4, TREE_X, 0.1, TREE_Z, 14);
  addLightsAndOrnaments(kit);
  const drawStarAndFence = (batch) => {
    const starColor = new THREE.Color(5.5, 3.3, 1.2);
    batch.add('glow', starGeometry(), starColor, transform(0, TREE_HEIGHT + 0.5, 0));
    addFence(batch);
  };
  placeAt(TREE_X, TREE_Z, 0, drawStarAndFence, 0.1);
  bulbs.add(TREE_X, TREE_HEIGHT + 0.5, TREE_Z, '#ffc070', 0.5, 0.2);
  lamps.push([TREE_X, 3, TREE_Z + 6.2, 0.1]);
}

/**
 * Lights scattered over the tree, more of them low down, with an ornament by every fourth.
 */
function addLightsAndOrnaments({ bulbs, batchNear }) {
  for (let i = 0; i < LIGHTS; i++) {
    const t = Math.pow(random(), 1.4) * 0.93; // share of the way up the tree
    const taper = Math.pow(1 - t, 0.86);
    const radius = TREE_HEIGHT * TREE_SPREAD * taper * random(0.86, 1.04) + 0.2;
    const angle = random(6.283);
    const y = 0.2 + TREE_HEIGHT * (0.07 + t * 0.87) + radius * lerp(-0.3, 0.3, t);
    bulbs.add(
      TREE_X + Math.cos(angle) * radius,
      y,
      TREE_Z + Math.sin(angle) * radius,
      random() < 0.9 ? '#ffa04a' : '#ff6a3a',
      random(0.045, 0.075),
      0.8,
    );
    if (i % 4 === 0) {
      const material = random() < 0.4 ? 'brass' : 'paint';
      const tint = pick(ORNAMENT_COLORS);
      const size = random(0.07, 0.11);
      const x = TREE_X + Math.cos(angle + 0.1) * radius * 0.97;
      const z = TREE_Z + Math.sin(angle + 0.1) * radius * 0.97;
      batchNear(TREE_Z).sphere(material, tint, size, x, y - 0.12, z);
    }
  }
}

function starGeometry() {
  const outline = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5 + Math.PI / 2;
    const radius = i % 2 ? 0.19 : 0.46;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) {
      outline.moveTo(x, y);
    } else {
      outline.lineTo(x, y);
    }
  }
  return new THREE.ExtrudeGeometry(outline, {
    depth: 0.04,
    bevelEnabled: true,
    bevelSize: 0.03,
    bevelThickness: 0.06,
    bevelSegments: 1,
  });
}

function addFence(batch) {
  const railEnd = (angle) => [Math.cos(angle) * FENCE_RADIUS, 0.8, Math.sin(angle) * FENCE_RADIUS];
  for (let i = 0; i < FENCE_POSTS; i++) {
    const angle = (i / FENCE_POSTS) * 6.283;
    const nextAngle = angle + 6.283 / FENCE_POSTS;
    const x = Math.cos(angle) * FENCE_RADIUS;
    const z = Math.sin(angle) * FENCE_RADIUS;
    batch.cylinder('oak', FENCE_OAK, 0.03, 0.035, 0.85, x, 0.1, z, 8);
    batch.snowDrift(0.1, 0.1, 0.05, x, 0.94, z);
    batch.tube('oak', FENCE_OAK, [railEnd(angle), railEnd(nextAngle)], 0.022);
  }
}
