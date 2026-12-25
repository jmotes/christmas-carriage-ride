/**
 * Coats, gowns, capes and scarves, cut to fit a person standing in the rest pose and facing +z.
 * `figure` holds that person's measurements, see `measureFigure` in `people.js`.
 */

import { clamp, color, lerp, smoothstep } from '../core/math.js';
import { drapeGeometry, measureRing, rollGeometry, strapGeometry, wear } from './bodyFit.js';
import { ARM_BONES } from './posing.js';
import { vec3 } from './vectors.js';

const UP = vec3(0, 1, 0);

const BELT_SHADE = 0.55; // share of the coat's brightness
const BUTTON_BRASS = '#c79a48';

/**
 * Uneven folds round a hem, as a share of their depth.
 */
const hemFolds = (angle) => Math.sin(angle * 9 + 1) * 0.5 + Math.sin(angle * 14) * 0.3;

/**
 * The rings of cloth from waist to hem: fitted down to the hips, then flaring out in folds.
 */
function makeSkirtRings({ hip, scale, isFemale }, waistRing, hipRing, waistY, hemY, rowCount) {
  const hipLine = hip.y - 0.06 * scale;
  const flare = isFemale ? 0.19 : 0.1;
  const foldDepth = isFemale ? 1 : 0.55;

  return Array.from({ length: rowCount + 1 }, (_, row) => {
    const y = lerp(waistY, hemY, row / rowCount);
    const toHips = clamp((waistY - y) / (waistY - hip.y + 0.06 * scale), 0, 1);
    const belowHips = clamp((hipLine - y) / hipLine, 0, 1);
    return waistRing.map((waistPoint, i) => {
      const hipPoint = hipRing[i];
      const angle = (i / waistRing.length) * 2 * Math.PI;
      const x = lerp(waistPoint.x, hipPoint.x, smoothstep(0, 1, toHips));
      const z = lerp(waistPoint.z, hipPoint.z, smoothstep(0, 1, toHips)) - hip.z;
      const bodyRadius = Math.hypot(x, z) || 1;
      const fullerBehind = 1 + 0.25 * (Math.sin(angle) < 0 ? 0 : 1);
      const radius =
        bodyRadius +
        belowHips * flare * scale * fullerBehind +
        hemFolds(angle) * 0.06 * scale * Math.sqrt(belowHips) * foldDepth;
      return vec3((x / bodyRadius) * radius, y, hip.z + (z / bodyRadius) * radius);
    });
  });
}

function hemHeight({ hip, scale, isFemale }, seated) {
  if (seated) {
    return hip.y - 0.16;
  }
  return isFemale ? 0.012 : 0.4 * scale;
}

/**
 * Four brass buttons down the middle of the coat, three quarters of the way round the ring.
 */
function addButtons(batch, skirtRings) {
  for (let i = 0; i < 4; i++) {
    const ring = skirtRings[i * 2];
    const point = ring[Math.round(ring.length * 0.75)];
    batch.sphere(
      'brass',
      BUTTON_BRASS,
      0.013,
      point.x + 0.04,
      point.y,
      point.z + 0.006,
      1,
      1,
      0.5,
      10,
    );
  }
}

/**
 * The coat or gown below the waist, with its belt.
 */
export function addSkirt(figure, outfit) {
  const { skin, bones, hip, scale, isFemale } = figure;
  const { coat, skirt = coat, trim, furHem, seated } = outfit;
  const waistY = hip.y + 0.1 * scale;
  const waistRing = measureRing(skin, vec3(0, waistY, hip.z), UP, {
    skipBones: ARM_BONES,
    padding: 0.02 * scale,
    slab: 0.03,
    maxRadius: 0.3,
  });
  const hipRing = measureRing(skin, vec3(0, hip.y - 0.06 * scale, hip.z), UP, {
    skipBones: ARM_BONES,
    padding: 0.035 * scale,
    slab: 0.05,
    maxRadius: 0.3,
  });

  wear(bones.Bip01_Pelvis, (batch) => {
    const rowCount = seated ? 5 : 12;
    const hemY = hemHeight(figure, seated);
    const skirtRings = makeSkirtRings(figure, waistRing, hipRing, waistY, hemY, rowCount);
    // Two rings above the waist close the top against the body.
    const tuckedIn = (share, rise) =>
      waistRing.map((point) =>
        vec3(point.x * share, waistY + rise * scale, hip.z + (point.z - hip.z) * share),
      );
    const rings = [tuckedIn(0.72, 0.035), tuckedIn(0.97, 0.02), ...skirtRings];
    batch.add('cloth', drapeGeometry(rings), isFemale ? skirt : coat);

    if (furHem && !seated) {
      const hem = skirtRings.at(-1).map((point) => point.clone().setY(point.y + 0.03));
      batch.add('cloth', rollGeometry(hem, 0.026, 0.035, 7), trim);
    }
    batch.add(
      'cloth',
      strapGeometry(waistRing, vec3(0, waistY, hip.z), UP, 0.045 * scale, 0.004),
      color(coat).multiplyScalar(BELT_SHADE),
    );
    if (!isFemale && !seated) {
      addButtons(batch, skirtRings);
    }
  });
}

