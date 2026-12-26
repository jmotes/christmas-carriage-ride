import * as THREE from 'three';
import { IS_LITE } from '../core/device.js';
import { lerp } from '../core/math.js';
import { pick, random } from '../core/random.js';
import { boughDepthMaterial, boughMaterial } from './boughMaterials.js';

const UP = new THREE.Vector3(0, 1, 0);
const SIDEWAYS = new THREE.Vector3(1, 0, 0);

// Each bough turns this far from the last (radians), which spreads them evenly around a trunk.
const GOLDEN_ANGLE = 2.39996;

// The bough picture holds four variants, two by two; a tile is picked by its uv corner.
const TILE_CORNERS = [0, 0.5];

const BOUGHS_PER_WREATH = 78;

// Stretches of road are counted from here, along -z. From this stretch on, the road is in the woods.
const FIRST_STRETCH_Z = 40;
const FIRST_WOODS_STRETCH = 5;

// A unit card growing along +y that droops toward its tip and sides.
function droopingCard() {
  const card = new THREE.PlaneGeometry(1, 1, 2, 4).translate(0, 0.5, 0);
  const positions = card.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    positions.setZ(i, -x * x * 0.5 - y * y * 0.16);
  }
  card.computeVertexNormals();
  return card;
}

const boughGeometry = droopingCard();

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random(i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
}

/**
 * Collects evergreen boughs and draws them as instances. Every tree, wreath and garland is made of these.
 */
export class Boughs {
  constructor() {
    this.matrices = [];
    this.tiles = [];
    this.tints = [];
    this.trees = []; // { x, z, reach } of every tree, `reach` being its radius at the foot
  }

  /**
   * Adds one bough at `position`, growing along `direction` with its upper side to the sky.
   * `roll` turns it around its own stem, in radians.
   */
  add(position, direction, length, roll = 0, widthRatio = 1, tint = 1) {
    const along = direction.clone().normalize();
    const isUpright = Math.abs(along.y) > 0.97;
    const across = new THREE.Vector3().crossVectors(along, isUpright ? SIDEWAYS : UP).normalize();
    const facing = new THREE.Vector3().crossVectors(across, along);
    const matrix = new THREE.Matrix4().makeBasis(
      across.multiplyScalar(length * widthRatio * (IS_LITE ? 1.25 : 1)),
      along.multiplyScalar(length),
      facing.multiplyScalar(length),
    );
    if (roll) {
      matrix.multiply(new THREE.Matrix4().makeRotationY(roll));
    }
    matrix.setPosition(position);
    this.matrices.push(matrix);
    this.tiles.push(pick(TILE_CORNERS), pick(TILE_CORNERS), 0, 0);
    const brightness = tint * random(0.75, 1.15);
    this.tints.push(brightness * random(0.9, 1.05), brightness, brightness * random(0.9, 1.1));
  }

  /**
   * Takes away the boughs added last, until `count` are left.
   */
  cutBackTo(count) {
    this.matrices.length = count;
    this.tiles.length = count * 4;
    this.tints.length = count * 3;
  }

