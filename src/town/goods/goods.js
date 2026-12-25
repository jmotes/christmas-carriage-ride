import { displayBakery } from './bakery.js';
import { displayBooks } from './books.js';
import { displayClocks } from './clocks.js';
import { displayGeneralGoods } from './general.js';
import { displayHats } from './hats.js';
import { displayToys } from './toys.js';

/**
 * Fills a display window, by what the shop sells. Each is called as `(batch, width)` in a frame
 * whose origin is the middle of the window's floor, at the glass; the back wall is at z = -1.
 */
export const DISPLAYS = {
  toys: displayToys,
  bakery: displayBakery,
  books: displayBooks,
  clocks: displayClocks,
  hats: displayHats,
  general: displayGeneralGoods,
};
