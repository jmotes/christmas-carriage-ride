import { addSmoke } from '../effects/smoke.js';
import { isFemaleModel, makePerson } from './people.js';
import { holdSongbook } from './songbook.js';
import { CHOIR_ROWS, ONLOOKERS, WALKERS } from './townsfolkCast.js';

const SINGER_SPACING = 0.74;
const ROW_SPACING = 0.82;
const CHOIR_FACES = { x: -3.6, z: -48.3 }; // a point on the road

const BREATH_PUFFS = 5;
const BREATH_COLOR = '.6,.62,.7';

const WALKING_RATE = 0.78;

/**
 * Fills the town with people. `choirAt` is where the carolers stand and `groundHeight(x, z)` finds
 * the ground below someone's feet. Returns the `choir`, the `walkers`, the `lookers` and `all`.
 */
export function makeTownsfolk(scene, choirAt, groundHeight) {
  const place = (person, x, z, facing) => {
    person.group.position.set(x, groundHeight(x, z), z);
    person.group.rotation.y = facing;
    scene.add(person.group);
    return person;
  };

  // The choir stands in arcs: the ends of a row step forward and turn in a little.
  const choirFacing = Math.atan2(CHOIR_FACES.x - choirAt.x, CHOIR_FACES.z - choirAt.z);
  const makeSinger = ({ model, outfit, tone }, column, row, rowLength) => {
    const person = makePerson(model, outfit);
    holdSongbook(person);
    const across = (column - (rowLength - 1) / 2) * SINGER_SPACING;
    const back = row * ROW_SPACING - 0.16 * across * across;
    const x = choirAt.x + Math.cos(choirFacing) * across - Math.sin(choirFacing) * back;
    const z = choirAt.z - Math.sin(choirFacing) * across - Math.cos(choirFacing) * back;
    place(person, x, z, choirFacing - across * 0.16);
    person.clip = isFemaleModel(model) ? 'f_idle' : 'm_idle';
    person.tone = tone;
    const mouth = { x: 0, y: person.figure.height * 0.905, z: 0.34, k: 0.06 };
    person.breath = addSmoke(person.group, [mouth], BREATH_PUFFS, BREATH_COLOR);
    return person;
  };

  const makeWalker = ({ model, outfit, position: [x, z], direction }) => {
    const person = place(makePerson(model, outfit), x, z, direction > 0 ? 0 : Math.PI);
    person.clip = isFemaleModel(model) ? 'f_walk' : 'm_walk';
    person.dir = direction;
    person.rate = WALKING_RATE;
    person.x = x;
    return person;
  };

  const makeOnlooker = ({ model, outfit, position: [x, z], facing }) => {
    const person = place(makePerson(model, outfit), x, z, facing);
    person.clip = isFemaleModel(model) ? 'f_idle' : 'm_idle';
    return person;
  };

  const choir = CHOIR_ROWS.flatMap((singers, row) =>
    singers.map((singer, column) => makeSinger(singer, column, row, singers.length)),
  );
  const walkers = WALKERS.map(makeWalker);
  const lookers = ONLOOKERS.map(makeOnlooker);
  return { choir, walkers, lookers, all: [...choir, ...walkers, ...lookers] };
}
