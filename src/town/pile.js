/**
 * Where to put item `i` of a round, evenly filled pile, as [x, z, distance] from its middle.
 * `spacing` sets how far apart the items are, in meters.
 */
export function pileSpot(i, spacing) {
  const angle = i * 2.4;
  const distance = spacing * Math.sqrt(i);
  return [Math.cos(angle) * distance, Math.sin(angle) * distance, distance];
}
