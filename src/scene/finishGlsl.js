// Shaders of the finishing passes. Each one draws a rectangle over the whole screen.

export const FULLSCREEN_VERTEX_GLSL = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const DEPTH_GLSL = /* glsl */ `
varying vec2 vUv;
uniform sampler2D depthMap;
uniform mat4 inverseProjection;
// size of one pixel in uv
uniform vec2 pixelSize;
// depth of the empty sky
const float SKY_DEPTH = 0.99999;

float depthAt(vec2 uv) {
  return texture2D(depthMap, uv).r;
}

// Position in front of the camera of what a pixel shows, in meters
vec3 viewPositionAt(vec2 uv) {
  vec4 position = inverseProjection * vec4(vec3(uv, depthAt(uv)) * 2.0 - 1.0, 1.0);
  return position.xyz / position.w;
}
`;

/**
 * Contact shading: looks at 14 points around each pixel and darkens it by how many rise above its surface.
 * Writes the light left over to red and the distance (80 m = 1) to green, for the blur.
 */
export const CONTACT_SHADING_GLSL = /* glsl */ `
${DEPTH_GLSL}
// How much of the screen height one meter covers when it is 1 m from the camera
uniform float projectionScale;

const int SAMPLES = 14;
// The first half of the samples search wide, the rest close by for fine creases; meters
const int WIDE_SAMPLES = 7;
const float WIDE_RADIUS = 0.95;
const float CLOSE_RADIUS = 0.28;

vec2 snapToPixel(vec2 uv) {
  return (floor(uv / pixelSize) + 0.5) * pixelSize;
}

// From the neighboring pixels; on each axis the nearer neighbor is the one on the same surface
vec3 surfaceNormal(vec2 uv, vec3 center) {
  vec3 toRight = viewPositionAt(uv + vec2(pixelSize.x, 0.0)) - center;
  vec3 fromLeft = center - viewPositionAt(uv - vec2(pixelSize.x, 0.0));
  vec3 toTop = viewPositionAt(uv + vec2(0.0, pixelSize.y)) - center;
  vec3 fromBottom = center - viewPositionAt(uv - vec2(0.0, pixelSize.y));
  return normalize(cross(
    abs(toRight.z) < abs(fromLeft.z) ? toRight : fromLeft,
    abs(toTop.z) < abs(fromBottom.z) ? toTop : fromBottom
  ));
}

void main() {
  vec2 centerUv = snapToPixel(vUv + pixelSize * 0.25);
  if (depthAt(centerUv) > SKY_DEPTH) {
    gl_FragColor = vec4(1.0);
    return;
  }
  vec3 center = viewPositionAt(centerUv);
  vec3 normal = surfaceNormal(centerUv, center);

  // Turns the ring of samples by a different amount in every pixel; the blur evens it out
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float wideBlocked = 0.0;
  float closeBlocked = 0.0;
  float wideCount = 0.001;
  float closeCount = 0.001;
  for (int i = 0; i < SAMPLES; i++) {
    bool isWide = i < WIDE_SAMPLES;
    float radius = isWide ? WIDE_RADIUS : CLOSE_RADIUS;
    float outward = (float(isWide ? i : i - WIDE_SAMPLES) + jitter) / float(WIDE_SAMPLES);
    float angle = float(i) * 2.39996 + jitter * 6.283;

    vec2 offset = vec2(cos(angle), sin(angle)) * radius * (outward * 0.95 + 0.05)
      * projectionScale / -center.z;
    // Never search further than 13% of the screen, then correct for its shape
    offset *= min(1.0, 0.13 / max(length(offset), 1e-4));
    offset *= vec2(pixelSize.x / pixelSize.y, 1.0);
    vec2 sampleUv = snapToPixel(centerUv + offset);
    if (sampleUv.x < 0.0 || sampleUv.x > 1.0 || sampleUv.y < 0.0 || sampleUv.y > 1.0) continue;

    vec3 toSample = viewPositionAt(sampleUv) - center;
    float sampleDistance = length(toSample);
    float blocked = max(dot(toSample, normal) / max(sampleDistance, 1e-3) - 0.09, 0.0)
      * smoothstep(radius * 2.2, radius * 0.4, sampleDistance);
    if (isWide) {
      wideBlocked += blocked;
      wideCount += 1.0;
    } else {
      closeBlocked += blocked;
      closeCount += 1.0;
    }
  }
  float light = clamp(1.0 - wideBlocked / wideCount * 2.3, 0.0, 1.0)
    * clamp(1.0 - closeBlocked / closeCount * 1.8, 0.0, 1.0);
  gl_FragColor = vec4(light, clamp(-center.z / 80.0, 0.0, 1.0), 0.0, 1.0);
}`;

