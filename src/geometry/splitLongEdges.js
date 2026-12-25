/**
 * Cuts the triangles of a batch part until no edge is longer than `maxLength` meters, adding points along the way.
 *
 * Baked light is stored per point, so a wall made of two large triangles would have no room for a shadow. Whether
 * an edge is cut depends only on its own length, so neighboring triangles always agree and no gaps open up.
 */
export function splitLongEdges(part, maxLength) {
  const isLong = makeLengthTest(part.positions, maxLength);
  const finished = [];
  let pending = part.indices;
  while (pending.length) {
    const midpoints = new Map();
    const next = [];
    for (let i = 0; i < pending.length; i += 3) {
      const corners = [pending[i], pending[i + 1], pending[i + 2]];
      const cuts = corners.map((corner, k) => {
        const other = corners[(k + 1) % 3];
        return isLong(corner, other) ? midpointOf(part, midpoints, corner, other) : -1;
      });
      if (cuts.every((cut) => cut < 0)) {
        finished.push(...corners);
      } else {
        cutTriangle(corners, cuts, next);
      }
    }
    pending = next;
  }
  part.indices = finished;
}

const makeLengthTest = (positions, maxLength) => (a, b) => {
  const x = positions[a * 3] - positions[b * 3];
  const y = positions[a * 3 + 1] - positions[b * 3 + 1];
  const z = positions[a * 3 + 2] - positions[b * 3 + 2];
  return x * x + y * y + z * z > maxLength * maxLength;
};

function midpointOf(part, midpoints, a, b) {
  const id = Math.min(a, b) * 2 ** 26 + Math.max(a, b);
  if (!midpoints.has(id)) {
    for (const [values, size] of [
      [part.positions, 3],
      [part.normals, 3],
      [part.uvs, 2],
      [part.colors, 3],
    ]) {
      for (let k = 0; k < size; k++) {
        values.push((values[a * size + k] + values[b * size + k]) / 2);
      }
    }
    midpoints.set(id, part.vertexCount++);
  }
  return midpoints.get(id);
}

/**
 * `cuts[k]` is the new point on the edge from corner k to the next one, or -1 where that edge stays whole.
 */
function cutTriangle(corners, cuts, triangles) {
  const cutCount = cuts.filter((cut) => cut >= 0).length;
  if (cutCount === 3) {
    const [a, b, c] = corners;
    const [ab, bc, ca] = cuts;
    triangles.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    return;
  }
  // Turn the triangle so that its first edge is cut and, with two cuts, its last edge is not
  const first = cuts.findIndex((cut, k) => cut >= 0 && (cutCount === 1 || cuts[(k + 2) % 3] < 0));
  const [a, b, c] = [0, 1, 2].map((k) => corners[(first + k) % 3]);
  const ab = cuts[first];
  if (cutCount === 1) {
    triangles.push(a, ab, c, ab, b, c);
    return;
  }
  const bc = cuts[(first + 1) % 3];
  triangles.push(ab, b, bc, a, ab, bc, a, bc, c);
}
