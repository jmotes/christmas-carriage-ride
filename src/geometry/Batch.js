import * as THREE from 'three';
import { color, transform } from '../core/math.js';
import { SNOW_COLOR, UNLIT_MATERIALS, materials } from '../materials/materials.js';
import { boxGeometry } from './boxGeometry.js';
import { geometryFrom, loftGeometry, moundGeometry } from './shapes.js';
import { splitLongEdges } from './splitLongEdges.js';

// Boxes of these materials keep sharp edges: they join up into larger walls, or are too soft or bright to show a bevel.
const SHARP_EDGED = /brick|clap|rubble|slate|plank|snow|glass|room|glow|stain|water/;
// Meters.
const MAX_BEVEL = 0.012;

// Glass is drawn after the solid things behind it.
const GLASS_RENDER_ORDER = 3;

// Farthest distance in meters between two points with baked light. Walls show shadows best; trim is mostly narrow
// strips, where points add up quickly. Anything not listed is fine enough already or not lit by baked light.
const LIGHT_SPACING = [
  [/^(brick|clap|snow|rubble)/, 0.4],
  [/^(paint|stone|slate|plank|oak|iron|bark|sign|dirt)/, 1.4],
];

const cachedShapes = {};

const cached = (id, makeShape) => (cachedShapes[id] ??= makeShape());

const scratchVector = new THREE.Vector3();
const worldMatrix = new THREE.Matrix4();
const normalMatrix = new THREE.Matrix3();

const emptyPart = () => ({
  positions: [],
  normals: [],
  uvs: [],
  colors: [],
  indices: [],
  vertexCount: 0,
});

function appendVertices(part, { position, normal, uv }, tint) {
  const tintAt = typeof tint === 'function' ? tint : null;
  const flatColor = tintAt || tint.isColor ? tint : color(tint);
  for (let i = 0; i < position.count; i++) {
    scratchVector.fromBufferAttribute(position, i);
    const { x, y, z } = scratchVector;
    const vertexColor = tintAt ? tintAt(x, y, z, normal.getY(i)) : flatColor;
    scratchVector.applyMatrix4(worldMatrix);
    part.positions.push(scratchVector.x, scratchVector.y, scratchVector.z);
    scratchVector.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
    part.normals.push(scratchVector.x, scratchVector.y, scratchVector.z);
    part.uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    part.colors.push(vertexColor.r, vertexColor.g, vertexColor.b);
  }
}

function appendTriangles(part, index, count) {
  // A mirroring matrix turns triangles inside out, so their corners go in the other way around
  const isMirrored = worldMatrix.determinant() < 0;
  const first = part.vertexCount;
  const vertexAt = (i) => first + (index ? index.getX(i) : i);
  for (let i = 0; i < count; i += 3) {
    const a = vertexAt(i);
    const b = vertexAt(i + 1);
    const c = vertexAt(i + 2);
    if (isMirrored) {
      part.indices.push(a, c, b);
    } else {
      part.indices.push(a, b, c);
    }
  }
}

function cylinderGeometry(topRadius, bottomRadius, height, segments) {
  const geometry = new THREE.CylinderGeometry(topRadius, bottomRadius, height, segments);
  geometry.translate(0, height / 2, 0);
  // Scale the uvs to meters
  const uvs = geometry.attributes.uv;
  const widest = Math.max(topRadius, bottomRadius);
  for (let i = 0; i < uvs.count; i++) {
    uvs.setXY(i, uvs.getX(i) * 6.28 * widest, uvs.getY(i) * height);
  }
  return geometry;
}

// A side profile of [z, y] points run along x, with flat ends.
function mouldingGeometry(width, profile) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const count = profile.length;
  for (const side of [-1, 1]) {
    profile.forEach(([z, y], i) => {
      positions.push((side * width) / 2, y, z);
      uvs.push((side * width) / 2, i * 0.1);
    });
  }
  for (let i = 0; i < count - 1; i++) {
    indices.push(i, count + i, i + 1, i + 1, count + i, count + i + 1);
  }
  for (let i = 1; i < count - 1; i++) {
    indices.push(0, i, i + 1, count, count + i + 1, count + i);
  }
  // Separate triangles give every face of the profile a crisp edge
  const geometry = geometryFrom(positions, null, uvs, indices).toNonIndexed();
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Collects many small shapes and merges them into one mesh per material, which draws far faster than separate meshes.
 *
 * In every method `material` is a key of `materials`, and `tint` is a color, a hex string, or a function
 * `(x, y, z, normalY)` that returns the color of each vertex. Lengths are meters, angles radians, and y is the
 * underside of the shape, except for `sphere` and `torus`, where it is the center.
 */
export class Batch {
  constructor() {
    this.parts = {};
    this.matrix = new THREE.Matrix4();
    this.matrixStack = [];
  }

  /**
   * Runs `build(batch)` with everything it adds placed relative to `matrix`.
   */
  within(matrix, build) {
    this.matrixStack.push(this.matrix.clone());
    this.matrix.multiply(matrix);
    build(this);
    this.matrix = this.matrixStack.pop();
    return this;
  }

