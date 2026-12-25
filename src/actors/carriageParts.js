/**
 * Paints and small parts shared by the carriage body and its fore-carriage.
 */
export const GREEN_PAINT = '#1f4439';
export const DARK_PAINT = '#0e1d19';
export const RED_PAINT = '#5a1218';
export const RED_LEATHER = '#5a211a';
export const BRASS = '#d8a850';
export const IRON = '#17191a';
export const OAK = '#6a4a38';

const SPRING_STEEL = '#161819';
const SPRING_LEAVES = 3;
const POINTS_PER_LEAF = 9;

/**
 * An elliptic leaf spring: two stacks of steel leaves bowed apart, `length` long in z. `bow` is how
 * far each stack stands from the middle (x, y, z).
 */
export function addSpring(batch, x, y, z, length, bow) {
  for (const side of [-1, 1]) {
    for (let leaf = 0; leaf < SPRING_LEAVES; leaf++) {
      const shortening = 1 - leaf * 0.22;
      const sections = Array.from({ length: POINTS_PER_LEAF }, (_, k) => {
        const t = (k / (POINTS_PER_LEAF - 1)) * 2 - 1;
        const height = side * (bow * (1 - t * t) - leaf * 0.011);
        return [[x, y + height, z + ((t * length) / 2) * shortening], 0.02, 0.006];
      });
      batch.loft('iron', SPRING_STEEL, sections, 6);
    }
  }
}
