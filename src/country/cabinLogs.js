import * as THREE from 'three';
import { lerp } from '../core/math.js';
import { random } from '../core/random.js';

// The cabin's front is at z = 0 and it runs back to z = -CABIN_DEPTH.
export const CABIN_WIDTH = 8;
export const CABIN_DEPTH = 6;
export const FLOOR_Y = 0.62;
export const LOG_RADIUS = 0.16;
export const LOG_SPACING = 0.285; // from one course of logs to the next
export const LOG_COURSES = 10;
export const WALL_TOP = FLOOR_Y + LOG_COURSES * LOG_SPACING;

/**
 * A log color, a little lighter or darker each time.
 */
export const randomLogColor = () =>
  new THREE.Color(1.3, 1.22, 0.98).multiplyScalar(random(0.72, 1.08));

/**
 * Adds a slightly crooked log lying along x from `fromX` to `toX`.
 */
export function addLog(batch, fromX, toX, y, z) {
  const pieces = Math.max(2, Math.round((toX - fromX) / 1.2));
  const radius = LOG_RADIUS * random(0.93, 1.05);
  const tint = randomLogColor();
  const sections = [];
  for (let i = 0; i <= pieces; i++) {
    const x = lerp(fromX, toX, i / pieces);
    const center = [x, y + random(-0.008, 0.008), z + random(-0.008, 0.008)];
    sections.push([center, radius * random(0.96, 1.03)]);
  }
  batch.loft('oak', tint, sections, 9);
}
