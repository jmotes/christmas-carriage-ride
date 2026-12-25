import { makeBellShimmer } from './buffers.js';
import { createGain, playLoop } from './nodes.js';

const SHIMMER_VOLUME = 0.0633;
const FULL_SPEED = 4.6; // meters per second

// The part of the recording heard when the driver shakes the bells
const SHAKE_VOLUME = 0.437;
const SHAKE_OFFSET = 3.86; // seconds
const SHAKE_LENGTH = 1.8; // seconds

/**
 * Bells on the harness: a steady shimmer while the horse moves, and a shake on demand.
 */
export class HarnessBells {
  constructor({ context, master, echo }) {
    this.context = context;
    this.recording = null;
    this.output = createGain(context, 1);
    this.shimmer = createGain(context, 0);
    this.swell = createGain(context, 1);
    this.shimmer.connect(this.swell).connect(this.output);
    this.output.connect(master);
    this.output.connect(echo);
    fetch('assets/sound/sleigh_bells.mp3')
      .then((response) => response.arrayBuffer())
      .then((bytes) => context.decodeAudioData(bytes))
      .then((recording) => {
        this.recording = recording;
        playLoop(context, makeBellShimmer(context, recording), this.shimmer);
      })
      .catch(() => {});
  }

  /**
   * Sets the shimmer for a horse moving at `speed` meters per second.
   */
  setSpeed(speed) {
    this.shimmer.gain.setTargetAtTime(
      Math.min(1, speed / FULL_SPEED) ** 0.8 * SHIMMER_VOLUME,
      this.context.currentTime,
      0.25,
    );
  }

  /**
   * Swells the shimmer briefly for a footfall `wait` seconds from now.
   */
  jingle(strength, wait) {
    const time = this.context.currentTime + 0.003 + Math.max(0, wait);
    const { gain } = this.swell;
    gain.setTargetAtTime(1 + strength, time, 0.025);
    gain.setTargetAtTime(1, time + 0.07, 0.09);
  }

  shake() {
    if (!this.recording) {
      return;
    }
    const time = this.context.currentTime + 0.005;
    const source = this.context.createBufferSource();
    const fade = this.context.createGain();
    source.buffer = this.recording;
    fade.gain.setValueAtTime(SHAKE_VOLUME, time);
    fade.gain.setValueAtTime(SHAKE_VOLUME, time + 0.9);
    fade.gain.linearRampToValueAtTime(0, time + 1.7);
    source.connect(fade).connect(this.output);
    source.start(time, SHAKE_OFFSET, SHAKE_LENGTH);
  }
}
