/**
 * Everyone in the town: who they are, where they stand and what they wear. Positions are world
 * `[x, z]` in meters. Outfits are described at `makePerson` in `people.js`.
 */

import { HALF_PI } from './vectors.js';

// The carolers, front row first, each row from left to right in the model's own x. `tone` tells
// singers apart when their mouths move.
export const CHOIR_ROWS = [
  [
    {
      model: 'Female_Child_01',
      tone: 1,
      outfit: {
        coat: '#5a1a1e',
        skirt: '#5a1a1e',
        hat: 'bonnet',
        hatColor: '#5a1a1e',
        furHem: true,
        trim: '#e6dfd0',
        ribbon: '#e6dfd0',
      },
    },
    {
      model: 'Female_Adult_15',
      tone: 0,
      outfit: {
        coat: '#1f3b32',
        skirt: '#1a3029',
        hat: 'bonnet',
        hatColor: '#1f3b32',
        furHem: true,
        trim: '#ddd3c0',
      },
    },
    {
      model: 'Male_Child_01',
      tone: 2,
      outfit: { coat: '#38424f', hat: 'cap', hatColor: '#3a3630', scarf: '#8c1620' },
    },
    {
      model: 'Female_Adult_02',
      tone: 1,
      outfit: {
        coat: '#6a1b20',
        skirt: '#4a1518',
        hat: 'bonnet',
        hatColor: '#3a1214',
        furHem: true,
        trim: '#e6dfd0',
        ribbon: '#c9b48c',
      },
    },
  ],
  [
    { model: 'Male_Adult_05', tone: 3, outfit: { coat: '#2b2624', hat: 'top', scarf: '#7a6a3a' } },
    {
      model: 'Female_Adult_09',
      tone: 0,
      outfit: {
        coat: '#2c3c58',
        skirt: '#22304a',
        hat: 'bonnet',
        hatColor: '#22304a',
        ribbon: '#d8cdb2',
        longCape: true,
      },
    },
    {
      model: 'Male_Adult_07',
      tone: 2,
      outfit: { coat: '#3f342a', hat: 'bowler', hatColor: '#231d1a', scarf: '#1f3b32' },
    },
    {
      model: 'Female_Adult_14',
      tone: 1,
      outfit: {
        coat: '#5b4630',
        skirt: '#3f3022',
        hat: 'bonnet',
        hatColor: '#3f3022',
        longCape: true,
      },
    },
    { model: 'Male_Adult_13', tone: 3, outfit: { coat: '#23292c', hat: 'top', scarf: '#6d1a20' } },
  ],
];

// People walking along the sidewalks. `direction` is 1 towards +z and -1 towards -z.
export const WALKERS = [
  {
    model: 'Female_Adult_09',
    position: [-7, 14],
    direction: 1,
    outfit: { coat: '#4a2a3a', skirt: '#33202a', hat: 'bonnet', hatColor: '#33202a', furHem: true },
  },
  {
    model: 'Male_Adult_05',
    position: [-6.35, 14.3],
    direction: 1,
    outfit: { coat: '#3b3a34', hat: 'bowler', scarf: '#3b4a58' },
  },
  {
    model: 'Male_Adult_07',
    position: [6.6, -14],
    direction: -1,
    outfit: { coat: '#23262e', hat: 'top', scarf: '#c0a468' },
  },
  {
    model: 'Female_Adult_02',
    position: [7.25, -13.7],
    direction: -1,
    outfit: {
      coat: '#2f4438',
      skirt: '#22322a',
      hat: 'bonnet',
      hatColor: '#22322a',
      longCape: true,
      furHem: true,
    },
  },
  {
    model: 'Male_Adult_13',
    position: [-6.7, -22],
    direction: -1,
    outfit: { coat: '#4a3a2a', hat: 'cap', hatColor: '#2e2822', scarf: '#5a1a1e' },
  },
  {
    model: 'Female_Adult_15',
    position: [6.8, 12],
    direction: 1,
    outfit: { coat: '#5a2024', skirt: '#3a1618', hat: 'bonnet', hatColor: '#3a1618', furHem: true },
  },
];

// People standing about. `facing` is their turn about the vertical, where 0 faces +z.
export const ONLOOKERS = [
  {
    model: 'Male_Child_01',
    position: [-7.95, 11.35],
    facing: -2,
    outfit: { coat: '#5a3a22', hat: 'knit', hatColor: '#7d1a1f', scarf: '#7d1a1f' },
  },
  {
    model: 'Female_Child_01',
    position: [-7.85, 10.45],
    facing: -1.35,
    outfit: {
      coat: '#2c3c58',
      skirt: '#2c3c58',
      hat: 'knit',
      hatColor: '#d8cdb2',
      trim: '#7d1a1f',
      scarf: '#d8cdb2',
    },
  },
  {
    model: 'Male_Adult_07',
    position: [7.55, -30.1],
    facing: -HALF_PI - 0.3,
    outfit: { coat: '#4a3322', hat: 'cap', hatColor: '#2a2622', scarf: '#8a7a4a' },
  },
  {
    model: 'Female_Adult_14',
    position: [5.75, -30.9],
    facing: HALF_PI + 0.2,
    outfit: { coat: '#3a3f4a', skirt: '#2a2e38', hat: 'bonnet', hatColor: '#2a2e38', furHem: true },
  },
  {
    model: 'Male_Child_01',
    position: [5.6, -30.1],
    facing: HALF_PI,
    outfit: { coat: '#2f4a3a', hat: 'cap', hatColor: '#4a3a2a', scarf: '#b9883a' },
  },
  {
    model: 'Female_Adult_09',
    position: [-7.9, -9.8],
    facing: -HALF_PI,
    outfit: {
      coat: '#5b4630',
      skirt: '#3f3022',
      hat: 'bonnet',
      hatColor: '#5a1a1e',
      longCape: true,
    },
  },
  {
    model: 'Male_Adult_05',
    position: [7.8, 2.9],
    facing: HALF_PI - 0.4,
    outfit: { coat: '#26302c', hat: 'top', scarf: '#d8cdb2' },
  },
  // On the church path
  {
    model: 'Male_Adult_13',
    position: [-4.9, -87.75],
    facing: -1.95,
    outfit: { coat: '#2b2624', hat: 'top', scarf: '#6d1a20' },
  },
  {
    model: 'Female_Adult_15',
    position: [-4.55, -86.95],
    facing: -1.8,
    outfit: { coat: '#1f3b32', skirt: '#1a3029', hat: 'bonnet', hatColor: '#1f3b32', furHem: true },
  },
  {
    model: 'Female_Child_01',
    position: [-4.1, -87.45],
    facing: -1.75,
    outfit: {
      coat: '#6a1b20',
      skirt: '#6a1b20',
      hat: 'bonnet',
      hatColor: '#6a1b20',
      furHem: true,
      trim: '#e6dfd0',
    },
  },
  {
    model: 'Male_Adult_05',
    position: [-6.7, -88],
    facing: 1.35,
    outfit: { coat: '#17171a', hat: 'top', scarf: '#d8cdb2' },
  },
  // Waiting on the cabin porch
  {
    model: 'Female_Adult_14',
    position: [-12.1, -219.65],
    facing: 0.95,
    outfit: {
      coat: '#5b4630',
      skirt: '#4a1518',
      hat: 'bonnet',
      hatColor: '#3f3022',
      longCape: true,
    },
  },
  {
    model: 'Male_Child_01',
    position: [-11, -220.55],
    facing: 0.8,
    outfit: { coat: '#2f4a3a', hat: 'knit', hatColor: '#7d1a1f', scarf: '#7d1a1f' },
  },
];
