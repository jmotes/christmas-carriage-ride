import * as THREE from 'three';
import { transform } from '../core/math.js';
import { geometryFrom } from '../geometry/shapes.js';
import { WHITE_TRIM } from './colors.js';

const ARC_STEPS = 9;

/**
 * Outline of a pointed arch as [x, y] points, from bottom left over the top to bottom right.
 * Each side of the point is an arc centered on the opposite side.
 */
export function pointedArch(width, height) {
  const springLine = height - width * 0.866;
  const points = [
    [-width / 2, 0],
    [-width / 2, springLine],
  ];
  for (let i = 1; i <= ARC_STEPS; i++) {
    const angle = Math.PI - ((i / ARC_STEPS) * Math.PI) / 3;
    points.push([width / 2 + Math.cos(angle) * width, springLine + Math.sin(angle) * width]);
  }
  for (let i = ARC_STEPS - 1; i >= 0; i--) {
    const angle = ((i / ARC_STEPS) * Math.PI) / 3;
    points.push([-width / 2 + Math.cos(angle) * width, springLine + Math.sin(angle) * width]);
  }
  points.push([width / 2, 0]);
  return points;
}

/**
 * A flat pane of stained glass filling a pointed arch. `picture` is STAR_WINDOW or CANDLE_WINDOW.
 */
export function archPane(width, height, picture) {
  const outline = pointedArch(width, height);
  const positions = [0, height * 0.4, 0];
  const uvs = [(picture + 0.5) / 2, 0.4];
  const normals = [0, 0, 1];
  for (const [x, y] of outline) {
    positions.push(x, y, 0);
    uvs.push((picture + x / width + 0.5) / 2, y / height);
    normals.push(0, 0, 1);
  }
  const indices = [];
  for (let i = 1; i <= outline.length; i++) {
    indices.push(0, (i % outline.length) + 1, i);
  }
  return geometryFrom(positions, normals, uvs, indices);
}

/**
 * Adds a tall pointed church window with its casing, hood and snowy sill. (x, y) is the middle of
 * the sill and `z` how far the glass stands out from the wall.
 */
export function addLancetWindow(batch, options) {
  const { x, y, width, height, picture, z = 0.02, brightness = 1.5 } = options;
  const glass = new THREE.Color(brightness, brightness, brightness);
  batch.add('stain', archPane(width, height, picture), glass, transform(x, y, z));

  const casing = pointedArch(width + 0.12, height + 0.1);
  batch.loft(
    'paint',
    WHITE_TRIM,
    casing.map(([dx, dy]) => [[x + dx, y + dy, z + 0.03], 0.075]),
    6,
  );
  const hood = pointedArch(width + 0.44, height + 0.3).filter(([, dy]) => dy > height - width);
  batch.loft(
    'paint',
    WHITE_TRIM,
    hood.map(([dx, dy]) => [[x + dx, y + dy, z + 0.05], 0.06]),
    6,
  );
  batch.box('paint', WHITE_TRIM, width + 0.42, 0.1, 0.26, x, y - 0.1, z + 0.04);
  batch.snowDrift(width + 0.38, 0.2, 0.07, x, y - 0.005, z + 0.07);
  batch.box('iron', '#15110e', 0.03, height * 0.8, 0.03, x, y, z + 0.02);
}
