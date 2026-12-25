import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RAW_ROOT, resizeToCanvas, saveModel, saveWebp } from './files.js';

const PROPS = [
  'street_lamp_02',
  'wicker_basket_01',
  'wine_barrel_01',
  'wooden_crate_02',
  'painted_wooden_bench',
  'wooden_lantern_01',
];

const MAPS = [
  { map: 'map', suffix: 'd', size: 512 },
  { map: 'normalMap', suffix: 'n', size: 512 },
  { map: 'roughnessMap', suffix: 'a', size: 256 },
];

export async function bakeProps() {
  const saved = [];
  for (const name of PROPS) saved.push(...(await bakeProp(name)));
  return saved;
}

async function bakeProp(name) {
  const { scene } = await new GLTFLoader().loadAsync(`${RAW_ROOT}model/${name}/${name}.gltf`);
  scene.updateMatrixWorld(true);
  const prop = new THREE.Group();
  const materials = {};
  scene.traverse((node) => {
    if (!node.isMesh) return;
    prop.add(plainCopy(node));
    materials[node.material.name] = node.material;
  });

  const saved = [await saveModel(prop, `prop/${name}.json`)];
  for (const [materialName, material] of Object.entries(materials)) {
    // The page draws lantern glass with a plain material
    if (materialName.includes('glass')) continue;
    for (const { map, suffix, size } of MAPS) {
      if (!material[map]) continue;
      const canvas = resizeToCanvas(material[map], size);
      saved.push(await saveWebp(canvas, `prop/${materialName}_${suffix}.webp`));
    }
  }
  return saved;
}

/**
 * Copies a mesh with its placement applied, keeping only what the page needs and the material's name.
 */
function plainCopy(node) {
  const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld);
  for (const name of Object.keys(geometry.attributes)) {
    if (!['position', 'normal', 'uv'].includes(name)) geometry.deleteAttribute(name);
  }
  const material = new THREE.MeshStandardMaterial({ name: node.material.name });
  const copy = new THREE.Mesh(geometry, material);
  copy.name = node.name;
  return copy;
}