  /**
   * World position of a point given relative to the current `within`.
   */
  toWorld(x = 0, y = 0, z = 0) {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.matrix);
  }

  add(material, geometry, tint, matrix) {
    const part = (this.parts[material] ??= emptyPart());
    worldMatrix.copy(this.matrix);
    if (matrix) {
      worldMatrix.multiply(matrix);
    }
    normalMatrix.getNormalMatrix(worldMatrix);
    const { index, attributes } = geometry;
    const vertexCount = attributes.position.count;
    appendVertices(part, attributes, tint);
    appendTriangles(part, index, index ? index.count : vertexCount);
    part.vertexCount += vertexCount;
    return this;
  }

  box(material, tint, width, height, depth, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    const bevel = SHARP_EDGED.test(material)
      ? 0
      : Math.min(MAX_BEVEL, Math.min(width, height, depth) * 0.22);
    const geometry = boxGeometry(width, height, depth, bevel);
    return this.add(material, geometry, tint, transform(x, y, z, ry, rx, rz));
  }

  cylinder(
    material,
    tint,
    topRadius,
    bottomRadius,
    height,
    x = 0,
    y = 0,
    z = 0,
    segments = 10,
    ry = 0,
    rx = 0,
    rz = 0,
  ) {
    const geometry = cached(`cylinder ${topRadius},${bottomRadius},${height},${segments}`, () =>
      cylinderGeometry(topRadius, bottomRadius, height, segments),
    );
    return this.add(material, geometry, tint, transform(x, y, z, ry, rx, rz));
  }

  /**
   * Note the order of the stretch factors: height first, then width and depth.
   */
  sphere(material, tint, radius, x, y, z, sy = 1, sx = 1, sz = 1, segments = 14) {
    const geometry = cached(
      `sphere ${segments}`,
      () => new THREE.SphereGeometry(1, segments, Math.ceil(segments * 0.7)),
    );
    const matrix = transform(x, y, z, 0, 0, 0, radius * sx, radius * sy, radius * sz);
    return this.add(material, geometry, tint, matrix);
  }

  torus(material, tint, radius, thickness, x, y, z, rx = 0, ry = 0, segments = 24, rz = 0, sy = 1) {
    const geometry = cached(
      `torus ${radius},${thickness},${segments}`,
      () => new THREE.TorusGeometry(radius, thickness, 8, segments),
    );
    return this.add(material, geometry, tint, transform(x, y, z, ry, rx, rz, 1, sy, 1));
  }

  /**
   * A skin over rings along a path, see `loftGeometry` for the sections.
   */
  loft(material, tint, sections, segments, matrix) {
    return this.add(material, loftGeometry(sections, segments), tint, matrix);
  }

  /**
   * A round bar through a list of [x, y, z] points.
   */
  tube(material, tint, points, radius, segments = 6) {
    const sections = points.map((point) => [point, radius]);
    return this.loft(material, tint, sections, segments);
  }

  /**
   * A turned shape around the y axis, from a list of [y, radius].
   */
  lathe(material, tint, profile, segments = 16, matrix) {
    const sections = profile.map(([y, radius]) => [[0, y, 0], radius]);
    return this.loft(material, tint, sections, segments, matrix);
  }

  /**
   * An upright rectangle facing +z. `uv` is [left, bottom, width, height] of the part of the picture it shows.
   */
  panel(
    material,
    tint,
    width,
    height,
    x,
    y,
    z,
    uv = [-width / 2, 0, width, height],
    ry = 0,
    rx = 0,
  ) {
    const [left, bottom, uvWidth, uvHeight] = uv;
    const right = left + uvWidth;
    const top = bottom + uvHeight;
    const geometry = geometryFrom(
      [-width / 2, 0, 0, width / 2, 0, 0, width / 2, height, 0, -width / 2, height, 0],
      [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
      [left, bottom, right, bottom, right, top, left, top],
      [0, 1, 2, 0, 2, 3],
    );
    return this.add(material, geometry, tint, transform(x, y, z, ry, rx));
  }

  snowDrift(width, depth, height, x, y, z, ry = 0, rx = 0, rz = 0) {
    // Seeded by its place, so no two drifts look the same
    const geometry = moundGeometry(width, depth, height, x * 3 + z * 5 + width);
    return this.add('snow', geometry, SNOW_COLOR, transform(x, y, z, ry, rx, rz));
  }

  /**
   * A strip of moulding, `width` long, with a side profile given as a list of [z, y].
   */
  moulding(material, tint, width, profile, x = 0, y = 0, z = 0) {
    return this.add(material, mouldingGeometry(width, profile), tint, transform(x, y, z));
  }

  /**
   * Adds points to large faces, so that baked light has somewhere to go.
   */
  makeRoomForLight() {
    for (const name in this.parts) {
      const spacing = LIGHT_SPACING.find(([names]) => names.test(name));
      if (spacing) {
        splitLongEdges(this.parts[name], spacing[1]);
      }
    }
    return this;
  }

  /**
   * Adds one mesh per material to `parent` and empties the batch.
   */
  build(parent, castShadow = true) {
    for (const name in this.parts) {
      if (!materials[name]) {
        throw new Error('No material ' + name);
      }
      const { positions, normals, uvs, colors, indices } = this.parts[name];
      const geometry = geometryFrom(positions, normals, uvs, indices);
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      const mesh = new THREE.Mesh(geometry, materials[name]);
      const isLit = !UNLIT_MATERIALS.includes(name);
      mesh.castShadow = castShadow && isLit && name !== 'ice';
      mesh.receiveShadow = isLit;
      if (name === 'glass') {
        mesh.renderOrder = GLASS_RENDER_ORDER;
      }
      mesh.name = name;
      parent.add(mesh);
    }
    this.parts = {};
    return parent;
  }
}
