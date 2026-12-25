import { loadRawImage, resizeToCanvas, saveWebp } from './files.js';

// Texture name and the size it is saved at, in pixels
const TEXTURES = {
  red_brick_03: 1024,
  brick_wall_006: 1024,
  brick_wall_10: 1024,
  weathered_plank_siding: 1024,
  white_planks_clean: 512,
  wood_peeling_paint_weathered: 512,
  roof_slates_03: 1024,
  snow_02: 1024,
  snow_floor: 512,
  cobblestone_floor_08: 1024,
  weathered_planks: 1024,
  wood_table_worn: 512,
  castle_wall_slates: 1024,
  pine_bark: 512,
};

// `arm` packs ambient occlusion, roughness and metalness into one picture
const MAPS = [
  { source: 'diffuse', suffix: 'd', quality: 0.8 },
  { source: 'nor_gl', suffix: 'n', quality: 0.88 },
  { source: 'arm', suffix: 'a', quality: 0.8 },
];

/**
 * How much of the wood grain's contrast to keep in the sidings that get painted in the scene.
 */
const GRAIN_CONTRAST = { white_planks_clean: 0.9, weathered_plank_siding: 0.55 };

export async function bakeTextures() {
  const saved = [];
  for (const [name, size] of Object.entries(TEXTURES)) {
    for (const { source, suffix, quality } of MAPS) {
      if (name.startsWith('snow') && source === 'arm') continue;
      const canvas = resizeToCanvas(await loadRawImage(`tex/${name}_${source}.jpg`), size);
      if (source === 'diffuse' && name in GRAIN_CONTRAST) {
        removeColor(canvas, GRAIN_CONTRAST[name]);
      }
      saved.push(await saveWebp(canvas, `tex/${name}_${suffix}.webp`, quality));
    }
  }
  return saved;
}

/**
 * Turns a photo into gray grain around one brightness, so the scene can paint it any color.
 */
function removeColor(canvas, contrast, targetBrightness = 205) {
  const context = canvas.getContext('2d');
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  const luminanceAt = (i) => 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2];

  let total = 0;
  for (let i = 0; i < data.length; i += 4) total += luminanceAt(i);
  const average = total / (data.length / 4);

  for (let i = 0; i < data.length; i += 4) {
    const gray = targetBrightness * (1 + (luminanceAt(i) / average - 1) * contrast);
    data[i] = data[i + 1] = data[i + 2] = Math.min(255, gray);
  }
  context.putImageData(image, 0, 0);
}
