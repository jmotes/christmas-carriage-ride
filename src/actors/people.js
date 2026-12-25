import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadJson, loadModel } from '../core/assets.js';
import { lerp } from '../core/math.js';
import { random } from '../core/random.js';
import { readSkin } from './bodyFit.js';
import { addHat } from './hats.js';
import { MODEL_SCALE, personMaterials } from './personMaterials.js';
import { ARM_BONES, bonesByName } from './posing.js';
import { worldPosition } from './vectors.js';
import { loadWardrobe, putOnClothes } from './wardrobe.js';

const MODEL_NAMES = [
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

// Someone who sits wears clothes that were draped sitting down
const SEATED_SUFFIX = '_driver';
const SEATED_MODEL = 'Male_Adult_13';

// Boots, trousers and gloves, all that shows of the body's own clothes
const UNDER_COAT_COLOR = '#1b1817';

const HEAD_BONES = /Head|Eye|Jaw|Brow|Mouth|Lip|Cheek|Nose|Tongue|Mas|Pony/;

const USUAL_HEIGHT = 1.78; // the height that all clothes are designed for

const DEFAULT_OUTFIT = { trim: '#d8d0c0', hatColor: '#17151a' };

// How high the hips of the people who acted out the movements were, in the model's own unit
const ACTOR_HIP_HEIGHT = { f: 92.3, m: 89.5 };

/**
 * When and where the feet come down in each walk: the moment as a share of the clip, how far along the clip's path
 * the foot lands, and how far to the left, both in the model's own unit.
 */
const FOOTFALLS = {
  f_walk: [
    { at: 0.34, along: 76, left: 3 },
    { at: 0.83, along: 155, left: -4 },
  ],
  m_walk: [
    { at: 0.34, along: 78, left: 7 },
    { at: 0.92, along: 150, left: -4 },
  ],
};

const BLINK_DURATION = 0.12; // seconds

/**
 * Animation clips by name: `n` frames over `dur` seconds, `tr`, each bone's rotations as flat xyzw, and `hip`, where
 * the hips are in each frame and at the very end, as flat xyz. In a walk they travel along z.
 */
let clips;
const models = {};
const skinByModel = {};

export const isFemaleModel = (model) => model.startsWith('F');

/**
 * Loads everyone's models and movements. Must finish before `makePerson` is called.
 */
export async function loadPeople() {
  const [loadedClips, ...loadedModels] = await Promise.all([
    loadJson('rig/moves.json'),
    ...MODEL_NAMES.map((name) => loadModel(`rig/${name}.json`)),
    loadWardrobe([...MODEL_NAMES, SEATED_MODEL + SEATED_SUFFIX]),
  ]);
  clips = loadedClips;
  MODEL_NAMES.forEach((name, i) => {
    loadedModels[i].scale.setScalar(MODEL_SCALE);
    models[name] = loadedModels[i];
  });
}

/**
 * Gives each part of a model its material, and returns the parts by name.
 */
function applyMaterials(root, materials) {
  const parts = {};
  root.traverse((mesh) => {
    if (!mesh.isMesh) {
      return;
    }
    const part = mesh.name in materials ? mesh.name : mesh.material.name;
    if (!materials[part]) {
      mesh.visible = false;
      return;
    }
    mesh.material = materials[part];
    mesh.castShadow = part !== 'opacity';
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    parts[part] = mesh;
  });
  return parts;
}

/**
 * The measurements clothes are cut from, taken in the rest pose. Positions are joints.
 */
function measureFigure(model, root, bones) {
  const skin = (skinByModel[model] ??= readSkin(root));
  const height = Math.max(...skin.map((point) => point.y));
  const head = worldPosition(bones.Bip01_Head);
  return {
    skin,
    bones,
    height,
    /**
     * 1 for an adult of usual height, less for a child.
     */
    scale: height / USUAL_HEIGHT,
    isFemale: isFemaleModel(model),
    hip: worldPosition(bones.Bip01_Pelvis),
    chest: worldPosition(bones.Bip01_Spine2),
    neck: worldPosition(bones.Bip01_Neck),
    head,
    headSkin: skin.filter((point) => HEAD_BONES.test(point.bone) || point.y > head.y + 0.08),
  };
}

const frameRotation = new THREE.Quaternion();
const nextFrameRotation = new THREE.Quaternion();

/**
 * The frame at a moment of a looping clip, the share of the way to the next one, and how often the clip has been
 * played before.
 */
function frameAt(clip, seconds) {
  const rounds = Math.floor(seconds / clip.dur);
  const position = (seconds / clip.dur - rounds) * clip.n;
  const frame = Math.min(clip.n - 1, Math.floor(position));
  return { frame, blend: position - frame, rounds };
}

function hipAt(clip, seconds, axis) {
  const { frame, blend } = frameAt(clip, seconds);
  return lerp(clip.hip[frame * 3 + axis], clip.hip[(frame + 1) * 3 + axis], blend);
}

const pathLength = (clip) => clip.hip.at(-1);

/**
 * How far a clip has walked after a number of seconds.
 */
const traveled = (clip, seconds) =>
  hipAt(clip, seconds, 2) + frameAt(clip, seconds).rounds * pathLength(clip);

/**
 * Sets the bones to a moment of a looping clip, blending between its frames. `size` is the body's compared to the
 * actor's.
 */
function playClip(clip, bones, seconds, size, keepArms) {
  const { frame, blend } = frameAt(clip, seconds);
  const nextFrame = (frame + 1) % clip.n;
  for (const name in clip.tr) {
    const bone = bones[name];
    if (!bone || (keepArms && ARM_BONES.test(name))) {
      continue;
    }
    const rotations = clip.tr[name];
    frameRotation.fromArray(rotations, frame * 4);
    nextFrameRotation.fromArray(rotations, nextFrame * 4);
    bone.quaternion.copy(frameRotation.slerp(nextFrameRotation, blend));
  }
  // The whole person moves along a walk's path, not just the hips
  const isWalk = pathLength(clip) > 0;
  bones.Bip01.position
    .set(hipAt(clip, seconds, 0), hipAt(clip, seconds, 1), isWalk ? 0 : hipAt(clip, seconds, 2))
    .multiplyScalar(size);
}

function setExpression(face, name, amount) {
  face.morphTargetInfluences[face.morphTargetDictionary[name]] = amount;
}

/**
 * Makes a dressed person facing +z.
 *
 * The outfit's colors are `coat`, `skirt` (women only, the coat's color if left out), `trim` (fur
 * and wool edging), `hatColor`, `ribbon` (on a bonnet) and `scarf` (none if left out). `hat` is a
 * kind of hat from `hats.js`. `seated` is for the driver.
 *
 * Set `clip` to play a movement from `animate(dt)`. `armsPosed` keeps the arms as they are while it
 * plays. Someone whose clip is a walk also needs `stride(dt, speed)`. `jaw(amount)` opens the mouth, from 0 to 1.
 */
export function makePerson(model, outfit) {
  const dressedIn = { ...DEFAULT_OUTFIT, ...outfit };
  const root = clone(models[model]);
  const group = new THREE.Group();
  // No skin hangs on the root of the skeleton, so the model doesn't count it as a bone
  const bones = { ...bonesByName(root), Bip01: root.getObjectByName('Bip01') };
  const parts = applyMaterials(root, personMaterials(model, UNDER_COAT_COLOR));
  const face = parts.head.morphTargetDictionary ? parts.head : null;
  group.add(root);
  group.updateMatrixWorld(true);

  const figure = measureFigure(model, root, bones);
  putOnClothes(model + (dressedIn.seated ? SEATED_SUFFIX : ''), parts, dressedIn);
  if (dressedIn.hat) {
    addHat(figure, dressedIn);
  }

  const size = bones.Bip01.position.y / ACTOR_HIP_HEIGHT[isFemaleModel(model) ? 'f' : 'm'];
  const unit = size * MODEL_SCALE;

  const person = {
    group,
    root,
    bones,
    figure,
    armsPosed: Boolean(dressedIn.seated),
    seconds: random(20), // into the clip, so that no two people move together
    clip: null,
    untilBlink: random(4),
    jaw(amount) {
      if (!face) {
        return;
      }
      setExpression(face, 'JawOpen', amount * 0.55);
      setExpression(face, 'MouthFunnel', amount * 0.35);
    },
    blink(dt) {
      person.untilBlink -= dt;
      const closed = person.untilBlink < 0 ? 1 : 0;
      if (person.untilBlink < -BLINK_DURATION) {
        person.untilBlink = 1.5 + Math.random() * 4;
      }
      setExpression(face, 'EyeBlinkLeft', closed);
      setExpression(face, 'EyeBlinkRight', closed);
    },
    /**
     * Walks on for `dt` seconds at about `speed` meters per second. Returns the meters covered, which vary within
     * each step as the feet push off, and the feet that came down as `{ahead, left}` in meters from the hips.
     */
    stride(dt, speed) {
      const clip = clips[person.clip];
      const before = person.seconds;
      person.seconds += (dt * speed * clip.dur) / (pathLength(clip) * unit);
      const place = traveled(clip, person.seconds);
      const footfalls = FOOTFALLS[person.clip].flatMap(({ at, along, left }) => {
        const round = Math.floor(person.seconds / clip.dur - at);
        return round === Math.floor(before / clip.dur - at)
          ? []
          : [{ ahead: (round * pathLength(clip) + along - place) * unit, left: left * unit }];
      });
      return { distance: (place - traveled(clip, before)) * unit, footfalls };
    },
    animate(dt) {
      if (face) {
        person.blink(dt);
      }
      if (person.clip) {
        if (!(person.clip in FOOTFALLS)) {
          person.seconds += dt;
        }
        playClip(clips[person.clip], bones, person.seconds, size, person.armsPosed);
      }
    },
  };
  return person;
}
