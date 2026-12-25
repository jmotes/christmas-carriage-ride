import * as THREE from 'three';
import { roadX } from '../core/road.js';
import { YARD } from '../country/country.js';

/**
 * Meters between neighboring points of the route.
 */
export const ROUTE_SPACING = 0.2;

// Down Main Street, past the carolers and around the great tree to the church: [x, z]
// prettier-ignore
const TOWN_POINTS = [
  [1.6, 32], [1.6, 20], [1.6, 0], [1.6, -20], [1.6, -36], [0.7, -44],
  [-1.7, -50.5], [-5, -56.4], [-7.4, -62], [-7.2, -67.4], [-4.4, -72.2], [-1, -76.6],
];

// Into the yard of the cabin: [x, z]
const YARD_POINTS = [
  [-4.1, -209],
  [-4.2, -213],
  [-4.6, -217],
  [-5.4, -220],
];

/**
 * The middle of the way from town to cabin: evenly spaced points, each with the heading of the road there.
 *
 * A place along the ride is an index into this list. Heading 0 looks down Main Street, toward negative z.
 */
export const ROUTE = buildRoute();

/**
 * The point where the ride ends, in the yard of the cabin.
 */
export const FINISH_INDEX = nearestRouteIndex(YARD.x, YARD.z);

/**
 * The places shown at the foot of the page, in order.
 */
export const STOPS = [
  { name: 'Main Street', routeIndex: nearestRouteIndex(1.6, 21) },
  { name: 'Chestnuts', routeIndex: nearestRouteIndex(1.6, -25) },
  { name: 'Carolers', routeIndex: nearestRouteIndex(0.4, -45.4) },
  { name: 'Church', routeIndex: routeIndexOnRoad(-79.5) },
  { name: 'Bridge', routeIndex: routeIndexOnRoad(-126) },
  { name: 'Cabin', routeIndex: routeIndexOnRoad(-195) },
];

/**
 * Index of the route point closest to (x, z), looking only between two indices.
 */
export function nearestRouteIndex(x, z, from = 0, to = ROUTE.length - 1) {
  let nearest = from;
  let nearestDistance = 1e9; // squared
  for (let i = Math.max(0, from); i <= Math.min(ROUTE.length - 1, to); i++) {
    const distance = (ROUTE[i].x - x) ** 2 + (ROUTE[i].z - z) ** 2;
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = i;
    }
  }
  return nearest;
}

function routeIndexOnRoad(z) {
  return nearestRouteIndex(roadX(z), z);
}

function buildRoute() {
  const countryPoints = [];
  for (let z = -82; z >= -204; z -= 5) {
    countryPoints.push([roadX(z), z]);
  }
  const curve = new THREE.CatmullRomCurve3(
    [...TOWN_POINTS, ...countryPoints, ...YARD_POINTS].map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  const last = Math.round(curve.getLength() / ROUTE_SPACING);
  const points = curve.getSpacedPoints(last);
  return points.map(({ x, z }, i) => {
    const before = points[Math.max(0, i - 1)];
    const after = points[Math.min(last, i + 1)];
    return { x, z, heading: Math.atan2(before.x - after.x, before.z - after.z) };
  });
}
