import * as THREE from 'three';
import { setSeed } from '../core/random.js';
import { letPageDraw } from '../core/wait.js';
import { buildCountry } from '../country/country.js';
import { addSmoke } from '../effects/smoke.js';
import { addSnowfall } from '../effects/snowfall.js';
import { materials } from '../materials/materials.js';
import { addChestnutCart } from './chestnutCart.js';
import { makeCull } from './cull.js';
import { addGround } from './groundMesh.js';
import { addHangingSigns } from './hangingSigns.js';
import { STRETCHES_START_Z, STRETCH_LENGTH, makeKit } from './kit.js';
import { LAMP_POSITIONS } from './layout.js';
import { addModels } from './models.js';
import { addPavementProps } from './pavementProps.js';
import { addShopRows } from './shops/shopRows.js';
import { makeSignTexture } from './signs.js';
import { addSquare } from './square.js';
import { addCurbs, addRoadGarlands, addTelegraph } from './street.js';
import { addTownHall } from './townHall.js';

export { groundAt, groundHeight } from './ground.js';
export { CHOIR } from './layout.js';

/**
 * Builds the town and the country beyond it. The order matters: everything draws from the same
 * seeded random numbers, so moving a step changes all the ones after it.
 */
export async function buildTown(scene) {
  setSeed(1887);
  const { kit, batches, propPlacements } = makeKit(scene);
  materials.sign.map = makeSignTexture();
  materials.sign.needsUpdate = true;

  addGround(scene);
  addCurbs(kit);
  await letPageDraw();
  addShopRows(kit);
  await letPageDraw();
  addHangingSigns(kit);
  for (const [x, z] of LAMP_POSITIONS) {
    kit.lampPost(x, z);
  }
  addTelegraph(kit);
  addRoadGarlands(kit);
  addPavementProps(kit);
  addChestnutCart(kit);
  addSquare(kit);
  await letPageDraw();
  const woods = buildCountry(kit);
  await letPageDraw();
  addTownHall(kit);

  // Everything is collected: turn it into meshes.
  const town = new THREE.Group();
  scene.add(town);
  const buildings = buildStretches(town, batches);
  await letPageDraw();
  const boughs = kit.greenery.buildInStretches(scene);
  await letPageDraw();
  kit.bulbs.build(scene);
  const models = await addModels(scene, propPlacements);
  addSmoke(scene, kit.smokeSources);
  const snowfall = addSnowfall(scene);

  const cull = makeCull([...buildings, ...boughs, ...groundStretches(scene)], models);
  return { lamps: kit.lamps, snowfall, town, boughs, woods, cull };
}

/**
 * Builds each batch into a group of its own, with the stretch of road it covers in `userData`.
 */
function buildStretches(town, batches) {
  return Object.entries(batches).map(([key, batch]) => {
    const index = Number(key);
    const group = new THREE.Group();
    batch.build(group);
    group.userData = {
      z0: STRETCHES_START_Z - index * STRETCH_LENGTH,
      z1: STRETCHES_START_Z - (index + 1) * STRETCH_LENGTH,
    };
    town.add(group);
    return group;
  });
}

/**
 * The pieces of ground that cover a known stretch of road. The open fields do not.
 */
function groundStretches(scene) {
  const stretches = [];
  scene.traverse((object) => {
    if (object.name === 'ground' && object.userData.z1 !== undefined) {
      stretches.push(object);
    }
  });
  return stretches;
}
