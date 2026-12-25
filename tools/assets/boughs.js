import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RAW_ROOT, makeCanvas, saveWebp } from './files.js';

const TILE = 512;
const RENDER_SIZE = 2048;

// The model holds three saplings side by side: where each stands and how tall a view it needs, in meters
const SAPLINGS = [
  { x: 0, viewCenterX: -0.01, viewHeight: 1.3 },
  { x: 1, viewCenterX: 0.99, viewHeight: 0.96 },
  { x: 2, viewCenterX: 1.99, viewHeight: 0.75 },
];

// Four pictures in a two-by-two sheet. The last is the first sapling again, seen from its side.
const TILES = [
  { column: 0, row: 0, sapling: 0 },
  { column: 1, row: 0, sapling: 1 },
  { column: 0, row: 1, sapling: 2 },
  { column: 1, row: 1, sapling: 0, fromSide: true },
];

/**
 * Photographs small firs from the side, because a small fir makes a convincing bough. Saves color in one
 * picture, and the normal's x and y with the cut-out shape in blue in the other.
 */
export async function bakeBoughs() {
  const gltf = await new GLTFLoader().loadAsync(`${RAW_ROOT}model/fir_sapling/fir_sapling.gltf`);
  const { scene } = gltf;
  scene.updateMatrixWorld(true);
  const meshes = collectMeshes(scene);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(RENDER_SIZE, RENDER_SIZE);

  const colorSheet = makeSheet('#26321c');
  const shapeSheet = makeSheet('#808000');
  const tileCanvas = makeCanvas(TILE);
  const tileContext = tileCanvas.getContext('2d', { willReadFrequently: true });

  for (const tile of TILES) {
    const camera = makeCamera(SAPLINGS[tile.sapling], tile.fromSide);
    showOnly(meshes, SAPLINGS[tile.sapling]);
    const left = tile.column * TILE;
    const top = tile.row * TILE;

    renderer.setClearColor(0, 0);
    useMaterial(meshes, 'colorMaterial');
    renderer.render(scene, camera);
    tileContext.clearRect(0, 0, TILE, TILE);
    tileContext.imageSmoothingQuality = 'high';
    tileContext.drawImage(renderer.domElement, 0, 0, TILE, TILE);
    const cutOut = tileContext.getImageData(0, 0, TILE, TILE).data;
    drawWithBleed(colorSheet.getContext('2d'), tileCanvas, left, top);

    useMaterial(meshes, 'normalMaterial');
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.render(scene, camera);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    tileContext.fillStyle = '#8080ff';
    tileContext.fillRect(0, 0, TILE, TILE);
    tileContext.drawImage(renderer.domElement, 0, 0, TILE, TILE);
    const shape = tileContext.getImageData(0, 0, TILE, TILE);
    for (let i = 0; i < shape.data.length; i += 4) {
      shape.data[i + 2] = cutOut[i + 3];
      shape.data[i + 3] = 255;
    }
    shapeSheet.getContext('2d').putImageData(shape, left, top);
  }

  renderer.dispose();
  return [
    await saveWebp(colorSheet, 'tex/bough_d.webp', 0.85),
    await saveWebp(shapeSheet, 'tex/bough_n.webp', 0.92),
  ];
}

function collectMeshes(scene) {
  const meshes = [];
  scene.traverse((node) => {
    if (!node.isMesh) return;
    const { map, normalMap } = node.material;
    node.userData.colorMaterial = new THREE.MeshBasicMaterial({ map });
    node.userData.normalMaterial = new THREE.MeshNormalMaterial({ normalMap });
    meshes.push(node);
  });
  return meshes;
}

function useMaterial(meshes, name) {
  for (const mesh of meshes) mesh.material = mesh.userData[name];
}

function showOnly(meshes, sapling) {
  for (const mesh of meshes) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox;
    const centerX = (min.x + max.x) / 2 + mesh.matrixWorld.elements[12];
    mesh.visible = Math.abs(centerX - sapling.x) < 0.3;
  }
}

function makeCamera({ viewCenterX, viewHeight }, fromSide = false) {
  const center = fromSide ? 0 : viewCenterX;
  const half = viewHeight / 2;
  const camera = new THREE.OrthographicCamera(center - half, center + half, viewHeight, 0, -5, 5);
  if (fromSide) camera.rotation.y = Math.PI / 2;
  return camera;
}

function makeSheet(background) {
  const sheet = makeCanvas(TILE * 2);
  const context = sheet.getContext('2d');
  context.fillStyle = background;
  context.fillRect(0, 0, sheet.width, sheet.height);
  return sheet;
}

/**
 * Draws the needles over slightly shifted copies of themselves, so their edges don't pick up the background.
 */
function drawWithBleed(context, tile, left, top) {
  const RINGS = 6;
  context.save();
  context.beginPath();
  context.rect(left, top, TILE, TILE);
  context.clip();
  for (let ring = 0; ring < RINGS; ring++) {
    const shift = 3 * (1 - ring / RINGS);
    context.drawImage(tile, left - shift, top);
    context.drawImage(tile, left + shift, top);
    context.drawImage(tile, left, top - shift);
    context.drawImage(tile, left, top + shift);
  }
  context.restore();
  context.drawImage(tile, left, top);
}
