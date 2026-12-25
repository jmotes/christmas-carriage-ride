import * as THREE from 'three';
import { loadModel, loadTexture } from '../core/assets.js';
import { weathered } from '../materials/weathered.js';

/**
 * Loads the scanned models (barrels, crates, benches...) and adds every copy to the scene.
 * `placements` holds a list of matrices for each model name. Returns the instanced meshes.
 */
export async function addModels(scene, placements) {
  const meshes = [];
  const addModel = async ([name, matrices]) => {
    const model = await loadModel(`prop/${name}.json`);
    model.updateMatrixWorld(true);
    model.traverse((part) => {
      if (part.isMesh) {
        const mesh = instancedPart(part, matrices);
        meshes.push(mesh);
        scene.add(mesh);
      }
    });
  };
  await Promise.all(Object.entries(placements).map(addModel));
  return meshes;
}

function instancedPart(part, matrices) {
  const materialName = part.material.name;
  const isGlass = /glass/.test(materialName);
  const material = isGlass ? makeLanternGlass() : makeScannedMaterial(materialName);
  const mesh = new THREE.InstancedMesh(part.geometry, material, matrices.length);
  matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  mesh.castShadow = mesh.receiveShadow = !isGlass;
  mesh.frustumCulled = false;
  return mesh;
}

const makeLanternGlass = () =>
  new THREE.MeshStandardMaterial({
    color: '#ffcf96',
    transparent: true,
    opacity: 0.18,
    emissive: '#ff9440',
    emissiveIntensity: 0.5,
    depthWrite: false,
  });

function makeScannedMaterial(name) {
  const map = loadTexture(`prop/${name}_d.webp`);
  const normalMap = loadTexture(`prop/${name}_n.webp`, { srgb: false });
  const roughnessMap = loadTexture(`prop/${name}_a.webp`, { srgb: false });
  // glTF counts texture rows from the top.
  for (const texture of [map, normalMap, roughnessMap]) {
    texture.flipY = false;
  }
  return weathered(new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, metalness: 0 }), {
    snow: 0.55,
  });
}
