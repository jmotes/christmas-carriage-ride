/**
 * The horse's harness. Each part is measured from the horse's own skin while it stands in its rest
 * pose facing +z, then fixed to the nearest bone or laid on the skin.
 */

import * as THREE from 'three';
import { lerp } from '../core/math.js';
import { geometryFrom } from '../geometry/shapes.js';
import { measureRing, rollGeometry, strapGeometry, wear, wearOnSkin } from './bodyFit.js';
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
// The collar lies on the shoulders, so the top of the forelegs counts as well
const LOWER_LEG_BONES = /Forearm|Hand|Finger|Calf|Foot|Toe/;

const BARREL_HEIGHT = 1.03; // middle of the trunk above the ground
const FORWARD = vec3(0, 0, 1);

// Saddle pad, from the left side over the back: [x, height above the back, radii of the section]
const SADDLE_PAD = [
  [-0.2, -0.045, 0.1, 0.022],
  [-0.12, 0.004, 0.12, 0.03],
  [0, 0.016, 0.11, 0.024],
  [0.12, 0.004, 0.12, 0.03],
  [0.2, -0.045, 0.1, 0.022],
];

// How far up the collar the reins pass through it
const REIN_RING_SHARE = 0.72;

const toArray = (point) => [point.x, point.y, point.z];

/**
 * The girth strap round the trunk, its pad, the two rein rings and a row of brass studs. Returns `ringAt(side)`, the
 * place of the ring on one side.
 */
function addSaddle(batch, skin, z) {
  const center = vec3(0, BARREL_HEIGHT, z);
  const girth = measureRing(skin, center, FORWARD, {
    skipBones: LEG_BONES,
    padding: 0.008,
    maxRadius: 0.62,
  });
  batch.add('leather', strapGeometry(girth, center, FORWARD, 0.075, 0.012), HARNESS_LEATHER);

  const backHeight = Math.max(...girth.map((point) => point.y));
  batch.loft(
    'leather',
    HARNESS_LEATHER,
    SADDLE_PAD.map(([x, rise, ...radii]) => [[x, backHeight + rise, z], ...radii]),
    10,
  );
  const ringHeight = backHeight + 0.06;
  for (const side of [-1, 1]) {
    batch.torus('brass', BRASS, 0.035, 0.007, side * 0.09, ringHeight, z, 0, 0, 16);
  }

  const lowestStud = 0.94;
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
  return (side) => vec3(side * 0.09, ringHeight, z);
}

const BLANKET_ROWS = 7; // from the saddle back to the hips
const BLANKET_COLUMNS = 28; // from one flank over the back to the other
const BLANKET_HEM = 0.975; // its height above the ground
const HEM_CUTS = 480;
const BLANKET_SLIP = 0.65; // see wearOnSkin

/**
 * One row of blanket points: the top of a slice through the trunk, from -x over to +x.
 */
