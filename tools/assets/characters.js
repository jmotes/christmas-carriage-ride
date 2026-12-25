import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  RAW_ROOT,
  listRawFiles,
  loadRawImage,
  resizeToCanvas,
  saveFile,
  saveModel,
  saveWebp,
} from './files.js';

const PEOPLE = [
  'Female_Adult_02',
  'Female_Adult_09',
  'Female_Adult_14',
  'Female_Adult_15',
  'Male_Adult_05',
  'Male_Adult_07',
  'Male_Adult_13',
  'Female_Child_01',
  'Male_Child_01',
];

const MOVES = {
  f_idle: { file: 'f_idle_neutral_01', fps: 12 },
  m_idle: { file: 'm_idle_neutral_01', fps: 12 },
  f_walk: { file: 'f_walk_neutral', fps: 24 },
  m_walk: { file: 'm_walk_neutral', fps: 24 },
};

// The only face shapes the ride uses: singing, blinking and smiling
const FACE_SHAPES = [
  '25_JawOpen',
  '32_MouthFunnel',
  '09_EyeBlinkLeft',
  '10_EyeBlinkRight',
  '44_MouthSmileLeft',
  '45_MouthSmileRight',
].map((name) => `blendShape1.AK_${name}`);

const UNUSED_BONES = /Finger|Nub|Eye|Lip|Mouth|Cheek|Nose|Jaw|Tongue|Masseter|Caninus|Footsteps/i;

const BLANK_PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function loadFbx(path) {
  // The models name texture files by paths that only existed on their makers' computers
  const manager = new THREE.LoadingManager();
  const isMissing = (url) => /\.(tga|png|jpg|psd|tif)$/i.test(url) && url.includes('Export');
  manager.setURLModifier((url) => (isMissing(url) ? BLANK_PIXEL : url));
  return new FBXLoader(manager).loadAsync(RAW_ROOT + path);
}

export function bakeHorse() {
  const folder = 'rocketbox/Animals/Horse_Brown_01/';
  return bakeCharacter('horse', `${folder}Export/Horse_Brown_01.fbx`, [
    { source: `${folder}Textures/horse_brown_color.tga`, suffix: 'd', size: 2048, quality: 0.82 },
    { source: `${folder}Textures/horse_brown_bump.tga`, suffix: 'b', size: 1024, quality: 0.8 },
  ]);
}

export async function bakePeople() {
  const saved = [];
  for (const name of PEOPLE) saved.push(...(await bakePerson(name)));
  return saved;
}

async function bakePerson(name) {
  const group = name.includes('Child') ? 'Children' : 'Adults';
  const folder = `rocketbox/Avatars/${group}/${name}/`;
  const files = await listRawFiles(`${folder}Textures/`);
  const textures = [
    { ending: 'head_color.tga', suffix: 'head', size: 1024, quality: 0.84 },
    { ending: 'head_normal.tga', suffix: 'headn', size: 512, quality: 0.85 },
    { ending: 'body_color.tga', suffix: 'body', size: 512, quality: 0.8 },
    { ending: 'opacity_color.tga', suffix: 'hair', size: 1024, quality: 0.85 },
  ].flatMap(({ ending, ...texture }) => {
    // Some people have no separate hair picture
    const file = files.find((candidate) => candidate.endsWith(ending));
    return file ? [{ ...texture, source: `${folder}Textures/${file}` }] : [];
  });
  return bakeCharacter(name, `${folder}Export/${name}_facial.fbx`, textures);
}

async function bakeCharacter(name, fbxPath, textures) {
  const source = await loadFbx(fbxPath);
  const skinnedMeshes = [];
  source.traverse((node) => {
    if (node.isSkinnedMesh) skinnedMeshes.push(node);
  });

  const character = new THREE.Group();
  character.name = name;
  character.add(source.children.find((child) => child.isBone) || source.getObjectByName('Bip01'));
  for (const mesh of skinnedMeshes) {
    for (const part of splitByMaterial(mesh)) character.add(part);
  }

  const saved = [await saveModel(character, `rig/${name}.json`)];
  for (const { source: path, suffix, size, quality } of textures) {
    const canvas = resizeToCanvas(await loadRawImage(path), size);
    saved.push(await saveWebp(canvas, `rig/${name}_${suffix}.webp`, quality));
  }
  return saved;
}

