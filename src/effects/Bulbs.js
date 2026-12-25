import * as THREE from 'three';
import { color } from '../core/math.js';
import { random } from '../core/random.js';
import { uniforms } from '../core/uniforms.js';

const FULL_TURN = 6.28;

const BULB_VERTEX_GLSL = /* glsl */ `
// size in meters, phase in radians, amount of twinkle 0..1
attribute vec3 bulb;
uniform float time, pixelScale;
varying vec3 vColor;

void main() {
  vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
  // Toward the camera a little, so the thing it is fixed to does not cut the glow in half
  viewPosition.z += 0.06;
  gl_Position = projectionMatrix * viewPosition;

  // Bulbs too small to draw stay at 1.5 pixels and get dimmer instead, or they would shimmer
  float pixels = bulb.x * 4.4 * pixelScale / -viewPosition.z;
  gl_PointSize = clamp(pixels, 1.5, 90.0);
  float smallness = min(1.0, pixels / 1.5);

  float twinkle = 1.0
    + bulb.z * 0.3 * sin(time * 5.1 + bulb.y * 9.0) * sin(time * 3.3 + bulb.y * 5.0);
  float haze = exp(viewPosition.z * 0.006);
  vColor = color * twinkle * smallness * smallness * haze;
}`;

const BULB_FRAGMENT_GLSL = /* glsl */ `
varying vec3 vColor;

void main() {
  float radius = length(gl_PointCoord - 0.5) * 2.0;
  float core = smoothstep(0.3, 0.06, radius) * 7.0;
  float halo = pow(max(0.0, 1.0 - radius), 3.0) * 0.42;
  gl_FragColor = vec4(vColor * (core + halo), 1.0);
}`;

/**
 * Collects small lights (candles, lanterns, tree bulbs) and draws them all as one set of glowing points.
 */
export class Bulbs {
  constructor() {
    this.positions = [];
    this.colors = [];
    this.settings = [];
  }

  /**
   * Adds a bulb. `size` is in meters, `twinkle` runs from 0 (steady) to 1 (a flickering flame).
   */
  add(x, y, z, hex = '#ffb05a', size = 0.05, twinkle = 0.5) {
    const { r, g, b } = color(hex);
    this.positions.push(x, y, z);
    this.colors.push(r, g, b);
    this.settings.push(size, random(FULL_TURN), twinkle);
  }

  build(parent) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('bulb', new THREE.Float32BufferAttribute(this.settings, 3));
    const material = new THREE.ShaderMaterial({
      uniforms: { time: uniforms.time, pixelScale: uniforms.px },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      vertexShader: BULB_VERTEX_GLSL,
      fragmentShader: BULB_FRAGMENT_GLSL,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    parent.add(points);
    return points;
  }
}
