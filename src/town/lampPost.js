import * as THREE from 'three';
import { transform } from '../core/math.js';
import { countryGroundAt } from '../country/country.js';
import { geometryFrom, moundGeometry } from '../geometry/shapes.js';
import { SNOW_COLOR } from '../materials/materials.js';
import { bow } from './decorations.js';
import { QUARTER_TURN } from './layout.js';

const IRON = '#15201c';
const FLAME_COLOR = new THREE.Color(26, 14, 5.6);

// [height, radius] from the ground up.
// prettier-ignore
const POST_PROFILE = [
  [0, 0.2], [0.06, 0.2], [0.1, 0.16], [0.32, 0.13], [0.36, 0.15], [0.4, 0.1], [0.7, 0.075],
  [0.74, 0.095], [0.78, 0.07], [2.5, 0.05], [2.54, 0.075], [2.6, 0.08], [2.66, 0.05],
  [2.78, 0.04], [2.84, 0.09], [2.88, 0.1],
];

// The four-sided lantern on top, narrower at the bottom than at the top.
const LANTERN_Y = 2.88;
const GLASS_BOTTOM = { y: 0.02, radius: 0.15 };
const GLASS_TOP = { y: 0.5, radius: 0.24 };

// [height above the glass, radius].
// prettier-ignore
const LANTERN_ROOF_PROFILE = [
  [0, 0.27], [0.05, 0.25], [0.2, 0.1], [0.24, 0.1], [0.32, 0.07], [0.34, 0.02], [0.44, 0.012],
];

/**
 * Makes `lampPost(x, z)`, which puts up a lit gas lamp wrapped in greenery and records its light
 * in `lamps`.
 */
export const makeLampPost = ({ placeAt, bulbs, greenery, lamps }) =>
  function lampPost(x, z) {
    const groundY = lampGroundHeight(x, z);
    const drawLamp = (batch) => {
      addPost(batch);
      batch.within(transform(0, LANTERN_Y, 0, 0.785), () => addLantern(batch));
      const snowCap = moundGeometry(0.46, 0.46, 0.15);
      batch.within(transform(0, 3.44, 0), () =>
        batch.add('snow', snowCap, SNOW_COLOR, transform(0, 0, 0, 0.785)),
      );
      batch.snowDrift(0.7, 0.7, 0.2, 0, 0, 0);

      const light = batch.toWorld(0, 3.12, 0);
      bulbs.add(light.x, light.y, light.z, '#ff9440', 0.26, 0.06);
      lamps.push([light.x, light.y, light.z]);

      greenery.garland(spiralAroundPost(light.x, groundY, light.z), 0.1, 0.06);
      for (const turn of [0, Math.PI]) {
        batch.within(transform(0, 0, 0, turn), () => bow(batch, 0, 2.36, 0.1, 1.05));
      }
    };
    placeAt(x, z, 0, drawLamp, groundY);
  };

function lampGroundHeight(x, z) {
  if (z < -80) {
    return countryGroundAt(x, z)[0];
  }
  return z < -50 ? 0.22 : 0.2;
}

/**
 * The fluted post, with the crossbar a lamplighter rests a ladder on.
 */
function addPost(batch) {
  batch.lathe('iron', IRON, POST_PROFILE, 16);
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const fluteX = Math.cos(angle) * 0.062;
    const fluteZ = Math.sin(angle) * 0.062;
    batch.cylinder('iron', IRON, 0.008, 0.011, 1.7, fluteX, 0.79, fluteZ, 5);
  }
  batch.cylinder('iron', IRON, 0.016, 0.016, 0.7, -0.35, 2.56, 0, 8, 0, 0, -QUARTER_TURN);
  for (const side of [-1, 1]) {
    batch.sphere('iron', IRON, 0.028, side * 0.35, 2.56, 0);
  }
}

function addLantern(batch) {
  const cornerPost = [GLASS_BOTTOM, GLASS_TOP].map(({ y, radius }) => [
    [radius * 0.7071 * 1.41, y, 0],
    0.012,
  ]);
  for (let i = 0; i < 4; i++) {
    batch.within(transform(0, 0, 0, i * QUARTER_TURN), () =>
      batch.loft('iron', IRON, cornerPost, 6),
    );
  }
  for (const ring of [GLASS_BOTTOM, GLASS_TOP]) {
    for (let i = 0; i < 4; i++) {
      const angle = i * QUARTER_TURN;
      const bar = [lanternCorner(ring, angle), lanternCorner(ring, angle + QUARTER_TURN)];
      batch.tube('iron', IRON, bar, 0.013, 5);
    }
  }
  for (let i = 0; i < 4; i++) {
    batch.add('glass', lanternPane(i * QUARTER_TURN), '#fff');
  }
  const roof = LANTERN_ROOF_PROFILE.map(([y, radius]) => [[0, GLASS_TOP.y + y, 0], radius]);
  batch.loft('iron', IRON, roof, 4);
  batch.cylinder('iron', IRON, 0.02, 0.03, 0.14, 0, GLASS_BOTTOM.y, 0, 8);
  batch.sphere('glow', FLAME_COLOR, 0.035, 0, 0.24, 0, 1.7);
}

const lanternCorner = ({ y, radius }, angle) => [
  Math.cos(angle) * radius,
  y,
  Math.sin(angle) * radius,
];

function lanternPane(angle) {
  const nextAngle = angle + QUARTER_TURN;
  const corners = [
    lanternCorner(GLASS_BOTTOM, angle),
    lanternCorner(GLASS_BOTTOM, nextAngle),
    lanternCorner(GLASS_TOP, nextAngle),
    lanternCorner(GLASS_TOP, angle),
  ];
  return geometryFrom(corners.flat(), null, [0, 0, 1, 0, 1, 1, 0, 1], [0, 2, 1, 0, 3, 2]);
}

const spiralAroundPost = (x, groundY, z) =>
  Array.from(
    { length: 16 },
    (_, i) =>
      new THREE.Vector3(
        x + Math.cos(i * 1.1) * 0.085,
        groundY + 0.85 + i * 0.1,
        z + Math.sin(i * 1.1) * 0.085,
      ),
  );
