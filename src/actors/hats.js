/**
 * Hats, sized from the head they sit on.
 */

import * as THREE from 'three';
import { color, lerp, transform } from '../core/math.js';
import { geometryFrom, loftGeometry } from '../geometry/shapes.js';
import { wear } from './bodyFit.js';
import { gridTriangles } from './gridTriangles.js';

const RIBBON_RED = '#8c1620';

// Turned shapes, from the brim up: [height above the hat line, radius as a share of the head's]
const TOP_HAT = [
  [0, 1],
  [0, 1.42],
  [0.008, 1.46],
  [0.016, 1.42],
  [0.012, 1.03],
  [0.02, 1.0],
  [0.155, 1.06],
  [0.165, 1.05],
  [0.166, 0.01],
];
const TOP_HAT_BAND = [
  [0.014, 1.035],
  [0.05, 1.045],
];
const BOWLER = [
  [0, 1],
  [0.004, 1.3],
  [0.02, 1.36],
  [0.022, 1.3],
  [0.01, 1.03],
  [0.02, 1.02],
  [0.07, 0.98],
  [0.105, 0.8],
  [0.125, 0.5],
  [0.132, 0.01],
];
const BOWLER_BAND = [
  [0.012, 1.04],
  [0.036, 1.035],
];
const CAP = [
  [0, 1.03],
  [0.02, 1.06],
  [0.045, 1.2],
  [0.07, 1.16],
  [0.095, 0.7],
  [0.1, 0.01],
];
const KNIT_HAT = [
  [-0.02, 1.09],
  [-0.018, 1.16],
  [0.03, 1.17],
  [0.035, 1.08],
  [0.08, 0.95],
  [0.12, 0.6],
  [0.14, 0.01],
];
const KNIT_HAT_CUFF = [
  [-0.021, 1.1],
  [-0.02, 1.19],
  [0.028, 1.2],
  [0.03, 1.09],
];

/**
 * Finds where a hat sits, as `{ x, y, z, radiusX, radiusZ }`: the middle and size of the head on a
 * line `drop` below its top.
 */
function fitHat({ headSkin }, drop) {
  const y = Math.max(...headSkin.map((point) => point.y)) - drop;
  const aroundTheLine = headSkin.filter((point) => Math.abs(point.y - y) < 0.02);
  const xs = aroundTheLine.map((point) => point.x);
  const zs = aroundTheLine.map((point) => point.z);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minZ, maxZ] = [Math.min(...zs), Math.max(...zs)];
  const gap = 0.008;
  return {
    x: (minX + maxX) / 2,
    y,
    z: (minZ + maxZ) / 2,
    radiusX: (maxX - minX) / 2 + gap,
    radiusZ: (maxZ - minZ) / 2 + gap,
  };
}

/**
 * Adds a turned shape, stretched to the oval of the head and tipped slightly back.
 */
function addTurned(batch, { x, y, z, radiusX, radiusZ }, profile, hatColor) {
  const sections = profile.map(([height, radius]) => [[0, height, 0], Math.max(radius, 0.0005)]);
  batch.add(
    'cloth',
    loftGeometry(sections, 32),
    hatColor,
    transform(x, y, z, 0, -0.07, 0, radiusX, 1, radiusZ),
  );
}

function addTopHat(batch, fit, { hatColor }) {
  addTurned(batch, fit, TOP_HAT, hatColor);
  addTurned(batch, fit, TOP_HAT_BAND, '#0c0b0d');
}

function addBowler(batch, fit, { hatColor }) {
  addTurned(batch, fit, BOWLER, hatColor);
  addTurned(batch, fit, BOWLER_BAND, '#0c0b0d');
}

function addCap(batch, fit, { hatColor }) {
  const { x, y, z, radiusX, radiusZ } = fit;
  addTurned(batch, fit, CAP, hatColor);
  batch.add(
    'cloth',
    new THREE.SphereGeometry(1, 20, 10),
    hatColor,
    transform(x, y + 0.012, z + radiusZ * 0.95, 0, 0.18, 0, radiusX * 0.82, 0.012, 0.06), // peak
  );
  batch.sphere('cloth', hatColor, 0.014, x, y + 0.1, z);
}

function addKnitHat(batch, fit, { hatColor, trim }) {
  addTurned(batch, fit, KNIT_HAT, hatColor);
  addTurned(batch, fit, KNIT_HAT_CUFF, trim);
  batch.sphere('cloth', trim, 0.038, fit.x, fit.y + 0.16, fit.z - 0.01);
}

// Arches of the bonnet from the back of the head to the brim: [z, radius as a share of the head's]
const BONNET_ARCHES = [
  [-0.12, 0.3],
  [-0.112, 0.62],
  [-0.085, 0.86],
  [-0.04, 1],
  [0.02, 1.06],
  [0.05, 1.11],
  [0.07, 1.19],
  [0.09, 1.3],
  [0.105, 1.4],
];
const RIBBON_ARCH = 4;
const FIRST_BRIM_ARCH = 6;
const BONNET_COLUMNS = 72; // from one side of the jaw over the head to the other
const BONNET_WRAP = 0.62; // radians each arch reaches below the horizontal
const BRIM_RAKE = 0.028; // how much farther forward the brim is above the forehead than beside the chin

/**
 * The bonnet's surface as arches of `[x, y, z]` points; the brim dips a little over the forehead.
 */
