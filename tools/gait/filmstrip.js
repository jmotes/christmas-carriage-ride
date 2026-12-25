import * as THREE from 'three';
import { walk } from './walk.js';

const COLUMNS = 4;
const ROWS = 2;
const FRAMES = COLUMNS * ROWS;
const FRAME_WIDTH = 310;
const FRAME_HEIGHT = 285;
const SETTLING_STRIDES = 2;

let renderer;

/**
 * Draws one stride as eight pictures from the left side, each marked with how far through the stride it is.
 */
export function drawStride(canvas, scene, horse, speed) {
  renderer ??= makeRenderer();
  canvas.width = FRAME_WIDTH * COLUMNS;
  canvas.height = FRAME_HEIGHT * ROWS;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.font = '16px system-ui, sans-serif';
  const camera = new THREE.PerspectiveCamera(34, FRAME_WIDTH / FRAME_HEIGHT, 0.1, 100);

  let frame = 0;
  walk(horse, speed, SETTLING_STRIDES + 1, (phase) => {
    if (frame === FRAMES || phase < SETTLING_STRIDES + frame / FRAMES) return;
    const { x, z } = horse.group.position;
    camera.position.set(x - 5.2, 1.15, z);
    camera.lookAt(x, 0.98, z);
    renderer.render(scene, camera);

    const left = (frame % COLUMNS) * FRAME_WIDTH;
    const top = Math.floor(frame / COLUMNS) * FRAME_HEIGHT;
    context.drawImage(renderer.domElement, left, top, FRAME_WIDTH, FRAME_HEIGHT);
    context.fillText((frame / FRAMES).toFixed(2), left + 8, top + 22);
    frame++;
  });
}

function makeRenderer() {
  const made = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  made.setSize(FRAME_WIDTH * 2, FRAME_HEIGHT * 2);
  made.toneMapping = THREE.ACESFilmicToneMapping;
  return made;
}
