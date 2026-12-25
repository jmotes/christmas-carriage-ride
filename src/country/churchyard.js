import * as THREE from 'three';
import { color, lerp, transform } from '../core/math.js';
import { pick, random } from '../core/random.js';
import { roadX } from '../core/road.js';
import { SNOW_COLOR } from '../materials/materials.js';
import { DRESSED_STONE } from './colors.js';
import { snowHeightAt } from './ground.js';
import { CHURCH, CHURCHYARD_GATE } from './places.js';

const GATE_LAMPS = [
  [CHURCHYARD_GATE[0] - 0.5, CHURCHYARD_GATE[1] + 1.75],
  [CHURCHYARD_GATE[0] + 0.3, CHURCHYARD_GATE[1] - 1.8],
];

// --- Iron fence on stone piers, following the road ---

const FENCE_IRON = '#15181a';
const PICKET_SPACING = 0.165;
const PIER_ZS = [-79.5, -84.0, -89.0, -93.3, -97.6, -101.9, -106.2, -110.5];
const GATE_GAP = 2; // no fence between this pier and the one before it

const fenceX = (z) => roadX(z) - 4.35;

function addPier(kit, z) {
  const batch = kit.batchNear(z);
  const x = fenceX(z);
  const y = snowHeightAt(x, z) - 0.3;
  batch.box('rubble', '#fff', 0.52, 1.75, 0.52, x, y, z);
  batch.box('stone', DRESSED_STONE, 0.66, 0.1, 0.66, x, y + 1.75, z);
  batch.snowDrift(0.68, 0.68, 0.2, x, y + 1.84, z);
}

function addPicket(batch, [x, y, z], isTall) {
  const height = isTall ? 1.32 : 1.2;
  const tipY = y + (isTall ? 1.17 : 1.05);
  batch.cylinder('iron', FENCE_IRON, 0.011, 0.011, height, x, y - 0.15, z, 5);
  batch.cylinder('iron', FENCE_IRON, 0.001, 0.024, 0.1, x, tipY, z, 5);
}

/**
 * A straight run of iron fence between two [x, z] points.
 */
function addIronFence(kit, from, to) {
  const { batchNear } = kit;
  const pickets = Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / PICKET_SPACING);
  /**
   * The point on the snow `i` pickets along the fence.
   */
  const pointAt = (i) => {
    const t = i / pickets;
    const x = lerp(from[0], to[0], t);
    const z = lerp(from[1], to[1], t);
    return [x, snowHeightAt(x, z), z];
  };
  const pointAbove = (t, height) => {
    const [x, y, z] = pointAt(t * pickets);
    return [x, y + height, z];
  };

  for (let i = 1; i < pickets; i++) {
    const point = pointAt(i);
    addPicket(batchNear(point[2]), point, i % 6 === 0);
  }
  const railBatch = batchNear(from[1]);
  const addRail = (height) => {
    const rail = [0, 0.25, 0.5, 0.75, 1].map((t) => pointAbove(t, height));
    railBatch.tube('iron', FENCE_IRON, rail, 0.017, 5);
  };
  addRail(0.12);
  addRail(0.92);
  const railSnow = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => {
    const [x, y, z] = pointAbove(t, 0.92);
    return [[x, y + 0.025, z], 0.024, 0.02];
  });
  railBatch.loft('snow', SNOW_COLOR, railSnow, 6);
}

function addChurchyardFence(kit) {
  for (const z of PIER_ZS) {
    addPier(kit, z);
  }
  for (let i = 1; i < PIER_ZS.length; i++) {
    if (i !== GATE_GAP) {
      const [fromZ, toZ] = [PIER_ZS[i - 1], PIER_ZS[i]];
      addIronFence(kit, [fenceX(fromZ), fromZ], [fenceX(toZ), toZ]);
    }
  }
  addIronFence(kit, [fenceX(PIER_ZS[0]), PIER_ZS[0]], [-13, PIER_ZS[0]]);
}

// --- Gravestones ---

const GRAVESTONE_COLORS = ['#8d8b84', '#77766f', '#9a958a', '#6a6d6c'];