function makeBonnetArches({ x, z }, centerY, headRadius, scale) {
  return BONNET_ARCHES.map(([archZ, share], arch) => {
    const isBrim = arch >= FIRST_BRIM_ARCH;
    return Array.from({ length: BONNET_COLUMNS + 1 }, (_, i) => {
      const angle = lerp(-BONNET_WRAP, Math.PI + BONNET_WRAP, i / BONNET_COLUMNS);
      const wave = isBrim ? 1 - 0.035 * Math.max(0, Math.sin(angle)) ** 6 : 1;
      return [
        x + Math.cos(angle) * headRadius * share * wave,
        centerY +
          0.015 +
          Math.sin(angle) * (headRadius * 1.18) * share * wave * (isBrim ? 0.96 : 1),
        z +
          archZ * scale * 1.05 +
          0.005 +
          (Math.sin(angle) - 0.4) * BRIM_RAKE * (arch / (BONNET_ARCHES.length - 1)) ** 2,
      ];
    });
  });
}

const PLEATS = 0.5; // of a turn for each column

/**
 * Pleated lace inside the brim, from its edge back toward the face.
 */
function addRuffle(batch, edge, base, lace) {
  const [middleX, middleY] = [0, 1].map(
    (axis) => edge.reduce((sum, point) => sum + point[axis], 0) / edge.length,
  );
  const inward = ([x, y, z], share, forward) => [
    middleX + (x - middleX) * share,
    middleY + (y - middleY) * share,
    z + forward,
  ];
  const pleat = (i) => Math.cos(i * 2 * Math.PI * PLEATS) * 0.0045;
  const rows = [
    base.map((point) => inward(point, 0.985, 0)),
    edge.map((point, i) => inward(point, 0.9, pleat(i) - 0.004)),
    edge.map((point, i) => inward(point, 0.86, pleat(i) * 1.6 + 0.004)),
  ];
  const columns = edge.length - 1;
  const uvs = rows.flatMap((points, row) => points.flatMap((_, i) => [i, row]));
  batch.add('cloth', geometryFrom(rows.flat(2), null, uvs, gridTriangles(2, columns, true)), lace);
}

/**
 * The ribbon around the bonnet, a flat band lying just outside it.
 */
function addBand(batch, line, { x: middleX }, centerY, ribbon) {
  const rows = [-0.012, 0.012].map((aside) =>
    line.map(([x, y, z]) => [
      middleX + (x - middleX) * 1.03,
      centerY + (y - centerY) * 1.03,
      z + aside,
    ]),
  );
  const uvs = rows.flatMap((points, row) => points.flatMap((_, i) => [i, row]));
  const triangles = gridTriangles(1, line.length - 1, true);
  batch.add('cloth', geometryFrom(rows.flat(2), null, uvs, triangles), ribbon);
}

/**
 * One end of the ribbon, from the bonnet along the jaw into the collar.
 */
function addChinRibbon(batch, side, start, { x, z }, { head, scale }, ribbon) {
  const strand = [
    start,
    [x + side * 0.05, head.y - 0.055 * scale, z + 0.045],
    [x + side * 0.01, head.y - 0.08 * scale, z + 0.055],
  ];
  batch.loft(
    'cloth',
    ribbon,
    strand.map((point) => [point, 0.0025, 0.011]),
    8,
  );
}

function addBonnet(batch, fit, { hatColor, trim, ribbon = RIBBON_RED }, figure) {
  const { head, scale } = figure;
  const centerY = head.y + 0.07 * scale;
  const headRadius = Math.max(fit.radiusX, 0.085) + 0.012;
  const arches = makeBonnetArches(fit, centerY, headRadius, scale);
  const uvs = arches.flatMap((points, arch) => points.flatMap((_, i) => [i, arch]));
  const triangles = gridTriangles(arches.length - 1, BONNET_COLUMNS, true);
  batch.add('cloth', geometryFrom(arches.flat(2), null, uvs, triangles), hatColor);

  // Closes the small hole at the back
  const backZ = fit.z - 0.115 * scale;
  batch.sphere('cloth', hatColor, headRadius * 0.5, fit.x, centerY + 0.015, backZ, 1, 1, 0.3);

  addRuffle(batch, arches.at(-1), arches.at(-2), trim);
  const brimEdge = arches.at(-1).map((point) => [point, 0.0035, 0.0045]);
  batch.loft('cloth', color(hatColor).multiplyScalar(0.7), brimEdge, 6);
  const ribbonLine = arches[RIBBON_ARCH];
  addBand(batch, ribbonLine, fit, centerY, ribbon);
  addChinRibbon(batch, -1, ribbonLine.at(-1), fit, figure, ribbon);
  addChinRibbon(batch, 1, ribbonLine[0], fit, figure, ribbon);
}

// `drop` is how far the hat line lies below the top of the head, for an adult of usual height
const HATS = {
  top: { add: addTopHat, drop: 0.088 },
  bowler: { add: addBowler, drop: 0.088 },
  cap: { add: addCap, drop: 0.088 },
  knit: { add: addKnitHat, drop: 0.088 },
  bonnet: { add: addBonnet, drop: 0.1 },
};

/**
 * Puts the outfit's `hat` on a person: 'top', 'bowler', 'cap', 'knit' or 'bonnet'.
 */
export function addHat(figure, outfit) {
  const { add, drop } = HATS[outfit.hat];
  wear(figure.bones.Bip01_Head, (batch) =>
    add(batch, fitHat(figure, drop * figure.scale), outfit, figure),
  );
}
