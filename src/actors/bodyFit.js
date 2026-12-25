/**
 * Reads the shape of a skinned body so that straps and cloth can be modeled to sit on it.
 *
 * `readSkin` lists the body's surface points, `measureRing` slices them into a loop around a limb
 * or trunk, and the geometry functions turn such loops into straps, rolls and cloth. `wear` fixes
 * those to one bone, and `wearOnSkin` lets them follow the skin.
 */

import * as THREE from 'three';
import { Batch } from '../geometry/Batch.js';
import { geometryFrom } from '../geometry/shapes.js';
import { gridTriangles } from './gridTriangles.js';
import { vec3 } from './vectors.js';

const scratchA = vec3();
const scratchB = vec3();

const BONES_PER_VERTEX = 4;

/**
 * The bone that pulls hardest on one vertex of a skinned mesh.
 */
function strongestBone(mesh, vertex) {
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  let bone = 0;
  let strongest = -1;
  for (let k = 0; k < BONES_PER_VERTEX; k++) {
    const weight = skinWeight.getComponent(vertex, k);
    if (weight > strongest) {
      strongest = weight;
      bone = skinIndex.getComponent(vertex, k);
    }
  }
  return mesh.skeleton.bones[bone];
}

/**
 * Every vertex of a skinned body where it stands now, as `{ x, y, z, bone, mesh, vertex }` with `bone` the name
 * of the bone it mostly follows, and `vertex` its number in `mesh`.
 */
export function readSkin(root) {
  root.updateMatrixWorld(true);
  const points = [];
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) {
      return;
    }
    const vertexCount = mesh.geometry.attributes.position.count;
    for (let i = 0; i < vertexCount; i++) {
      const { x, y, z } = mesh.getVertexPosition(i, scratchA).applyMatrix4(mesh.matrixWorld);
      points.push({ x, y, z, bone: strongestBone(mesh, i).name, mesh, vertex: i });
    }
  });
  return points;
}

/**
 * Fills directions where no skin was found (0) with the average of their neighbors.
 */
function fillGaps(radii) {
  const count = radii.length;
  for (let pass = 0; pass < count && radii.includes(0); pass++) {
    const filled = radii.slice();
    for (let k = 0; k < count; k++) {
      if (!radii[k]) {
        const before = radii[(k + count - 1) % count];
        const after = radii[(k + 1) % count];
        filled[k] = before && after ? (before + after) / 2 : before || after;
      }
    }
    radii = filled;
  }
  return radii;
}

/**
 * Evens out bumps, but never pulls a radius in far enough to sink below the skin.
 */
function smoothRadii(radii, passes) {
  const count = radii.length;
  for (let pass = 0; pass < passes; pass++) {
    radii = radii.map((radius, k) =>
      Math.max(
        radius * 0.985,
        (radii[(k + count - 1) % count] + 2 * radius + radii[(k + 1) % count]) / 4,
      ),
    );
  }
  return radii;
}

/**
 * Measures the loop where a plane cuts the body, as `count` points around `center`. Point 0 lies
 * towards +x, and the rest follow counterclockwise around `normal`.
 *
 * `slab` is how far from the plane a vertex may lie and still count, `padding` is the gap left
 * between skin and loop, and vertices further out than `maxRadius` are taken as another body part.
 */
export function measureRing(
  skin,
  center,
  normal,
  {
    count = 36,
    slab = 0.045,
    skipBones = null,
    padding = 0.012,
    smoothPasses = 2,
    maxRadius = 9,
  } = {},
) {
  const axis = normal.clone().normalize();
  const across = Math.abs(axis.x) > 0.9 ? vec3(0, 0, 1) : vec3(1, 0, 0);
  across.addScaledVector(axis, -across.dot(axis)).normalize();
  const up = vec3().crossVectors(axis, across);

  const measured = new Array(count).fill(0);
  for (const point of skin) {
    if (skipBones?.test(point.bone)) {
      continue;
    }
    scratchA.set(point.x, point.y, point.z).sub(center);
    if (Math.abs(scratchA.dot(axis)) > slab) {
      continue;
    }
    const a = scratchA.dot(across);
    const b = scratchA.dot(up);
    const radius = Math.hypot(a, b);
    if (radius > maxRadius) {
      continue;
    }
    const k = Math.round((Math.atan2(b, a) / (2 * Math.PI) + 1) * count) % count;
    measured[k] = Math.max(measured[k], radius);
  }

  return smoothRadii(fillGaps(measured), smoothPasses).map((radius, k) => {
    const angle = (k / count) * 2 * Math.PI;
    return center
      .clone()
      .addScaledVector(across, Math.cos(angle) * (radius + padding))
      .addScaledVector(up, Math.sin(angle) * (radius + padding));
  });
}

