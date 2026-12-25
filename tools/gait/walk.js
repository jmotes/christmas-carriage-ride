import { strideLength } from '../../src/actors/gait.js';

const STEPS_PER_SECOND = 120;

// Each run starts later than the last, so the horse never sees time go backwards
let clock = 1000;

/**
 * Moves the horse straight ahead at a steady speed and calls `onStep` after each small step
 * with the number of strides completed so far.
 */
export function walk(horse, speed, strides, onStep) {
  const { group } = horse;
  const distancePerStep = speed / STEPS_PER_SECOND;
  const phasePerStep = distancePerStep / strideLength(speed);
  // Far from the last run, so the horse sets its feet down afresh
  group.position.set(0, 0, group.position.z > 0 ? -50 : 50);
  group.rotation.y = 0;
  for (let phase = 0; phase < strides; phase += phasePerStep) {
    clock += 1 / STEPS_PER_SECOND;
    group.position.z -= distancePerStep;
    horse.pose(phase, speed, 0, clock);
    onStep(phase, STEPS_PER_SECOND);
  }
}
