import { createGain } from './nodes.js';

// [file name, title shown on screen]
const CAROLS = [
  ['silent_night', 'Silent Night'],
  ['o_come_all_ye_faithful', 'I Saw Three Ships and O Come, All Ye Faithful'],
  ['joy_to_the_world', 'Joy to the World'],
  ['midnight_clear_deck_the_halls', 'It Came Upon a Midnight Clear and Deck the Halls'],
];

const PAUSE_BETWEEN_CAROLS = 2600; // milliseconds
const RETRY_DELAY = 4000; // milliseconds
const ANALYSER_SIZE = 1024; // samples

/**
 * Recorded carols, played one after another and placed where the singers stand.
 */
export class Choir {
  constructor({ context, master, echo }) {
    this.context = context;
    this.volume = createGain(context, 0);
    this.muffle = context.createBiquadFilter();
    this.muffle.frequency.value = 9000;
    this.muffle.Q.value = 0.3;
    this.panner = context.createStereoPanner();
    this.echoSend = createGain(context, 0.3);
    this.volume.connect(this.muffle).connect(this.panner).connect(master);
    this.panner.connect(this.echoSend).connect(echo);

    // The analyser sits before the volume, so mouths move however far away you are
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = ANALYSER_SIZE;
    this.samples = new Float32Array(ANALYSER_SIZE);
    this.loudness = 0;
    this.analyser.connect(this.volume);

    this.carolIndex = -1;
    this.player = new Audio();
    this.player.preload = 'auto';
    context.createMediaElementSource(this.player).connect(this.analyser);
    this.player.onended = () => setTimeout(() => this.playNext(), PAUSE_BETWEEN_CAROLS);
    this.player.onerror = () => setTimeout(() => this.playNext(), RETRY_DELAY);
  }

  /**
   * Title of the carol being sung, or an empty string before the first one.
   */
  get title() {
    return this.carolIndex < 0 ? '' : CAROLS[this.carolIndex][1];
  }

  playNext() {
    this.carolIndex = (this.carolIndex + 1) % CAROLS.length;
    this.player.src = `assets/sound/${CAROLS[this.carolIndex][0]}.mp3`;
    this.player.play().catch(() => {});
  }

  /**
   * How loudly the choir is singing right now, from 0 to 1. Call once per frame: each call smooths the last.
   */
  measureLoudness() {
    this.analyser.getFloatTimeDomainData(this.samples);
    let energy = 0;
    for (const sample of this.samples) {
      energy += sample * sample;
    }
    const loudness = Math.min(1, Math.sqrt(energy / ANALYSER_SIZE) * 7);
    this.loudness += (loudness - this.loudness) * 0.35;
    return this.loudness;
  }

  /**
   * Sets how the choir sounds from where you are. `cutoff` is in hertz, `pan` runs from -1 (left) to 1 (right).
   */
  mix(volume, cutoff, pan, echo) {
    const now = this.context.currentTime;
    this.volume.gain.setTargetAtTime(volume, now, 0.2);
    this.muffle.frequency.setTargetAtTime(cutoff, now, 0.2);
    this.panner.pan.setTargetAtTime(pan, now, 0.15);
    this.echoSend.gain.setTargetAtTime(echo, now, 0.2);
  }
}
