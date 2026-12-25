import * as THREE from 'three';
import {
  loadPeople,
  makeCarriage,
  makeHorse,
  makePerson,
  makeTownsfolk,
} from '../actors/actors.js';
import { loadJson, loading } from '../core/assets.js';
import { IS_LITE } from '../core/device.js';
import { setLightGrid } from '../core/uniforms.js';
import { makeMoon, makeSky } from '../scene/sky.js';
import { CHOIR, buildTown, groundHeight } from '../town/town.js';

const SIGN_FONT = '62px "Goudy Bookletter 1911"';
const FONT_TIMEOUT = 2500; // milliseconds
const LITE_SNOWFLAKES = 3500;
const HORSE_BREATH_STRENGTH = 2.2;

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

// Lets the page draw its loading bar between two heavy steps
const letPageDraw = () => wait(16);

/**
 * Waits for the font painted onto the shop signs, but not for long: a substitute beats a stalled page.
 */
export async function loadSignFont() {
  await Promise.race([document.fonts.load(SIGN_FONT), wait(FONT_TIMEOUT)]).catch(() => {});
}

/**
 * Creates the empty scene with its camera, sky and moonlight.
 */
export function createStage() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.12, 1200);
  const sky = makeSky();
  const moon = makeMoon(scene, IS_LITE ? 1024 : 2048);
  scene.add(sky);
  return { scene, camera, sky, moon };
}

/**
 * Loads the town and everyone in it, and adds them to the scene.
 */
export async function loadWorld(scene) {
  // Start both downloads now; they arrive while the town is being built
  const lightGrid = loadJson('light.json');
  const people = loadPeople();
  await letPageDraw();
  const town = await buildTown(scene);
  await people;
  await letPageDraw();
  const horse = await makeHorse();
  const carriage = await makeCarriage(makePerson);
  scene.add(horse.group, carriage.group, carriage.foreCarriage);
  await letPageDraw();
  const townsfolk = makeTownsfolk(scene, CHOIR, groundHeight);
  await Promise.all(loading.jobs);
  setLightGrid(decodeHalfFloats((await lightGrid).d));

  horse.breath.material.uniforms.o.value = HORSE_BREATH_STRENGTH;
  if (IS_LITE) {
    town.snowfall.geometry.setDrawRange(0, LITE_SNOWFLAKES);
  }
  return { town, horse, carriage, townsfolk };
}

function decodeHalfFloats(base64) {
  const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  return new Uint16Array(bytes.buffer);
}
