import { strideLength } from '../actors/gait.js';
import { clamp, lerp, smoothstep } from '../core/math.js';
import { BRIDGE } from '../country/country.js';
import { wrapAngle } from './angles.js';
import { showEndPanel } from './page.js';
import { insideBridge } from './roadSurface.js';
import { FINISH_INDEX, ROUTE, ROUTE_SPACING, nearestRouteIndex } from './route.js';
import { isDriving } from './state.js';

// Speeds in meters per second
const TOP_SPEED = 4.6;
const CAREFUL_SPEED = 2.6; // around the great tree and over the bridge
const CRUISING_SPEED = 1.5; // what the horse eases down to when left alone
const TOP_BACKING_SPEED = 0.7;

// The horse will not back up before this point of the route
const NO_BACKING_INDEX = 24;

const LOOK_AHEAD = 6; // route points between the horse and the bit of road it steers by
const MAX_ANGLE_TO_ROAD = 0.6; // radians
const CARRIAGE_FOLLOW_LENGTH = 1.86; // meters between the axles: the longer, the slower the carriage turns

// How far the horse may stray from the middle of the route, in meters
const ROOM_RIGHT_IN_TOWN = 1.45;
const ROOM_LEFT_IN_TOWN = 4.6;
const ROOM_ON_ROAD = 1;
const ROOM_ON_BRIDGE = 0.42;

const isHeld = (ride, control) => ride.keysHeld[control] || ride.padsHeld[control];

/**
 * Moves the horse along the road for `dt` seconds. Only the numbers in `ride` change here, not the scene.
 */
export function drive(ride, dt, ownPath) {
  if (ride.ownPath) {
    driveOwnPath(ride, dt, ownPath);
  } else {
    driveAlongRoute(ride, dt);
  }
  ride.strides += (Math.abs(ride.speed) * dt) / strideLength(ride.speed);
}

function driveOwnPath(ride, dt, ownPath) {
  updateSpeed(ride, dt);
  // Pulling up before an obstacle takes a moment, like slowing down for the bridge
  const limit = ownPath.speedLimit();
  if (ride.speed > limit) {
    ride.speed = Math.max(limit, ride.speed - 5 * dt);
  }
  const steeringInput = smoothSteering(ride, dt);
  ownPath.move({ steeringInput, isPushing: isDriving(ride) && isHeld(ride, 'faster') }, dt);
  ride.routeIndex = nearestRouteIndex(ride.x, ride.z);
}

function driveAlongRoute(ride, dt) {
  updateSpeed(ride, dt);
  keepToRoute(ride);
  ride.routeIndex = nearestRouteIndex(ride.x, ride.z, ride.routeIndex - 15, ride.routeIndex + 15);
  moveHorse(ride, dt);
  const turnRate =
    (ride.speed / CARRIAGE_FOLLOW_LENGTH) *
    Math.sin(wrapAngle(ride.heading - ride.carriageHeading));
  ride.carriageHeading += clamp(turnRate, -1.2, 1.2) * dt;
}

function updateSpeed(ride, dt) {
  const driving = isDriving(ride);
  if (driving && isHeld(ride, 'faster')) {
    ride.speed += (ride.speed < 0 ? 4 : 1.7) * dt;
  } else if (driving && isHeld(ride, 'slower')) {
    ride.speed -= (ride.speed > 0 ? 4 : 1) * dt;
  } else if (ride.speed > CRUISING_SPEED) {
    ride.speed = Math.max(CRUISING_SPEED, ride.speed - 0.7 * dt);
  } else if (ride.speed < 0) {
    ride.speed = Math.min(0, ride.speed + 2 * dt);
  }

  // A horse arriving too fast slows down gradually
  const topSpeed = isCarefulStretch(ride)
    ? Math.max(CAREFUL_SPEED, ride.speed - 2.4 * dt)
    : TOP_SPEED;
  ride.speed = clamp(ride.speed, -TOP_BACKING_SPEED, topSpeed);

  if (!driving) {
    ride.speed = Math.max(0, ride.speed - 3 * dt);
  }
}

/**
 * No backing away from the start, and no driving past the cabin.
 */
