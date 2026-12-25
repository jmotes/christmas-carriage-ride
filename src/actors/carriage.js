import * as THREE from 'three';
import { Bulbs } from '../effects/Bulbs.js';
import { Batch } from '../geometry/Batch.js';
import { addDriversBox, addHull, addPassengerSeat, addRunningGear } from './carriageBody.js';
import { addLamps, addLapRug, addParcels, addWreath } from './carriageDressing.js';
import { BRASS, IRON, RED_PAINT, addSpring } from './carriageParts.js';
import { bendArm, bendLeg } from './posing.js';
import { HALF_PI, vec3, worldPosition } from './vectors.js';
import { makeWheel } from './wheel.js';

const HARNESS_LEATHER = '#1f1310';

const REAR_WHEEL = { radius: 0.58, spokes: 16, x: 0.82, z: 0.86 };
const FRONT_WHEEL = { radius: 0.42, spokes: 12, x: 0.78, z: 0 };

const DRIVER_MODEL = 'Male_Adult_13';
const DRIVER_OUTFIT = { coat: '#2a2421', hat: 'top', scarf: '#6d1a20', seated: true };
const HIP_HEIGHT = 0.93; // of a standing person

function addWheels(parent, { radius, spokes, x, z }) {
  return [-1, 1].map((side) => {
    const wheel = makeWheel(radius, spokes);
    wheel.position.set(side * x, radius, z);
    parent.add(wheel);
    return wheel;
  });
}

/**
 * One of the two shafts the horse walks between, with its trace and the loop that carries it.
 */
function addShaft(batch, side) {
  const shaft = [
    [[side * 0.5, 0.45, 0.05], 0.03],
    [[side * 0.5, 0.5, -0.5], 0.03],
    [[side * 0.46, 0.78, -1.0], 0.028],
    [[side * 0.42, 0.93, -1.72], 0.026],
    [[side * 0.39, 0.95, -2.62], 0.023],
    [[side * 0.34, 0.98, -2.95], 0.016],
  ];
  const trace = [
    [side * 0.35, 0.91, -2.58],
    [side * 0.4, 0.84, -1.86],
    [side * 0.46, 0.62, -0.5],
  ];
  batch.loft('paint', RED_PAINT, shaft, 9);
  batch.sphere('brass', BRASS, 0.025, side * 0.34, 0.98, -2.97);
  batch.tube('iron', HARNESS_LEATHER, trace, 0.012, 5);
  batch.torus('iron', HARNESS_LEATHER, 0.045, 0.011, side * 0.4, 0.95, -2.15, 0, 0, 14);
}

/**
 * The front axle, its springs and the shafts. This part turns with the horse.
 */
function buildForeCarriage(group) {
  const batch = new Batch();
  batch.cylinder('iron', IRON, 0.026, 0.026, 1.46, 0.73, 0.42, 0, 10, 0, 0, HALF_PI);
  batch.torus('iron', IRON, 0.24, 0.018, 0, 0.56, 0, HALF_PI, 0, 28);
  addSpring(batch, 0.45, 0.47, 0, 0.7, 0.06);
  addSpring(batch, -0.45, 0.47, 0, 0.7, 0.06);
  batch.box('paint', RED_PAINT, 1.1, 0.06, 0.08, 0, 0.47, -0.42);
  addShaft(batch, -1);
  addShaft(batch, 1);
  batch.build(group);
}

/**
 * Sits the driver on the box, feet on the footboard and hands holding the reins.
 */
function seatDriver(driver, carriage) {
  driver.group.position.set(0.06, 1.52 - HIP_HEIGHT, -0.92);
  driver.group.rotation.y = Math.PI;
  carriage.add(driver.group);
  carriage.updateMatrixWorld(true);
  // The driver faces -z, so the left side is at -x.
  for (const [side, out] of [
    ['L', -1],
    ['R', 1],
  ]) {
    const hip = worldPosition(driver.bones[`Bip01_${side}_Thigh`]);
    const foot = hip.clone().add(vec3(out * 0.06, -0.47, -0.42));
    const hand = hip.clone().add(vec3(-out * 0.03, 0.2, -0.36));
    bendLeg(driver.bones, side, foot, vec3(0, 0.9, -1));
    bendArm(driver.bones, side, hand, vec3(out * 0.7, -0.8, 0.35));
  }
}

/**
 * Builds the carriage and its driver, facing -z. `makePerson` is passed in to build the driver.
 *
 * `group` is the body, with its origin on the road, and `foreCarriage` is a separate group with its
 * origin below the front axle. `hands` are the bones that hold the reins, left first.
 */
export async function makeCarriage(makePerson) {
  const group = new THREE.Group();
  const batch = new Batch();
  const bulbs = new Bulbs();
  addHull(batch);
  addPassengerSeat(batch);
  addDriversBox(batch);
  addRunningGear(batch);
  const lampPosition = addLamps(batch, bulbs);
  addWreath(batch);
  addParcels(batch);
  batch.build(group);
  bulbs.build(group);
  const wheels = addWheels(group, REAR_WHEEL);

  const foreCarriage = new THREE.Group();
  buildForeCarriage(foreCarriage);
  const frontWheels = addWheels(foreCarriage, FRONT_WHEEL);

  const driver = makePerson(DRIVER_MODEL, DRIVER_OUTFIT);
  seatDriver(driver, group);
  const lapRug = new Batch();
  addLapRug(lapRug);
  lapRug.build(group);

  return {
    group,
    foreCarriage,
    wheels,
    frontWheels,
    driver,
    lampPosition,
    hands: [driver.bones.Bip01_L_Hand, driver.bones.Bip01_R_Hand],
  };
}
