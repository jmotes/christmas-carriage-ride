import * as THREE from 'three';
import { loadTexture } from '../core/assets.js';
import { weathered } from '../materials/weathered.js';

// `track` holds the marks left by the hooves and wheels (red channel, 0..1).
const DECLARATIONS = /* glsl */ `
uniform sampler2D cobbleColor;
uniform sampler2D cobbleNormal;
uniform sampler2D brickColor;
uniform sampler2D brickNormal;
uniform sampler2D snowColor;
uniform sampler2D snowNormal;
uniform sampler2D trampledNormal;
uniform sampler2D track;
varying vec3 vSurface; // snow depth in meters, pavement 0..1, town 0..1
varying vec2 vTrackUv;
`;

// Runs inside main(), after the normal is known. vWp and vWn are the world position and normal.
const SURFACE_GLSL = /* glsl */ `
vec2 groundUv = vec2(vWp.x, -vWp.z);
float pavement = smoothstep(.4, .6, vSurface.y);
float town = vSurface.z;

// Stone under the snow: cobbles on the road, brick on the pavement, mud in the country
vec2 cobbleUv = groundUv / 1.9;
vec2 brickUv = groundUv.yx / 1.45;
vec3 cobble = texture2D(cobbleColor, cobbleUv).rgb * vec3(.78, .8, .84);
vec3 brick = texture2D(brickColor, brickUv).rgb * vec3(1.35, 1.15, 1.05);
float cobbleBrightness = dot(cobble, vec3(.33));
float brickBrightness = dot(brick, vec3(.33));
float mudNoise = fbm(vWp * vec3(3., 1., 3.));
vec3 mud = vec3(.17, .125, .09) * (.6 + .8 * mudNoise);
vec3 stone = mix(mud, mix(cobble, brick, pavement), town);
vec3 cobbleBumps = texture2D(cobbleNormal, cobbleUv).xyz;
vec3 brickBumps = texture2D(brickNormal, brickUv).yxz;
vec3 stoneNormal = mix(cobbleBumps, brickBumps, pavement) * 2. - 1.;
stoneNormal *= mix(.3, 1., town);
// Bright parts of the photo stand proud, so they show through thin snow first
float cobbleHeight = smoothstep(.04, .4, cobbleBrightness);
float brickHeight = .55 + .6 * brickBrightness;
float stoneHeight = mix(cobbleHeight, brickHeight, pavement);

// Hoof and wheel marks, and how steep their sides are
float trackDepth = texture2D(track, vTrackUv).r;
vec2 texel = 1. / vec2(textureSize(track, 0));
vec2 texelX = vec2(texel.x, 0.);
vec2 texelZ = vec2(0., texel.y);
float trackSlopeX = texture2D(track, vTrackUv + texelX).r - texture2D(track, vTrackUv - texelX).r;
float trackSlopeZ = texture2D(track, vTrackUv + texelZ).r - texture2D(track, vTrackUv - texelZ).r;

// How much of the stone is covered, and how hard the snow is packed
float coarseNoise = fbm(vWp * vec3(2.2, 1., 2.2)) - .5;
float fineNoise = vn(vWp * vec3(21., 1., 21.)) - .5;
float snowDepth = vSurface.x + coarseNoise * .075 + fineNoise * .022 - trackDepth * .055;
float snowCover = smoothstep(-.006, .026, snowDepth - stoneHeight * .045);
float packedSnow = smoothstep(.13, .045, snowDepth) * snowCover;

// Two scales of the same photo, so the tiling does not show
vec3 snowNear = texture2D(snowColor, groundUv / 2.1).rgb;
vec3 snowFar = texture2D(snowColor, groundUv.yx / 3.7 + .3).rgb;
vec3 snow = mix(snowNear, snowFar, .45);
snow = mix(vec3(.74, .755, .785), snow * 1.03, .42);
float dirt = packedSnow * (.35 + .5 * fbm(vWp * vec3(1.1, 1., 3.))) * (1. - pavement * .4);
snow = mix(snow, snow * vec3(.62, .63, .66), dirt);
snow *= 1. - trackDepth * .2;
vec3 snowBumps = texture2D(snowNormal, groundUv / 2.1).xyz * 2. - 1.;
vec3 trampledBumps = texture2D(trampledNormal, groundUv / 1.3).xyz * 2. - 1.;
vec2 snowSlope = snowBumps.xy * .75 + trampledBumps.xy * mix(.35, .9, packedSnow);

diffuseColor.rgb = mix(stone * (1. - .25 * wet), snow, snowCover);

vec2 slope = mix(stoneNormal.xy * 1.25, snowSlope, snowCover);
slope += vec2(trackSlopeX, -trackSlopeZ) * -1.1 * snowCover;
vec3 groundNormal = normalize(vWn);
wN = normalize(groundNormal + vec3(slope.x, 0., -slope.y));
normal = normalize((viewMatrix * vec4(wN, 0.)).xyz);

// Patches of ice on the road shine
float ice = smoothstep(.52, .66, fbm(vWp * vec3(1.6, 1., .7) + 7.)) * (1. - pavement);
float stoneRoughness = mix(.62, .2, wet * (.4 + .6 * ice));
float snowRoughness = mix(.9, .42, packedSnow * ice);
roughnessFactor = mix(stoneRoughness, snowRoughness, snowCover);
`;

