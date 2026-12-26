import { clamp } from '../core/math.js';
import { ROUTE, STOPS } from './route.js';

/**
 * The first point the horse can stand on, leaving room behind it for the carriage.
 */
export const FIRST_INDEX = 20;

// How far behind the horse the carriage rolls, in route points
const CARRIAGE_LAG = 14;

/**
 * Everything about the ride that changes while it runs. One object, shared by all parts of the ride.
 *
 * Headings are in radians, positive to the left; 0 looks down Main Street, toward negative z.
 */
export function createRide() {
  const ride = {
    time: 0, // seconds the ride has been drawn for

    // Horse and carriage
    routeIndex: 0, // the point of the route nearest the horse
    x: 0,
    z: 0,
    heading: 0,
    carriageHeading: 0,
    speed: 0, // meters per second, negative when backing up
    strides: 0, // strides taken so far, with fraction
    steering: 0, // smoothed, from -1 (right) to 1 (left)

    // Progress
    playing: false, // the visitor has taken the reins
    ended: false, // the carriage has reached the cabin
    ownPath: false, // the visitor drives wherever they like instead of along the route

    // Controls being held, by name: faster, slower, left, right
    keysHeld: {},
    padsHeld: {},

    // Camera
    view: 0, // one of VIEW in cameras.js
    lookYaw: 0, // where the visitor has dragged the view, relative to straight ahead
    lookPitch: 0,
    lastDragTime: -9,
    cutCamera: true, // jump to the next camera position instead of gliding there

    // Sound
    sound: null, // created when the ride begins
    soundOn: true,
    nextBellTime: 6, // when the church bell may toll again
  };
  placeOnRoute(ride, STOPS[0].routeIndex);
  return ride;
}

/**
 * Puts horse and carriage on the road at the given route point, standing still, with the view straight ahead.
 */
export function placeOnRoute(ride, routeIndex) {
  ride.routeIndex = clamp(routeIndex, FIRST_INDEX, ROUTE.length - 1);
  const { x, z, heading } = ROUTE[ride.routeIndex];
  ride.x = x;
  ride.z = z;
  ride.heading = heading;
  ride.carriageHeading = ROUTE[Math.max(0, ride.routeIndex - CARRIAGE_LAG)].heading;
  ride.speed = 0;
  lookAhead(ride);
}

/**
 * Turns the view back to straight ahead at once.
 */
export function lookAhead(ride) {
  ride.lookYaw = 0;
  ride.lookPitch = 0;
  ride.cutCamera = true;
}

/**
 * Whether the visitor is in control: after the start and before the end.
 */
export const isDriving = (ride) => ride.playing && !ride.ended;
