import * as THREE from 'three';
import { clamp } from '../core/math.js';

/**
 * Builds a geometry from flat arrays. Pass null for `normals` to work them out from the triangles.
 */
export function geometryFrom(positions, normals, uvs, indices) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (uvs) {
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  }
  if (indices) {
    geometry.setIndex(indices);
  }
  if (normals) {
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  } else {
    geometry.computeVertexNormals();
  }
  return geometry;
}

// --- Lofts ---

const loftTangent = new THREE.Vector3();
const loftSide = new THREE.Vector3();
const loftUp = new THREE.Vector3();

// Sets loftSide and loftUp to the two axes of the ring around `centers[i]`, square to the path.
function aimRing(centers, i) {
  const next = centers[Math.min(i + 1, centers.length - 1)];
  const previous = centers[Math.max(i - 1, 0)];
  loftTangent.subVectors(next, previous).normalize();
  loftSide.set(1, 0, 0);
  if (Math.abs(loftTangent.x) > 0.85) {
    loftSide.set(0, 0, 1);
  }
  loftSide.addScaledVector(loftTangent, -loftSide.dot(loftTangent)).normalize();
  loftUp.crossVectors(loftTangent, loftSide);
}

function addRings(positions, uvs, sections, segments) {
  const centers = sections.map(([center]) => new THREE.Vector3(...center));
  let distance = 0;
  sections.forEach(([, radius, radius2 = radius], i) => {
    if (i) {
      distance += centers[i].distanceTo(centers[i - 1]);
    }
    aimRing(centers, i);
    const { x, y, z } = centers[i];
    const circumference = Math.PI * (radius + radius2);
    for (let k = 0; k <= segments; k++) {
      const angle = (k / segments) * Math.PI * 2;
      const a = Math.cos(angle) * radius;
      const b = Math.sin(angle) * radius2;
      positions.push(
        x + loftSide.x * a + loftUp.x * b,
        y + loftSide.y * a + loftUp.y * b,
        z + loftSide.z * a + loftUp.z * b,
      );
      uvs.push((k / segments) * circumference, distance);
    }
  });
}

function addCap(positions, uvs, indices, sections, section, segments) {
  const middle = positions.length / 3;
  positions.push(...sections[section][0]);
  uvs.push(0, 0);
  for (let k = 0; k < segments; k++) {
    const a = section * (segments + 1) + k;
    if (section) {
      indices.push(a, a + 1, middle);
    } else {
      indices.push(a + 1, a, middle);
    }
  }
}

// The first and last point of a ring share a place but not a uv. Averaging their normals hides the seam.
function smoothSeam(normals, ringCount, segments) {
  for (let i = 0; i < ringCount; i++) {
    const first = i * (segments + 1);
    const last = first + segments;
    const x = normals.getX(first) + normals.getX(last);
    const y = normals.getY(first) + normals.getY(last);
    const z = normals.getZ(first) + normals.getZ(last);
    const length = Math.hypot(x, y, z) || 1;
    normals.setXYZ(first, x / length, y / length, z / length);
    normals.setXYZ(last, x / length, y / length, z / length);
  }
}

/**
 * Stretches a skin over rings placed along a path. Each section is `[[x, y, z], radius, radius2?]`;
 * with a second radius the ring is an ellipse.
 */
export function loftGeometry(sections, segments = 10, cap = true) {
  const positions = [];
  const uvs = [];
  const indices = [];
  addRings(positions, uvs, sections, segments);
  const ringSize = segments + 1;
  for (let i = 1; i < sections.length; i++) {
    for (let k = 0; k < segments; k++) {
      const a = (i - 1) * ringSize + k;
      indices.push(a, a + 1, a + ringSize, a + 1, a + ringSize + 1, a + ringSize);
    }
  }
  if (cap) {
    addCap(positions, uvs, indices, sections, 0, segments);
    addCap(positions, uvs, indices, sections, sections.length - 1, segments);
  }
  const geometry = geometryFrom(positions, null, uvs, indices);
  smoothSeam(geometry.attributes.normal, sections.length, segments);
  return geometry;
}

// --- Sheets ---

