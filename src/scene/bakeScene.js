import * as THREE from 'three';
import { isBaked, makeBakeMaterial } from './bakeMaterials.js';

const LAMP_BRIGHTNESS = 30;

/**
 * Gives the scene plain materials that show only light, hides what those cannot draw, and adds simple shapes in
 * place of the trees. Returns a function that puts everything back.
 */
export function prepareScene(scene, sky, lamps, woods) {
  const { baked, others } = sortMeshes(scene, sky);
  const originals = baked.map((mesh) => mesh.material);
  const lampUniform = makeLampUniform(lamps);
  const bakeMaterials = {};
  for (const mesh of baked) {
    mesh.material = bakeMaterials[mesh.name] ??= makeBakeMaterial(mesh.name, lampUniform);
  }
  for (const object of others) {
    object.visible = false;
  }
  const standIns = [makeChristmasTree(), makeWoods(woods)];
  scene.add(...standIns);

  return () => {
    baked.forEach((mesh, i) => {
      mesh.material = originals[i];
    });
    for (const object of others) {
      object.visible = true;
    }
    scene.remove(...standIns);
    sky.position.set(0, 0, 0);
  };
}

function sortMeshes(scene, sky) {
  const baked = [];
  const others = [];
  scene.traverse((object) => {
    if (object === sky || !object.visible) {
      return;
    }
    const isPlainMesh = object.isMesh && !object.isInstancedMesh && !object.isSkinnedMesh;
    if (isPlainMesh && isBaked(object.name)) {
      baked.push(object);
    } else if (object.isMesh || object.isPoints || object.isLine) {
      others.push(object);
    }
  });
  return { baked, others };
}

function makeLampUniform(lamps) {
  const value = lamps.map(
    ([x, y, z, strength = 1]) => new THREE.Vector4(x, y, z, LAMP_BRIGHTNESS * strength),
  );
  // The shader needs room for at least one lamp, even an unlit one
  return { value: value.length ? value : [new THREE.Vector4(0, -99, 0, 0)] };
}

/**
 * A glowing cone for the big tree in the square.
 */
function makeChristmasTree() {
  const geometry = new THREE.ConeGeometry(4.4, 13, 12).translate(0, 8, -64);
  const color = new THREE.Color(0.34, 0.2, 0.09);
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
}

/**
 * Dark cones for the woods, seen only from outside.
 */
function makeWoods(trees) {
  const cones = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1, 1, 9).translate(0, 0.5, 0),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.011, 0.017, 0.021) }),
    Math.max(1, trees.length),
  );
  const placement = new THREE.Matrix4();
  trees.forEach(({ x, y, z, r, h }, i) => {
    placement.makeScale(r * 0.85, h * 0.92, r * 0.85).setPosition(x, y + h * 0.08, z);
    cones.setMatrixAt(i, placement);
  });
  cones.count = trees.length;
  cones.frustumCulled = false;
  return cones;
}
