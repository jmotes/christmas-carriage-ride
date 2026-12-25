import * as THREE from 'three';
import { loadTexture } from '../core/assets.js';
import { color } from '../core/math.js';
import { weathered } from '../materials/weathered.js';

export const MODEL_SCALE = 0.01; // the models are made in centimeters

// Models that come without a hair texture
const WITHOUT_HAIR = /Male_Adult_13|Child/;

const FACE_TINT_GLSL = /* glsl */ `
  diffuseColor.rgb = pow(diffuseColor.rgb, vec3(.92)) * vec3(1.06, .95, .9);
`;

// A little of the surrounding light shines through skin, more red than blue.
const FACE_GLOW_GLSL = /* glsl */ `
  float skinAmbient;
  vec3 skinLight = softLight(vWp, wN, skinAmbient);
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .55, .4) * skinLight * .07;
`;

// Keeps the light and dark of the painted clothes, but gives them the coat's own color.
const COAT_DYE_GLSL = /* glsl */ `
  float clothBrightness = dot(diffuseColor.rgb, vec3(.33));
  diffuseColor.rgb = coat * (.45 + 1.1 * pow(clothBrightness, .6));
`;

const makeFaceMaterial = (map, normalMap) =>
  weathered(new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.58 }), {
    unit: MODEL_SCALE,
    macro: 0.04,
    noOcc: true,
    extra: FACE_TINT_GLSL,
    emissive: FACE_GLOW_GLSL,
  });

const makeClothesMaterial = (map, coatColor) =>
  weathered(new THREE.MeshStandardMaterial({ map, roughness: 0.92 }), {
    unit: MODEL_SCALE,
    macro: 0.1,
    noOcc: true,
    wool: true,
    uniforms: { coat: { value: color(coatColor).multiplyScalar(1.5) } },
    pars: 'uniform vec3 coat;',
    extra: COAT_DYE_GLSL,
  });

const makeHairMaterial = (map) =>
  weathered(
    new THREE.MeshStandardMaterial({
      map,
      roughness: 0.6,
      alphaTest: 0.35,
      alphaToCoverage: true,
      side: THREE.DoubleSide,
    }),
    { unit: MODEL_SCALE, macro: 0, noOcc: true },
  );

const materialsByLook = {};

/**
 * The materials for a model in a coat of the given color, shared by everyone with the same look.
 * The keys are the names of the model's parts; its hair is called `opacity`.
 */
export function personMaterials(model, coatColor) {
  const look = model + coatColor;
  if (materialsByLook[look]) {
    return materialsByLook[look];
  }
  const texture = (part, options) => loadTexture(`rig/${model}_${part}.webp`, options);
  const head = makeFaceMaterial(texture('head'), texture('headn', { srgb: false }));
  const body = makeClothesMaterial(texture('body'), coatColor);
  const opacity = WITHOUT_HAIR.test(model) ? null : makeHairMaterial(texture('hair'));
  materialsByLook[look] = { head, body, opacity };
  return materialsByLook[look];
}