function measureBlanketRow(skin, z) {
  // 0 straight up, negative on the -x side
  const angleOf = (point) => Math.atan2(point.x, point.y - BARREL_HEIGHT);
  const slice = measureRing(skin, vec3(0, BARREL_HEIGHT, z), FORWARD, {
    skipBones: LEG_AND_TAIL_BONES,
    padding: 0.044,
    count: 60,
    smoothPasses: 4,
    maxRadius: 0.66,
  });
  // Cut finely, or the hem would run in steps
  const overTheBack = new THREE.CatmullRomCurve3(slice, true)
    .getPoints(HEM_CUTS)
    .slice(1)
    .filter((point) => point.y > BLANKET_HEM + 0.03 * Math.sin(point.x * 9))
    .sort((a, b) => angleOf(a) - angleOf(b));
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
 * The breeching: the strap that runs from the girth back round the thighs, and lets the horse hold the carriage back.
 */
function addBreeching(batch, skin, girthZ, hipZ) {
  const center = vec3(0, 0.9, lerp(girthZ, hipZ, 0.6));
  // 0 straight behind, growing towards the left side
  const angleBehind = (point) => Math.atan2(point.x, center.z - point.z);
  const strap = measureRing(skin, center, vec3(0, 1, 0.08), {
    skipBones: HIND_LEG_AND_TAIL_BONES,
    padding: 0.012,
    slab: 0.05,
    count: 60,
    maxRadius: 0.9,
  })
    .filter((point) => point.z < girthZ)
    .sort((a, b) => angleBehind(a) - angleBehind(b));
  batch.loft(
    'leather',
    HARNESS_LEATHER,
    strap.map((point) => [toArray(point), 0.01, 0.03]),
    6,
  );
}

/**
 * Where the collar goes on the base of the neck: the loop its padding follows, and the loop of its brass rim.
 */
function measureCollar(skin, neckBase, neckMiddle) {
  const center = neckBase.clone().lerp(neckMiddle, 0.42);
  const axis = neckMiddle.clone().sub(neckBase);
  axis.y *= 0.7; // stands more upright than the neck is square to
  axis.normalize();
  const padding = measureRing(skin, center, axis, {
    skipBones: LOWER_LEG_BONES,
    padding: 0.046,
    slab: 0.06,
    smoothPasses: 4,
    maxRadius: 0.6,
  });
  const forward = axis.clone().multiplyScalar(0.045);
  const rim = padding.map((point) => {
    const outward = point.clone().sub(center).normalize().multiplyScalar(0.02);
    return point.clone().add(forward).add(outward);
  });
  return { padding, rim };
}

/**
 * The padded collar with its brass rim.
 */
function addCollar(batch, { padding, rim }) {
  batch.add('leather', rollGeometry(padding, 0.05, 0.07, 12), HARNESS_LEATHER);
  batch.add('brass', rollGeometry(rim, 0.013, 0.013, 8), BRASS);
}

/**
 * A brass ball above and below the collar, and a ring on either side for the reins. Returns `ringAt(side)` like
 * `addSaddle`.
 */
function addCollarBrass(batch, { padding, rim }) {
  const top = padding.reduce((a, b) => (b.y > a.y ? b : a));
  const bottom = padding.reduce((a, b) => (b.y < a.y ? b : a));
  batch.sphere('brass', BRIGHT_BRASS, 0.03, top.x, top.y + 0.06, top.z);
  batch.sphere('brass', BRIGHT_BRASS, 0.045, bottom.x, bottom.y - 0.02, bottom.z + 0.07);

  const ringHeight = lerp(bottom.y, top.y, REIN_RING_SHARE);
  const ringAt = (side) => {
    const heightApart = (point) => (point.x * side > 0 ? Math.abs(point.y - ringHeight) : Infinity);
    const place = rim.reduce((a, b) => (heightApart(b) < heightApart(a) ? b : a)).clone();
    place.x += side * 0.03;
    return place;
  };
  for (const side of [-1, 1]) {
    batch.torus('brass', BRASS, 0.03, 0.006, ...toArray(ringAt(side)), 0, 0, 16);
  }
  return ringAt;
}

/**
 * Puts the body harness and blanket on the horse. `skin` comes from `readSkin`, and `bone(name)`
 * finds one of its bones. Returns the rings the reins run through, from back to front, for the left (-1) and right (1)
 * side: `reinRings[side]` is a list of objects that move along with the horse.
 */
export function addHarness(skin, bone) {
  const middleBackZ = worldPosition(bone('Spine1')).z;
  const upperBackZ = worldPosition(bone('Spine2')).z;
  const hipZ = worldPosition(bone('Pelvis')).z;
  const neckBase = worldPosition(bone('Neck'));
  const neckMiddle = worldPosition(bone('Neck1'));

  const saddleZ = lerp(upperBackZ, middleBackZ, 0.35);
  let saddleRingAt;
  let collarRingAt;
  wear(bone('Spine1'), (batch) => {
    saddleRingAt = addSaddle(batch, skin, saddleZ - 0.02);
  });
  wearOnSkin(
    skin,
    LEG_AND_TAIL_BONES,
    (batch) => addBlanket(batch, skin, saddleZ - 0.12, hipZ - 0.06),
    BLANKET_SLIP,
  );
  wearOnSkin(skin, HIND_LEG_AND_TAIL_BONES, (batch) =>
    addBreeching(batch, skin, saddleZ - 0.02, hipZ),
  );
  const collar = measureCollar(skin, neckBase, neckMiddle);
  wearOnSkin(skin, LEG_BONES, (batch) => addCollar(batch, collar));
  wear(bone('Spine2'), (batch) => {
    collarRingAt = addCollarBrass(batch, collar);
  });

  // The horse stands facing +z here, so its left side is +x
  const ringsOn = (side) => [
    marker(bone('Spine1'), saddleRingAt(-side)),
    marker(bone('Spine2'), collarRingAt(-side)),
  ];
  return { [-1]: ringsOn(-1), 1: ringsOn(1) };
}

/**
 * An empty object that stays at a place on the horse as `bone` moves.
 */
function marker(bone, place) {
  const object = new THREE.Object3D();
  object.position.copy(bone.worldToLocal(place));
  bone.add(object);
  return object;
}
