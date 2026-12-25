/**
 * The horse's harness. Each part is measured from the horse's own skin while it stands in its rest
 * pose facing +z, then fixed to the nearest bone.
 */

import * as THREE from 'three';
import { lerp } from '../core/math.js';
import { geometryFrom } from '../geometry/shapes.js';
import { measureRing, rollGeometry, strapGeometry, wear } from './bodyFit.js';
import { gridTriangles } from './gridTriangles.js';
import { vec3, worldPosition } from './vectors.js';

const HARNESS_LEATHER = '#1f1310';
const BRASS = '#d8a850';
const BRIGHT_BRASS = '#e0b25a';
const BLANKET_RED = '#5e1218';
const BLANKET_EDGE = '#b98d3f';

const LEG_BONES = /Thigh|Calf|Foot|Toe|UpperArm|Forearm|Hand|Finger/;
// The blanket and the breeching lie over the top of the thighs, so those count as trunk.
const LEG_AND_TAIL_BONES = /Calf|Foot|Toe|UpperArm|Forearm|Hand|Finger|Tail/;
const HIND_LEG_AND_TAIL_BONES = /Calf|Foot|Toe|Tail/;

const BARREL_HEIGHT = 1.12; // middle of the trunk above the ground
const FORWARD = vec3(0, 0, 1);

// Saddle pad, from the left side over the back: [x, height above the back, radii of the section]
const SADDLE_PAD = [
  [-0.2, -0.045, 0.1, 0.022],
  [-0.12, 0.004, 0.12, 0.03],
  [0, 0.016, 0.11, 0.024],
  [0.12, 0.004, 0.12, 0.03],
  [0.2, -0.045, 0.1, 0.022],
];

const toArray = (point) => [point.x, point.y, point.z];

/**
 * The girth strap round the trunk, its pad, the two rein rings and a row of brass studs.
 */
function addSaddle(batch, skin, z) {
  const center = vec3(0, BARREL_HEIGHT, z);
  const girth = measureRing(skin, center, FORWARD, {
    skipBones: LEG_BONES,
    padding: 0.008,
    maxRadius: 0.62,
  });
  batch.add('iron', strapGeometry(girth, center, FORWARD, 0.075, 0.012), HARNESS_LEATHER);

  const backHeight = Math.max(...girth.map((point) => point.y));
  batch.loft(
    'iron',
    HARNESS_LEATHER,
    SADDLE_PAD.map(([x, rise, ...radii]) => [[x, backHeight + rise, z], ...radii]),
    10,
  );
  for (const side of [-1, 1]) {
    batch.torus('brass', BRASS, 0.035, 0.007, side * 0.09, backHeight + 0.06, z, 0, 0, 16);
  }

  const lowestStud = 1.02;
  for (const point of girth) {
    if (point.y < lowestStud) {
      continue;
    }
    const outward = point.clone().sub(center).setZ(0).normalize();
    batch.sphere(
      'brass',
      BRIGHT_BRASS,
      0.021,
      point.x + outward.x * 0.024,
      point.y + outward.y * 0.024,
      point.z,
      1,
      1,
      1,
      10,
    );
  }
}

const BLANKET_ROWS = 7; // from the saddle back to the hips
const BLANKET_COLUMNS = 28; // from one flank over the back to the other

/**
 * One row of blanket points: the top of a slice through the trunk, from +x over to -x.
 */
function measureBlanketRow(skin, z) {
  const angleOf = (point) => Math.atan2(point.y - BARREL_HEIGHT, point.x);
  const overTheBack = measureRing(skin, vec3(0, BARREL_HEIGHT, z), FORWARD, {
    skipBones: LEG_AND_TAIL_BONES,
    padding: 0.036,
    count: 60,
    smoothPasses: 4,
    maxRadius: 0.66,
  })
    .filter((point) => point.y > 1.06 + 0.03 * Math.sin(point.x * 9))
    .sort((a, b) => angleOf(b) - angleOf(a));
  const curve = new THREE.CatmullRomCurve3(overTheBack);
  return Array.from({ length: BLANKET_COLUMNS + 1 }, (_, i) => curve.getPoint(i / BLANKET_COLUMNS));
}

/**
 * A wool rug over the loins, with a gold edge.
 */
