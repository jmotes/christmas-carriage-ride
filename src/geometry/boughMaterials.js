import * as THREE from 'three';
import { loadTexture } from '../core/assets.js';
import { weathered } from '../materials/weathered.js';

const boughColorMap = loadTexture('tex/bough_d.webp', { clampEdge: true });
// The blue channel holds the outline of the needles instead of depth.
const boughNormalMap = loadTexture('tex/bough_n.webp', { srgb: false, clampEdge: true });

/**
 * Evergreen needles. Works only on instanced meshes with a `tile` attribute, see Boughs.
 */
export const boughMaterial = weathered(
  new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8, color: '#8fa594' }),
  {
    snow: 0.38,
    bough: true,
    macro: 0.3,
    uniforms: {
      boughColorMap: { value: boughColorMap },
      boughNormalMap: { value: boughNormalMap },
    },
  },
);

/**
 * Used while drawing shadows, so boughs cast the shadow of their needles and not of a rectangle.
 */
export const boughDepthMaterial = new THREE.MeshDepthMaterial({
  depthPacking: THREE.RGBADepthPacking,
  side: THREE.DoubleSide,
});

boughDepthMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.boughNormalMap = { value: boughNormalMap };
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      /* glsl */ `#include <common>
attribute vec4 tile;
varying vec2 vBoughUv;`,
    )
    .replace(
      '#include <begin_vertex>',
      /* glsl */ `#include <begin_vertex>
vBoughUv = (uv * 0.96 + 0.02) * 0.5 + tile.xy;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      /* glsl */ `#include <common>
uniform sampler2D boughNormalMap;
varying vec2 vBoughUv;`,
    )
    .replace(
      '#include <map_fragment>',
      /* glsl */ `if (texture2D(boughNormalMap, vBoughUv).b < 0.3) discard;`,
    );
};
