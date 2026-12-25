import * as THREE from 'three';
import { roadHeight, roadX } from '../../src/core/road.js';
import { LIGHT_GRID } from '../../src/core/uniforms.js';
import { MOON_DIRECTION } from '../../src/scene/sky.js';
import { litMeshes } from '../../src/scene/surfaceLight.js';
import { EMITTED_COLORS, REFLECTED_COLORS } from './surfaces.js';

const SKY_WIDTH = 1024;
const LAMP_POWER = 30; // the same as STREET_LAMP_POWER in ride/lampLight.js
const BRIGHTEST_GLOW = 6;
const TREE_COLOR = [0.02, 0.03, 0.025];
const PROP_COLOR = [0.25, 0.2, 0.15];

/**
 * Describes the whole scene in two files that `bake.py` reads: lists of numbers, one after another, in `scene.bin`,
 * and in `scene.json` where each list is, along with the lamps, the moon and the light grid.
 */
export function exportScene(renderer, sky, moon, town) {
  const lists = new Lists();
  const lit = litMeshes(town);
  const others = [];
  town.town.traverse((object) => {
    if (object.isMesh && !lit.includes(object) && isDrawn(object.name)) {
      others.push(object);
    }
  });

  const solids = new Triangles();
  const glows = new Triangles();
  for (const mesh of [...lit, ...others]) {
    const target = mesh.name in REFLECTED_COLORS ? solids : glows;
    target.addMesh(mesh);
  }
  for (const model of town.models) {
    // Light passes through the glass of a lantern
    if (!model.material.transparent) {
      addCopies(solids, model, PROP_COLOR);
    }
  }
  addTrees(solids, town.woods);
  addGreatTree(glows);

  solids.save(lists, 'solids');
  glows.save(lists, 'glows');
  lists.add('grid', gridPositions());
  lists.add('sky', drawSky(renderer, sky));
  const { r, g, b } = moon.color;
  const description = {
    lists: lists.places,
    litPoints: lit.reduce((sum, mesh) => sum + mesh.geometry.attributes.position.count, 0),
    skySize: [SKY_WIDTH, SKY_WIDTH / 2],
    gridSize: LIGHT_GRID.n,
    moon: {
      direction: MOON_DIRECTION.toArray(),
      light: [r, g, b].map((value) => value * moon.intensity),
    },
    lamps: town.lamps.map(([x, y, z, strength = 1]) => [x, y, z, strength * LAMP_POWER]),
  };
  return { description, blob: new Blob(lists.parts) };
}

const isDrawn = (name) => name in REFLECTED_COLORS || name in EMITTED_COLORS;

/**
 * Number lists on their way into one file.
 */
class Lists {
  constructor() {
    this.parts = [];
    this.places = {};
    this.size = 0;
  }

  add(name, values) {
    const type = values instanceof Uint32Array ? 'u4' : 'f4';
    this.places[name] = { type, start: this.size, length: values.length };
    this.parts.push(values);
    this.size += values.byteLength;
  }
}

/**
 * Triangles in world space with a color at every point: what a surface reflects, or the light it gives off.
 */
class Triangles {
  constructor() {
    this.pieces = [];
    this.pointCount = 0;
  }

  add(geometry, matrix, colorAt) {
    const { position, normal } = geometry.attributes;
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
    const points = new Float32Array(position.count * 3);
    const normals = new Float32Array(position.count * 3);
    const colors = new Float32Array(position.count * 3);
    const vector = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      vector
        .fromBufferAttribute(position, i)
        .applyMatrix4(matrix)
        .toArray(points, i * 3);
      vector.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
      vector.toArray(normals, i * 3);
      colors.set(colorAt(i), i * 3);
    }
    const indices = geometry.index
      ? Uint32Array.from(geometry.index.array)
      : Uint32Array.from({ length: position.count }, (_, i) => i);
    for (let i = 0; i < indices.length; i++) {
      indices[i] += this.pointCount;
    }
    this.pieces.push({ points, normals, colors, indices });
    this.pointCount += position.count;
  }

  addMesh(mesh) {
    const { name, geometry, matrixWorld } = mesh;
    const tint = geometry.attributes.color;
    const own = REFLECTED_COLORS[name] ?? EMITTED_COLORS[name];
    const isRoom = name === 'room'; // its color holds settings, of which red is the brightness
    this.add(geometry, matrixWorld, (i) => {
      if (!tint) {
        return own;
      }
      const channels = isRoom ? ['getX', 'getX', 'getX'] : ['getX', 'getY', 'getZ'];
      return own.map((value, k) => value * Math.min(tint[channels[k]](i), BRIGHTEST_GLOW));
    });
  }

  save(lists, name) {
    for (const key of ['points', 'normals', 'colors', 'indices']) {
      lists.add(`${name}.${key}`, joined(this.pieces.map((piece) => piece[key])));
    }
  }
}