/**
 * Makes one indexed mesh for each material, and drops every face shape the ride doesn't use.
 */
function splitByMaterial(mesh) {
  const { geometry } = mesh;
  const vertexCount = geometry.attributes.position.count;
  const groups = geometry.groups.length
    ? geometry.groups
    : [{ start: 0, count: vertexCount, materialIndex: 0 }];

  return [mesh.material].flat().flatMap((material, index) => {
    const ranges = groups.filter((group) => group.materialIndex === index);
    return ranges.length ? [extractPart(mesh, material, ranges)] : [];
  });
}

function extractPart(mesh, material, ranges) {
  const { geometry: source, morphTargetDictionary = {} } = mesh;
  const part = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) {
    part.setAttribute(name, copyRanges(source.attributes[name], ranges));
  }

  const shapes = FACE_SHAPES.filter((name) => morphTargetDictionary[name] !== undefined);
  const hasFace = /head/.test(material.name) && shapes.length > 0;
  if (hasFace) {
    part.morphTargetsRelative = true;
    part.morphAttributes.position = shapes.map((name) => {
      const shape = source.morphAttributes.position[morphTargetDictionary[name]];
      const offsets = copyRanges(shape, ranges);
      if (!source.morphTargetsRelative) {
        subtractInPlace(offsets.array, part.attributes.position.array);
      }
      return offsets;
    });
  }

  const name = material.name.replace(/^.*?_(?=body|head|opacity)/, '');
  const result = new THREE.SkinnedMesh(
    mergeVertices(part, 1e-3),
    new THREE.MeshStandardMaterial({ name }),
  );
  result.name = name;
  if (hasFace) {
    const shortNames = shapes.map((shape) => shape.split('_').pop());
    result.updateMorphTargets();
    result.morphTargetDictionary = Object.fromEntries(shortNames.map((shape, i) => [shape, i]));
    result.geometry.userData = { targetNames: shortNames };
  }
  result.bind(mesh.skeleton, mesh.bindMatrix);
  return result;
}

function copyRanges(attribute, ranges) {
  const { array, itemSize, normalized } = attribute;
  const total = ranges.reduce((sum, range) => sum + range.count, 0);
  const copy = new array.constructor(total * itemSize);
  let offset = 0;
  for (const { start, count } of ranges) {
    copy.set(array.subarray(start * itemSize, (start + count) * itemSize), offset);
    offset += count * itemSize;
  }
  return new THREE.BufferAttribute(copy, itemSize, normalized);
}

function subtractInPlace(values, base) {
  for (let i = 0; i < values.length; i++) values[i] -= base[i];
}

/**
 * Samples each movement's bone turns at an even rate into one JSON file.
 */
export async function bakeMoves() {
  const moves = {};
  for (const [name, { file, fps }] of Object.entries(MOVES)) {
    const [clip] = (await loadFbx(`rocketbox/anim/${file}.max.fbx`)).animations;
    moves[name] = sampleClip(clip, fps);
  }
  return [await saveFile('rig/moves.json', JSON.stringify(moves))];
}

function sampleClip(clip, fps) {
  const { duration } = clip;
  const frames = Math.round(duration * fps);
  const sample = (track, decimals) => {
    const interpolant = track.createInterpolant();
    const scale = 10 ** decimals;
    const values = [];
    for (let frame = 0; frame <= frames; frame++) {
      const value = interpolant.evaluate(Math.min(duration, frame / fps));
      values.push(...Array.from(value, (number) => Math.round(number * scale) / scale));
    }
    return values;
  };

  const tr = {};
  for (const track of clip.tracks) {
    const [bone, property] = track.name.split('.');
    if (property === 'quaternion' && !UNUSED_BONES.test(bone)) tr[bone] = sample(track, 4);
  }
  const hipTrack = clip.tracks.find((track) => track.name === 'Bip01.position');
  return { fps, n: frames, dur: duration, tr, hip: hipTrack ? sample(hipTrack, 2) : [] };
}
