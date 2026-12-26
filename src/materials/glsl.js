/**
 * Repeatable noise: h21 and h31 turn a 2D or 3D point into a random 0..1 number, vn blends those smoothly
 * between whole-number points, and fbm adds three sizes of vn together.
 */
export const NOISE_GLSL = /* glsl */ `
float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float h31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float vn(vec3 p) {
  vec3 cell = floor(p);
  vec3 blend = fract(p);
  blend = blend * blend * (3.0 - 2.0 * blend);
  float bottomFront = mix(h31(cell), h31(cell + vec3(1, 0, 0)), blend.x);
  float topFront = mix(h31(cell + vec3(0, 1, 0)), h31(cell + vec3(1, 1, 0)), blend.x);
  float bottomBack = mix(h31(cell + vec3(0, 0, 1)), h31(cell + vec3(1, 0, 1)), blend.x);
  float topBack = mix(h31(cell + vec3(0, 1, 1)), h31(cell + vec3(1, 1, 1)), blend.x);
  return mix(mix(bottomFront, topFront, blend.y), mix(bottomBack, topBack, blend.y), blend.z);
}

float fbm(vec3 p) {
  return vn(p) * 0.55 + vn(p * 2.13) * 0.29 + vn(p * 4.7) * 0.16;
}
`;

/**
 * Looks up the baked light at a world position for a surface facing `normal`. `brightness` gives back how bright
 * that spot is whichever way the surface faces. Needs the g* uniforms.
 */
export const SOFT_LIGHT_GLSL = /* glsl */ `
precision highp sampler3D;
uniform sampler3D g0, gx, gy, gz;
uniform vec3 gMin, gSize, gN;
uniform float gGain;

// Same curve as roadX and roadHeight in core/road.js: the light grid follows the road
vec2 roadOffset(float z) {
  float along = -z;
  float x = 5.0 * smoothstep(74.0, 98.0, along)
    + 11.0 * smoothstep(104.0, 134.0, along)
    - 20.0 * smoothstep(160.0, 200.0, along)
    + 20.0 * smoothstep(216.0, 268.0, along);
  float y = 1.2 * smoothstep(108.0, 134.0, along) + 1.3 * smoothstep(162.0, 196.0, along);
  return vec2(x, y);
}

vec3 softLight(vec3 worldPosition, vec3 normal, out float brightness) {
  worldPosition.xy -= roadOffset(worldPosition.z);
  // Aim at texel centers, so the outermost grid points sit exactly on the edge of the grid
  vec3 gridUv = (worldPosition - gMin) / gSize;
  gridUv = (clamp(gridUv, 0.0, 1.0) * (gN - 1.0) + 0.5) / gN;

  vec3 average = texture(g0, gridUv).rgb;
  brightness = dot(average, vec3(0.3, 0.59, 0.11));
  vec3 facing = average
    + texture(gx, gridUv).rgb * normal.x
    + texture(gy, gridUv).rgb * normal.y
    + texture(gz, gridUv).rgb * normal.z;
  return max(facing, average * 0.14) * gGain;
}
`;
