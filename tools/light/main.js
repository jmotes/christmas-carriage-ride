import * as THREE from 'three';
import { loading } from '../../src/core/assets.js';
import '../../src/materials/windows.js';
import { bakeLight } from '../../src/scene/bakeLight.js';
import { makeMoon, makeSky } from '../../src/scene/sky.js';
import { buildTown } from '../../src/town/town.js';
import { saveFile, toBase64 } from '../assets/files.js';

const BOUNCES = 2;

const button = document.querySelector('#bake');
const log = document.querySelector('#log');

const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const sky = makeSky();
scene.add(sky);
makeMoon(scene, 2048);
const town = await buildTown(scene);
await Promise.all(loading.jobs);

log.textContent = 'Ready.';
button.disabled = false;

button.onclick = async () => {
  button.disabled = true;
  // Show both halves of the ride, which the page otherwise hides when they are far away
  town.cull(null);
  const grid = await bakeLight(renderer, scene, sky, {
    bounces: BOUNCES,
    lamps: town.lamps,
    woods: town.woods,
    onStep: (bounce, progress) => {
      const percent = Math.round(progress * 100);
      log.textContent = `Bounce ${bounce + 1} of ${BOUNCES}: ${percent}%`;
    },
  });
  const saved = await saveFile('light.json', JSON.stringify({ d: toBase64(grid.buffer) }));
  log.textContent = `Saved ${saved}`;
  button.disabled = false;
};
