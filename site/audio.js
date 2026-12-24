// Recorded carols that swell as you near the singers, plus bells, hooves and wind.
export const CAROLS = [['silent_night', 'Silent Night'], ['o_come_all_ye_faithful', 'I Saw Three Ships and O Come, All Ye Faithful'], ['joy_to_the_world', 'Joy to the World'], ['midnight_clear_deck_the_halls', 'It Came Upon a Midnight Clear and Deck the Halls']];
// The bell recording has a beat of its own. Many short overlapping pieces of it, taken at random, make a steady shimmer with none.
const BELLS = .0633;
export function shimmer(ctx, src) {
  const sr = src.sampleRate, n = Math.floor(sr * 7), out = ctx.createBuffer(1, n, sr), o = out.getChannelData(0), d = src.getChannelData(0), len = Math.floor(sr * .42), room = Math.floor(sr * 7) - len, count = 7 * 34;
  for (let g = 0; g < count; g++) { const at = Math.floor((g + Math.random()) / count * n), from = Math.floor(sr * .3 + Math.random() * room), a = .5 + Math.random() * .5; for (let i = 0; i < len; i++) o[(at + i) % n] += (d[from + i] || 0) * a * Math.sin(Math.PI * i / len) ** 2; }
  let e = 0; for (const v of o) e += v * v; const k = .1 / Math.sqrt(e / n || 1); for (let i = 0; i < n; i++) o[i] *= k; return out;
}
// Recorded single hoofbeats, eight to a file, each with its impact 12 ms in. Fetched with the page so the first step has a sound.
const SETS = ['hoof_stone', 'hoof_soft', 'hoof_snow', 'hoof_wood', 'bridge_wheels'], files = SETS.map(n => fetch(`assets/sound/${n}.wav`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status))); files.forEach(f => f.catch(() => {}));
export class Sound {
  constructor(ctx) {
    this.ctx = ctx; const g = v => { const n = ctx.createGain(); n.gain.value = v; return n; }; this.master = g(.9); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -8; lim.ratio.value = 6; this.master.connect(lim).connect(ctx.destination);
    // Street echo: short, dull, with a couple of early slaps off the brick
    const len = Math.floor(ctx.sampleRate * 1.7), ir = ctx.createBuffer(2, len, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / ctx.sampleRate; lp += ((Math.random() * 2 - 1) - lp) * .32; d[i] = lp * Math.exp(-t * 4.2) * (t < .012 ? 0 : 1); } for (const t of [.031, .047, .072]) d[Math.floor((t + c * .006) * ctx.sampleRate)] += .5; }
    this.rev = ctx.createConvolver(); this.rev.buffer = ir; this.wetOut = g(.42); this.rev.connect(this.wetOut).connect(this.master);
    const nb = this.nb = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.bus = g(0); this.lp = ctx.createBiquadFilter(); this.lp.frequency.value = 9000; this.lp.Q.value = .3; this.pan = ctx.createStereoPanner(); this.send = g(.3); this.an = ctx.createAnalyser(); this.an.fftSize = 1024; this.buf = new Float32Array(1024); this.bus.connect(this.lp).connect(this.pan).connect(this.master); this.pan.connect(this.send).connect(this.rev);
    this.el = new Audio(); this.el.preload = 'auto'; ctx.createMediaElementSource(this.el).connect(this.an); this.an.connect(this.bus); this.i = -1; this.level = 0; this.el.onended = () => setTimeout(() => this.next(), 2600); this.el.onerror = () => setTimeout(() => this.next(), 4000);
    this.beats = {}; this.turn = [0, 0, 0, 0]; this.wheels = g(0); this.wheels.connect(this.master); this.wheels.connect(this.rev);
    this.out = {}; for (const [n, f, wet] of [['hoof_stone', 2600, .5], ['hoof_soft', 5000, .15], ['hoof_snow', 8000, .06], ['hoof_wood', 6000, 1.1]]) { const lp = ctx.createBiquadFilter(), w = g(wet); lp.frequency.value = f; lp.connect(this.master); lp.connect(w).connect(this.rev); this.out[n] = lp; }
    files.forEach((f, i) => f.then(b => ctx.decodeAudioData(b.slice(0))).then(b => { this.beats[SETS[i]] = b; if (i === 4) { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.wheels); s.start(); } }).catch(() => {}));
    this.wind = this.loop(420, .6, .03); this.creek = this.loop(1150, .5, 0); this.bells = null; this.bellGain = g(1); this.bed = g(0); this.swell = g(1); this.bed.connect(this.swell).connect(this.bellGain); this.bellGain.connect(this.master); this.bellGain.connect(this.rev); fetch('assets/sound/sleigh_bells.mp3').then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(b => { this.bells = b; const s = ctx.createBufferSource(); s.buffer = shimmer(ctx, b); s.loop = true; s.connect(this.bed); s.start(); }).catch(() => {});
  }
  next() { this.i = (this.i + 1) % CAROLS.length; this.el.src = `assets/sound/${CAROLS[this.i][0]}.mp3`; this.el.play().catch(() => {}); }
  get title() { return this.i < 0 ? '' : CAROLS[this.i][1]; }
  voice() { this.an.getFloatTimeDomainData(this.buf); let e = 0; for (const v of this.buf) e += v * v; const l = Math.min(1, Math.sqrt(e / 1024) * 7); this.level += (l - this.level) * .35; return this.level; }
  noise(t, dur) { const s = this.ctx.createBufferSource(); s.buffer = this.nb; s.loop = true; s.start(t, Math.random() * 2.5); if (dur) s.stop(t + dur); return s; }
  loop(f, q, g) { const s = this.noise(0), b = this.ctx.createBiquadFilter(), a = this.ctx.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; a.gain.value = g; s.connect(b).connect(a).connect(this.master); return { b, a }; }
  burst(f, q, v, d, type = 'bandpass', wet = 0, at = 0) { const c = this.ctx, t = Math.max(at, c.currentTime + .002), s = this.noise(t, d + .03), b = c.createBiquadFilter(), g = c.createGain(); b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .002); g.gain.exponentialRampToValueAtTime(.0004, t + d); s.connect(b).connect(g).connect(this.master); if (wet) g.connect(this.rev); }
  // How long before a foot lands its sound has to start, so that the two arrive together on slow outputs such as wireless speakers
  get lead() { return Math.min(.3, Math.max(0, (this.ctx.outputLatency || this.ctx.baseLatency || 0) - .02)); }
  // The carriage rolling over the bridge boards
  rumble(k) { this.wheels.gain.setTargetAtTime(k, this.ctx.currentTime, .18); }
  beat(set, k, v, t, rate) { const b = this.beats[set]; if (!b || v < .001) return; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), len = b.duration / 8, early = .012 / rate, at = Math.max(c.currentTime, t - early); s.buffer = b; s.playbackRate.value = rate; g.gain.value = v; s.connect(g).connect(this.out[set]); s.start(at, k * len, len - .002); }
  // One foot landing, `wait` seconds from now. Each leg alternates between two recorded steps of its own. `hard` runs from 0 in the
  // deep snow of the woods to 1 on the packed snow over the stones of Main Street.
  hoof(v, wood, leg, wait, hard) {
    const t = this.ctx.currentTime + .013 + Math.max(0, wait) + (leg > 1 ? .009 : 0), k = leg + 4 * (this.turn[leg] ^= 1), rate = .97 + Math.random() * .06, a = v * (.9 + Math.random() * .2);
    if (wood) { this.beat('hoof_wood', k, a * 1.9, t, rate * .96); return; }
    this.beat('hoof_stone', k, a * 1.5 * hard, t, rate); this.beat('hoof_soft', (k + 3) % 8, a * .9, t, rate); this.beat('hoof_snow', (k + 5) % 8, a * (1.1 - .7 * hard), t, rate);
  }
  // The harness bells shimmer while the horse moves, and swell a little with each footfall
  roll(speed) { this.bed.gain.setTargetAtTime(Math.min(1, speed / 4.6) ** .8 * BELLS, this.ctx.currentTime, .25); }
  jingle(k, wait) { const t = this.ctx.currentTime + .003 + Math.max(0, wait), p = this.swell.gain; p.setTargetAtTime(1 + k, t, .025); p.setTargetAtTime(1, t + .07, .09); }
  shake() { if (!this.bells) return; const c = this.ctx, t = c.currentTime + .005, b = c.createBufferSource(), g = c.createGain(); b.buffer = this.bells; g.gain.setValueAtTime(.437, t); g.gain.setValueAtTime(.437, t + .9); g.gain.linearRampToValueAtTime(0, t + 1.7); b.connect(g).connect(this.bellGain); b.start(t, 3.86, 1.8); }
  toll(v, pan) { const c = this.ctx, t = c.currentTime + .01, p = c.createStereoPanner(); p.pan.value = pan; p.connect(this.rev); const d0 = c.createGain(); d0.gain.value = .35; p.connect(d0).connect(this.master); for (const [m, a, d] of [[.5, .5, 5], [1, .8, 4], [1.19, .5, 3], [1.5, .3, 2.6], [2, .6, 2.2], [2.52, .25, 1.4], [3.01, .2, 1]]) { const o = c.createOscillator(), e = c.createGain(); o.frequency.value = 196 * m; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(v * a, t + .006); e.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(e).connect(p); o.start(t); o.stop(t + d); } }
  mix(v, lp, pan, wet) { const t = this.ctx.currentTime; this.bus.gain.setTargetAtTime(v, t, .2); this.lp.frequency.setTargetAtTime(lp, t, .2); this.pan.pan.setTargetAtTime(pan, t, .15); this.send.gain.setTargetAtTime(wet, t, .2); }
  mute(m) { this.master.gain.setTargetAtTime(m ? 0 : .9, this.ctx.currentTime, .06); }
}
