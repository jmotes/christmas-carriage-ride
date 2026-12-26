import { clamp, lerp, smoothstep } from '../core/math.js';
import { wrapAngle } from './angles.js';
import { insideBridge, isOpenGround } from './roadSurface.js';

const BODY_LENGTH = 1.86; // meters between the axles of the carriage

// Round places along horse and carriage that must stay clear of everything:
// [meters behind the horse, radius, whether it belongs to the carriage]
const BODY = [
  [-1.2, 0.45, false],
  [0, 0.55, false],
  [2.2, 0.95, false],
  [BODY_LENGTH, 1, true], // behind the front axle
];
const FRONT_AXLE = 2.2;

const WALKING_TURN = 0.72; // radians per second
const TROTTING_TURN = 0.5;
const SHARPEST_ANGLE = 1; // between horse and carriage, in radians
const SHUFFLE = 0.4; // how much of a turn the horse manages while something blocks its way

// The places just passed, remembered so that the horse can always back out the way it came
const TRAIL_SPACING = 0.25; // meters
const TRAIL_LENGTH = 160; // places
const LOST_TRAIL = 1.5; // meters from the last place; farther than this, the carriage was put elsewhere

const DEEP_SNOW_SPEED = 3.4; // meters per second
const LOOK_AHEAD = 9; // meters
const LOOK_STEP = 0.3;
const HORSE_ROOM = 0.6;
const VEER_DISTANCE = 6;
const VEER_ANGLE = 0.5;

/**
 * Drives wherever the visitor steers. The horse slows down before obstacles and goes around them when it can,
 * and nothing of the horse or carriage ever passes through one. `getObstacles` returns what findObstacles found.
 */
