import { makeWhiteNoise } from './buffers.js';

const CRACKLE_SECONDS = 0.03;

/**
 * Wind, running water and a crackling fire, all shaped from the same white noise.
 */
export class Ambience {
  constructor({ context, master }) {
    this.context = context;
    this.master = master;
    this.whiteNoise = makeWhiteNoise(context);
    this.wind = this.startNoiseLoop(420, 0.6, 0.03);
    this.creek = this.startNoiseLoop(1150, 0.5, 0);
  }

  /**
   * Starts endless noise around `frequency` hertz. A higher `resonance` keeps a narrower band of it.
   */
  startNoiseLoop(frequency, resonance, volume) {
    const source = this.startNoise(0);
    const filter = this.createBandpass(frequency, resonance);
    const gain = this.context.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(this.master);
    return { filter, gain };
  }

  startNoise(time) {
    const source = this.context.createBufferSource();
    source.buffer = this.whiteNoise;
    source.loop = true;
    source.start(time, Math.random() * 2.5);
    return source;
  }

  createBandpass(frequency, resonance) {
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = resonance;
    return filter;
  }

  setWind(volume, frequency) {
    const now = this.context.currentTime;
    this.wind.gain.gain.setTargetAtTime(volume, now, 0.5);
    this.wind.filter.frequency.setTargetAtTime(frequency, now, 0.6);
  }

  setCreek(volume, frequency) {
    const now = this.context.currentTime;
    this.creek.gain.gain.setTargetAtTime(volume, now, 0.3);
    this.creek.filter.frequency.setTargetAtTime(frequency, now, 0.2);
  }

  /**
   * One short snap of burning wood.
   */
  crackle(volume) {
    const frequency = 1800 + Math.random() * 2600;
    const time = this.context.currentTime + 0.002;
    const source = this.startNoise(time);
    source.stop(time + (CRACKLE_SECONDS + 0.03));
    const filter = this.createBandpass(frequency, 3);
    const envelope = this.context.createGain();
    envelope.gain.setValueAtTime(0, time);
    envelope.gain.linearRampToValueAtTime(volume, time + 0.002);
    envelope.gain.exponentialRampToValueAtTime(0.0004, time + CRACKLE_SECONDS);
    source.connect(filter).connect(envelope).connect(this.master);
  }
}
