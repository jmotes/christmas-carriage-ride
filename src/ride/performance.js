import * as THREE from 'three';
import { clamp, lerp } from '../core/math.js';
import { groundAt } from '../town/town.js';
import { wrapAngle } from './angles.js';

const WALKING_SPEED = 1.02; // meters per second
// Walkers turn around at the two ends of Main Street
const WALK_START_Z = 31;
const WALK_END_Z = -41;

// Beyond these distances from the camera people are hidden, or stand still
const VISIBLE_DISTANCE = 90;
const ANIMATED_DISTANCE = 60;

// A person hidden just outside the picture can still cast a shadow into it, so the larger radius decides who is shown
const BODY_RADIUS = 1.4;
const SHADOW_RADIUS = 6;

/**
 * Brings the townsfolk to life: people stroll along the sidewalks and the carolers sing.
 */
export function createPerformers({ ride, camera, townsfolk, carriage, tracks }) {
  const viewFrustum = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  const bounds = new THREE.Sphere(new THREE.Vector3(), BODY_RADIUS);

  function update(dt) {
    const choirLoudness = ride.sound ? ride.sound.choir.measureLoudness() : 0;
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    viewFrustum.setFromProjectionMatrix(viewProjection);
    for (const walker of townsfolk.walkers) {
      walk(walker, dt);
    }
    for (const person of townsfolk.all) {
      showIfInView(person, dt);
    }
    townsfolk.choir.forEach((singer, i) => sing(singer, i, choirLoudness));
    carriage.driver.animate(dt, ride.time);
  }

  function walk(walker, dt) {
    const { position, rotation } = walker.group;
    position.z += walker.dir * WALKING_SPEED * dt;
    if (position.z > WALK_START_Z) {
      walker.dir = -1;
    }
    if (position.z < WALK_END_Z) {
      walker.dir = 1;
    }
    const wantedHeading = walker.dir > 0 ? 0 : Math.PI;
    rotation.y += wrapAngle(wantedHeading - rotation.y) * Math.min(1, dt * 2.4);
    // Keep to one side of their own line, so two people meeting pass each other
    const lane = walker.x + (walker.x > 0 ? 1 : -1) * walker.dir * 0.3;
    position.x = lerp(position.x, lane, dt);
    const [, snowDepth] = groundAt(position.x, position.z);
    position.y = 0.19 + snowDepth * 0.5;

    const step = Math.floor(ride.time * walker.rate * 1.75 + walker.phase);
    if (step !== walker.lastStep) {
      walker.lastStep = step;
      const side = step % 2 ? 0.1 : -0.1;
      tracks.addBootprint(position.x + side, position.z, rotation.y);
    }
  }

  function showIfInView(person, dt) {
    bounds.center.copy(person.group.position).y += 1;
    const distanceSquared = camera.position.distanceToSquared(bounds.center);
    bounds.radius = BODY_RADIUS;
    const isInPicture = viewFrustum.intersectsSphere(bounds);
    bounds.radius = SHADOW_RADIUS;
    person.group.visible =
      distanceSquared < VISIBLE_DISTANCE ** 2 && viewFrustum.intersectsSphere(bounds);
    if (isInPicture && distanceSquared < ANIMATED_DISTANCE ** 2) {
      person.animate(dt, ride.time);
    }
  }

  function sing(singer, index, choirLoudness) {
    // Two waves out of step with each other, so no two mouths move alike
    const flutter =
      0.55 +
      0.45 *
        Math.sin(ride.time * (3.1 + singer.tone * 0.5) + index * 1.7) *
        Math.sin(ride.time * 1.9 + singer.tone * 2);
    const openness = clamp(choirLoudness * 1.5 * (0.55 + flutter * 0.6), 0, 1);
    singer.mouth = lerp(singer.mouth || 0, openness, 0.3);
    singer.jaw(singer.mouth);
    singer.breath.material.uniforms.o.value = 0.2 + singer.mouth * 1.1;
  }

  return { update };
}
