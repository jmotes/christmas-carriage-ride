import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wait } from './wait.js';

const ASSET_ROOT = 'assets/';
const MAX_TRIES = 4;
// Each failed try waits this much longer than the one before.
const RETRY_DELAY_MS = 400;
const ANISOTROPY = 8;

/**
 * Loading progress for the start screen. `done` counts finished files; `jobs` holds a promise for each file.
 */
export const loading = {
  done: 0,
  onProgress: null,
  jobs: [],
};

const countLoaded = () => {
  loading.done += 1;
  loading.onProgress?.();
};

const loadError = (path) => new Error('Could not load ' + path);

function fillFromImage(texture, path) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    let failures = 0;
    image.onload = () => {
      texture.image = image;
      texture.needsUpdate = true;
      countLoaded();
      resolve();
    };
    image.onerror = () => {
      failures++;
      if (failures >= MAX_TRIES) {
        reject(loadError(path));
        return;
      }
      setTimeout(() => {
        // A changed address makes the browser ask again.
        image.src = ASSET_ROOT + path + '?r=' + failures;
      }, RETRY_DELAY_MS * failures);
    };
    image.src = ASSET_ROOT + path;
  });
}

const textureCache = {};

export const loadedTextures = () => Object.values(textureCache);

/**
 * Starts loading a texture and returns it at once; the picture appears in it later.
 * `repeat` is how many meters one copy of the picture covers, 0 to leave the uv scale alone.
 */
export function loadTexture(path, { srgb = true, repeat = 0, clampEdge = false } = {}) {
  const id = path + repeat;
  if (textureCache[id]) {
    return textureCache[id];
  }
  const texture = (textureCache[id] = new THREE.Texture());
  if (!clampEdge) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  }
  if (repeat) {
    texture.repeat.setScalar(1 / repeat);
  }
  if (srgb) {
    texture.colorSpace = THREE.SRGBColorSpace;
  }
  texture.anisotropy = ANISOTROPY;
  loading.jobs.push(fillFromImage(texture, path));
  return texture;
}

const fetchJson = (path, failures = 0) =>
  fetch(ASSET_ROOT + path)
    .then((response) => {
      if (!response.ok) {
        throw loadError(path);
      }
      return response.json();
    })
    .catch((error) => {
      if (failures + 1 >= MAX_TRIES) {
        throw error;
      }
      return wait(RETRY_DELAY_MS * (failures + 1)).then(() => fetchJson(path, failures + 1));
    });

/**
 * Loads a JSON file and counts it toward the start screen progress.
 */
export const loadJson = (path) => {
  const job = fetchJson(path).then((data) => {
    countLoaded();
    return data;
  });
  loading.jobs.push(job);
  return job;
};

/**
 * Loads a model stored as JSON with the GLB file as base64 text in `glb`, and returns its scene.
 */
export const loadModel = async (path) => {
  const { glb } = await loadJson(path);
  const bytes = Uint8Array.from(atob(glb), (char) => char.charCodeAt(0));
  return (await new GLTFLoader().parseAsync(bytes.buffer, '')).scene;
};

/**
 * Makes a texture from a picture drawn by `draw(context, width, height)`.
 */
export function canvasTexture(width, height, draw, repeat = true, srgb = true) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (repeat) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  }
  if (srgb) {
    texture.colorSpace = THREE.SRGBColorSpace;
  }
  texture.anisotropy = ANISOTROPY;
  return texture;
}
