/**
 * Triangle indices for a surface whose vertices are stored row after row. `rows` and `columns`
 * count the squares, so each row holds `columns + 1` vertices. `flipped` turns the faces over.
 */
export function gridTriangles(rows, columns, flipped = false) {
  const indices = [];
  const rowLength = columns + 1;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const here = row * rowLength + column;
      const below = here + rowLength;
      if (flipped) {
        indices.push(here, here + 1, below, here + 1, below + 1, below);
      } else {
        indices.push(here, below, here + 1, here + 1, below, below + 1);
      }
    }
  }
  return indices;
}
