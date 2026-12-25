import { geometryFrom } from './shapes.js';

// Both parts of a normal that points halfway between two axes.
const DIAGONAL = 0.7071;

const NO_UVS = [
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
];

const rectangle = (left, right, bottom, top) => [
  [left, bottom],
  [right, bottom],
  [right, top],
  [left, top],
];

/**
 * A box standing on y = 0 whose uvs are in meters, so pictures keep their size on every box.
 * `bevel` cuts the edges at 45 degrees by that many meters; those edges catch the light.
 */
export function boxGeometry(width, height, depth, bevel = 0) {
  const mesh = { positions: [], normals: [], uvs: [], indices: [] };
  // Outer planes, and the same planes moved in by the bevel
  const outerX = width / 2;
  const outerZ = depth / 2;
  const innerX = outerX - bevel;
  const innerZ = outerZ - bevel;
  const lowY = bevel;
  const highY = height - bevel;
  const size = { outerX, outerZ, innerX, innerZ, lowY, highY, height };

  addFaces(mesh, size);
  if (bevel) {
    addBevels(mesh, size, 1);
    addBevels(mesh, size, -1);
  }
  return geometryFrom(mesh.positions, mesh.normals, mesh.uvs, mesh.indices);
}

function addQuad(mesh, corners, normal, cornerUvs) {
  const first = mesh.positions.length / 3;
  for (const corner of corners) {
    mesh.positions.push(...corner);
    mesh.normals.push(...normal);
  }
  for (const uv of cornerUvs) {
    mesh.uvs.push(...uv);
  }
  mesh.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
}

// prettier-ignore
function addFaces(mesh, { outerX: X, outerZ: Z, innerX: x, innerZ: z, lowY, highY, height }) {
  const alongX = rectangle(-x, x, lowY, highY);
  const alongZ = rectangle(-z, z, lowY, highY);
  const level = rectangle(-x, x, -z, z);
  // front, back, right, left, top, underside
  addQuad(mesh, [[-x, lowY, Z], [x, lowY, Z], [x, highY, Z], [-x, highY, Z]], [0, 0, 1], alongX);
  addQuad(mesh, [[x, lowY, -Z], [-x, lowY, -Z], [-x, highY, -Z], [x, highY, -Z]], [0, 0, -1], alongX);
  addQuad(mesh, [[X, lowY, z], [X, lowY, -z], [X, highY, -z], [X, highY, z]], [1, 0, 0], alongZ);
  addQuad(mesh, [[-X, lowY, -z], [-X, lowY, z], [-X, highY, z], [-X, highY, -z]], [-1, 0, 0], alongZ);
  addQuad(mesh, [[-x, height, z], [x, height, z], [x, height, -z], [-x, height, -z]], [0, 1, 0], level);
  addQuad(mesh, [[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]], [0, -1, 0], level);
}

// Adds half of the twelve bevels: those of the front and right (`s` = 1) or back and left (`s` = -1),
// and both upright corners at that end in z.
// prettier-ignore
function addBevels(mesh, { outerX: X, outerZ: Z, innerX: x, innerZ: z, lowY, highY, height }, s) {
  const q = DIAGONAL;
  const addBevel = ([a, b, c, d], normal) => {
    // Mirrored corners run the other way around, so swap them to keep the quad facing out
    addQuad(mesh, s > 0 ? [a, b, c, d] : [b, a, d, c], normal, NO_UVS);
  };
  // Level edges: top and bottom along x, then top and bottom along z
  addBevel([[-x, highY, s * Z], [x, highY, s * Z], [x, height, s * z], [-x, height, s * z]], [0, q, s * q]);
  addBevel([[x, lowY, s * Z], [-x, lowY, s * Z], [-x, 0, s * z], [x, 0, s * z]], [0, -q, s * q]);
  addBevel([[s * X, highY, z], [s * X, highY, -z], [s * x, height, -z], [s * x, height, z]], [s * q, q, 0]);
  addBevel([[s * X, lowY, -z], [s * X, lowY, z], [s * x, 0, z], [s * x, 0, -z]], [s * q, -q, 0]);
  // Upright corners: right, then left
  addBevel([[x, lowY, s * Z], [X, lowY, s * z], [X, highY, s * z], [x, highY, s * Z]], [q, 0, s * q]);
  addBevel([[-X, lowY, s * z], [-x, lowY, s * Z], [-x, highY, s * Z], [-X, highY, s * z]], [-q, 0, s * q]);
}
