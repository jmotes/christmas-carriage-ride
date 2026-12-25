import * as THREE from 'three';
import { uniforms } from '../core/uniforms.js';
import { NOISE_GLSL } from '../materials/glsl.js';

const SKY_RADIUS = 900;

export const MOON_DIRECTION = new THREE.Vector3(-0.52, 0.62, 0.42).normalize();
const MOON_DISTANCE = 70;
// Half the width of the square around the camera that gets moon shadows, in meters.
const SHADOW_REACH = 26;
// The shadow square moves in steps of this many shadow map pixels.
const SHADOW_STEP_PIXELS = 8;

const SKY_VERTEX_GLSL = /* glsl */ `
varying vec3 vDirection;

void main() {
  vDirection = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAGMENT_GLSL = /* glsl */ `
varying vec3 vDirection;
uniform float time;
${NOISE_GLSL}
void main() {
  vec3 direction = normalize(vDirection);
  float up = max(direction.y, 0.0);

  // Night blue, with a warm glow above the horizon down the road
  vec3 level = normalize(vec3(direction.x, 0.0001, direction.z));
  float downTheRoad = pow(max(dot(level, normalize(vec3(0.35, 0.0, -0.94))), 0.0), 2.0);
  vec3 sky = mix(
    vec3(0.085, 0.15, 0.27),
    vec3(0.01, 0.026, 0.075),
    smoothstep(0.0, 0.75, pow(up, 0.7))
  );
  sky += downTheRoad
    * (vec3(0.42, 0.17, 0.07) * exp(-up * 12.0) + vec3(0.09, 0.05, 0.06) * exp(-up * 4.0));

  // Clouds on a flat layer overhead, so they bunch up toward the horizon
  vec2 cloudPosition = direction.xz / (up + 0.13);
  float cloudNoise = fbm(vec3(cloudPosition * 0.55 + time * 0.002, 2.0)) * 0.62
    + fbm(vec3(cloudPosition * 1.9, 7.0)) * 0.38;
  float cloudCover = smoothstep(0.42, 0.72, cloudNoise) * smoothstep(0.0, 0.13, up);
  vec3 cloudColor = mix(
    vec3(0.045, 0.06, 0.115),
    vec3(0.2, 0.13, 0.14),
    downTheRoad * exp(-up * 3.5)
  );
  sky = mix(sky, cloudColor * (0.7 + 0.8 * (1.0 - cloudNoise)), cloudCover * 0.85);

  // Stars: a few cells of a fine grid hold one, each with its own brightness and twinkle
  vec3 starPosition = direction * 190.0;
  float starSeed = h31(floor(starPosition));
  vec3 fromStar = fract(starPosition) - 0.5;
  float star = step(0.9965, starSeed) * smoothstep(0.36, 0.0, length(fromStar))
    * (0.3 + 3.0 * fract(starSeed * 7919.0))
    * (0.75 + 0.25 * sin(time * (1.0 + starSeed * 3.0) + starSeed * 900.0));
  sky += vec3(0.8, 0.88, 1.0) * star * (1.0 - cloudCover) * smoothstep(0.12, 0.45, up) * 0.5;
  gl_FragColor = vec4(sky, 1.0);
}`;

/**
 * Night sky with clouds and stars. Keep it centered on the camera.
 */
export function makeSky() {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(SKY_RADIUS, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { time: uniforms.time },
      vertexShader: SKY_VERTEX_GLSL,
      fragmentShader: SKY_FRAGMENT_GLSL,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  sky.name = 'sky';
  return sky;
}

/**
 * Adds the moonlight, with shadows `shadowMapSize` pixels wide. `follow(x, z)` on the returned light moves
 * the shadows to that place.
 */
export function makeMoon(scene, shadowMapSize) {
  const moon = new THREE.DirectionalLight('#9db8ff', 0.42);
  moon.castShadow = true;
  moon.shadow.mapSize.setScalar(shadowMapSize);
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.04;
  moon.shadow.radius = 3.5;
  Object.assign(moon.shadow.camera, {
    left: -SHADOW_REACH,
    right: SHADOW_REACH,
    top: SHADOW_REACH,
    bottom: -SHADOW_REACH,
    near: 1,
    far: 140,
  });
  scene.add(moon, moon.target);

  // Moving in whole steps keeps shadow edges from crawling as the camera moves
  const pixelSize = (2 * SHADOW_REACH) / shadowMapSize;
  const snapToStep = (value) =>
    Math.round(value / pixelSize / SHADOW_STEP_PIXELS) * pixelSize * SHADOW_STEP_PIXELS;
  moon.follow = (x, z) => {
    moon.target.position.set(snapToStep(x), 0, snapToStep(z));
    moon.position.copy(moon.target.position).addScaledVector(MOON_DIRECTION, MOON_DISTANCE);
  };
  return moon;
}
