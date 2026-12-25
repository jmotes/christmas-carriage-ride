import { transform } from '../core/math.js';
import { wear } from './bodyFit.js';
import { bendArm } from './posing.js';
import { vec3 } from './vectors.js';

const COVER_RED = '#4c1817';
const COVER_GREEN = '#1d3329';
const PAPER = '#e8dcc0';
const INK = '#6a5c48';
const LINES_PER_PAGE = 6;

/**
 * One half of the open book: cover, page and lines of print.
 */
function addBookHalf(batch, side, cover) {
  batch.within(transform(0, 0, 0, 0, 0, side * 0.16), (half) => {
    half.box('cloth', cover, 0.15, 0.008, 0.21, side * 0.076, -0.012, 0);
    half.box('sign', '#fff', 0.0001, 0.0001, 0.0001); // too small to see
    half.box('stone', PAPER, 0.14, 0.012, 0.195, side * 0.072, -0.004, 0);
    for (let line = 0; line < LINES_PER_PAGE; line++) {
      const lineZ = -0.075 + line * 0.028;
      half.box('stone', INK, 0.11, 0.0012, 0.003, side * 0.072, 0.0085, lineZ);
    }
  });
}

/**
 * Gives a person an open songbook, held in both hands in front of the chest. They must still be
 * where `makePerson` left them, not yet placed in the town.
 */
export function holdSongbook(person) {
  const { bones, chest, scale, isFemale } = person.figure;
  const bookY = chest.y - 0.1 * scale;
  const bookZ = chest.z + 0.3 * scale;
  for (const [side, out] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const hand = vec3(chest.x + out * 0.13 * scale, bookY - 0.055 * scale, bookZ - 0.075 * scale);
    bendArm(bones, side, hand, vec3(out * 0.75, -1, -0.35));
  }
  person.armsPosed = true;

  wear(bones.Bip01_Spine2, (batch) =>
    batch.within(transform(chest.x, bookY, bookZ, 0, 0.62, 0, scale), (book) => {
      for (const side of [-1, 1]) {
        addBookHalf(book, side, isFemale ? COVER_RED : COVER_GREEN);
      }
    }),
  );
}
