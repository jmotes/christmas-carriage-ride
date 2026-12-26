import './styles.css';
import './materials/windows.js';
import { IS_LITE } from './core/device.js';
import { uniforms } from './core/uniforms.js';
import { createCameras } from './ride/cameras.js';
import { connectControls } from './ride/controls.js';
import { drive, finishAtCabin } from './ride/driving.js';
import { pressEarlierTracks } from './ride/earlierTracks.js';
import { createFrameLoop } from './ride/frameLoop.js';
import { createHoofbeats } from './ride/hoofbeats.js';
import { createHorseAndCarriage } from './ride/horseAndCarriage.js';
import { keepPlaceOnReload } from './ride/hotReload.js';
import { createLampLight } from './ride/lampLight.js';
import { showLoadingProgress, showPreparing, showReady } from './ride/loadingScreen.js';
import { page } from './ride/page.js';
import { findObstacles } from './ride/obstacles.js';
import { createOwnPath } from './ride/ownPath.js';
import { createPerformers } from './ride/performance.js';
import { createReflections } from './ride/reflections.js';
import { createReins } from './ride/reins.js';
import { createRenderer } from './ride/renderer.js';
import { createResolution } from './ride/resolution.js';
import { FINISH_INDEX, ROUTE, STOPS } from './ride/route.js';
import { createRouteMarker } from './ride/routeMarker.js';
import { createSoundscape } from './ride/soundscape.js';
import { createRide, placeOnRoute } from './ride/state.js';
import { createTracks } from './ride/tracks.js';
import { compileShaders, sendTexturesToGpu } from './ride/warmUp.js';
import { createStage, loadSignFont, loadWorld } from './ride/world.js';
import { FinishPass } from './scene/FinishPass.js';

// --- Load ---
const renderer = createRenderer(page.canvas);
showLoadingProgress();
await loadSignFont();
const stage = createStage();
const { scene, camera, sky, moon } = stage;
const tracks = createTracks(renderer);
const { town, horse, carriage, townsfolk } = await loadWorld(scene);

// --- Build ---
const ride = createRide();
const routeMarker = createRouteMarker();
pressEarlierTracks(tracks);
const reins = createReins(scene, horse, carriage);
const hoofbeats = createHoofbeats(ride, horse);
const horseAndCarriage = createHorseAndCarriage({
  ride,
  scene,
  horse,
  carriage,
  tracks,
  reins,
  hoofbeats,
});
const lampLight = createLampLight({
  ride,
  camera,
  carriage,
  streetLamps: town.lamps,
  snowfall: town.snowfall,
});
// Only those who leave the guided tour need the obstacles, so they are looked for when first asked
let obstacles = null;
const getObstacles = () => (obstacles ??= findObstacles({ town, townsfolk }));
const ownPath = createOwnPath(ride, getObstacles);
const cameras = createCameras({ ride, camera, horse, carriage, getObstacles });
const performers = createPerformers({ ride, camera, townsfolk, carriage, tracks });
const soundscape = createSoundscape({ ride, camera, carriage });
const finishPass = new FinishPass(renderer, { samples: IS_LITE ? 2 : 4, ao: !IS_LITE });
const resolution = createResolution({ renderer, finishPass, camera });

function advance(dt) {
  drive(ride, dt, ownPath);
  horseAndCarriage.update(dt);
  lampLight.carryCarriageLamp();
  finishAtCabin(ride);
  soundscape.rumbleOnBridge();
}

// --- Start ---
// Horse and carriage take their places before anything is drawn
advance(0.001);
await sendTexturesToGpu(renderer, (share) => showPreparing(share * 0.4));
let preparedShare = 0.4;
const reflections = await createReflections({
  renderer,
  scene,
  sky,
  moon,
  town,
  horse,
  carriage,
  townsfolk,
  lampLight,
  prepareShaders: async () => {
    await compileShaders(renderer, finishPass, scene, camera);
    preparedShare += 0.25;
    showPreparing(preparedShare);
  },
});
const frameLoop = createFrameLoop({
  ride,
  stage,
  town,
  renderer,
  finishPass,
  resolution,
  advance,
  cameras,
  performers,
  soundscape,
  tracks,
  routeMarker,
  lampLight,
  reflections,
});
frameLoop.drawFrame(performance.now());

// --- Connect ---
connectControls(ride, routeMarker.stopButtons);
keepPlaceOnReload(ride);

// For looking around in the browser console
window.ride = {
  state: ride,
  scene,
  camera,
  renderer,
  finishPass,
  resolution,
  uniforms,
  town,
  horse,
  carriage,
  townsfolk,
  route: ROUTE,
  stops: STOPS,
  finishIndex: FINISH_INDEX,
  getObstacles,
  put: (routeIndex) => placeOnRoute(ride, routeIndex),
  step: frameLoop.step,
  get view() {
    return ride.view;
  },
  set view(view) {
    ride.view = view;
    ride.cutCamera = true;
  },
  get sound() {
    return ride.sound;
  },
  get ended() {
    return ride.ended;
  },
};

showReady();
frameLoop.start();
