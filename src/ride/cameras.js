import * as THREE from 'three';
import { clamp, lerp } from '../core/math.js';
import { roadHeight } from '../core/road.js';
import { BRIDGE, CABIN, YARD } from '../country/country.js';
import { groundHeight } from '../town/town.js';
import { wrapAngle } from './angles.js';
import { insideBridge } from './roadSurface.js';

export const VIEW = { BEHIND: 0, PASSENGER: 1, STREET: 2 };
export const VIEW_NAMES = ['Behind', 'Passenger seat', 'Street side'];

const LOOK_RETURN_DELAY = 2.8; // seconds after a drag before the view drifts back to straight ahead
const prefersCalm = matchMedia('(prefers-reduced-motion:reduce)').matches;

/**
 * Moves the camera: slowly past the shops on the start screen, along with the carriage during the ride,
 * and in front of the cabin at the end.
 */
export function createCameras({ ride, camera, horse, carriage, getObstacles }) {
  // Where the chosen view wants the camera to be and to look
  const wantedPosition = new THREE.Vector3();
  const wantedTarget = new THREE.Vector3();
  // Where it is and looks now, gliding toward those
  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  // Follows the heading of the carriage with a delay
  let followHeading = 0;

  function update(dt) {
    if (ride.playing) {
      returnLookAhead(dt);
      followCarriageHeading(dt);
      aimRideView();
      keepClearOfTown();
      if (ride.ownPath && ride.view !== VIEW.PASSENGER) {
        keepCarriageInSight();
      }
    } else {
      aimStartScreen();
    }
    const glide = glideAmount(dt);
    position.lerp(wantedPosition, glide);
    target.lerp(wantedTarget, glide);
    ride.cutCamera = false;
    camera.position.copy(position);
    camera.lookAt(target);
  }

  function glideAmount(dt) {
    if (ride.cutCamera || ride.view === VIEW.PASSENGER) {
      return 1;
    }
    let rate = 2;
    if (ride.ended) {
      rate = 1;
    } else if (ride.playing) {
      rate = 5.5;
    }
    return 1 - Math.exp(-dt * rate);
  }

  function returnLookAhead(dt) {
    if (ride.time - ride.lastDragTime > LOOK_RETURN_DELAY && ride.speed > 0.5) {
      ride.lookYaw *= Math.exp(-dt * 1.5);
      ride.lookPitch *= Math.exp(-dt * 1.5);
    }
  }

  function followCarriageHeading(dt) {
    if (ride.cutCamera) {
      followHeading = ride.carriageHeading;
    } else {
      const difference = wrapAngle(ride.carriageHeading - followHeading);
      followHeading += difference * (1 - Math.exp(-dt * 2.4));
    }
  }

  function aimRideView() {
    if (ride.view === VIEW.PASSENGER) {
      aimFromPassengerSeat();
    } else if (ride.ended) {
      aimAtCabin();
    } else if (ride.view === VIEW.STREET) {
      aimFromStreetSide();
    } else {
      aimFromBehind();
    }
  }

  function aimStartScreen() {
    const angle = prefersCalm ? 0 : ride.time * 0.045;
    const wideness = clamp(camera.aspect - 1, 0, 0.8);
    wantedPosition.set(
      -2.5 + Math.sin(angle) * 0.5,
      1.7 + 0.12 * Math.sin(angle * 0.7),
      ride.z + 5.2 + Math.sin(angle * 0.8) * 0.5,
    );
    wantedTarget.set(lerp(1.5, -0.2, wideness), 2.35, ride.z - 4);
    if (camera.aspect < 1) {
      wantedPosition.x = -2.1;
      wantedPosition.z += 2.2;
      wantedTarget.x = 0.9;
      wantedTarget.y = 1.2;
    }
  }

  function aimAtCabin() {
    const { lookYaw, lookPitch } = ride;
    const sway = prefersCalm ? 0 : Math.sin(ride.time * 0.09) * 0.35;
    // 0 on a tall phone screen, 1 on a wide one
    const wideness = (clamp(camera.aspect, 0.5, 1.6) - 0.5) / 1.1;
    const yardHeight = roadHeight(YARD.z);
    wantedPosition.set(
      -8.6 + sway * 1.6,
      yardHeight + 1.95,
      YARD.z + lerp(12.5, 8.6, wideness) + sway * 0.5,
    );
    wantedTarget.set(lerp(-9.4, -7.7, wideness), yardHeight + 1.35, CABIN.z + 1);
    if (lookYaw || lookPitch) {
      wantedTarget.set(
        wantedPosition.x - Math.sin(lookYaw + 0.9) * 6,
        wantedPosition.y - lookPitch * 6,
        wantedPosition.z - Math.cos(lookYaw + 0.9) * 6,
      );
    }
  }

  function aimFromPassengerSeat() {
    const seat = carriage.group.position;
    const heading = ride.carriageHeading;
    wantedPosition.set(
      seat.x + Math.sin(heading) * 0.5 + Math.cos(heading) * -0.34,
      seat.y + 2.2,
      seat.z + Math.cos(heading) * 0.5 + Math.sin(heading) * 0.34,
    );
    const lookHeading = heading + ride.lookYaw;
    wantedTarget.set(
      wantedPosition.x - Math.sin(lookHeading) * 10,
      wantedPosition.y - 0.75 - ride.lookPitch * 10,
      wantedPosition.z - Math.cos(lookHeading) * 10,
    );
  }

  function aimFromStreetSide() {
    const center = carriage.group.position;
    const ground = horse.group.position.y;
    const angle = ride.heading + 2.55 + ride.lookYaw;
    wantedPosition.set(
      ride.x + Math.sin(angle) * 5.4,
      ground + 1.47 + ride.lookPitch * 4,
      ride.z + Math.cos(angle) * 5.4,
    );
    wantedTarget.set(lerp(ride.x, center.x, 0.42), ground + 1.37, lerp(ride.z, center.z, 0.42));
  }

  function aimFromBehind() {
    const center = carriage.group.position;
    const heading = followHeading + ride.lookYaw;
    const angle = heading - 0.16;
    const distance = camera.aspect < 1 ? 7.6 : 6.3;
    const height = 2.9 + ride.lookPitch * 5;
    wantedPosition.set(
      center.x + Math.sin(angle) * distance,
      center.y + Math.max(0.8, height),
      center.z + Math.cos(angle) * distance,
    );
    wantedTarget.set(
      center.x - Math.sin(heading) * 5,
      center.y + 1.95,
      center.z - Math.cos(heading) * 5,
    );
  }

  /**
   * Keeps the camera out of the shop fronts, the walls and roof of the bridge, and the ground.
   */
  function keepClearOfTown() {
    const isOutsideCarriage = ride.view !== VIEW.PASSENGER;
    if (wantedPosition.z > -42.5 && isOutsideCarriage) {
      wantedPosition.x = clamp(wantedPosition.x, -8.3, 8.3);
    }
    if (wantedPosition.z > 34) {
      wantedPosition.z = 34;
    }
    const inBridge = insideBridge(carriage.group.position.x, wantedPosition.z);
    if (inBridge > 0 && isOutsideCarriage) {
      const room = lerp(3.6, 1.75, inBridge);
      const ceiling = lerp(9, BRIDGE.deck + 3.3, inBridge);
      wantedPosition.x = clamp(wantedPosition.x, BRIDGE.x - room, BRIDGE.x + room);
      wantedPosition.y = Math.min(wantedPosition.y, ceiling);
    }
    const lowest = groundHeight(wantedPosition.x, wantedPosition.z) + 0.45;
    wantedPosition.y = Math.max(wantedPosition.y, lowest);
  }

  /**
   * Off the road, trees and houses can come between: moves the camera in front of them.
   */
  function keepCarriageInSight() {
    const { isHidden } = getObstacles();
    const { x, z } = carriage.group.position;
    const awayX = wantedPosition.x - x;
    const awayZ = wantedPosition.z - z;
    const distance = Math.hypot(awayX, awayZ);
    const steps = Math.ceil(distance / 0.25);
    // Boughs brushing against the carriage itself do not count
    for (let i = Math.min(steps, 8); i <= steps; i++) {
      if (isHidden(x + (awayX * i) / steps, z + (awayZ * i) / steps)) {
        const share = Math.max(0.3, (i - 2) / steps);
        wantedPosition.x = x + awayX * share;
        wantedPosition.z = z + awayZ * share;
        // Closer by, look down more steeply over the hood
        wantedPosition.y += (1 - share) * 1.4;
        return;
      }
    }
  }

  return { update };
}