// Cross-section of a strap: [across, as a share of the width; height, as a share of the thickness]
const STRAP_PROFILE = [
  [-0.5, 0],
  [-0.42, 1],
  [0.42, 1],
  [0.5, 0],
];

/**
 * A flat band laid around a ring; `normal` is the axis the ring was measured around.
 */
export function strapGeometry(ring, center, normal, width, thickness = 0.008) {
  const count = ring.length;
  const positions = [];
  const uvs = [];
  const axis = normal.clone().normalize();
  for (let k = 0; k <= count; k++) {
    const point = ring[k % count];
    const outward = scratchB.subVectors(point, center);
    outward.addScaledVector(axis, -outward.dot(axis)).normalize();
    for (const [across, height] of STRAP_PROFILE) {
      positions.push(
        point.x + axis.x * across * width + outward.x * height * thickness,
        point.y + axis.y * across * width + outward.y * height * thickness,
        point.z + axis.z * across * width + outward.z * height * thickness,
      );
      uvs.push(k / count, across);
    }
  }
  return geometryFrom(positions, null, uvs, gridTriangles(count, STRAP_PROFILE.length - 1));
}

/**
 * A closed roll that follows a ring, such as a collar or a scarf. Its section is an ellipse:
 * `outwardRadius` away from the middle of the ring, `sideRadius` along the ring's axis.
 */
export function rollGeometry(ring, outwardRadius, sideRadius = outwardRadius, sides = 8) {
  const count = ring.length;
  const middle = vec3();
  ring.forEach((point) => middle.add(point));
  middle.multiplyScalar(1 / count);

  const positions = [];
  const uvs = [];
  const along = vec3();
  const outward = vec3();
  const sideways = vec3();
  for (let k = 0; k <= count; k++) {
    const point = ring[k % count];
    along.subVectors(ring[(k + 1) % count], ring[(k + count - 1) % count]).normalize();
    outward.subVectors(point, middle);
    outward.addScaledVector(along, -outward.dot(along)).normalize();
    sideways.crossVectors(along, outward);
    for (let i = 0; i <= sides; i++) {
      const angle = (i / sides) * 2 * Math.PI;
      const out = Math.cos(angle) * outwardRadius;
      const side = Math.sin(angle) * sideRadius;
      positions.push(
        point.x + outward.x * out + sideways.x * side,
        point.y + outward.y * out + sideways.y * side,
        point.z + outward.z * out + sideways.z * side,
      );
      uvs.push(i / sides, k / count);
    }
  }
  return geometryFrom(positions, null, uvs, gridTriangles(count, sides));
}

/**
 * Cloth stretched over a stack of rings, from the first to the last; all have as many points.
 */
export function drapeGeometry(rings) {
  const count = rings[0].length;
  const positions = [];
  const uvs = [];
  rings.forEach((ring, row) => {
    for (let k = 0; k <= count; k++) {
      const point = ring[k % count];
      positions.push(point.x, point.y, point.z);
      uvs.push(k / count, row);
    }
  });
  const geometry = geometryFrom(positions, null, uvs, gridTriangles(rings.length - 1, count, true));

  // Each row starts and ends on the same point; sharing one normal there hides the join.
  const normals = geometry.attributes.normal;
  for (let row = 0; row < rings.length; row++) {
    const first = row * (count + 1);
    const last = first + count;
    const shared = scratchA
      .fromBufferAttribute(normals, first)
      .add(scratchB.fromBufferAttribute(normals, last))
      .normalize();
    normals.setXYZ(first, shared.x, shared.y, shared.z);
    normals.setXYZ(last, shared.x, shared.y, shared.z);
  }
  return geometry;
}

/**
 * Fixes something modeled around the standing body to one of its bones. `model(batch)` adds the
 * shapes, in world coordinates.
 */