function keepToRoute(ride) {
  if (ride.routeIndex <= NO_BACKING_INDEX && ride.speed < 0) {
    ride.speed = 0;
  }

  // Pull up gently in front of the cabin
  const distanceLeft = (FINISH_INDEX - ride.routeIndex) * ROUTE_SPACING;
  ride.speed = Math.min(ride.speed, Math.max(0, distanceLeft * 0.8 + 0.12));
  if (ride.routeIndex >= FINISH_INDEX) {
    ride.speed = 0;
  }
}

function isCarefulStretch({ x, z }) {
  const aroundTree = z < -46 && z > -78;
  const overBridge = Math.abs(x - BRIDGE.x) < 6 && z < BRIDGE.z + 15 && z > BRIDGE.z - 8;
  return aroundTree || overBridge;
}

function moveHorse(ride, dt) {
  const road = ROUTE[ride.routeIndex];
  // Unit vector to the right of the road
  const rightX = Math.cos(road.heading);
  const rightZ = -Math.sin(road.heading);

  const outOfTown = smoothstep(-41, -47, ride.z);
  const room = lerp(ROOM_ON_ROAD, ROOM_ON_BRIDGE, insideBridge(ride.x, ride.z));
  const rightLimit = lerp(ROOM_RIGHT_IN_TOWN, room, outOfTown);
  const leftLimit = -lerp(ROOM_LEFT_IN_TOWN, room, outOfTown);

  const straying = strayDistance(metersRightOfRoad(ride, road), leftLimit, rightLimit);
  steer(ride, road.heading, straying, dt);
  ride.x -= Math.sin(ride.heading) * ride.speed * dt;
  ride.z -= Math.cos(ride.heading) * ride.speed * dt;

  const offset = metersRightOfRoad(ride, road);
  const pushBack = clamp(offset, leftLimit, rightLimit) - offset;
  ride.x += rightX * pushBack;
  ride.z += rightZ * pushBack;
}

function metersRightOfRoad(ride, road) {
  return (ride.x - road.x) * Math.cos(road.heading) + (ride.z - road.z) * -Math.sin(road.heading);
}

/**
 * How far the horse has come into the margin along either edge of the road: positive right, negative left.
 */
function strayDistance(metersRight, leftLimit, rightLimit) {
  const leftMargin = Math.min(0.7, -leftLimit * 0.5);
  if (metersRight > rightLimit * 0.7) {
    return metersRight - rightLimit * 0.7;
  }
  if (metersRight < leftLimit + leftMargin) {
    return metersRight - leftLimit - leftMargin;
  }
  return 0;
}

function steer(ride, roadHeading, straying, dt) {
  const steeringInput = smoothSteering(ride, dt);

  // A horse standing still does not turn on the spot
  const moving = clamp(Math.abs(ride.speed) / 1.4, 0, 1);
  ride.heading += ride.steering * 0.55 * dt * moving * Math.sign(ride.speed || 1);

  // The horse follows the road by itself, less so while you steer, more so near the edge
  const headingAhead = ROUTE[Math.min(ROUTE.length - 1, ride.routeIndex + LOOK_AHEAD)].heading;
  const wantedHeading = headingAhead + clamp(straying * 0.8, -0.6, 0.6);
  const followRate = steeringInput ? 0.4 + Math.abs(straying) * 2 : 1.9;
  ride.heading += wrapAngle(wantedHeading - ride.heading) * followRate * dt * moving;
  ride.heading =
    roadHeading +
    clamp(wrapAngle(ride.heading - roadHeading), -MAX_ANGLE_TO_ROAD, MAX_ANGLE_TO_ROAD);
}

/**
 * Eases the horse into the turn the visitor asks for, and returns what that is.
 */
function smoothSteering(ride, dt) {
  const steeringInput = readSteering(ride);
  ride.steering = lerp(ride.steering, steeringInput, 1 - Math.exp(-dt * 5));
  return steeringInput;
}

/**
 * 1 for left, -1 for right, 0 for neither or both.
 */
function readSteering(ride) {
  if (!isDriving(ride)) {
    return 0;
  }
  return (isHeld(ride, 'left') ? 1 : 0) - (isHeld(ride, 'right') ? 1 : 0);
}

/**
 * Ends the ride once the carriage has come to rest at the cabin.
 */
export function finishAtCabin(ride) {
  if (!ride.ownPath && isDriving(ride) && ride.routeIndex >= FINISH_INDEX - 1 && ride.speed < 0.2) {
    ride.ended = true;
    showEndPanel();
  }
}
