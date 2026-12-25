import * as THREE from 'three';
import { makeHorse } from '../../src/actors/actors.js';
import { loadJson, loading } from '../../src/core/assets.js';
import { setLightGrid } from '../../src/core/uniforms.js';
import { drawStride } from './filmstrip.js';
import { measureGait } from './measure.js';

const SPEEDS = [0.3, 0.8, 1.5, 2.4, 3.4, 4.4];

const horse = await makeHorse();
await Promise.all(loading.jobs);
const light = Uint8Array.from(atob((await loadJson('light.json')).d), (c) => c.charCodeAt(0));
setLightGrid(new Uint16Array(light.buffer));

const scene = new THREE.Scene();
scene.background = new THREE.Color('#8d99a8');
scene.add(horse.group, new THREE.HemisphereLight('#ffffff', '#8a8a8a', 9));

const results = document.querySelector('#results');
for (const speed of SPEEDS) {
  const { slip, landings } = measureGait(horse, speed);
  const row = results.insertRow();
  for (const value of [speed, slip.toFixed(3), landings.join(', ')]) {
    row.insertCell().textContent = value;
  }
}

const slider = document.querySelector('#speed');
const showStride = () => {
  const speed = Number(slider.value);
  document.querySelector('#speed-label').textContent = `${speed.toFixed(1)} m/s`;
  drawStride(document.querySelector('#film'), scene, horse, speed);
};
slider.onchange = showStride;
showStride();
