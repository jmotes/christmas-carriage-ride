import { uniforms } from '../core/uniforms.js';
import {
  BAKED_LIGHT,
  BOUGH_COLOR,
  BOUGH_WIDENING,
  colorVariation,
  fragmentDeclarations,
  gasLamps,
  glow,
  surface,
  vertexDeclarations,
  vertexOutputs,
} from './weatheredGlsl.js';

// prettier-ignore
const SHARED_UNIFORMS = [
  'g0', 'gx', 'gy', 'gz', 'gMin', 'gSize', 'gN', 'gGain', 'time', 'track', 'wet', 'lamps', 'occ',
];

const DEFAULTS = {
  // How much settled snow lies on surfaces facing up, 0..1.
  snow: 0,
  // Strength of the broad light and dark patches.
  macro: 0.22,
  // Strength of street dirt near the ground, 0..1.
  grime: 0,
  // Glow of goods lit by the shop they stand in.
  inside: 0,
  // Fine woven pattern.
  wool: false,
  // The mesh is an instanced evergreen bough.
  bough: false,
  // Meters per unit of the mesh, so patterns keep their size on models made in centimeters.
  unit: 1,
  // Leaves out the horse and carriage shadows, for things that would shadow themselves.
  noOcc: false,
  // Extra GLSL: declarations, code that runs once color, roughness and `wN` are known, and code that adds glow.
  pars: '',
  extra: '',
  emissive: '',
};

const addAfter = (shader, chunk, glsl) =>
  shader.replace(`#include <${chunk}>`, `#include <${chunk}>\n${glsl}`);

const replaceChunk = (shader, chunk, glsl) => shader.replace(`#include <${chunk}>`, glsl);

function patchVertexShader(source, options) {
  let shader = addAfter(source, 'common', vertexDeclarations(options));
  shader = addAfter(shader, 'project_vertex', vertexOutputs(options));
  return options.bough ? addAfter(shader, 'begin_vertex', BOUGH_WIDENING) : shader;
}

function patchFragmentShader(source, options) {
  let shader = addAfter(source, 'common', fragmentDeclarations(options));
  if (options.bough) {
    shader = replaceChunk(shader, 'map_fragment', BOUGH_COLOR);
  }
  shader = addAfter(shader, 'color_fragment', colorVariation(options));
  shader = replaceChunk(shader, 'normal_fragment_maps', surface(options));
  shader = addAfter(shader, 'emissivemap_fragment', glow(options));
  shader = addAfter(shader, 'lights_fragment_begin', gasLamps(options));
  return replaceChunk(shader, 'lights_fragment_maps', BAKED_LIGHT);
}

/**
 * Adds baked light, gas lamps, weathering and settled snow to a standard material, and returns that material.
 * See DEFAULTS for the options; `uniforms` adds uniforms for the extra GLSL.
 */
export function weathered(material, { uniforms: extraUniforms, ...choices } = {}) {
  const options = { ...DEFAULTS, ...choices };
  material.onBeforeCompile = (shader) => {
    for (const name of SHARED_UNIFORMS) {
      shader.uniforms[name] = uniforms[name];
    }
    Object.assign(shader.uniforms, extraUniforms);
    shader.vertexShader = patchVertexShader(shader.vertexShader, options);
    shader.fragmentShader = patchFragmentShader(shader.fragmentShader, options);
  };
  // Materials share a compiled program only when every option matches.
  material.customProgramCacheKey = () => JSON.stringify(options);
  return material;
}