export function wear(bone, model) {
  const batch = new Batch();
  const group = new THREE.Group();
  model(batch);
  batch.build(group);
  bone.updateWorldMatrix(true, false);
  group.matrixAutoUpdate = false;
  group.matrix.copy(bone.matrixWorld).invert();
  bone.add(group);
}

const NEIGHBORS = 10; // skin points that each point of a cloth follows
const SEARCH_MARGIN = 0.25; // meters around the cloth in which to look for them

/**
 * The skin points nearest to `place`, as `{ point, distance }`.
 */
function nearestSkin(skin, place) {
  const nearest = [];
  for (const point of skin) {
    const distance = Math.hypot(point.x - place.x, point.y - place.y, point.z - place.z);
    if (nearest.length === NEIGHBORS && distance >= nearest.at(-1).distance) {
      continue;
    }
    const at = nearest.findIndex((other) => other.distance > distance);
    nearest.splice(at < 0 ? nearest.length : at, 0, { point, distance });
    nearest.length = Math.min(nearest.length, NEIGHBORS);
  }
  return nearest;
}

/**
 * How much each bone pulls on a place just off the skin: the strongest four as `[bone number, weight]`.
 * `thighSlip` is explained at `wearOnSkin`.
 */
function pullOfBones(skin, place, skipBones, thighSlip) {
  const pull = new Map();
  const add = (bone, weight) => pull.set(bone, (pull.get(bone) ?? 0) + weight);
  for (const { point, distance } of nearestSkin(skin, place)) {
    const { skinIndex, skinWeight } = point.mesh.geometry.attributes;
    for (let k = 0; k < BONES_PER_VERTEX; k++) {
      const bone = skinIndex.getComponent(point.vertex, k);
      const { bones } = point.mesh.skeleton;
      const { name, parent } = bones[bone];
      if (skipBones.test(name)) {
        continue;
      }
      const weight = skinWeight.getComponent(point.vertex, k) / (distance + 0.01);
      const slip = name.includes('Thigh') ? thighSlip : 0;
      add(bone, weight * (1 - slip));
      add(bones.indexOf(parent), weight * slip);
    }
  }
  const strongest = [...pull].sort((a, b) => b[1] - a[1]).slice(0, BONES_PER_VERTEX);
  const total = strongest.reduce((sum, [, weight]) => sum + weight, 0);
  return strongest.map(([bone, weight]) => [bone, weight / total]);
}

/**
 * Lays something modeled around the standing body on its skin, so that it gives with every movement underneath.
 * `skin` comes from `readSkin`, `model(batch)` adds the shapes in world coordinates, and `skipBones` names the bones
 * it should not follow. `thighSlip` is the share of the thighs' movement that slides by underneath, 0 to 1, as it does
 * under loose cloth.
 */
export function wearOnSkin(skin, skipBones, model, thighSlip = 0) {
  const batch = new Batch();
  const shapes = new THREE.Group();
  model(batch);
  batch.build(shapes);

  const { mesh: body } = skin[0];
  const { skeleton } = body;
  // From the world to the space the skeleton was bound in
  const toBindSpace = skeleton.bones[0].matrixWorld
    .clone()
    .multiply(skeleton.boneInverses[0])
    .invert();

  for (const { geometry, material, castShadow, receiveShadow } of shapes.children) {
    const { position } = geometry.attributes;
    const bounds = new THREE.Box3().setFromBufferAttribute(position).expandByScalar(SEARCH_MARGIN);
    const nearby = skin.filter(
      (point) => !skipBones.test(point.bone) && bounds.containsPoint(point),
    );
    const bones = new Uint16Array(position.count * BONES_PER_VERTEX);
    const weights = new Float32Array(position.count * BONES_PER_VERTEX);
    for (let i = 0; i < position.count; i++) {
      const place = scratchA.fromBufferAttribute(position, i);
      pullOfBones(nearby, place, skipBones, thighSlip).forEach(([bone, weight], k) => {
        bones[i * BONES_PER_VERTEX + k] = bone;
        weights[i * BONES_PER_VERTEX + k] = weight;
      });
    }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(bones, BONES_PER_VERTEX));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, BONES_PER_VERTEX));

    const cloth = new THREE.SkinnedMesh(geometry, material);
    Object.assign(cloth, { castShadow, receiveShadow, frustumCulled: false });
    cloth.bind(skeleton, toBindSpace);
    body.parent.add(cloth);
  }
}
