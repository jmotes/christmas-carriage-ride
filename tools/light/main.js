import * as THREE from 'three';
import { loading } from '../../src/core/assets.js';
import '../../src/materials/windows.js';
import { makeMoon, makeSky } from '../../src/scene/sky.js';
import { buildTown } from '../../src/town/town.js';
import { saveRawFile } from '../assets/files.js';
import { exportScene } from './exportScene.js';

const button = document.querySelector('#save');
const log = document.querySelector('#log');

const renderer = new THREE.WebGLRenderer();
const scene = new THREE.Scene();
const sky = makeSky();
const moon = makeMoon(scene, 16);
const town = await buildTown(scene);
await Promise.all(loading.jobs);
scene.updateMatrixWorld(true);

log.textContent = 'Ready.';
button.disabled = false;

button.onclick = async () => {
  button.disabled = true;
  log.textContent = 'Collecting the scene…';
  const { description, blob } = exportScene(renderer, sky, moon, town);
  const numbers = await saveRawFile('light/scene.bin', blob);
  const text = await saveRawFile('light/scene.json', JSON.stringify(description));
  log.textContent = `Saved ${numbers}\nSaved ${text}`;
  button.disabled = false;
};
