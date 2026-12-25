import * as THREE from 'three';
import { transform } from '../core/math.js';

const LANTERN_IRON = '#1a1c1c';
const FLAME = new THREE.Color(20, 11, 4.4);

/**
 * Adds a small square iron lantern with a flame. (x, y, z) is the middle of its base,
 * `light` how strongly it lights its surroundings and `twinkle` how much the flame flickers.
 */
export function addLantern(kit, batch, x, y, z, scale, light, twinkle = 0.35) {
  const { bulbs, lamps } = kit;
  batch.within(transform(x, y, z, 0, 0, 0, scale), (lantern) => {
    for (const plateY of [0, 0.27]) {
      lantern.box('iron', LANTERN_IRON, 0.17, 0.02, 0.17, 0, plateY, 0);
    }
    for (const sideX of [-1, 1]) {
      for (const sideZ of [-1, 1]) {
        const [barX, barZ] = [sideX * 0.076, sideZ * 0.076];
        lantern.box('iron', LANTERN_IRON, 0.012, 0.27, 0.012, barX, 0.01, barZ);
      }
    }
    const roof = [
      [[0, 0.29, 0], 0.12],
      [[0, 0.37, 0], 0.03],
      [[0, 0.39, 0], 0.01],
    ];
    lantern.loft('iron', LANTERN_IRON, roof, 4);
    lantern.torus('iron', LANTERN_IRON, 0.035, 0.006, 0, 0.42, 0, 0, 0, 12);
    lantern.sphere('glow', FLAME, 0.024, 0, 0.12, 0, 1.8);
    const flame = lantern.toWorld(0, 0.13, 0);
    bulbs.add(flame.x, flame.y, flame.z, '#ff9440', 0.15, twinkle);
    lamps.push([flame.x, flame.y, flame.z, light]);
  });
}