// [x, z, width, height, shape]
const GRAVESTONES = [
  [-1.6, -92.4, 0.62, 0.85, 'round'],
  [-2.7, -94.2, 0.55, 0.7, 'square'],
  [-1.2, -95.2, 0.6, 1.0, 'round'],
  [-2.5, -97.0, 0.7, 0.95, 'cross'],
  [-0.9, -98.2, 0.55, 0.75, 'round'],
  [-3.6, -99.0, 0.6, 0.8, 'square'],
  [-2.0, -100.4, 0.62, 0.9, 'round'],
  [-0.8, -102.0, 0.7, 0.9, 'obelisk'],
  [-3.9, -102.6, 0.58, 0.75, 'round'],
  [-2.5, -104.2, 0.6, 0.85, 'square'],
  [-4.6, -105.6, 0.66, 0.9, 'cross'],
  [-1.0, -106.4, 0.55, 0.7, 'round'],
  [-3.2, -107.6, 0.6, 0.8, 'round'],
  [-12.6, -84.4, 0.6, 0.85, 'round'],
  [-13.9, -86.0, 0.62, 0.8, 'square'],
];

function addCrossStone(stone, tint, width, height) {
  const armY = height * 0.78;
  stone.box('stone', tint, width * 0.28, height * 1.25, 0.12, 0, 0, 0);
  stone.box('stone', tint, width * 0.95, width * 0.28, 0.12, 0, armY, 0);
  stone.box('stone', tint, width * 0.8, 0.2, 0.3, 0, 0, 0);
  stone.snowDrift(width * 0.3, 0.13, 0.08, 0, height * 1.245, 0);
  for (const side of [-1, 1]) {
    stone.snowDrift(width * 0.32, 0.13, 0.06, side * width * 0.31, armY + width * 0.275, 0);
  }
}

function addObelisk(stone, tint, width, height) {
  stone.box('stone', tint, width * 1.3, 0.35, width * 1.3, 0, 0, 0);
  stone.box('stone', tint, width, 0.3, width, 0, 0.35, 0);
  const shaft = [
    [[0, 0.65, 0], width * 0.5],
    [[0, height * 2, 0], width * 0.33],
    [[0, height * 2.2, 0], 0.01],
  ];
  stone.loft('stone', tint, shaft, 4);
  stone.snowDrift(width * 1.32, width * 1.32, 0.1, 0, 0.34, 0);
}

/**
 * An upright slab with rounded corners. A round-topped one has corners as wide as half the slab.
 */
function addSlab(stone, tint, width, height, isRound) {
  const cornerRadius = isRound ? width / 2 : width * 0.22;
  const outline = new THREE.Shape();
  outline.moveTo(-width / 2, 0);
  outline.lineTo(width / 2, 0);
  outline.lineTo(width / 2, height - cornerRadius);
  outline.absarc(width / 2 - cornerRadius, height - cornerRadius, cornerRadius, 0, Math.PI / 2);
  outline.lineTo(-width / 2 + cornerRadius, height);
  outline.absarc(
    -width / 2 + cornerRadius,
    height - cornerRadius,
    cornerRadius,
    Math.PI / 2,
    Math.PI,
  );
  outline.closePath();
  const slab = new THREE.ExtrudeGeometry(outline, {
    depth: 0.09,
    bevelEnabled: true,
    bevelSize: 0.012,
    bevelThickness: 0.012,
    bevelSegments: 1,
    curveSegments: 8,
  });
  stone.add('stone', slab, tint, transform(0, 0, -0.045));
  const snowWidth = width * (isRound ? 0.72 : 0.95);
  const snowY = height - (isRound ? width * 0.07 : 0.01);
  stone.snowDrift(snowWidth, 0.13, 0.1, 0, snowY, 0);
}

function addStoneOfShape(stone, tint, width, height, shape) {
  if (shape === 'cross') {
    addCrossStone(stone, tint, width, height);
  } else if (shape === 'obelisk') {
    addObelisk(stone, tint, width, height);
  } else {
    addSlab(stone, tint, width, height, shape === 'round');
  }
}

function addGravestone(kit, [x, z, width, height, shape]) {
  const turn = random(-0.12, 0.12);
  kit.placeAt(
    x,
    z,
    CHURCH.ry + turn,
    (grave) => {
      const tint = color(pick(GRAVESTONE_COLORS));
      const leanBack = random(-0.07, 0.07);
      const leanSideways = random(-0.06, 0.06);
      grave.within(transform(0, 0, 0, 0, leanBack, leanSideways), (stone) => {
        addStoneOfShape(stone, tint, width, height, shape);
        stone.snowDrift(width * 1.6, 0.7, 0.14, 0, 0.16, 0.12);
      });
    },
    snowHeightAt(x, z) - 0.22,
  );
}

/**
 * Builds the churchyard: the two gate lamps, the iron fence and the gravestones.
 */
export function buildChurchyard(kit) {
  for (const [x, z] of GATE_LAMPS) {
    kit.lampPost(x, z);
  }
  addChurchyardFence(kit);
  for (const gravestone of GRAVESTONES) {
    addGravestone(kit, gravestone);
  }
}