const CAPE_ROWS = 8;
const CAPE_COLUMNS = 48;

/**
 * A shoulder cape hanging from the neck. `longCape` brings it down over the upper arms.
 */
export function addCape({ bones, neck, chest, scale }, { coat, longCape }) {
  const topY = neck.y + 0.045 * scale;
  const bottomY = chest.y - (longCape ? 0.2 : 0.06) * scale;

  const makeRow = (_, row) => {
    const down = row / CAPE_ROWS;
    const y = lerp(topY, bottomY, down ** 1.15);
    const halfWidth = lerp(0.062, 0.262, smoothstep(0, 0.42, down)) * scale + down * 0.008;
    const halfDepth = lerp(0.07, 0.165, smoothstep(0, 0.6, down)) * scale + down * 0.008;
    const centerZ = lerp(neck.z, chest.z + 0.015, smoothstep(0, 0.5, down));
    const shoulderDroop = smoothstep(0.05, 0.5, down);
    return Array.from({ length: CAPE_COLUMNS }, (_, i) => {
      const angle = (i / CAPE_COLUMNS) * 2 * Math.PI;
      const folds = 1 + (Math.sin(angle * 11) * 0.5 + Math.sin(angle * 17 + 2) * 0.4) * 0.1 * down;
      return vec3(
        Math.cos(angle) * halfWidth * folds,
        y - Math.abs(Math.cos(angle)) ** 3 * 0.055 * scale * shoulderDroop,
        centerZ + Math.sin(angle) * halfDepth * folds,
      );
    });
  };

  wear(bones.Bip01_Spine2, (batch) => {
    const rows = Array.from({ length: CAPE_ROWS + 1 }, makeRow);
    batch.add('cloth', drapeGeometry(rows), color(coat).multiplyScalar(1.12));
    batch.add('cloth', rollGeometry(rows.at(-1), 0.007, 0.012, 6), color(coat).multiplyScalar(0.6));
  });
}

// The two turns of a scarf round the neck: [height, radius, tilt]
const SCARF_TURNS = [
  [0.012, 0.088, 0.1],
  [0.052, 0.083, -0.12],
];
const SCARF_POINTS = 26;

export function addScarf({ bones, neck, scale }, { scarf }) {
  wear(bones.Bip01_Neck, (batch) => {
    for (const [height, radius, tilt] of SCARF_TURNS) {
      const ring = Array.from({ length: SCARF_POINTS }, (_, i) => {
        const angle = (i / SCARF_POINTS) * 2 * Math.PI;
        const front = Math.sin(angle);
        return vec3(
          Math.cos(angle) * radius * scale,
          neck.y + (height + front * tilt * 0.12 - Math.max(0, front) * 0.022) * scale,
          neck.z + 0.014 + front * (radius + 0.008) * scale,
        );
      });
      batch.add('cloth', rollGeometry(ring, 0.034 * scale, 0.036 * scale, 9), scarf);
    }
    const hangingEnd = [
      [[0.03, neck.y, neck.z + 0.11 * scale], 0.03, 0.018],
      [[0.055, neck.y - 0.12 * scale, neck.z + 0.165 * scale], 0.045, 0.014],
      [[0.06, neck.y - 0.32 * scale, neck.z + 0.195 * scale], 0.05, 0.01],
    ];
    batch.loft('cloth', scarf, hangingEnd, 9);
  });
}
