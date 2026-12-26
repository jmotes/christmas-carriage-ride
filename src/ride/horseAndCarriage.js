import { clamp, lerp } from '../core/math.js';
import { uniforms } from '../core/uniforms.js';
import { insideBridge, isOnBoards, roadSurfaceHeight } from './roadSurface.js';

// Along the carriage, in meters
const HORSE_TO_FRONT_AXLE = 2.2;
const CENTER_TO_REAR_AXLE = 0.86; // the front axle is 1 meter from the center
const AXLE_DISTANCE = 1.86;

// From the middle of the carriage to each wheel
const HALF_FRONT_TRACK = 0.78;
const HALF_REAR_TRACK = 0.82;
const WHEEL_MARK_SPACING = 0.14;
const WHEEL_MARK_OVERLAP = 0.16;

// Spheres that stand in for horse and carriage where the shaders work out soft shadows from the lamps:
// [meters ahead of its center, height, radius]
const HORSE_SPHERES = [
  [0.39, 1.06, 0.39],
  [-0.41, 1.06, 0.39],
];
const CARRIAGE_SPHERES = [
  [0.85, 1.05, 0.55],
  [-0.45, 1.05, 0.72],
  [0.9, 1.95, 0.32],
];

/**
 * Shows the state of the ride in the scene: places horse and carriage, moves legs and wheels, and leaves tracks.
 */
export function createHorseAndCarriage({ ride, scene, horse, carriage, tracks, reins, hoofbeats }) {
  const wheels = [...carriage.wheels, ...carriage.frontWheels];
  const markFrontWheels = createAxleTracks(tracks, HALF_FRONT_TRACK);
  const markRearWheels = createAxleTracks(tracks, HALF_REAR_TRACK);

  function placeHorse() {
    const { x, z, heading } = ride;
    horse.group.position.set(x, roadSurfaceHeight(x, z), z);
    const aheadX = Math.sin(heading);
    const aheadZ = Math.cos(heading);
    const rise =
      roadSurfaceHeight(x + aheadX, z + aheadZ) - roadSurfaceHeight(x - aheadX, z - aheadZ);
    horse.group.rotation.set(Math.atan(rise) * 0.5, heading, 0, 'YXZ');
  }

  function moveLegs(dt) {
    const onBoards = isOnBoards(ride.x, ride.z);
    const landings = horse.pose(ride.strides, ride.speed, ride.steering, ride.time);
    for (const { x, z, leg } of landings) {
      if (!onBoards) {
        tracks.addHoofprint(x, z, ride.heading + (Math.random() - 0.5) * 0.14);
      }
      hoofbeats.onLanding(leg);
    }
    hoofbeats.soundUpcoming(dt);
  }

  function placeCarriage() {
    const { heading, carriageHeading, strides } = ride;
    const backX = Math.sin(carriageHeading);
    const backZ = Math.cos(carriageHeading);
    const frontX = ride.x + Math.sin(heading) * HORSE_TO_FRONT_AXLE;
    const frontZ = ride.z + Math.cos(heading) * HORSE_TO_FRONT_AXLE;
    const centerX = frontX + backX;
    const centerZ = frontZ + backZ;

    const frontHeight = roadSurfaceHeight(frontX, frontZ);
    const rearHeight = roadSurfaceHeight(
      centerX + backX * CENTER_TO_REAR_AXLE,
      centerZ + backZ * CENTER_TO_REAR_AXLE,
    );
    const shake = clamp(Math.abs(ride.speed) / 2, 0, 1);
    const jolt = shake * (Math.sin(strides * 23) * 0.004 + Math.sin(strides * 14.3) * 0.005);

    carriage.foreCarriage.position.set(frontX, frontHeight, frontZ);
    carriage.foreCarriage.rotation.y = heading;
    carriage.group.position.set(centerX, lerp(frontHeight, rearHeight, 0.54) + jolt, centerZ);
    carriage.group.rotation.set(
      Math.atan((frontHeight - rearHeight) / AXLE_DISTANCE) + jolt * 0.5,
      carriageHeading,
      shake * Math.sin(strides * 9.1) * 0.006,
      'YXZ',
    );
  }

  function turnWheels(dt) {
    for (const wheel of wheels) {
      wheel.rotation.x -= (ride.speed * dt) / wheel.userData.r;
    }
  }

  function leaveWheelTracks() {
    // The front axle turns with the horse, so in a bend its wheels run wide of the rear ones
    const front = carriage.foreCarriage.position;
    markFrontWheels(front.x, front.z, ride.heading);

    const heading = ride.carriageHeading;
    const center = carriage.group.position;
    markRearWheels(
      center.x + Math.sin(heading) * CENTER_TO_REAR_AXLE,
      center.z + Math.cos(heading) * CENTER_TO_REAR_AXLE,
      heading,
    );
  }

  function moveShadowSpheres() {
    const slots = uniforms.occ.value;
    const center = carriage.group.position;
    HORSE_SPHERES.forEach((sphere, i) => {
      placeSphere(slots[i], sphere, ride.x, ride.z, ride.heading);
    });
    CARRIAGE_SPHERES.forEach((sphere, i) => {
      const slot = slots[HORSE_SPHERES.length + i];
      placeSphere(slot, sphere, center.x, center.z, ride.carriageHeading);
    });
  }

  function update(dt) {
    placeHorse();
    moveLegs(dt);
    placeCarriage();
    turnWheels(dt);
    leaveWheelTracks();
    // The reins run between a hand and the bit, so both need their new places first
    scene.updateMatrixWorld();
    reins.update(ride.heading);
    moveShadowSpheres();
  }

  return { update };
}

/**
 * Returns a function that takes the place of an axle in every frame, and presses the tracks of its two wheels.
 */
function createAxleTracks(tracks, halfWidth) {
  const pressLeft = createWheelTrack(tracks);
  const pressRight = createWheelTrack(tracks);
  return (x, z, heading) => {
    const [sideX, sideZ] = [Math.cos(heading) * halfWidth, -Math.sin(heading) * halfWidth];
    pressLeft(x - sideX, z - sideZ);
    pressRight(x + sideX, z + sideZ);
  };
}

/**
 * Joins the places a wheel passes, so its track has no gaps however sharply the carriage turns.
 */
function createWheelTrack(tracks) {
  // Where the wheel last left a mark; null before the first one
  let lastMark = null;

  return (x, z) => {
    const distance = lastMark ? Math.hypot(x - lastMark.x, z - lastMark.z) : Infinity;
    if (distance <= WHEEL_MARK_SPACING) {
      return;
    }
    // A longer jump means the carriage was moved to another stop
    if (distance < 1 && insideBridge(x, z) < 0.5) {
      const heading = Math.atan2(lastMark.x - x, lastMark.z - z);
      const [middleX, middleZ] = [(x + lastMark.x) / 2, (z + lastMark.z) / 2];
      tracks.addWheelTrack(middleX, middleZ, heading, distance + WHEEL_MARK_OVERLAP);
    }
    lastMark = { x, z };
  };
}

function placeSphere(slot, [ahead, height, radius], x, z, heading) {
  slot.set(x - Math.sin(heading) * ahead, height, z - Math.cos(heading) * ahead, radius);
}