// Tiny crystals in loose snow that catch the light and change as the camera moves.
const SPARKLE_GLSL = /* glsl */ `
{
  float viewDistance = length(vViewPosition);
  vec3 crystalPosition = vWp * 85.;
  vec3 crystalCell = floor(crystalPosition);
  float isLit = step(.9975, h31(crystalCell + floor(cameraPosition * 2.2) * 3.));
  float sparkle = isLit * smoothstep(.5, .1, length(fract(crystalPosition) - .5));
  float unusedAmount;
  vec3 light = softLight(vWp, vec3(0., 1., 0.), unusedAmount);
  float nearness = 1. - smoothstep(4., 18., viewDistance);
  float looseSnow = snowCover * (1. - packedSnow);
  totalEmissiveRadiance += (light + .1) * sparkle * looseSnow * nearness * 2.2;
}`;

const colorTexture = (path) => ({ value: loadTexture(path) });
const dataTexture = (path) => ({ value: loadTexture(path, { srgb: false }) });

/**
 * Material for every piece of ground. Its meshes need two extra attributes: `aS` (snow depth in
 * meters, pavement 0..1, town 0..1) and `aT` (position in the track texture). `track` is the uniform with
 * that texture.
 */
export function makeGroundMaterial(track) {
  const material = weathered(new THREE.MeshStandardMaterial({ color: 0xffffff }), {
    macro: 0,
    uniforms: {
      track,
      cobbleColor: colorTexture('tex/cobblestone_floor_08_d.webp'),
      cobbleNormal: dataTexture('tex/cobblestone_floor_08_n.webp'),
      // Loaded, but the shader does not sample it.
      cobbleArm: dataTexture('tex/cobblestone_floor_08_a.webp'),
      brickColor: colorTexture('tex/brick_wall_10_d.webp'),
      brickNormal: dataTexture('tex/brick_wall_10_n.webp'),
      snowColor: colorTexture('tex/snow_02_d.webp'),
      snowNormal: dataTexture('tex/snow_02_n.webp'),
      trampledNormal: dataTexture('tex/snow_floor_n.webp'),
    },
    pars: DECLARATIONS,
    extra: SURFACE_GLSL,
    emissive: SPARKLE_GLSL,
  });

  const addWeathering = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    addWeathering(shader);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        attribute vec3 aS;
        attribute vec2 aT;
        varying vec3 vSurface;
        varying vec2 vTrackUv;`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        vSurface = aS;
        vTrackUv = aT;`,
      );
  };
  return material;
}
