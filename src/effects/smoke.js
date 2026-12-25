import * as THREE from 'three';
import { random } from '../core/random.js';
import { uniforms } from '../core/uniforms.js';
import { NOISE_GLSL } from '../materials/glsl.js';

const FULL_TURN = 6.28;
// Drawn after windows and other see-through things.
const RENDER_ORDER = 4;

const SMOKE_VERTEX_GLSL = /* glsl */ `
// where in its life the puff starts 0..1, phase in radians, scale
attribute vec3 puff;
uniform float time, pixelScale;
varying float vOpacity, vPhase;

void main() {
  float phase = puff.y;
  float scale = puff.z;
  // Small plumes, such as breath, run through their life faster
  float age = fract(time * 0.06 / max(scale, 0.12) * 0.8 + puff.x);

  // Rises 6.5 m while the wind carries it off, swaying more as it ages
  vec3 drift = vec3(
    age * age * 3.6 + sin(time * 0.4 + phase + age * 5.0) * 0.3 * age,
    age * 6.5,
    -age * age * 1.5 + cos(time * 0.3 + phase) * 0.3 * age
  );
  vec4 viewPosition = modelViewMatrix * vec4(position + drift * scale, 1.0);
  gl_Position = projectionMatrix * viewPosition;
  gl_PointSize = (0.5 + age * 3.4) * scale * pixelScale / -viewPosition.z;
  vOpacity = smoothstep(0.0, 0.1, age) * (1.0 - age) * (1.0 - age);
  vPhase = phase;
}`;

const smokeFragmentGlsl = (color) => /* glsl */ `
${NOISE_GLSL}
varying float vOpacity, vPhase;
// overall opacity
uniform float o;
uniform float time;

void main() {
  vec2 fromCenter = gl_PointCoord - 0.5;
  float radius = length(fromCenter) * 2.0;
  float billow = fbm(vec3(fromCenter * 3.4 + vPhase, time * 0.2 + vPhase));
  float shape = smoothstep(1.0, 0.0, radius + (billow - 0.5) * 0.9);
  gl_FragColor = vec4(${color}, shape * vOpacity * 0.3 * o);
}`;

/**
 * Adds rising smoke or breath. `sources` are `{ x, y, z, k }`, where `k` is the scale of the plume (1 for a chimney).
 * `color` is written as GLSL: three numbers from 0 to 1. The material's uniform `o` sets the overall opacity.
 */
export function addSmoke(parent, sources, puffsPerSource = 16, color = '.42,.45,.55') {
  const positions = [];
  const puffs = [];
  for (const source of sources) {
    for (let i = 0; i < puffsPerSource; i++) {
      positions.push(source.x, source.y, source.z);
      puffs.push(i / puffsPerSource + random(0.04), random(FULL_TURN), source.k ?? 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('puff', new THREE.Float32BufferAttribute(puffs, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { time: uniforms.time, pixelScale: uniforms.px, o: { value: 1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: SMOKE_VERTEX_GLSL,
    fragmentShader: smokeFragmentGlsl(color),
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = RENDER_ORDER;
  parent.add(points);
  return points;
}
