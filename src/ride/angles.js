/**
 * Brings an angle into the range -π to π, so that differences between headings take the short way around.
 */
export const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
