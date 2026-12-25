// What the light bake knows about each material: shares of red, green and blue, 0..1.

/**
 * How much light each material sends back, on average over its picture.
 */
export const REFLECTED_COLORS = {
  brickA: [0.2, 0.1, 0.075],
  brickB: [0.2, 0.12, 0.09],
  brickC: [0.24, 0.15, 0.12],
  clap: [0.42, 0.42, 0.42],
  plank: [0.25, 0.22, 0.2],
  oak: [0.3, 0.2, 0.13],
  slate: [0.16, 0.17, 0.19],
  rubble: [0.25, 0.24, 0.23],
  bark: [0.2, 0.16, 0.13],
  stone: [0.8, 0.8, 0.8],
  paint: [0.9, 0.9, 0.9],
  iron: [0.6, 0.6, 0.6],
  brass: [0.7, 0.5, 0.3],
  cloth: [0.8, 0.8, 0.8],
  snow: [0.8, 0.82, 0.86],
  ice: [0.5, 0.55, 0.6],
  dirt: [0.2, 0.15, 0.1],
  sign: [0.2, 0.15, 0.1],
  water: [0.03, 0.04, 0.05],
  ground: [0.42, 0.43, 0.46],
};

/**
 * The light that glowing materials give off. Shop goods count as lights because the shop lights them.
 */
export const EMITTED_COLORS = {
  room: [0.62, 0.34, 0.14],
  glow: [1, 1, 1],
  stain: [0.62, 0.32, 0.13],
  goods: [0.6, 0.43, 0.24],
  goodsOak: [0.3, 0.2, 0.1],
};