export function createOwnPath(ride, getObstacles) {
  const clearance = (x, z) => getObstacles().clearance(x, z);
  const slope = (x, z) => getObstacles().slope(x, z);

  /**
   * How far the horse could go in a direction before something is in its way.
   */
  function roomToward(heading) {
    const [stepX, stepZ] = [-Math.sin(heading), -Math.cos(heading)];
    for (let distance = 1; distance < LOOK_AHEAD; distance += LOOK_STEP) {
      if (clearance(ride.x + stepX * distance, ride.z + stepZ * distance) < HORSE_ROOM) {
        return distance;
      }
    }
    return LOOK_AHEAD;
  }

  /**
   * The highest speed the horse is happy with here.
   */
  function speedLimit() {
    const room = roomToward(ride.heading);
    const beforeObstacle = room < LOOK_AHEAD ? Math.max(0, (room - 1.5) * 0.9) : Infinity;
    const isDeep = isOpenGround(ride.x, ride.z);
    return Math.min(beforeObstacle, isDeep ? DEEP_SNOW_SPEED : Infinity);
  }

  /**
   * Which way to go around whatever is ahead: 1 left, -1 right, 0 when the way is clear.
   */
  function veer() {
    const ahead = roomToward(ride.heading);
    if (ahead > VEER_DISTANCE || insideBridge(ride.x, ride.z) > 0) {
      return 0;
    }
    const left = roomToward(ride.heading + VEER_ANGLE);
    const right = roomToward(ride.heading - VEER_ANGLE);
    const urgency = smoothstep(VEER_DISTANCE, 2.5, ahead);
    return Math.abs(left - right) < 0.4 ? 0 : Math.sign(left - right) * urgency;
  }

  function turn(steeringInput, isPushing, dt) {
    const pace = Math.abs(ride.speed);
    const rate = WALKING_TURN + (TROTTING_TURN - WALKING_TURN) * smoothstep(1.5, 4.5, pace);
    let moving = clamp(pace / 1.1, 0, 1);
    if (isPushing) {
      moving = Math.max(moving, SHUFFLE);
    }
    const steering = steeringInput || ride.speed <= 0 ? ride.steering : ride.steering + veer();
    ride.heading += steering * rate * dt * moving * (ride.speed < -0.02 ? -1 : 1);
  }

  /**
   * The carriage swings in behind the horse, or leads the way when backing up.
   */
  function followHorse(dt) {
    let angle = wrapAngle(ride.heading - ride.carriageHeading);
    if (ride.speed < 0) {
      // Horse and carriage straighten out, or they would fold up
      const straighten = angle * Math.min(1, dt * 1.6);
      ride.heading -= straighten;
      ride.carriageHeading += ride.steering * ride.speed * 0.3 * dt;
      angle = wrapAngle(ride.heading - ride.carriageHeading);
    } else {
      ride.carriageHeading += (ride.speed / BODY_LENGTH) * Math.sin(angle) * dt;
    }
    ride.heading = ride.carriageHeading + clamp(angle, -SHARPEST_ANGLE, SHARPEST_ANGLE);
  }

  /**
   * Calls `visit(x, z, radius)` for every place that must stay clear.
   */
  function visitBody(visit) {
    const frontX = ride.x + Math.sin(ride.heading) * FRONT_AXLE;
    const frontZ = ride.z + Math.cos(ride.heading) * FRONT_AXLE;
    for (const [behind, radius, isCarriage] of BODY) {
      if (isCarriage) {
        const { carriageHeading } = ride;
        visit(
          frontX + Math.sin(carriageHeading) * behind,
          frontZ + Math.cos(carriageHeading) * behind,
          radius,
        );
      } else {
        visit(
          ride.x + Math.sin(ride.heading) * behind,
          ride.z + Math.cos(ride.heading) * behind,
          radius,
        );
      }
    }
  }

  function worstOverlap() {
    let worst = 0;
    visitBody((x, z, radius) => {
      worst = Math.max(worst, radius - clearance(x, z));
    });
    return worst;
  }

  /**
   * Moves horse and carriage sideways out of whatever they touch.
   */
  function slideClear() {
    for (let pass = 0; pass < 3; pass++) {
      let [pushX, pushZ] = [0, 0];
      visitBody((x, z, radius) => {
        const overlap = radius - clearance(x, z);
        if (overlap > 0) {
          const [awayX, awayZ] = slope(x, z);
          pushX += awayX * overlap * 0.7;
          pushZ += awayZ * overlap * 0.7;
        }
      });
      ride.x += pushX;
      ride.z += pushZ;
    }
  }

  const trail = [];
  let isRetracing = false; // once begun, until the horse stops backing up
  const distanceTo = (place) => Math.hypot(ride.x - place.x, ride.z - place.z);

  function rememberTrail() {
    if (trail.length && distanceTo(trail.at(-1)) > LOST_TRAIL) {
      trail.length = 0;
    }
    if (ride.speed < 0) {
      while (trail.length > 1 && distanceTo(trail.at(-2)) < distanceTo(trail.at(-1))) {
        trail.pop();
      }
    } else if (!trail.length || distanceTo(trail.at(-1)) > TRAIL_SPACING) {
      trail.push(pose(ride));
      if (trail.length > TRAIL_LENGTH) {
        trail.shift();
      }
    }
  }

  /**
   * Backs up `distance` meters exactly the way horse and carriage came. Returns whether there was a way back.
   */
  function retraceTrail(distance) {
    while (trail.length && distanceTo(trail.at(-1)) < 0.02) {
      trail.pop();
    }
    const place = trail.at(-1);
    if (!place || distanceTo(place) > LOST_TRAIL) {
      return false;
    }
    const share = Math.min(1, distance / distanceTo(place));
    ride.x = lerp(ride.x, place.x, share);
    ride.z = lerp(ride.z, place.z, share);
    ride.heading += wrapAngle(place.heading - ride.heading) * share;
    ride.carriageHeading += wrapAngle(place.carriageHeading - ride.carriageHeading) * share;
    return true;
  }

  /**
   * Moves the horse for `dt` seconds. `isPushing` is true while the visitor urges it on.
   */
  function move({ steeringInput, isPushing }, dt) {
    isRetracing &&= ride.speed < 0;
    if (isRetracing && retraceTrail(-ride.speed * dt)) {
      return;
    }
    const before = pose(ride);
    const overlapBefore = worstOverlap();
    turn(steeringInput, isPushing, dt);
    const [aheadX, aheadZ] = [-Math.sin(ride.heading), -Math.cos(ride.heading)];
    ride.x += aheadX * ride.speed * dt;
    ride.z += aheadZ * ride.speed * dt;
    followHorse(dt);
    slideClear();

    const travelled = ((ride.x - before.x) * aheadX + (ride.z - before.z) * aheadZ) / dt;
    const isWedged = ride.speed < 0 && travelled > ride.speed * 0.3;
    if (isWedged || worstOverlap() > Math.max(0.08, overlapBefore + 0.001)) {
      Object.assign(ride, before);
      isRetracing = ride.speed < 0 && retraceTrail(-ride.speed * dt);
      if (!isRetracing) {
        ride.speed = 0;
      }
      return;
    }
    // Rubbing along something costs speed, so the legs never run on the spot
    if (Math.abs(travelled) < Math.abs(ride.speed)) {
      ride.speed = Math.sign(ride.speed) * Math.max(0, travelled * Math.sign(ride.speed));
    }
    rememberTrail();
  }

  return { move, speedLimit };
}

const pose = ({ x, z, heading, carriageHeading }) => ({ x, z, heading, carriageHeading });
