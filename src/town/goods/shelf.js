export const BRASS = '#c79a48';
export const RED = '#8c1620';
export const NEAR_BLACK = '#0e0b09';

/**
 * A shelf across a display window `width` meters wide. `y` is its underside.
 */
export const addShelf = (batch, width, y, z, depth = 0.24) =>
  batch.box('goodsOak', '#b08a62', width * 0.96, 0.03, depth, 0, y, z);
