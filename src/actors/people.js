import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadJson, loadModel } from '../core/assets.js';
import { random } from '../core/random.js';
import { readSkin } from './bodyFit.js';
import { addCape, addScarf, addSkirt } from './clothes.js';
import { addHat } from './hats.js';
import { MODEL_SCALE, personMaterials } from './personMaterials.js';
import { ARM_BONES, bonesByName } from './posing.js';
import { worldPosition } from './vectors.js';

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

const HEAD_BONES = /Head|Eye|Jaw|Brow|Mouth|Lip|Cheek|Nose|Tongue|Mas|Pony/;

const USUAL_HEIGHT = 1.78; // the height that all clothes are designed for

const DEFAULT_OUTFIT = { trim: '#d8d0c0', hatColor: '#17151a' };

const BLINK_DURATION = 0.12; // seconds

/**
 * Animation clips by name: `fps`, `n` frames, and `tr`, each bone's rotations as flat xyzw.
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
  ]);
  clips = loadedClips;
  MODEL_NAMES.forEach((name, i) => {
    loadedModels[i].scale.setScalar(MODEL_SCALE);
    models[name] = loadedModels[i];
  });
}

/**
 * Gives each part of a model its material, and returns the mesh of the face.
 */
function applyMaterials(root, materials) {
  let face = null;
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
    if (mesh.morphTargetDictionary) {
      face = mesh;
    }
  });
  return face;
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
 * Sets the bones to a moment of a looping clip, blending between its frames.
 */
function playClip(clip, bones, seconds, keepArms) {
  const position = (seconds * clip.fps) % clip.n;
  const frame = Math.floor(position);
  const nextFrame = (frame + 1) % clip.n;
  const blend = position - frame;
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
}

function setExpression(face, name, amount) {
  face.morphTargetInfluences[face.morphTargetDictionary[name]] = amount;
}

/**
 * Makes a dressed person facing +z.
 *
 * The outfit's colors are `coat`, `skirt` (women only, the coat's color if left out), `trim` (fur
 * and wool edging), `hatColor`, `ribbon` (on a bonnet) and `scarf` (none if left out). `hat` is a
 * kind of hat from `hats.js`. `furHem`, `longCape` and `seated` are switches.
 *
 * Set `clip` to play a movement from `animate(dt, time)`; `rate` changes its speed. `armsPosed`
 * keeps the arms as they are while it plays. `jaw(amount)` opens the mouth, from 0 to 1.
 */
export function makePerson(model, outfit) {
  const dressedIn = { ...DEFAULT_OUTFIT, ...outfit };
  const root = clone(models[model]);
  const group = new THREE.Group();
  const bones = bonesByName(root);
  const face = applyMaterials(root, personMaterials(model, dressedIn.coat));
  group.add(root);
  group.updateMatrixWorld(true);

  const figure = measureFigure(model, root, bones);
  addSkirt(figure, dressedIn);
  addCape(figure, dressedIn);
  if (dressedIn.scarf) {
    addScarf(figure, dressedIn);
  }
  if (dressedIn.hat) {
    addHat(figure, dressedIn);
  }

  const person = {
    group,
    root,
    bones,
    figure,
    armsPosed: Boolean(dressedIn.seated),
    phase: random(20), // seconds into the clip, so that no two people move together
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
    animate(dt, time) {
      if (face) {
        person.blink(dt);
      }
      if (person.clip) {
        const seconds = time * (person.rate || 1) + person.phase;
        playClip(clips[person.clip], bones, seconds, person.armsPosed);
      }
    },
  };
  return person;
}
