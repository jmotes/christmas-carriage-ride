import * as THREE from 'three';
import { showLoadingError } from './loadingScreen.js';

/**
 * Creates the WebGL renderer, or says on the start screen that this browser has none.
 */
export function createRenderer(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
  } catch {
    showLoadingError('This browser cannot show 3D');
    throw new Error('WebGL unavailable');
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // The frame loop asks for new shadows itself
  renderer.shadowMap.autoUpdate = false;
  return renderer;
}