/**
 * Blurs the contact shading along one direction, without mixing in pixels at another distance.
 */
export const SHADING_BLUR_GLSL = /* glsl */ `
varying vec2 vUv;
uniform sampler2D shading;
uniform vec2 pixelStep;

void main() {
  vec4 center = texture2D(shading, vUv);
  float sum = center.r;
  float totalWeight = 1.0;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec4 neighbor = texture2D(shading, vUv + pixelStep * float(i));
    float weight = exp(-abs(neighbor.g - center.g) * 160.0) * (1.0 - abs(float(i)) * 0.2);
    sum += neighbor.r * weight;
    totalWeight += weight;
  }
  gl_FragColor = vec4(sum / totalWeight, center.g, 0.0, 1.0);
}`;

/**
 * Applies the contact shading to the picture and adds haze.
 */
export const HAZE_GLSL = /* glsl */ `
${DEPTH_GLSL}
uniform sampler2D picture, shading;
uniform mat4 cameraToWorld;

void main() {
  vec3 color = min(texture2D(picture, vUv).rgb, vec3(40.0));
  if (depthAt(vUv) < SKY_DEPTH) {
    vec3 viewPosition = viewPositionAt(vUv);
    float viewDistance = length(viewPosition);
    vec3 worldPosition = (cameraToWorld * vec4(viewPosition, 1.0)).xyz;

    // Shade corners slightly blue, but not far away and not on things that glow
    float light = mix(texture2D(shading, vUv).r, 1.0, smoothstep(40.0, 90.0, viewDistance));
    float brightness = dot(color, vec3(0.3, 0.59, 0.11));
    color *= mix(
      pow(vec3(light), vec3(0.92, 1.0, 1.1)),
      vec3(1.0),
      smoothstep(0.8, 3.0, brightness)
    );

    // Haze thins out with height, and is lit warm near the ground in town
    float thinning = mix(1.0, 0.45, smoothstep(2.0, 24.0, worldPosition.y));
    float haze = 1.0 - exp(-pow(viewDistance * 0.0078, 1.5) * thinning);
    vec3 townGlow = vec3(0.12, 0.055, 0.025) * exp(-max(worldPosition.y - 1.0, 0.0) * 0.12)
      * smoothstep(-90.0, -20.0, worldPosition.z);
    color = mix(color, vec3(0.075, 0.105, 0.18) + townGlow, clamp(haze, 0.0, 0.94));
  }
  gl_FragColor = vec4(color, 1.0);
}`;

/**
 * Turns the light in the picture into screen colors that look like film.
 */
export const FILM_GRADE_GLSL = /* glsl */ `
varying vec2 vUv;
uniform sampler2D picture;
uniform float time, aspect, exposure;
const vec3 BRIGHTNESS = vec3(0.3, 0.59, 0.11);

float grainNoise(vec2 p) {
  p = fract(p * vec2(443.897, 441.423));
  p += dot(p, p.yx + 19.19);
  return fract((p.x + p.y) * p.x);
}

// Squeezes any brightness into 0..1, easing off at both ends
vec3 filmCurve(vec3 x) {
  return clamp((x * (2.2 * x + 0.04)) / (x * (2.12 * x + 0.55) + 0.12), 0.0, 1.0);
}

void main() {
  vec3 color = texture2D(picture, vUv).rgb;
  color *= exposure;

  // Darker corners
  vec2 fromCenter = vUv - 0.5;
  color *= 1.0 - 0.5 * smoothstep(0.2, 1.05, dot(fromCenter, fromCenter) * 2.6);

  // A touch less color, then the film curve
  color = mix(color, vec3(dot(color, BRIGHTNESS)), 0.06);
  color = filmCurve(color);

  // Warm highlights, cool shadows
  float brightness = dot(color, BRIGHTNESS);
  vec3 warmer = color * vec3(1.05, 1.0, 0.9) + vec3(0.012, 0.006, -0.004);
  color = mix(color, warmer, smoothstep(0.2, 0.9, brightness));
  color += vec3(0.006, 0.009, 0.016) * (1.0 - brightness);

  // Contrast, then gamma for the screen
  color = mix(color, color * color * (3.0 - 2.0 * color), 0.42);
  color = pow(max(color, 0.0), vec3(1.0 / 2.2));

  // Grain, weaker in bright parts
  float grain = grainNoise(vUv * vec2(aspect, 1.0) * 913.0 + fract(time * 7.0) * 17.0) - 0.5;
  color += grain * 0.028 * (1.0 - brightness * 0.6);
  gl_FragColor = vec4(color, 1.0);
}`;
