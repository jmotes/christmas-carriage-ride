import * as THREE from 'three';
import { lerp, smoothstep } from '../core/math.js';
import { TRACK_MAP, roadX } from '../core/road.js';
import { addCountryGround } from '../country/country.js';
import { geometryFrom, gridGeometry } from '../geometry/shapes.js';
import { groundAt, squareAmount, townAmount, unevenness } from './ground.js';
import { makeGroundMaterial } from './groundMaterial.js';
import { CURB_X } from './layout.js';

// The road strip is a grid that follows the bends. Row 0 is at the near end, behind the start.
const HALF_WIDTH = 9.45;
const COLUMNS = 200;
const COLUMN_WIDTH = (HALF_WIDTH * 2) / COLUMNS;
const ROW_LENGTH = 124 / 640;
const ROWS = Math.round(TRACK_MAP.len / ROW_LENGTH);
const ROWS_PER_MESH = 134;
const VERTICES_PER_ROW = COLUMNS + 1;

const rowZ = (row) => TRACK_MAP.top - row * ROW_LENGTH;
const offsetFromRoad = (column) => ((column / COLUMNS) * 2 - 1) * HALF_WIDTH;
const columnX = (column, z) => offsetFromRoad(column) + roadX(z);

/**
 * Adds all the snowy ground: the road strip, the country and the open fields.
 */
export function addGround(scene) {
  const samples = sampleRoadStrip();
  const material = makeGroundMaterial();
  for (let row = 0; row < ROWS; row += ROWS_PER_MESH) {
    const geometry = roadStripGeometry(row, Math.min(ROWS, row + ROWS_PER_MESH), samples);
    const mesh = addGroundMesh(scene, geometry, material);
    mesh.userData = { z0: rowZ(row), z1: rowZ(row + ROWS_PER_MESH) };
  }
  addCountryGround(scene, material);
  addGroundMesh(scene, fieldGeometry(9.44, 125), material);
  addGroundMesh(scene, fieldGeometry(-125, -9.44), material);
}

function addGroundMesh(scene, geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.name = 'ground';
  scene.add(mesh);
  return mesh;
}

/**
 * Ground height and snow depth at every vertex of the whole strip.
 */
function sampleRoadStrip() {
  const heights = new Float32Array(VERTICES_PER_ROW * (ROWS + 1));
  const snowDepths = new Float32Array(heights.length);
  for (let row = 0; row <= ROWS; row++) {
    const z = rowZ(row);
    for (let column = 0; column <= COLUMNS; column++) {
      const [height, snowDepth] = groundAt(columnX(column, z), z);
      const vertex = row * VERTICES_PER_ROW + column;
      heights[vertex] = height;
      snowDepths[vertex] = snowDepth;
    }
  }
  return { heights, snowDepths };
}

/**
 * One mesh of the strip. Normals use the whole strip's heights, so no seam shows.
 */
function roadStripGeometry(firstRow, lastRow, { heights, snowDepths }) {
  const positions = [];
  const normals = [];
  const surfaces = [];
  const trackUvs = [];
  for (let row = firstRow; row <= lastRow; row++) {
    const z = rowZ(row);
    const pavementAmount = 1 - squareAmount(z);
    for (let column = 0; column <= COLUMNS; column++) {
      const x = columnX(column, z);
      const vertex = row * VERTICES_PER_ROW + column;
      const pavement =
        z < -74 ? 0 : smoothstep(CURB_X - 0.04, CURB_X + 0.04, Math.abs(x)) * pavementAmount;
      positions.push(x, heights[vertex], z);
      normals.push(...roadStripNormal(row, column, heights));
      surfaces.push(snowDepths[vertex], pavement, townAmount(z));
      trackUvs.push(
        offsetFromRoad(column) / TRACK_MAP.wide + 0.5,
        (TRACK_MAP.top - z) / TRACK_MAP.len,
      );
    }
  }
  const unusedUvs = new Array((positions.length / 3) * 2).fill(0);
  const triangles = gridTriangles(lastRow - firstRow);
  const geometry = geometryFrom(positions, normals, unusedUvs, triangles);
  return withGroundAttributes(geometry, surfaces, trackUvs);
}

/**
 * Surface normal from the heights of the four neighbors.
 */
function roadStripNormal(row, column, heights) {
  const vertex = row * VERTICES_PER_ROW + column;
  const left = column ? vertex - 1 : vertex;
  const right = column < COLUMNS ? vertex + 1 : vertex;
  const behind = row ? vertex - VERTICES_PER_ROW : vertex;
  const ahead = row < ROWS ? vertex + VERTICES_PER_ROW : vertex;
  const z = rowZ(row);
  const roadLean = roadX(z + 0.5) - roadX(z - 0.5);
  const slopeX = (heights[right] - heights[left]) / ((right - left) * COLUMN_WIDTH);
  const rowsApart = (ahead - behind) / VERTICES_PER_ROW;
  const slopeZ = (heights[behind] - heights[ahead]) / (rowsApart * ROW_LENGTH) - slopeX * roadLean;
  const length = Math.hypot(slopeX, 1, slopeZ);
  return [-slopeX / length, 1 / length, -slopeZ / length];
}

function gridTriangles(rows) {
  const triangles = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const near = row * VERTICES_PER_ROW + column;
      const far = near + VERTICES_PER_ROW;
      triangles.push(near, near + 1, far, near + 1, far + 1, far);
    }
  }
  return triangles;
}

/**
 * Open, gently rolling snow beside the square, between two x positions.
 */
function fieldGeometry(x0, x1) {
  const [nearZ, farZ] = [-25, -74];
  const surfaces = [];
  const geometry = gridGeometry(60, 36, (u, v) => {
    const x = lerp(x0, x1, u);
    const z = lerp(farZ, nearZ, v);
    const rolling = smoothstep(9.4, 16, Math.max(Math.abs(x), -z - 74));
    const hills = 0.12 * Math.sin(x * 0.31 + z * 0.17) + 0.1 * Math.sin(z * 0.43);
    surfaces.push(0.2, 0, 1);
    return [x, 0.2 + 0.03 * unevenness(x * 0.5, z * 0.5) + rolling * hills, z];
  });
  // Nothing drives here: -1 keeps the fields outside the track texture.
  const trackUvs = new Float32Array((surfaces.length / 3) * 2).fill(-1);
  return withGroundAttributes(geometry, surfaces, trackUvs);
}

/**
 * Sets the two attributes the ground material reads.
 */
function withGroundAttributes(geometry, surfaces, trackUvs) {
  geometry.setAttribute('aS', new THREE.Float32BufferAttribute(surfaces, 3));
  geometry.setAttribute('aT', new THREE.Float32BufferAttribute(trackUvs, 2));
  return geometry;
}
