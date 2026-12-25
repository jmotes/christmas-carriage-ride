import { IS_LITE } from '../core/device.js';
import { BLOCKER_COUNT, LAMP_COUNT } from '../core/uniforms.js';
import { BRIGHTEST } from '../scene/surfaceLight.js';
import { NOISE_GLSL, SOFT_LIGHT_GLSL } from './glsl.js';

// Pieces of shader that `weathered` puts in or after the three.js chunk each one is named for.
// They share these names with each other and with the snippets other files pass in as options:
//   vWp   position in the world          vWn   normal of the mesh in the world
//   vLp   position on the object, in meters
//   wN    final normal in the world, after normal maps
// Everything else that lasts longer than one piece starts with `weather` or `bough`.

const when = (condition, glsl) => (condition ? glsl : '');

export const vertexDeclarations = ({ bough }) => /* glsl */ `
varying vec3 vWp, vWn, vLp;
// See scene/surfaceLight.js. Meshes without it read (0, 0, 0, 1)
attribute vec4 surfaceLight;
varying vec4 vSurfaceLight;
${when(
  bough,
  /* glsl */ `
attribute vec4 tile;
varying vec4 vTile;
varying vec2 vBoughUv;`,
)}`;

export const vertexOutputs = ({ bough, unit }) => /* glsl */ `
vec4 instancePosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  instancePosition = instanceMatrix * instancePosition;
#endif
vWp = (modelMatrix * instancePosition).xyz;
vLp = position * float(${unit});
vSurfaceLight = vec4(surfaceLight.rgb * surfaceLight.rgb * ${BRIGHTEST.toFixed(1)}, surfaceLight.a);
vWn = inverseTransformDirection(transformedNormal, viewMatrix);
${when(
  bough,
  /* glsl */ `
vTile = tile;
vBoughUv = uv;`,
)}`;

// In the woods past z = -90, far boughs grow wider to cover for the ones that are left out.
export const BOUGH_WIDENING = /* glsl */ `
transformed.x *= 1.0
  + 1.5 * smoothstep(24.0, 100.0, distance(cameraPosition, instanceMatrix[3].xyz))
  * step(instanceMatrix[3].z, -90.0);`;

export const fragmentDeclarations = ({ bough, pars }) => /* glsl */ `
varying vec3 vWp, vWn, vLp;
varying vec4 vSurfaceLight;
uniform float time, wet;
uniform vec4 lamps[${LAMP_COUNT}], occ[${BLOCKER_COUNT}];
${when(
  bough,
  /* glsl */ `
varying vec4 vTile;
varying vec2 vBoughUv;
uniform sampler2D boughColorMap, boughNormalMap;
vec4 boughNormalTexel;`,
)}
${NOISE_GLSL}
${SOFT_LIGHT_GLSL}
${pars}`;

// The picture holds four boughs, two by two; `vTile` picks one. Its normal map keeps the outline in blue.
export const BOUGH_COLOR = /* glsl */ `
vec2 boughUv = (vBoughUv * 0.96 + 0.02) * 0.5 + vTile.xy;
boughNormalTexel = texture2D(boughNormalMap, boughUv);
// Smaller copies of the picture blur the needles thin, so far away a fainter outline still counts as solid
vec2 boughTexelsPerPixel = fwidth(boughUv) * 1024.0;
float boughMipLevel = log2(max(max(boughTexelsPerPixel.x, boughTexelsPerPixel.y), 1.0));
if (boughNormalTexel.b * (1.0 + boughMipLevel * 0.42) < 0.42) discard;
diffuseColor.rgb *= texture2D(boughColorMap, boughUv).rgb;`;

export const colorVariation = ({ macro, grime }) => /* glsl */ `
// Broad patches of lighter and darker color
float weatherNoise = fbm(vLp * vec3(0.9, 1.3, 0.9));
diffuseColor.rgb *= 1.0 + ${macro.toFixed(3)} * (weatherNoise * 2.0 - 1.0);
${when(
  grime,
  /* glsl */ `
// Street dirt, darkest at the foot of the wall
diffuseColor.rgb *= mix(
  1.0,
  0.55 + 0.45 * smoothstep(0.0, 1.5, vWp.y + weatherNoise * 0.8 - 0.4),
  ${grime.toFixed(2)}
);`,
)}`;

// Boughs carry no tangents, so the directions of u and v come from how the uv changes between pixels.
const BOUGH_NORMAL = /* glsl */ `
{
  vec3 mapNormal = vec3(boughNormalTexel.rg * 2.0 - 1.0, 0.0);
  mapNormal.z = sqrt(max(0.05, 1.0 - dot(mapNormal.xy, mapNormal.xy)));

  vec3 positionDx = dFdx(-vViewPosition);
  vec3 positionDy = dFdy(-vViewPosition);
  vec2 uvDx = dFdx(vBoughUv);
  vec2 uvDy = dFdy(vBoughUv);
  vec3 meshNormal = normal;
  vec3 tangent = cross(positionDy, meshNormal) * uvDx.x + cross(meshNormal, positionDx) * uvDy.x;
  vec3 bitangent = cross(positionDy, meshNormal) * uvDx.y + cross(meshNormal, positionDx) * uvDy.y;
  float longest = max(dot(tangent, tangent), dot(bitangent, bitangent));
  float scale = longest == 0.0 ? 0.0 : inversesqrt(longest);
  normal = normalize(
    tangent * (mapNormal.x * scale) + bitangent * (mapNormal.y * scale) + meshNormal * mapNormal.z
  );
}`;

