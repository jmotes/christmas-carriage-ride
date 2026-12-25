import * as THREE from 'three';
import { uniforms } from '../core/uniforms.js';

/**
 * Takes one look around from `position`, with the objects in `hidden` left out, and returns a function that puts
 * that picture to use for window reflections and shiny materials.
 */
export function captureReflections(
  renderer,
  scene,
  hidden,
  position = new THREE.Vector3(0, 3.2, -8),
  size = 512,
) {
  const target = new THREE.WebGLCubeRenderTarget(size, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const cubeCamera = new THREE.CubeCamera(0.2, 1200, target);
  cubeCamera.position.copy(position);

  const wasVisible = hidden.map((object) => object.visible);
  hidden.forEach((object) => (object.visible = false));
  cubeCamera.update(renderer, scene);
  hidden.forEach((object, i) => (object.visible = wasVisible[i]));

  const generator = new THREE.PMREMGenerator(renderer);
  const blurred = generator.fromCubemap(target.texture).texture;
  generator.dispose();
  return () => {
    uniforms.env.value = target.texture;
    scene.environment = blurred;
  };
}
