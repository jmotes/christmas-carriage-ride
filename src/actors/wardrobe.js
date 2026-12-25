/**
 * Everyone's winter clothes, tailored and draped in Blender by `tools/clothes/drape.py`. Each figure has a set cut
 * for it, saved as parts (coat, skirt, cape…) that hang on the same bones as the body underneath.
 */

import * as THREE from 'three';
import { loadJson, loadTexture } from '../core/assets.js';
import { color } from '../core/math.js';
import { weathered } from '../materials/weathered.js';
import { MODEL_SCALE } from './personMaterials.js';

const BRAID_BLACK = '#0d0b0c';
const BUTTON_BRASS = '#8a6a34';

// Fine hairs on wool catch the light along the edges of a fold.
const WOOL_FUZZ_GLSL = /* glsl */ `
  float fuzzAmbient;
  vec3 fuzzLight = softLight(vWp, wN, fuzzAmbient);
  float fuzz = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
  totalEmissiveRadiance += (diffuseColor.rgb + .02) * fuzzLight * fuzz * .5;
`;

const BRAID_GLSL = /* glsl */ `
  float braid = texture2D(aoMap, vAoMapUv).g;
  diffuseColor.rgb = mix(diffuseColor.rgb, braidColor, smoothstep(.3, .7, braid) * .9);
`;

const wardrobe = {};

const bytesFrom = (text) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

/**
 * Loads the clothes for each of the named figures.
 */
export async function loadWardrobe(names) {
  const sets = await Promise.all(names.map((name) => loadJson(`rig/${name}_wear.json`)));
  names.forEach((name, i) => {
    wardrobe[name] = { ...sets[i], geometries: {} };
  });
}

/**
 * Unpacks one garment. `skeleton` belongs to the body it is worn on, whose bones may be in another order.
 */
function unpackGeometry({ low, size, ...packed }, boneNames, skeleton) {
  const steps = new Uint16Array(bytesFrom(packed.position).buffer);
  const positions = Float32Array.from(
    steps,
    (step, i) => low[i % 3] + (step / 65535) * size[i % 3],
  );
  const boneNumbers = boneNames.map((name) =>
    Math.max(
      0,
      skeleton.bones.findIndex((bone) => bone.name === name),
    ),
  );
  const geometry = new THREE.BufferGeometry();
  const add = (name, array, itemSize, normalized) =>
    geometry.setAttribute(name, new THREE.BufferAttribute(array, itemSize, normalized));
  add('position', positions, 3);
  add('normal', new Int8Array(bytesFrom(packed.normal).buffer), 3, true);
  add('uv', new Uint16Array(bytesFrom(packed.uv).buffer), 2, true);
  add(
    'skinIndex',
    bytesFrom(packed.bones).map((bone) => boneNumbers[bone]),
    4,
  );
  add('skinWeight', bytesFrom(packed.weights), 4, true);
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(bytesFrom(packed.index).buffer), 1));
  return geometry;
}

/**
 * Leaves out the triangles that the clothes cover; `bits` has a 1 for each of those.
 */
function withoutCovered(geometry, bits) {
  const { index } = geometry;
  const seen = [];
  for (let i = 0; i < index.count; i += 3) {
    const triangle = i / 3;
    if (!((bits[triangle >> 3] >> (triangle & 7)) & 1)) {
      seen.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
    }
  }
  const visible = new THREE.BufferGeometry();
  Object.assign(visible.attributes, geometry.attributes);
  Object.assign(visible.morphAttributes, geometry.morphAttributes);
  visible.morphTargetsRelative = geometry.morphTargetsRelative;
  visible.setIndex(seen);
  return visible;
}

const materialsByLook = {};

function makeWool(name, woolColor, snow) {
  const pictures = { srgb: false, clampEdge: true };
  return weathered(
    new THREE.MeshStandardMaterial({
      color: color(woolColor),
      normalMap: loadTexture(`rig/${name}_wear_n.webp`, pictures),
      aoMap: loadTexture(`rig/${name}_wear_a.webp`, pictures),
      roughness: 0.95,
      side: THREE.DoubleSide,
    }),
    {
      unit: MODEL_SCALE,
      macro: 0.12,
      snow,
      noOcc: true,
      wool: true,
      uniforms: { braidColor: { value: color(BRAID_BLACK) } },
      pars: 'uniform vec3 braidColor;',
      extra: BRAID_GLSL,
      emissive: WOOL_FUZZ_GLSL,
    },
  );
}

const makeBrass = () =>
  weathered(
    new THREE.MeshStandardMaterial({ color: color(BUTTON_BRASS), roughness: 0.35, metalness: 0.7 }),
    { unit: MODEL_SCALE, macro: 0, noOcc: true },
  );

const materialFor = (part, name, woolColor) => {
  if (part === 'buttons') {
    return (materialsByLook.brass ??= makeBrass());
  }
  const snow = part === 'cape' ? 0.14 : 0.08;
  return (materialsByLook[`${name} ${woolColor} ${snow}`] ??= makeWool(name, woolColor, snow));
};

/**
 * Dresses a body in the set called `name`, and takes away the skin underneath. `body` and `head` are the figure's
 * own meshes, and so is its loose hair, `opacity`, which not everyone has.
 */
export function putOnClothes(name, { body, head, opacity }, { coat, skirt = coat, scarf }) {
  const set = wardrobe[name];
  const colors = { coat, skirt, scarf, cape: coat, buttons: BUTTON_BRASS };
  for (const [part, packed] of Object.entries(set.parts)) {
    if (!colors[part]) {
      continue;
    }
    const geometry = (set.geometries[part] ??= unpackGeometry(
      packed,
      set.boneNames,
      body.skeleton,
    ));
    const garment = new THREE.SkinnedMesh(geometry, materialFor(part, name, colors[part]));
    Object.assign(garment, {
      name: part,
      castShadow: true,
      receiveShadow: true,
      frustumCulled: false,
    });
    garment.bind(body.skeleton, body.bindMatrix);
    body.parent.add(garment);
  }
  for (const [part, mesh] of Object.entries({ body, head, opacity })) {
    if (!mesh) {
      continue;
    }
    set.geometries[`bare ${part}`] ??= withoutCovered(
      mesh.geometry,
      bytesFrom(set.hidden[part] ?? ''),
    );
    mesh.geometry = set.geometries[`bare ${part}`];
  }
}