/**
 * A sheet of `columns` by `rows` cells. `pointAt(u, v)` returns `[x, y, z]` for u and v from 0 to 1.
 */
export function gridGeometry(columns, rows, pointAt, uvScale = 1) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const [x, y, z] = pointAt(column / columns, row / rows);
      positions.push(x, y, z);
      uvs.push(x * uvScale, z * uvScale);
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const a = row * (columns + 1) + column;
      const b = a + columns + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return geometryFrom(positions, null, uvs, indices);
}

// Meters between the points of a snow drift.
const DRIFT_POINT_SPACING = 0.11;

// Smooth bumps from about -1 to 1.
const ripple = (x, y) =>
  Math.sin(x * 1.7 + y * 2.3) * 0.5 +
  Math.sin(x * 3.9 - y * 1.3 + 2) * 0.3 +
  Math.sin(x * 7.3 + y * 6.1) * 0.2;

// Turns 0..1 into -1..1, with more points near the edges, where the drift curves most.
const crowdTowardEdges = (t) => {
  const signed = t * 2 - 1;
  return Math.sign(signed) * Math.pow(Math.abs(signed), 0.72);
};

// 1 across most of the drift, rounding off to 0 at -1 and 1.
const shoulder = (t) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 6)), 0.42);

/**
 * A snow drift with rounded shoulders, an uneven edge and a lumpy top. `seed` varies the lumps.
 */
export function moundGeometry(width, depth, height, seed = 0) {
  const columns = clamp(Math.ceil(width / DRIFT_POINT_SPACING), 6, 60);
  const rows = clamp(Math.ceil(depth / DRIFT_POINT_SPACING), 5, 60);
  return gridGeometry(columns, rows, (u, v) => {
    const x = crowdTowardEdges(u);
    const z = crowdTowardEdges(v);
    const edgeWobble =
      1 +
      (0.06 * ripple(x * width * 1.3 + seed, z * depth * 1.3)) /
        Math.max(0.4, Math.min(width, depth));
    const lumps = 0.84 + 0.2 * ripple(x * width * 1.1 + seed, z * depth * 1.1 + seed);
    return [
      ((x * width) / 2) * edgeWobble,
      height * (shoulder(x) * shoulder(z)) * lumps,
      ((z * depth) / 2) * edgeWobble,
    ];
  });
}

// --- Roofs ---

/**
 * The solid triangle of a gable roof, standing on y = 0 with its ridge along x.
 */
export function gableGeometry(width, rise, depth) {
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const slopeLength = Math.hypot(rise, halfDepth);
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const addFace = (corners, normal, cornerUvs) => {
    const first = positions.length / 3;
    const cornerCount = corners.length / 3;
    positions.push(...corners);
    for (let i = 0; i < cornerCount; i++) {
      normals.push(...normal);
    }
    uvs.push(...cornerUvs);
    for (let i = 1; i < cornerCount - 1; i++) {
      indices.push(first, first + i, first + i + 1);
    }
  };

  for (const s of [1, -1]) {
    addFace(
      [s * halfWidth, 0, s * halfDepth, s * halfWidth, 0, -s * halfDepth, s * halfWidth, rise, 0],
      [s, 0, 0],
      [0, 0, depth, 0, halfDepth, rise],
    );
  }
  for (const s of [1, -1]) {
    // prettier-ignore
    addFace(
      [
        -s * halfWidth, 0, s * halfDepth,
        s * halfWidth, 0, s * halfDepth,
        s * halfWidth, rise, 0,
        -s * halfWidth, rise, 0,
      ],
      [0, halfDepth / slopeLength, (s * rise) / slopeLength],
      [0, 0, width, 0, width, slopeLength, 0, slopeLength],
    );
  }
  // prettier-ignore
  addFace(
    [
      -halfWidth, 0, -halfDepth,
      halfWidth, 0, -halfDepth,
      halfWidth, 0, halfDepth,
      -halfWidth, 0, halfDepth,
    ],
    [0, -1, 0],
    [0, 0, width, 0, width, depth, 0, depth],
  );
  return geometryFrom(positions, normals, uvs, indices);
}
