import { materials } from '../materials/materials.js';
import { buildCabin } from './cabin.js';
import { buildCabinYard } from './cabinYard.js';
import { buildChurch } from './church.js';
import { buildChurchyard } from './churchyard.js';
import { DARK_RED } from './colors.js';
import { buildCoveredBridge } from './coveredBridge.js';
import { buildCreek } from './creek.js';
import { buildHardwoods } from './hardwoods.js';
import { buildFarLanternPosts, buildLanternPosts } from './lanternPosts.js';
import { buildBridgeFences, buildFarFences, buildYardFences } from './railFence.js';
import { stainedGlassTexture } from './stainedGlass.js';
import { plantWoods } from './woods.js';

export { addCountryGround, countryGroundAt, countryTreadHeight, hillHeightAt } from './ground.js';
export { BELFRY, BRIDGE, CABIN, YARD, creekZ } from './places.js';

/**
 * The farmhouse across the road from the church.
 */
function buildFarmhouse({ placeAt, house }) {
  placeAt(19.5, -96, -1.35, house(8.6, '#8b9aa0', '#e2dac6', { shut: DARK_RED }), 0.15);
}

/**
 * Builds everything along the road beyond the town square and returns its evergreen trees.
 * `kit` holds the town's building helpers. The order matters: every builder draws from the same
 * sequence of random numbers, so moving one changes how all the later ones look.
 */
export function buildCountry(kit) {
  materials.stain.uniforms.map.value = stainedGlassTexture();
  buildChurch(kit);
  buildChurchyard(kit);
  buildFarmhouse(kit);
  buildHardwoods(kit);
  buildCoveredBridge(kit);
  buildBridgeFences(kit);
  buildCreek(kit);
  buildLanternPosts(kit);
  buildYardFences(kit);
  buildCabin(kit);
  buildCabinYard(kit);
  buildFarFences(kit);
  buildFarLanternPosts(kit);
  return plantWoods(kit);
}
