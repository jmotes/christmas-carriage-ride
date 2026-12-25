import { color } from '../core/math.js';
import { random } from '../core/random.js';
import { geometryFrom } from '../geometry/shapes.js';

// Parts shared by every building. They draw into the batch's current frame, fronts facing +z.

/**
 * A wall with real openings. Each hole is [x0, x1, y0, y1, depth]; its sides are closed back to
 * `depth` meters behind the wall (0.22 if left out).
 */
export function wall(batch, material, tint, x0, x1, y0, y1, holes = [], z = 0) {
  const quads = makeQuads();
  addWallFace(quads, x0, x1, y0, y1, holes, z);
  for (const hole of holes) {
    addHoleSides(quads, hole, z);
  }
  batch.add(material, quads.toGeometry(), tint);
}

/**
 * Splits the wall into a grid along the edges of the holes and fills the cells between them.
 */
function addWallFace(quads, x0, x1, y0, y1, holes, z) {
  const columns = sortedEdges([x0, x1, ...holes.flatMap((hole) => [hole[0], hole[1]])]);
  const rows = sortedEdges([y0, y1, ...holes.flatMap((hole) => [hole[2], hole[3]])]);
  for (let i = 0; i < columns.length - 1; i++) {
    for (let j = 0; j < rows.length - 1; j++) {
      const [left, right, bottom, top] = [columns[i], columns[i + 1], rows[j], rows[j + 1]];
      if (isInHole((left + right) / 2, (bottom + top) / 2, holes)) {
        continue;
      }
      quads.add(
        [
          [left, bottom, z],
          [right, bottom, z],
          [right, top, z],
          [left, top, z],
        ],
        [0, 0, 1],
        [left, bottom, right, bottom, right, top, left, top],
      );
    }
  }
}

const sortedEdges = (edges) => [...new Set(edges)].sort((a, b) => a - b);

const isInHole = (x, y, holes) =>
  holes.some(([left, right, bottom, top]) => x > left && x < right && y > bottom && y < top);

/**
 * Closes the four sides of an opening, from the wall's face back into the building.
 */
function addHoleSides(quads, [left, right, bottom, top, depth = 0.22], front) {
  const back = front - depth;
  // prettier-ignore
  const sides = [
    [[left, bottom, front], [left, top, front], [left, top, back], [left, bottom, back]],
    [[right, bottom, back], [right, top, back], [right, top, front], [right, bottom, front]],
    [[left, top, back], [left, top, front], [right, top, front], [right, top, back]],
    [[left, bottom, front], [left, bottom, back], [right, bottom, back], [right, bottom, front]],
  ];
  const uprightUvs = [0, bottom, 0, top, depth, top, depth, bottom];
  const levelUvs = [left, 0, left, depth, right, depth, right, 0];
  quads.add(sides[0], [1, 0, 0], uprightUvs);
  quads.add(sides[1], [-1, 0, 0], uprightUvs);
  quads.add(sides[2], [0, -1, 0], levelUvs);
  quads.add(sides[3], [0, 1, 0], levelUvs);
}

function makeQuads() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const triangles = [];
  return {
    add(corners, normal, cornerUvs) {
      const first = positions.length / 3;
      // The sides of a hole list their corners the other way around from the wall's face.
      const order = normal[2] ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      positions.push(...corners.flat());
      normals.push(...normal, ...normal, ...normal, ...normal);
      uvs.push(...cornerUvs);
      triangles.push(...order.map((corner) => first + corner));
    },
    toGeometry: () => geometryFrom(positions, normals, uvs, triangles),
  };
}

/**
 * Side view of a cornice as [z, y] points, 0.5 m deep and 0.46 m high before scaling.
 */
export const corniceProfile = (depthScale, heightScale = 1) => [
  [0, 0],
  [0.04 * depthScale, 0],
  [0.06 * depthScale, 0.05 * heightScale],
  [0.16 * depthScale, 0.08 * heightScale],
  [0.2 * depthScale, 0.15 * heightScale],
  [0.36 * depthScale, 0.17 * heightScale],
  [0.4 * depthScale, 0.2 * heightScale],
  [0.4 * depthScale, 0.28 * heightScale],
  [0.46 * depthScale, 0.31 * heightScale],
  [0.5 * depthScale, 0.38 * heightScale],
  [0.5 * depthScale, 0.42 * heightScale],
  [0, 0.46 * heightScale],
];

/**
 * Icicles hanging from an edge at height `y`, in clusters. The longest reach about `length`.
 */
export function icicles(batch, x0, x1, y, z, length = 0.5) {
  for (let x = x0; x < x1; x += random(0.04, 0.22)) {
    const isInCluster = Math.sin(x * 3.1 + y * 5 + z) > -0.35;
    if (!isInCluster) {
      continue;
    }
    const height = random(0.05, 0.13) + Math.pow(random(), 3) * length;
    const thickness = 0.004 + height * 0.035;
    const wobble = random(-0.015, 0.015);
    batch.cylinder('ice', '#c9dcec', thickness, 0.0015, height, x, y - height, z + wobble, 5);
  }
}

/**
 * A flat painted panel with a raised frame.
 */
export function signPanel(batch, tint, width, height, x, y, z) {
  batch.box('paint', tint, width, height, 0.03, x, y, z);
  const frame = color(tint).multiplyScalar(0.62);
  const frameZ = z + 0.012;
  for (const side of [-1, 1]) {
    const railY = side > 0 ? y + height - 0.07 : y + 0.045;
    const stileX = x + side * (width / 2 - 0.06);
    batch.box('paint', frame, 0.025, height - 0.1, 0.03, stileX, y + 0.05, frameZ);
    batch.box('paint', frame, width - 0.1, 0.025, 0.03, x, railY, frameZ);
  }
}

/**
 * Makes `chimney`, which adds a smoking chimney with two pots to `smokeSources`.
 */
export const makeChimney = (smokeSources) =>
  function chimney(batch, x, y, z, height, material = 'brickA', tint = '#c9b9b0') {
    const top = y + height;
    batch.box(material, tint, 0.85, height, 0.6, x, y, z);
    batch.box(material, tint, 0.98, 0.14, 0.72, x, top - 0.3, z);
    batch.box('stone', '#8a857a', 1.02, 0.09, 0.78, x, top, z);
    batch.snowDrift(1, 0.76, 0.16, x, top + 0.08, z);
    for (const potX of [-0.2, 0.2]) {
      batch.cylinder('stone', '#8d5a43', 0.1, 0.12, 0.42, x + potX, top + 0.06, z, 12);
    }
    const mouth = batch.toWorld(x - 0.2, top + 0.5, z);
    smokeSources.push({ x: mouth.x, y: mouth.y, z: mouth.z, k: 0.9 });
  };
