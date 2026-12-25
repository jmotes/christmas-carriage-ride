import * as THREE from 'three';
import { loadModel, loadTexture } from '../core/assets.js';
import { addSmoke } from '../effects/smoke.js';
import { weathered } from '../materials/weathered.js';
import { readSkin } from './bodyFit.js';
import { addBridle } from './bridle.js';
import { makeGait } from './gait.js';
import { addHarness } from './harness.js';
import { bonesByName } from './posing.js';
import { vec3, worldPosition, worldRotation } from './vectors.js';

// The model is made in centimeters and stands 155 at the withers, which overpowers the carriage. This makes it 143.
const MODEL_SCALE = 0.0092;

const BREATH = { x: 0, y: 1.49, z: -1.43, k: 0.12 };
const BREATH_PUFFS = 9;
const BREATH_COLOR = '.62,.66,.75';

// Frost on the hairs that face the sky, in soft patches broken up by a fine grain
const FROST_GLSL = /* glsl */ `
  float frostPatches = vn(vLp * 60.) - .5;
  float frost = smoothstep(.72, .95, vWn.y + .25 * frostPatches);
  float frostGrain = smoothstep(.25, .75, vn(vLp * 120.));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .84, .9), frost * .07 * frostGrain);
`;

const makeCoatMaterial = () =>
  weathered(
    new THREE.MeshStandardMaterial({
      map: loadTexture('rig/horse_d.webp'),
      normalMap: loadTexture('rig/horse_n.webp', { srgb: false }),
      roughnessMap: loadTexture('rig/horse_a.webp', { srgb: false }),
      aoMap: loadTexture('rig/horse_a.webp', { srgb: false }),
      roughness: 1.15,
    }),
    { unit: MODEL_SCALE, macro: 0.18, extra: FROST_GLSL, noOcc: true },
  );

async function loadHorse() {
  const root = await loadModel('rig/horse.json');
  root.scale.setScalar(MODEL_SCALE);
  const material = makeCoatMaterial();
  root.traverse((object) => {
    if (object.isMesh) {
      object.material = material;
      object.castShadow = object.receiveShadow = true;
      object.frustumCulled = false;
    }
  });
  return root;
}

/**
 * How far the tip of a hoof lies ahead of its joint. The skin was read with the horse facing +z,
 * but the bones have since been turned to face -z, hence the changed sign.
 */
function measureToeAhead(skin, hoofBone, hoofSkin) {
  const tipZ = -Math.max(
    ...skin.filter((point) => hoofSkin.test(point.bone) && point.y < 0.05).map((point) => point.z),
  );
  return worldPosition(hoofBone).z - tipZ;
}

// Bones posed here; the gait moves the legs and the trunk.
const POSED_BONES = ['Spine1', 'Neck', 'Neck1', 'Neck2', 'Head', 'Tail', 'Tail1', 'Tail2', 'Tail3'];

const NOD_AXIS = vec3(1, 0, 0);
const TURN_AXIS = vec3(0, 1, 0);

/**
 * Returns `turnBone(name, nod, turn)`, which sets a bone to its rest pose plus two angles about the
 * body's own axes: `nod` about the left-right axis and `turn` about the vertical.
 */
function makeBoneTurner(bone) {
  const rest = {};
  for (const name of POSED_BONES) {
    rest[name] = {
      own: bone(name).quaternion.clone(),
      parent: worldRotation(bone(name).parent),
    };
  }
  const change = new THREE.Quaternion();
  const turned = new THREE.Quaternion();
  const result = new THREE.Quaternion();

  return (name, nod, turn = 0) => {
    const { own, parent } = rest[name];
    change.setFromAxisAngle(NOD_AXIS, nod);
    if (turn) {
      change.multiply(turned.setFromAxisAngle(TURN_AXIS, turn));
    }
    result.copy(parent).invert().multiply(change).multiply(parent).multiply(own);
    bone(name).quaternion.copy(result);
  };
}

/**
 * Moves the neck, head and tail with the stride, and looks into the turn. `time` is in seconds.
 */
function poseNeckAndTail(turnBone, { phase, trot, effort, twicePerStride }, steer, time) {
  // The head rises as each forefoot lands at a walk, and stays level at a trot.
  const walkNod = twicePerStride(0.27) * effort * (1 - trot);
  const trotNod = twicePerStride(0.2) * effort * trot;
  const idle = 1 - effort;
  const sway = Math.sin(2 * Math.PI * phase) * effort * (1 - trot);

  turnBone(
    'Neck',
    0.035 * walkNod - 0.012 * trotNod + 0.05 * idle * Math.sin(time * 0.5),
    -steer * 0.1,
  );
  turnBone('Neck1', 0.045 * walkNod - trot * 0.05, -steer * 0.1 + sway * 0.012);
  turnBone('Neck2', 0.02 * walkNod + idle * 0.05 * Math.sin(time * 0.37 + 1), -steer * 0.08);
  turnBone(
    'Head',
    -0.045 * walkNod + 0.02 * trotNod + 0.12 + 0.04 * idle * Math.sin(time * 0.9),
    -steer * 0.06,
  );
  turnBone('Spine1', 0, sway * 0.018);

  const wag = Math.sin(time * 1.3) * 0.08 + Math.sin(time * 0.47) * 0.07 + sway * 0.08;
  turnBone('Tail', -trot * 0.28 + 0.03 * twicePerStride(0.1) * effort, wag);
  turnBone('Tail1', -trot * 0.06, wag);
  turnBone('Tail2', trot * 0.08, wag);
  turnBone('Tail3', trot * 0.06, wag);
}

/**
 * Loads the horse in its harness, facing -z.
 *
 * `pose(phase, speed, steer, time)` moves it to a point in its stride (`phase` counts whole
 * strides, `speed` is in m/s, `steer` is 1 for full left and -1 for full right) and returns the
 * hooves that just landed as `{ x, z, leg }`.
 * `reinRings` is described at `addHarness`.
 * `bitPosition(side)` is the world position of a bit ring, `side` being -1 or 1.
 */
export async function makeHorse() {
  const root = await loadHorse();
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.add(root);
  const bones = bonesByName(root);
  const bone = (name) => bones[`horse_${name}`];

  const skin = readSkin(root);
  const reinRings = addHarness(skin, bone);
  const bitInHead = addBridle(skin, bone);

  body.rotation.y = Math.PI;
  body.updateMatrixWorld(true);
  const turnBone = makeBoneTurner(bone);
  const toeAhead = {
    fore: measureToeAhead(skin, bone('L_Finger01'), /_Finger01$/),
    hind: measureToeAhead(skin, bone('L_Toe01'), /_Toe01$/),
  };

  group.add(body);
  const gait = makeGait(group, body, bone, toeAhead);
  const breath = addSmoke(group, [BREATH], BREATH_PUFFS, BREATH_COLOR);
  const head = new THREE.Object3D();
  head.position.copy(bitInHead);
  bone('Head').add(head);

  return {
    group,
    breath,
    head,
    gait,
    reinRings,
    bitPosition(side) {
      const heading = group.rotation.y;
      return worldPosition(head).add(
        vec3(Math.cos(heading) * side * 0.07, 0, -Math.sin(heading) * side * 0.07),
      );
    },
    pose: (phase, speed, steer, time) =>
      gait.step(phase, speed, time, (stride) => poseNeckAndTail(turnBone, stride, steer, time)),
  };
}
