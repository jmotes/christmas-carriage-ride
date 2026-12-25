import * as THREE from 'three';
import { uniforms } from '../core/uniforms.js';
import { NOISE_GLSL } from './glsl.js';
import { materials } from './materials.js';
import { ROOM_FRAGMENT_GLSL } from './windowRoomGlsl.js';

// `vPane` is the uv of the pane, `vTint` its vertex color.
const WINDOW_VERTEX_GLSL = /* glsl */ `
varying vec2 vPane;
varying vec3 vTint, vNormalWorld, vWorld;

void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vPane = uv;
  vTint = color;
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  vWorld = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}`;

const STAINED_GLASS_FRAGMENT_GLSL = /* glsl */ `
varying vec2 vPane;
varying vec3 vTint, vNormalWorld, vWorld;
uniform samplerCube env;
uniform sampler2D map;
${NOISE_GLSL}
void main() {
  vec3 viewRay = normalize(vWorld - cameraPosition);
  vec3 paneNormal = normalize(vNormalWorld);

  // Uneven lamplight from inside, strongest across the middle
  float middle = exp(-pow((vPane.y - 0.42) * 2.6, 2.0));
  float lamplight = 0.55 + 0.9 * fbm(vec3(vWorld * 3.1)) + 0.35 * middle;
  vec3 glass = texture2D(map, vPane).rgb;
  vec3 lit = glass * glass * lamplight * vTint * vec3(1.25, 0.92, 0.62);

  float fresnel = 0.03 + 0.5 * pow(1.0 - max(dot(-viewRay, paneNormal), 0.0), 4.0);
  vec3 reflection = textureCube(env, reflect(viewRay, paneNormal)).rgb;
  gl_FragColor = vec4(lit + reflection * fresnel, 1.0);
}`;

const PLATE_GLASS_FRAGMENT_GLSL = /* glsl */ `
varying vec2 vPane;
varying vec3 vNormalWorld, vWorld;
uniform samplerCube env;
${NOISE_GLSL}
void main() {
  vec3 viewRay = normalize(vWorld - cameraPosition);
  vec3 paneNormal = normalize(vNormalWorld);
  if (dot(paneNormal, viewRay) > 0.0) paneNormal = -paneNormal;

  // Old glass is slightly wavy
  vec3 wavePosition = vWorld * 1.7;
  vec3 wave = vec3(vn(wavePosition), vn(wavePosition + 9.0), vn(wavePosition + 17.0)) - 0.5;
  paneNormal = normalize(paneNormal + wave * 0.014);

  float fresnel = 0.04 + 0.75 * pow(1.0 - max(dot(-viewRay, paneNormal), 0.0), 4.0);
  vec3 reflection = textureCube(env, reflect(viewRay, paneNormal)).rgb;

  // Frost creeps in from the edges
  vec2 toEdge = min(vPane, 1.0 - vPane);
  float frost = smoothstep(0.13, 0.0, min(toEdge.x, toEdge.y) + 0.13 * fbm(vWorld * 9.0)) * 0.4;
  gl_FragColor = vec4(
    reflection * fresnel + frost * vec3(0.2, 0.22, 0.27),
    min(1.0, fresnel + frost * 0.8)
  );
}`;

// A lit room behind each upper window, worked out per pixel so it shifts correctly as you pass.
materials.room = new THREE.ShaderMaterial({
  uniforms: { env: uniforms.env, time: uniforms.time },
  vertexColors: true,
  fog: false,
  vertexShader: WINDOW_VERTEX_GLSL,
  fragmentShader: ROOM_FRAGMENT_GLSL,
});

// Leaded church glass with lamplight behind it. Its picture is set by the church in the country folder.
materials.stain = new THREE.ShaderMaterial({
  uniforms: { env: uniforms.env, map: { value: null } },
  vertexColors: true,
  vertexShader: WINDOW_VERTEX_GLSL,
  fragmentShader: STAINED_GLASS_FRAGMENT_GLSL,
});

// Plate glass: only reflections, laid over whatever is behind.
materials.glass = new THREE.ShaderMaterial({
  uniforms: { env: uniforms.env },
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexColors: true,
  vertexShader: WINDOW_VERTEX_GLSL,
  fragmentShader: PLATE_GLASS_FRAGMENT_GLSL,
});
