import { Ambience } from './Ambience.js';
import { Choir } from './Choir.js';
import { HarnessBells } from './HarnessBells.js';
import { Hooves } from './Hooves.js';
import { makeStreetEcho } from './buffers.js';
import { tollChurchBell } from './churchBell.js';
import { createGain } from './nodes.js';

const MASTER_VOLUME = 0.9;

/**
 * Everything you hear: recorded carols that swell as you near the singers, plus bells, hooves, wind and water.
 *
 * Browsers only allow sound after a click, so this is created when the ride begins.
 */
export class Sound {
  constructor(context) {
    this.context = context;
    this.master = createGain(context, MASTER_VOLUME);
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.ratio.value = 6;
    this.master.connect(limiter).connect(context.destination);

    this.echo = context.createConvolver();
    this.echo.buffer = makeStreetEcho(context);
    this.echo.connect(createGain(context, 0.42)).connect(this.master);

    // `this` gives each part its context, master and echo
    this.choir = new Choir(this);
    this.hooves = new Hooves(this);
    this.ambience = new Ambience(this);
    this.harnessBells = new HarnessBells(this);
  }

  /**
   * How long before a foot lands its sound has to start, in seconds, so that the two arrive together on slow outputs
   * such as wireless speakers.
   */
  get leadTime() {
    const latency = this.context.outputLatency || this.context.baseLatency || 0;
    return Math.min(0.3, Math.max(0, latency - 0.02));
  }

  tollChurchBell(volume, pan) {
    tollChurchBell(this, volume, pan);
  }

  setMuted(muted) {
    this.master.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, this.context.currentTime, 0.06);
  }

  pause() {
    this.context.suspend();
    this.choir.player.pause();
  }

  resume() {
    this.context.resume();
    this.choir.player.play().catch(() => {});
  }
}
