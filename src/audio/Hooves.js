import { createGain, playLoop } from './nodes.js';

const HOOF_SOUNDS = [
  { name: 'hoof_stone', cutoff: 2600, echo: 0.5 },
  { name: 'hoof_soft', cutoff: 5000, echo: 0.15 },
  { name: 'hoof_snow', cutoff: 8000, echo: 0.06 },
  { name: 'hoof_wood', cutoff: 6000, echo: 1.1 },
];
const BRIDGE_WHEELS = 'bridge_wheels';

const BEATS_PER_FILE = 8;
const IMPACT_OFFSET = 0.012; // seconds from the start of each recorded beat to its impact

// Fetched with the page, before there is an audio context, so the first step has a sound
const recordings = [...HOOF_SOUNDS.map(({ name }) => name), BRIDGE_WHEELS].map((name) => ({
  name,
  data: fetch(`assets/sound/${name}.wav`).then((response) =>
    response.ok ? response.arrayBuffer() : Promise.reject(response.status),
  ),
}));

// A missing recording leaves that sound out, and must not count as an unhandled error
recordings.forEach(({ data }) => data.catch(() => {}));

/**
 * Recorded single hoofbeats, and the carriage rolling over the boards of the bridge.
 */
export class Hooves {
  constructor({ context, master, echo }) {
    this.context = context;
    this.buffers = {};
    // Which of its two recorded steps each leg used last, 0 or 1
    this.lastStep = [0, 0, 0, 0];

    this.bridgeRumble = createGain(context, 0);
    this.bridgeRumble.connect(master);
    this.bridgeRumble.connect(echo);

    this.outputs = {};
    for (const sound of HOOF_SOUNDS) {
      const filter = context.createBiquadFilter();
      const echoSend = createGain(context, sound.echo);
      filter.frequency.value = sound.cutoff;
      filter.connect(master);
      filter.connect(echoSend).connect(echo);
      this.outputs[sound.name] = filter;
    }
    this.decodeRecordings();
  }

  decodeRecordings() {
    for (const { name, data } of recordings) {
      data
        // Decoding empties the array it is given, so hand over a copy
        .then((bytes) => this.context.decodeAudioData(bytes.slice(0)))
        .then((buffer) => {
          this.buffers[name] = buffer;
          if (name === BRIDGE_WHEELS) {
            playLoop(this.context, buffer, this.bridgeRumble);
          }
        })
        .catch(() => {});
    }
  }

  /**
   * Volume of the carriage rolling over the bridge boards.
   */
  setBridgeRumble(volume) {
    this.bridgeRumble.gain.setTargetAtTime(volume, this.context.currentTime, 0.18);
  }

  /**
   * Sounds one foot landing, `wait` seconds from now. Each leg alternates between two recorded steps of its own.
   *
   * `hardness` runs from 0 in the deep snow of the woods to 1 on the packed snow over the stones of Main Street.
   */
  step(volume, onWood, leg, wait, hardness) {
    const hindDelay = leg > 1 ? 0.009 : 0;
    const time = this.context.currentTime + 0.013 + Math.max(0, wait) + hindDelay;
    this.lastStep[leg] ^= 1;
    const beat = leg + 4 * this.lastStep[leg];
    const rate = 0.97 + Math.random() * 0.06;
    const loudness = volume * (0.9 + Math.random() * 0.2);
    if (onWood) {
      this.playBeat('hoof_wood', beat, loudness * 1.9, time, rate * 0.96);
      return;
    }
    this.playBeat('hoof_stone', beat, loudness * 1.5 * hardness, time, rate);
    this.playBeat('hoof_soft', (beat + 3) % BEATS_PER_FILE, loudness * 0.9, time, rate);
    this.playBeat(
      'hoof_snow',
      (beat + 5) % BEATS_PER_FILE,
      loudness * (1.1 - 0.7 * hardness),
      time,
      rate,
    );
  }

  playBeat(name, beat, volume, impactTime, rate) {
    const buffer = this.buffers[name];
    if (!buffer || volume < 0.001) {
      return;
    }
    const { context } = this;
    const source = context.createBufferSource();
    const gain = context.createGain();
    const beatLength = buffer.duration / BEATS_PER_FILE;
    const startTime = Math.max(context.currentTime, impactTime - IMPACT_OFFSET / rate);
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    source.connect(gain).connect(this.outputs[name]);
    source.start(startTime, beat * beatLength, beatLength - 0.002);
  }
}
