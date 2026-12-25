import * as THREE from 'three';
import { uniforms } from '../core/uniforms.js';
import { SOFT_LIGHT_GLSL } from '../materials/glsl.js';

// How much red, green and blue light each material reflects, 0..1.
const REFLECTED_COLORS = {
  brickA: [0.2, 0.1, 0.075],
  brickB: [0.2, 0.12, 0.09],
  brickC: [0.24, 0.15, 0.12],
  clap: [0.42, 0.42, 0.42],
  plank: [0.25, 0.22, 0.2],
  oak: [0.3, 0.2, 0.13],
  slate: [0.16, 0.17, 0.19],
  rubble: [0.25, 0.24, 0.23],
  bark: [0.2, 0.16, 0.13],
  stone: [0.8, 0.8, 0.8],
  paint: [0.9, 0.9, 0.9],
  iron: [0.6, 0.6, 0.6],
  brass: [0.7, 0.5, 0.3],
  cloth: [0.8, 0.8, 0.8],
  snow: [0.8, 0.82, 0.86],
  ice: [0.5, 0.55, 0.6],
  goods: [0.8, 0.8, 0.8],
  goodsOak: [0.4, 0.28, 0.18],
  dirt: [0.2, 0.15, 0.1],
  sign: [0.2, 0.15, 0.1],
  ground: [0.42, 0.43, 0.46],
};

// Light given off by the material itself, as GLSL.
const EMITTED_LIGHT_GLSL = {
  room: 'vColor.r * vec3(0.62, 0.34, 0.14)',
  glow: 'min(vColor, vec3(6.0))',
  stain: 'vColor * vec3(0.62, 0.32, 0.13)',
  goods: 'vColor * vec3(0.6, 0.43, 0.24)',
  goodsOak: 'vColor * vec3(0.3, 0.2, 0.1)',
};

const LIGHTS_WITHOUT_REFLECTION = ['room', 'glow', 'stain'];

// These are single sheets, seen from behind as well. The back of anything else means we are inside a wall.
const TWO_SIDED = ['room', 'cloth'];

/**
 * Whether meshes of this name take part in the light bake.
 */
export const isBaked = (name) =>
  name in REFLECTED_COLORS || LIGHTS_WITHOUT_REFLECTION.includes(name);

/**
 * Plain stand-in for the material `name`: shows the light leaving a surface, with alpha 1 where the front of a
 * surface is seen and 0 where its back is.
 */
export function makeBakeMaterial(name, lampUniform) {
  const lampCount = lampUniform.value.length;
  const reflected = REFLECTED_COLORS[name];
  const isGround = name === 'ground';
  const reflectedLight = reflected
    ? `vec3(${reflected.map((x) => x.toFixed(3))}) * vColor * received / 3.1416`
    : 'vec3(0.0)';
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexColors: !isGround,
    uniforms: {
      g0: uniforms.g0,
      gx: uniforms.gx,
      gy: uniforms.gy,
      gz: uniforms.gz,
      gMin: uniforms.gMin,
      gSize: uniforms.gSize,
      gN: uniforms.gN,
      gGain: { value: 1 },
      lamps: lampUniform,
    },
    vertexShader: /* glsl */ `
varying vec3 vColor, vNormalWorld, vWorld;

void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vColor = ${isGround ? 'vec3(1.0)' : 'color'};
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  vWorld = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}`,
    fragmentShader: /* glsl */ `
varying vec3 vColor, vNormalWorld, vWorld;
uniform vec4 lamps[${lampCount}];
${SOFT_LIGHT_GLSL}
void main() {
  vec3 normal = normalize(vNormalWorld);
  if (!gl_FrontFacing${TWO_SIDED.includes(name) ? ' && false' : ''}) {
    gl_FragColor = vec4(0.0);
    return;
  }
  // Light from the bounce before this one, then straight from every lamp
  float bakedBrightness;
  vec3 received = softLight(vWorld + normal * 0.55, normal, bakedBrightness);
  for (int i = 0; i < ${lampCount}; i++) {
    vec3 toLamp = lamps[i].xyz - vWorld;
    float distanceSquared = dot(toLamp, toLamp);
    if (lamps[i].w > 0.0) {
      received += vec3(1.0, 0.6, 0.27) * lamps[i].w
        * max(dot(normal, toLamp / sqrt(distanceSquared)), 0.0) / (distanceSquared + 0.35);
    }
  }
  gl_FragColor = vec4(${reflectedLight} + ${EMITTED_LIGHT_GLSL[name] || 'vec3(0.0)'}, 1.0);
}`,
  });
}
