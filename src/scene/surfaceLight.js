import * as THREE from 'three';

/**
 * Light baked onto the surfaces themselves: four bytes for every point of the town's meshes. Three hold the square
 * root of the soft light arriving there, as a share of BRIGHTEST. The fourth is the share of lamplight that gets
 * there without something standing in the way. `tools/light/bake.py` works them out.
 */
export const BRIGHTEST = 4;

// The rest is lit by the light grid: goods glow by themselves, and cloth and ice are seen from both sides
// prettier-ignore
const LIT_MATERIALS = [
  'brickA', 'brickB', 'brickC', 'clap', 'plank', 'oak', 'slate', 'rubble', 'bark', 'stone', 'paint', 'iron',
  'snow', 'dirt', 'sign', 'ground',
];

/**
 * The meshes that baked light covers, always in the same order. `town` is what `buildTown` returns.
 */
export function litMeshes({ town, ground }) {
  const meshes = [...ground];
  town.traverse((object) => {
    if (object.isMesh && LIT_MATERIALS.includes(object.name)) {
      meshes.push(object);
    }
  });
  return meshes;
}

/**
 * Unpacks the light file, which `bake.py` wrote to be small: zipped, in steps of two, all points' first bytes before
 * all their second ones, and red and blue as differences from green.
 */
export async function unpackSurfaceLight(zipped) {
  const stream = new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'));
  const packed = new Uint8Array(await new Response(stream).arrayBuffer());
  const count = packed.length / 4;
  const bytes = new Uint8Array(packed.length);
  for (let i = 0; i < count; i++) {
    const green = packed[count + i];
    bytes[i * 4] = ((packed[i] + green) & 127) * 2;
    bytes[i * 4 + 1] = green * 2;
    bytes[i * 4 + 2] = ((packed[count * 2 + i] + green) & 127) * 2;
    bytes[i * 4 + 3] = packed[count * 3 + i] * 2;
  }
  return bytes;
}

/**
 * Puts baked light onto the meshes. Bytes that were baked for another version of the town are of no use, so those
 * are left out and the light grid does the work.
 */
export function setSurfaceLight(meshes, bytes) {
  const pointCount = meshes.reduce((sum, mesh) => sum + mesh.geometry.attributes.position.count, 0);
  if (bytes.length !== pointCount * 4) {
    console.warn('The baked light does not fit the town. Run the light bake again, see README.md.');
    return;
  }
  let start = 0;
  for (const { geometry } of meshes) {
    const { count } = geometry.attributes.position;
    const light = bytes.subarray(start, start + count * 4);
    geometry.setAttribute('surfaceLight', new THREE.BufferAttribute(light, 4, true));
    start += count * 4;
  }
}
