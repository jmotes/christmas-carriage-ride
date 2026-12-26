import * as THREE from 'three';

/**
 * How many gas lamps, and how many round blockers (horse, carriage, driver), the material shaders loop over.
 */
export const LAMP_COUNT = 18;
export const BLOCKER_COUNT = 5;

// One-texel stand-ins, so materials can draw before the baked light has loaded.
const singleTexel = (rgba) => {
  const texture = new THREE.Data3DTexture(new Float32Array(rgba), 1, 1, 1);
  texture.type = THREE.FloatType;
  texture.needsUpdate = true;
  return texture;
};

const DIM_BLUE = [0.25, 0.33, 0.5, 1];
const BLACK = [0, 0, 0, 0];

// Parked far below the ground, with no strength, until the ride places them.
const unplacedSpheres = (count, w) =>
  Array.from({ length: count }, () => new THREE.Vector4(0, -99, 0, w));

/**
 * The baked light grid: `n` points along each axis, `step` meters apart, starting at `min`.
 * Points follow the road, so x and y are measured from the middle of the road.
 */
export const LIGHT_GRID = {
  min: new THREE.Vector3(-15, 0.15, -276),
  n: [24, 9, 204],
  step: new THREE.Vector3(30 / 23, 12.4 / 8, 308 / 203),
};

/**
 * Uniforms shared by reference between all shaders: setting a value here changes it everywhere.
 */
export const uniforms = {
  // Baked light: the average color at each point, then how that color changes toward +x, +y and +z.
  g0: { value: singleTexel(DIM_BLUE) },
  gx: { value: singleTexel(BLACK) },
  gy: { value: singleTexel(BLACK) },
  gz: { value: singleTexel(BLACK) },
  gMin: { value: LIGHT_GRID.min },
  gSize: { value: new THREE.Vector3(30, 12.4, 308) },
  gN: { value: new THREE.Vector3(...LIGHT_GRID.n) },
  gGain: { value: 1 },
  // Seconds.
  time: { value: 0 },
  // Height in pixels of a one meter object, one meter from the camera.
  px: { value: 800 },
  // 0 dry road, 1 wet road.
  wet: { value: 1 },
  // Picture of the wheel ruts pressed into the snow.
  track: { value: null },
  // The same for the open ground beside the road. Empty until someone drives there.
  openTrack: { value: null },
  // Cube picture of the street for window reflections.
  env: { value: null },
  // xyz position, w brightness.
  lamps: { value: unplacedSpheres(LAMP_COUNT, 0) },
  // xyz position, w radius.
  occ: { value: unplacedSpheres(BLOCKER_COUNT, 0.01) },
};

/**
 * Puts a baked light grid to use. `halfFloats` is a Uint16Array holding four blocks of rgba half floats:
 * g0, gx, gy, gz.
 */
export function setLightGrid(halfFloats) {
  const blockLength = LIGHT_GRID.n[0] * LIGHT_GRID.n[1] * LIGHT_GRID.n[2] * 4;
  ['g0', 'gx', 'gy', 'gz'].forEach((name, i) => {
    const block = halfFloats.slice(i * blockLength, (i + 1) * blockLength);
    const texture = new THREE.Data3DTexture(block, ...LIGHT_GRID.n);
    texture.type = THREE.HalfFloatType;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    uniforms[name].value.dispose();
    uniforms[name].value = texture;
  });
}