function joined(arrays) {
  const length = arrays.reduce((sum, array) => sum + array.length, 0);
  const all = new arrays[0].constructor(length);
  let start = 0;
  for (const array of arrays) {
    all.set(array, start);
    start += array.length;
  }
  return all;
}

function addCopies(target, model, color) {
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < model.count; i++) {
    model.getMatrixAt(i, matrix);
    target.add(model.geometry, matrix.premultiply(model.matrixWorld), () => color);
  }
}

/**
 * Cones in place of the trees, whose thousands of see-through boughs would take far longer.
 */
function addTrees(target, trees) {
  const cone = new THREE.ConeGeometry(1, 1, 9).translate(0, 0.5, 0);
  const matrix = new THREE.Matrix4();
  for (const { x, y, z, r, h } of trees) {
    matrix.makeScale(r * 0.75, h * 0.92, r * 0.75).setPosition(x, y + h * 0.08, z);
    target.add(cone, matrix, () => TREE_COLOR);
  }
}

/**
 * The big tree in the square glows with its candles.
 */
function addGreatTree(target) {
  const cone = new THREE.ConeGeometry(4.4, 13, 24).translate(0, 8, -64);
  target.add(cone, new THREE.Matrix4(), () => [0.34, 0.2, 0.09]);
}

/**
 * Where the points of the light grid are in the world. The grid follows the bends and slopes of the road.
 */
function gridPositions() {
  const { min, n, step } = LIGHT_GRID;
  const positions = [];
  for (let slice = 0; slice < n[2]; slice++) {
    const z = min.z + slice * step.z;
    for (let row = 0; row < n[1]; row++) {
      for (let column = 0; column < n[0]; column++) {
        const x = min.x + column * step.x + roadX(z);
        positions.push(x, min.y + 0.3 + row * step.y + roadHeight(z), z);
      }
    }
  }
  return new Float32Array(positions);
}

/**
 * The sky unrolled into a rectangle, the way Blender wants it: each column is a compass direction, each row a height.
 */
function drawSky(renderer, sky) {
  const target = new THREE.WebGLRenderTarget(SKY_WIDTH, SKY_WIDTH / 2, { type: THREE.FloatType });
  const material = sky.material.clone();
  material.uniforms.time = { value: 0 };
  material.side = THREE.DoubleSide;
  material.vertexShader =
    'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  material.fragmentShader = material.fragmentShader
    .replace('varying vec3 vDirection;', 'varying vec2 vUv; vec3 vDirection;')
    .replace(
      'void main() {',
      `void main() {
        float turn = (0.5 - vUv.x) * 6.2831853;
        float rise = (vUv.y - 0.5) * 3.14159265;
        // Blender's z is up and its y points away: (x, y, z) there is (x, z, -y) here
        vDirection = vec3(cos(turn) * cos(rise), sin(rise), -sin(turn) * cos(rise));`,
    );
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(target);
  renderer.render(quad, new THREE.Camera());
  const pixels = new Float32Array(SKY_WIDTH * (SKY_WIDTH / 2) * 4);
  renderer.readRenderTargetPixels(target, 0, 0, SKY_WIDTH, SKY_WIDTH / 2, pixels);
  renderer.setRenderTarget(null);
  target.dispose();
  return pixels;
}