const settledSnow = ({ bough, snow }) => /* glsl */ `
// Settled snow: covers what faces up, with a ragged edge
{
  float snowNoise = fbm(vLp * vec3(5.0, 7.0, 5.0));
  float meshFacingUp = max(${bough ? 'abs(vWn.y)' : 'vWn.y'}, 0.0);
  float facingUp = wN.y * 0.75 + meshFacingUp * 0.25;
  float snowCover = smoothstep(0.62, 0.86, facingUp + (snowNoise - 0.5) * 0.8) * ${snow.toFixed(2)};
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.94), snowCover);
  roughnessFactor = mix(roughnessFactor, 0.88, snowCover);
  metalnessFactor *= 1.0 - snowCover;
}`;

const WOOL_WEAVE = /* glsl */ `
{
  float weave = vn(vLp * 900.0) * 0.5 + vn(vLp * 260.0) * 0.5;
  diffuseColor.rgb *= 0.78 + 0.44 * weave;
}`;

// Takes the place of the normal map chunk, so it brings that chunk back in itself.
export const surface = ({ bough, snow, wool, extra }) => /* glsl */ `
${bough ? BOUGH_NORMAL : '#include <normal_fragment_maps>'}
vec3 wN = inverseTransformDirection(normal, viewMatrix);
${when(
  bough,
  /* glsl */ `
// Boughs are seen from both sides, but always lit as if their top faces the sky
if (vWn.y < 0.0) wN = normalize(wN * vec3(1.0, -1.0, 1.0));`,
)}
${when(snow, settledSnow({ bough, snow }))}
${when(wool, WOOL_WEAVE)}
${extra}`;

export const glow = ({ inside, emissive }) => /* glsl */ `
${when(
  inside,
  /* glsl */ `
// Goods in a shop window, lit by the shop itself
totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.74, 0.42) * ${inside.toFixed(2)}
  * (0.5 + 0.5 * wN.y)
  * (0.75 + 0.5 * weatherNoise);`,
)}
${emissive}`;

const LAMP_BLOCKERS = /* glsl */ `
    // Soft round blockers stand in for the shadows of the horse, carriage and driver
    for (int j = 0; j < ${BLOCKER_COUNT}; j++) {
      vec3 toBlocker = occ[j].xyz - vWp;
      float alongRay = dot(toBlocker, lampDirection);
      if (alongRay > 0.0 && alongRay < lampDistance) {
        float missDistance = length(toBlocker - lampDirection * alongRay) / occ[j].w;
        unblocked *= smoothstep(0.55, 1.25 + alongRay * 0.12, missDistance);
      }
    }`;

export const gasLamps = ({ noOcc }) => /* glsl */ `
{
  // Every gas lamp lights every surface, fading out to nothing about 18 m away
  const float LAMP_REACH_SQUARED = 340.0;
  for (int i = 0; i < ${LAMP_COUNT}; i++) {
    vec3 toLamp = lamps[i].xyz - vWp;
    float distanceSquared = dot(toLamp, toLamp);
    if (lamps[i].w <= 0.0 || distanceSquared > LAMP_REACH_SQUARED) continue;
    float lampDistance = sqrt(distanceSquared);
    vec3 lampDirection = toLamp / lampDistance;
    // The last lamp is the carriage's, which moves, so nothing is known about its shadows
    float unblocked = i == ${LAMP_COUNT - 1} ? 1.0 : vSurfaceLight.a;
    ${when(!noOcc && !IS_LITE, LAMP_BLOCKERS)}
    float fade = 1.0 - distanceSquared / LAMP_REACH_SQUARED;
    IncidentLight lampLight;
    lampLight.color = vec3(1.0, 0.6, 0.27) * lamps[i].w * unblocked * fade * fade
      / (distanceSquared + 0.35);
    lampLight.direction = normalize((viewMatrix * vec4(lampDirection, 0.0)).xyz);
    lampLight.visible = true;
    RE_Direct(
      lampLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal,
      material, reflectedLight
    );
  }
}`;

// Takes the place of three's own indirect light. Reflections are dimmed where the baked light is dim,
// because the reflection picture was taken in the bright middle of the street.
export const BAKED_LIGHT = /* glsl */ `
{
  float bakedBrightness;
  #if defined( RE_IndirectDiffuse )
    // Look up a little way off the surface, clear of grid points inside the wall
    vec3 gridPosition = vWp + normalize(vWn) * 0.55;
    vec3 fromGrid = softLight(gridPosition, wN, bakedBrightness);
    float onSurface = dot(vSurfaceLight.rgb, vec3(0.3, 0.59, 0.11));
    if (onSurface > 0.0) {
      // Light baked onto the surface knows its shadows but not its bumps: those still come from the grid
      vec3 fromGridFlat = softLight(gridPosition, normalize(vWn), bakedBrightness);
      irradiance += vSurfaceLight.rgb * clamp(fromGrid / max(fromGridFlat, 0.0001), 0.4, 2.0);
      bakedBrightness = onSurface;
    } else {
      irradiance += fromGrid;
    }
  #endif
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
    radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness)
      * clamp(bakedBrightness * 3.2, 0.12, 1.2);
    #ifdef USE_CLEARCOAT
      clearcoatRadiance +=
        getIBLRadiance(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness)
        * clamp(bakedBrightness * 3.2, 0.2, 1.2);
    #endif
  #endif
}`;
