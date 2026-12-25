import { bakeBoughs } from './boughs.js';
import { bakeCarols } from './carols.js';
import { bakeHorse, bakeMoves, bakePeople } from './characters.js';
import { bakeHoofbeats } from './hoofbeats.js';
import { bakeProps } from './props.js';
import { bakeTextures } from './textures.js';

const STEPS = {
  Textures: bakeTextures,
  Boughs: bakeBoughs,
  Horse: bakeHorse,
  People: bakePeople,
  Movements: bakeMoves,
  Props: bakeProps,
  Carols: bakeCarols,
  Hoofbeats: bakeHoofbeats,
};

const log = document.querySelector('#log');
const buttons = document.querySelector('#steps');

async function run(name) {
  log.append(`${name}: working…\n`);
  try {
    const saved = await STEPS[name]();
    log.append(...saved.map((line) => `  ${line}\n`), `${name}: done\n\n`);
  } catch (error) {
    log.append(`${name}: ${error.message}\n\n`);
    throw error;
  }
}

for (const name of Object.keys(STEPS)) {
  const button = document.createElement('button');
  button.textContent = name;
  button.onclick = async () => {
    button.disabled = true;
    await run(name).finally(() => (button.disabled = false));
  };
  buttons.append(button);
}
