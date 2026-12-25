import * as THREE from 'three';
import { loadTexture } from '../core/assets.js';
import { color } from '../core/math.js';
import { weathered } from './weathered.js';

/**
 * Tint for snow drifts added to a batch.
 */
export const SNOW_COLOR = color('#e6ebf3');

/**
 * Materials that make their own light: they neither cast nor receive shadows.
 */
export const UNLIT_MATERIALS = ['glow', 'room', 'glass', 'stain'];

// A scanned surface. `size` is how many meters one copy of the picture covers, `bump` the normal map strength.
const photoMaterial = (name, size, bump, weathering) =>
  weathered(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: loadTexture(`tex/${name}_d.webp`, { repeat: size }),
      normalMap: loadTexture(`tex/${name}_n.webp`, { srgb: false, repeat: size }),
      normalScale: new THREE.Vector2(bump, bump),
      roughnessMap: loadTexture(`tex/${name}_a.webp`, { srgb: false, repeat: size }),
      aoMap: loadTexture(`tex/${name}_a.webp`, { srgb: false, repeat: size }),
    }),
    weathering,
  );

const plainMaterial = (settings, weathering) =>
  weathered(new THREE.MeshStandardMaterial({ vertexColors: true, ...settings }), weathering);

const SNOW_SPARKLE = /* glsl */ `
{
  // Cells of about a centimeter; a few of them glint, and which ones changes as the camera moves
  vec3 cellPosition = vWp * 85.0;
  vec3 cell = floor(cellPosition);
  float glint = step(0.9975, h31(cell + floor(cameraPosition * 2.2) * 3.0))
    * smoothstep(0.5, 0.1, length(fract(cellPosition) - 0.5));
  float nearness = 1.0 - smoothstep(4.0, 18.0, length(vViewPosition));
  float bakedBrightness;
  vec3 baked = softLight(vWp, vec3(0.0, 1.0, 0.0), bakedBrightness);
  totalEmissiveRadiance += vec3(0.8, 0.9, 1.1) * glint * nearness * 1.6 * clamp(baked * 1.5, 0.0, 1.0);
}`;

const FLOWING_WATER = /* glsl */ `
{
  // The slope of moving noise tilts the surface into ripples
  vec2 flow = vWp.xz * vec2(1.1, 2.6) + vec2(time * 0.55, 0.0);
  float height = fbm(vec3(flow, time * 0.25));
  float heightAlongX = fbm(vec3(flow + vec2(0.06, 0.0), time * 0.25));
  float heightAlongZ = fbm(vec3(flow + vec2(0.0, 0.06), time * 0.25));
  wN = normalize(vec3((height - heightAlongX) * 2.2, 1.0, (height - heightAlongZ) * 2.2));
  normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
}`;

/**
 * Every material a Batch can draw with, by name. windows.js adds `room`, `stain` and `glass`.
 */
export const materials = {
  // --- Photographed surfaces ---
  brickA: photoMaterial('red_brick_03', 1.55, 1.1, { snow: 0.5, grime: 0.5 }),
  brickB: photoMaterial('brick_wall_006', 2.6, 1.2, { snow: 0.5, grime: 0.5 }),
  brickC: photoMaterial('brick_wall_10', 1.9, 1.1, { snow: 0.5, grime: 0.4 }),
  clap: photoMaterial('weathered_plank_siding', 1.57, 1.1, { snow: 0.6, grime: 0.5 }),
  plank: photoMaterial('weathered_planks', 2, 1, { snow: 0.9 }),
  oak: photoMaterial('wood_table_worn', 0.8, 1, { snow: 0 }),
  slate: photoMaterial('roof_slates_03', 2.6, 1.3, { snow: 0.95 }),
  rubble: photoMaterial('castle_wall_slates', 2.2, 1.2, { snow: 0.9, grime: 0.4 }),
  bark: photoMaterial('pine_bark', 1, 1, { snow: 0.8 }),

  // --- Plain surfaces, colored per vertex ---
  stone: plainMaterial({ roughness: 0.82 }, { snow: 0.85, macro: 0.3, grime: 0.5 }),
  paint: plainMaterial(
    {
      roughness: 0.46,
      normalMap: loadTexture('tex/wood_table_worn_n.webp', { srgb: false, repeat: 0.7 }),
      normalScale: new THREE.Vector2(0.35, 0.35),
    },
    { snow: 0.8, macro: 0.28, grime: 0.4 },
  ),
  leather: plainMaterial({ roughness: 0.38 }, { macro: 0.3 }),
  iron: plainMaterial({ roughness: 0.48, metalness: 0.55 }, { snow: 0.8, macro: 0.3 }),
  brass: plainMaterial({ roughness: 0.26, metalness: 0.95 }, { snow: 0.25, macro: 0.25 }),
  cloth: plainMaterial(
    { color: new THREE.Color(1.5, 1.5, 1.5), roughness: 0.95, side: THREE.DoubleSide },
    { macro: 0.18, wool: true, snow: 0.3 },
  ),

  // --- Snow and ice ---
  snow: plainMaterial(
    {
      map: loadTexture('tex/snow_02_d.webp', { repeat: 2.2 }),
      normalMap: loadTexture('tex/snow_02_n.webp', { srgb: false, repeat: 2.2 }),
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.86,
    },
    { macro: 0.07, emissive: SNOW_SPARKLE },
  ),
  ice: weathered(
    new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.08,
      transparent: true,
      opacity: 0.72,
      ior: 1.31,
      specularIntensity: 1,
    }),
    { macro: 0 },
  ),

  // --- Shop goods, lit from inside the shop ---
  goods: plainMaterial({ roughness: 0.62 }, { inside: 1.15, macro: 0.2 }),
  goodsOak: photoMaterial('wood_table_worn', 0.8, 1, { inside: 1.3 }),

  // --- Everything else ---
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  sign: plainMaterial({ roughness: 0.42 }, { macro: 0.3, snow: 0.5 }),
  dirt: plainMaterial({ roughness: 0.95 }, { snow: 0.9, macro: 0.5 }),
  water: plainMaterial({ roughness: 0.07 }, { macro: 0, extra: FLOWING_WATER }),
};
