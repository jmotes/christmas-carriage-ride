import * as THREE from 'three';
import { random } from '../core/random.js';
import { uniforms } from '../core/uniforms.js';
import { SOFT_LIGHT_GLSL } from '../materials/glsl.js';

const FULL_TURN = 6.28;
// Drawn last, in front of smoke and glass.
const RENDER_ORDER = 6;
// Flakes fill a box around the camera, in meters. One that leaves on one side comes back in on the other.
const BOX_WIDTH = 44;
const BOX_HEIGHT = 20;
// Only the lamps nearest the camera light the flakes; the ride sets them.
const LAMP_COUNT = 4;

const SNOWFALL_VERTEX_GLSL = /* glsl */ `
${SOFT_LIGHT_GLSL}
// phase in radians, size
attribute vec2 flake;
uniform float time, pixelScale;
uniform vec4 lamps[${LAMP_COUNT}];
varying vec4 vColor;

void main() {
  float phase = flake.x;
  float size = flake.y;
  vec3 box = vec3(${BOX_WIDTH}, ${BOX_HEIGHT}, ${BOX_WIDTH});

  // Falls and swings from side to side, bigger flakes faster
  vec3 worldPosition = position + vec3(
    time * 0.42 + sin(time * 0.8 + phase) * 0.55,
    -time * (0.75 + size * 0.55),
    time * 0.12 + cos(time * 0.65 + phase * 2.0) * 0.55
  );
  worldPosition = mod(worldPosition - cameraPosition + box * 0.5, box) - box * 0.5 + cameraPosition;
  vec4 viewPosition = viewMatrix * vec4(worldPosition, 1.0);
  gl_Position = projectionMatrix * viewPosition;
  float distanceAhead = -viewPosition.z;

  float bakedBrightness;
  vec3 light = softLight(worldPosition, vec3(0.0, 0.3, 0.0), bakedBrightness) * 0.55;
  for (int i = 0; i < ${LAMP_COUNT}; i++) {
    float lampDistance = distance(worldPosition, lamps[i].xyz);
    light += vec3(1.0, 0.66, 0.33) * lamps[i].w / (0.6 + lampDistance * lampDistance) * 0.16;
  }

  // Flakes smaller than the smallest point get fainter; big ones close by turn into a soft blur
  float pixels = 0.028 * size * pixelScale / distanceAhead;
  gl_PointSize = clamp(pixels, 1.4, 26.0);
  float sharpness = 1.0 - smoothstep(9.0, 26.0, pixels);
  float opacity = smoothstep(0.5, 1.6, distanceAhead)
    * (1.0 - smoothstep(13.0, 22.0, distanceAhead))
    * min(1.0, pixels / 1.4)
    * mix(0.28, 0.85, sharpness);
  vColor = vec4(light, opacity);
}`;

const SNOWFALL_FRAGMENT_GLSL = /* glsl */ `
varying vec4 vColor;

void main() {
  float radius = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vColor.rgb, smoothstep(1.0, 0.15, radius) * vColor.a);
}`;

function snowfallUniforms() {
  const shared = { time: uniforms.time, pixelScale: uniforms.px };
  for (const name of ['g0', 'gx', 'gy', 'gz', 'gMin', 'gSize', 'gN', 'gGain']) {
    shared[name] = uniforms[name];
  }
  const lamps = Array.from({ length: LAMP_COUNT }, () => new THREE.Vector4(0, -99, 0, 0));
  return { ...shared, lamps: { value: lamps } };
}

/**
 * Adds falling snow around the camera. The material's uniform `lamps` holds the four lamps that light it.
 */
export function addSnowfall(parent, count = 9000) {
  const positions = [];
  const flakes = [];
  for (let i = 0; i < count; i++) {
    positions.push(random(BOX_WIDTH), random(BOX_HEIGHT), random(BOX_WIDTH));
    // Squaring makes most flakes small
    flakes.push(random(FULL_TURN), Math.pow(random(), 2) * 1.1 + 0.45);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('flake', new THREE.Float32BufferAttribute(flakes, 2));
  const material = new THREE.ShaderMaterial({
    uniforms: snowfallUniforms(),
    transparent: true,
    depthWrite: false,
    vertexShader: SNOWFALL_VERTEX_GLSL,
    fragmentShader: SNOWFALL_FRAGMENT_GLSL,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = RENDER_ORDER;
  parent.add(points);
  return points;
}
