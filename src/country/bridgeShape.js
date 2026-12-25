import * as THREE from 'three';

// The covered bridge's cross-section. Heights are above its deck.
export const HALF_WIDTH = 2.5;
export const EAVE_HEIGHT = 4.05;
export const RIDGE_RISE = 1.75; // from the eaves up to the ridge
export const HALF_ROOF_WIDTH = HALF_WIDTH + 0.5;
export const ROOF_PITCH = Math.atan2(RIDGE_RISE, HALF_ROOF_WIDTH);
export const ROOF_SLOPE = Math.hypot(RIDGE_RISE, HALF_ROOF_WIDTH) + 0.15; // ridge to eave

/**
 * The red of the bridge's boards, scaled by `brightness` so no two need match.
 */
export const barnRed = (brightness) => new THREE.Color(1.5, 0.4, 0.3).multiplyScalar(brightness);