function addBlanket(batch, skin, frontZ, backZ) {
  const rows = Array.from({ length: BLANKET_ROWS + 1 }, (_, i) =>
    measureBlanketRow(skin, lerp(frontZ, backZ, i / BLANKET_ROWS)),
  );
  // Cloth hangs level rather than climbing over the rump.
  for (let j = 1; j < rows.length; j++) {
    rows[j].forEach((point, i) => {
      point.y = Math.min(point.y, rows[j - 1][i].y + 0.03);
    });
  }

  const positions = rows.flatMap((row) => row.flatMap(toArray));
  const uvs = rows.flatMap((row, j) =>
    row.flatMap((_, i) => [i / BLANKET_COLUMNS, j / BLANKET_ROWS]),
  );
  batch.add(
    'cloth',
    geometryFrom(positions, null, uvs, gridTriangles(BLANKET_ROWS, BLANKET_COLUMNS)),
    BLANKET_RED,
  );

  const edges = [
    rows.map((row) => row[0]),
    rows.map((row) => row[BLANKET_COLUMNS]),
    rows[BLANKET_ROWS],
    rows[0],
  ];
  for (const edge of edges) {
    batch.loft(
      'cloth',
      BLANKET_EDGE,
      edge.map((point) => [toArray(point), 0.012, 0.009]),
      6,
    );
  }
}

/**
 * The breeching: the strap behind the thighs that lets the horse hold the carriage back.
 */
function addBreeching(batch, skin, hipZ) {
  const strap = measureRing(skin, vec3(0, 0.98, hipZ - 0.06), vec3(0, 1, 0.12), {
    skipBones: HIND_LEG_AND_TAIL_BONES,
    padding: 0.012,
    slab: 0.05,
    maxRadius: 0.7,
  })
    .filter((point) => point.z < hipZ + 0.1)
    .sort((a, b) => a.x - b.x);
  batch.loft(
    'iron',
    HARNESS_LEATHER,
    strap.map((point) => [toArray(point), 0.01, 0.03]),
    6,
  );
}

/**
 * The padded collar on the base of the neck, with a brass rim and a brass ball above and below.
 */
function addCollar(batch, skin, neckBase, neckMiddle) {
  const center = neckBase.clone().lerp(neckMiddle, 0.28);
  const axis = neckMiddle.clone().sub(neckBase);
  axis.y *= 0.55; // stands more upright than the neck is square to
  axis.normalize();
  const collar = measureRing(skin, center, axis, {
    skipBones: LEG_BONES,
    padding: 0.035,
    slab: 0.06,
    smoothPasses: 4,
    maxRadius: 0.6,
  });
  batch.add('iron', rollGeometry(collar, 0.042, 0.055, 10), HARNESS_LEATHER);

  const forward = axis.clone().multiplyScalar(0.045);
  const rim = collar.map((point) => {
    const outward = point.clone().sub(center).normalize().multiplyScalar(0.02);
    return point.clone().add(forward).add(outward);
  });
  batch.add('brass', rollGeometry(rim, 0.013, 0.013, 8), BRASS);

  const top = collar.reduce((a, b) => (b.y > a.y ? b : a));
  const bottom = collar.reduce((a, b) => (b.y < a.y ? b : a));
  batch.sphere('brass', BRIGHT_BRASS, 0.03, top.x, top.y + 0.06, top.z);
  batch.sphere('brass', BRIGHT_BRASS, 0.045, bottom.x, bottom.y - 0.02, bottom.z + 0.07);
}

/**
 * Puts the body harness and blanket on the horse. `skin` comes from `readSkin`, and `bone(name)`
 * finds one of its bones.
 */
export function addHarness(skin, bone) {
  const middleBackZ = worldPosition(bone('Spine1')).z;
  const upperBackZ = worldPosition(bone('Spine2')).z;
  const hipZ = worldPosition(bone('Pelvis')).z;
  const neckBase = worldPosition(bone('Neck'));
  const neckMiddle = worldPosition(bone('Neck1'));

  const saddleZ = lerp(upperBackZ, middleBackZ, 0.35);
  wear(bone('Spine1'), (batch) => {
    addSaddle(batch, skin, saddleZ - 0.02);
    addBlanket(batch, skin, saddleZ - 0.12, hipZ - 0.06);
  });
  wear(bone('Pelvis'), (batch) => addBreeching(batch, skin, hipZ));
  wear(bone('Neck'), (batch) => addCollar(batch, skin, neckBase, neckMiddle));
}
