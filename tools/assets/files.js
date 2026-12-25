import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';

export const RAW_ROOT = '/assets-raw/';

/**
 * Saves a file into `public/assets` and returns its path and size for the log.
 */
export const saveFile = (path, body) => sendFile('/__save/', path, body);

/**
 * Saves a file into `assets-raw`, for another tool to work on.
 */
export const saveRawFile = (path, body) => sendFile('/__save-raw/', path, body);

async function sendFile(address, path, body) {
  const blob = body instanceof Blob ? body : new Blob([body]);
  const response = await fetch(address + path, { method: 'PUT', body: blob });
  if (!response.ok) throw new Error(`Could not save ${path}`);
  return `${path} (${Math.round(blob.size / 1024)} KB)`;
}

export async function listRawFiles(folder) {
  const response = await fetch(`/__list/${folder}`);
  return response.json();
}

export function loadRawImage(path) {
  const loader = path.endsWith('.tga') ? new TGALoader() : new THREE.TextureLoader();
  return loader.loadAsync(RAW_ROOT + path);
}

export async function loadRawAudio(path, sampleRate) {
  const response = await fetch(RAW_ROOT + path);
  const context = new OfflineAudioContext(1, 1, sampleRate);
  return context.decodeAudioData(await response.arrayBuffer());
}

export function makeCanvas(width, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * Draws a texture's picture at the given size. TGA files arrive as raw pixels, so those go through a canvas first.
 */
export function resizeToCanvas(texture, size) {
  let source = texture.image;
  if (source.data) {
    const full = makeCanvas(source.width, source.height);
    const pixels = new Uint8ClampedArray(source.data);
    full.getContext('2d').putImageData(new ImageData(pixels, source.width, source.height), 0, 0);
    source = full;
  }
  const canvas = makeCanvas(size);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, size, size);
  return canvas;
}

export async function saveWebp(canvas, path, quality = 0.84) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
  return saveFile(path, blob);
}

/**
 * Saves a model as base64 inside JSON, because some hosts refuse to serve `.glb` files.
 */
export async function saveModel(object, path) {
  const options = { binary: true, onlyVisible: false };
  const buffer = await new GLTFExporter().parseAsync(object, options);
  return saveFile(path, JSON.stringify({ glb: toBase64(buffer) }));
}

export function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const CHUNK = 32768;
  let binary = '';
  for (let start = 0; start < bytes.length; start += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(start, start + CHUNK));
  }
  return btoa(binary);
}