  /**
   * Adds a tree standing at x, y, z. `spread` is its radius as a share of its height.
   */
  tree(x, y, z, height, spread = 0.34, density = 1) {
    const maxRadius = height * spread;
    this.trees.push({ x, z, reach: maxRadius });
    const count = Math.round((height * 34 + 50) * density);
    const direction = new THREE.Vector3();
    const position = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const boughsBefore = this.matrices.length;
      // 0 at the lowest branches, 1 at the top
      const t = Math.pow(i / count, 1.25);
      const angle = i * GOLDEN_ANGLE + random(-0.3, 0.3);
      const radius = maxRadius * Math.pow(1 - t, 0.86) + height * 0.02;
      // Low branches hang, high ones reach up
      const lift = lerp(-0.32, 0.75, Math.pow(t, 1.6)) + random(-0.1, 0.1);
      direction.set(Math.cos(angle), lift, Math.sin(angle));
      const length = radius * random(0.85, 1.12) + 0.1;
      position.set(
        x + Math.cos(angle) * radius * 0.06,
        y + height * (0.07 + t * 0.87),
        z + Math.sin(angle) * radius * 0.06,
      );
      this.add(position, direction, length, random(-0.45, 0.45), 1.15, lerp(0.72, 1.05, t));
      if (i % 2 === 0) {
        // A shorter bough further out fills the gaps
        position.x += Math.cos(angle) * radius * 0.3;
        position.z += Math.sin(angle) * radius * 0.3;
        position.y += lift * radius * 0.3;
        this.add(position, direction, length * 0.72, random(-0.8, 0.8), 1.2, 0.9);
      }
      // Phones get half the boughs. The other half is made and thrown away, because it uses up random numbers: without
      // that, all that is built later would come out differently and no longer fit the baked light.
      if (IS_LITE && i % 4 > 1) {
        this.cutBackTo(boughsBefore);
      }
    }
    // Two crossed boughs form the tip
    position.set(x, y + height * 0.9, z);
    this.add(position, UP, height * 0.11, 0, 0.8);
    this.add(position, UP, height * 0.11, 1.57, 0.8);
  }

  /**
   * Adds a rope of greenery through world space points, one bough every `gap` meters, and returns its curve.
   */
  garland(points, thickness = 0.16, gap = 0.042) {
    const curve = new THREE.CatmullRomCurve3(points);
    const count = Math.max(3, Math.round(curve.getLength() / gap));
    const position = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const direction = new THREE.Vector3();
    for (let i = 0; i <= count; i++) {
      curve.getPointAt(i / count, position);
      curve.getTangentAt(i / count, tangent);
      // Sticks out sideways from the rope, then leans along it
      const angle = i * 2.4;
      direction
        .set(Math.cos(angle), Math.sin(angle), Math.cos(angle * 1.7))
        .addScaledVector(tangent, -direction.dot(tangent))
        .normalize()
        .multiplyScalar(0.8)
        .add(tangent);
      this.add(position, direction, thickness * random(1.4, 2.1), random(6), 1, 0.95);
    }
    return curve;
  }

  /**
   * Adds a wreath around `center`, facing along the level unit vector `normal`.
   */
  wreath(center, normal, radius) {
    const across = new THREE.Vector3(normal.z, 0, -normal.x);
    const position = new THREE.Vector3();
    const direction = new THREE.Vector3();
    for (let i = 0; i < BOUGHS_PER_WREATH; i++) {
      const angle = (i / BOUGHS_PER_WREATH) * 6.283;
      position
        .copy(center)
        .addScaledVector(across, Math.cos(angle) * radius)
        .addScaledVector(UP, Math.sin(angle) * radius);
      // Follows the ring, leaning inward, straight or outward in turn
      const lean = ((i % 3) - 1) * 0.55;
      direction.copy(across).multiplyScalar(-Math.sin(angle) + lean * Math.cos(angle));
      direction.y += Math.cos(angle) + lean * Math.sin(angle);
      direction.addScaledVector(normal, 0.35);
      this.add(position, direction, radius * 0.95, random(6), 1.1);
    }
  }

  /**
   * Builds one mesh per stretch of road, `size` meters each, so stretches out of view can be skipped. Out in the woods
   * the ride thins out far boughs by lowering `count`, while the shader widens the rest to cover for them.
   */
  buildInStretches(parent, size = 26) {
    const stretches = {};
    this.matrices.forEach((matrix, i) => {
      const z = matrix.elements[14];
      (stretches[Math.floor((FIRST_STRETCH_Z - z) / size)] ??= []).push(i);
    });
    return Object.entries(stretches).map(([key, indices]) => {
      const stretch = Number(key);
      const wild = stretch >= FIRST_WOODS_STRETCH;
      if (wild) {
        // In random order, dropping the last ones thins the trees evenly
        shuffle(indices);
      }
      const mesh = this.subset(indices).build(parent);
      mesh.computeBoundingSphere();
      mesh.frustumCulled = true;
      mesh.userData = {
        wild,
        n: indices.length,
        z0: FIRST_STRETCH_Z - stretch * size,
        z1: FIRST_STRETCH_Z - (stretch + 1) * size,
      };
      return mesh;
    });
  }

  subset(indices) {
    const boughs = new Boughs();
    for (const i of indices) {
      boughs.matrices.push(this.matrices[i]);
      boughs.tiles.push(...this.tiles.slice(i * 4, i * 4 + 4));
      boughs.tints.push(...this.tints.slice(i * 3, i * 3 + 3));
    }
    return boughs;
  }

  build(parent) {
    const geometry = boughGeometry.clone();
    const tiles = new Float32Array(this.tiles);
    geometry.setAttribute('tile', new THREE.InstancedBufferAttribute(tiles, 4));
    const mesh = new THREE.InstancedMesh(geometry, boughMaterial, this.matrices.length);
    this.matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.tints), 3);
    mesh.customDepthMaterial = boughDepthMaterial;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  }
}
