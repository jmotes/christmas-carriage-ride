// Everything heard is synthesised here: a four-part choir, bells, hooves, wind and fire.
// Notes read syllable/pitch/beats/chord. A chord holds until the next one; "~" carries a syllable on.
const SONGS = [
  { name: 'Deck the Halls', bpm: 126, lines: [
    'Deck/C5/1.5/F the/Bb4/.5 halls/A4/1 with/G4/1/C boughs/F4/1/F of/G4/1/C hol-/A4/1/F ly,/F4/1/Dm',
    'Fa/G4/.5/C7 la/A4/.5 la/Bb4/.5 la/G4/.5 la,/A4/1.5/F la/G4/.5/C la/F4/1/F la/E4/1/C7 la!/F4/2/F',
    "'Tis/C5/1.5/F the/Bb4/.5 sea-/A4/1 son/G4/1/C to/F4/1/F be/G4/1/C jol-/A4/1/F ly,/F4/1/Dm",
    'Fa/G4/.5/C7 la/A4/.5 la/Bb4/.5 la/G4/.5 la,/A4/1.5/F la/G4/.5/C la/F4/1/F la/E4/1/C7 la!/F4/2/F',
    'Don/G4/1.5/C we/A4/.5 now/Bb4/1/C7 our/G4/1 gay/A4/1.5/F ap-/Bb4/.5 par-/C5/1 el,/G4/1/C',
    'Fa/A4/.5/F la/B4/.5/G la,/C5/1/C la/D5/.5/Dm la/E5/.5 la,/F5/1 la/E5/1/C la/D5/1/G7 la!/C5/2/C',
    'Troll/C5/1.5/F the/Bb4/.5 an-/A4/1 cient/G4/1/C Yule-/F4/1/F tide/G4/1/C car-/A4/1/F ol,/F4/1/Dm',
    'Fa/D5/.5/Bb la/D5/.5 la/D5/.5 la/D5/.5 la,/C5/1.5/F la/Bb4/.5/C7 la/A4/1/F la/G4/1/C7 la!/F4/2.6/F'] },
  { name: 'Silent Night', bpm: 82, lines: [
    'Si-/G4/1.5/C ~/A4/.5 lent/G4/1 night,/E4/3 ho-/G4/1.5 ~/A4/.5 ly/G4/1 night,/E4/3',
    'All/D5/2/G7 is/D5/1 calm,/B4/3 all/C5/2/C is/C5/1 bright./G4/3',
    'Round/A4/2/F yon/A4/1 vir-/C5/1.5 ~/B4/.5 gin/A4/1 moth-/G4/1.5/C er/A4/.5 and/G4/1 child,/E4/3',
    'Ho-/A4/2/F ly/A4/1 In-/C5/1.5 fant/B4/.5 so/A4/1 ten-/G4/1.5/C der/A4/.5 and/G4/1 mild,/E4/3',
    'Sleep/D5/2/G7 in/D5/1 heav-/F5/1.5 en-/D5/.5 ly/B4/1 peace,/C5/3/C ~/E5/3',
    'Sleep/C5/1/C ~/G4/1 in/E4/1 heav-/G4/1.5/G7 en-/F4/.5 ly/D4/1 peace./C4/4.4/C'] },
  { name: 'Joy to the World', bpm: 98, lines: [
    'Joy/D5/1/D to/C#5/.75/A the/B4/.25/G world,/A4/1.5/D the/G4/.5/G Lord/F#4/1/D is/E4/1/A7 come!/D4/1.5/D',
    'Let/A4/.5/D earth/B4/1.5/G re-/B4/.5 ceive/C#5/1.5/A7 her/C#5/.5 King;/D5/1.5/D',
    'Let/D5/.5/D ev-/D5/.5 ~/C#5/.5 ery/B4/.5 ~/A4/.5 heart/A4/.75 ~/G4/.25 ~/F#4/.5 pre-/D5/.5 pare/D5/.5 ~/C#5/.5 him/B4/.5 ~/A4/.5 room,/A4/.75 ~/G4/.25 ~/F#4/.5',
    'And/F#4/.5/D heav\'n/F#4/.5 and/F#4/.5 na-/F#4/.5 ture/F#4/.25 ~/G4/.25 sing,/A4/1.5 and/G4/.25 ~/F#4/.25 heav\'n/E4/.5/A7 and/E4/.5 na-/E4/.5 ture/E4/.25 ~/F#4/.25 sing,/G4/1.5',
    'And/F#4/.25/D ~/E4/.25 heav-/D4/.5 en,/D5/1 and/B4/.5/G heav-/A4/.75/D ~/G4/.25 en,/F#4/.5 and/G4/.5/G na-/F#4/1/D ture/E4/1/A7 sing!/D4/2.6/D'] },
  { name: 'O Come, All Ye Faithful', bpm: 106, lines: [
    'O/G4/1/G come,/G4/2 all/D4/1 ye/G4/1 faith-/A4/2/D ful,/D4/2',
    'Joy-/B4/1/G ful/A4/1/D and/B4/1/G tri-/C5/1/C um-/B4/2/G phant,/A4/1/D',
    'O/G4/1/G come/G4/2/Em ye,/F#4/1/D O/E4/1/Em come/F#4/1/D ~/G4/1/G ye/A4/1/D to/B4/1/G Beth-/F#4/2/D le-/E4/1.5/A7 ~/D4/.5 hem./D4/3/D',
    'Come/D5/2/G and/C5/1/Am be-/B4/1/G hold/C5/2/Am him,/B4/2/G born/A4/1/D the/B4/1/G King/G4/1/Em of/A4/1/Am an-/F#4/1.5/D ~/E4/.5 gels;/D4/1',
    'O/G4/1/G come,/G4/1 let/F#4/1/D us/G4/1/G a-/A4/1/D dore/G4/2/G him,/D4/1',
    'O/B4/1/G come,/B4/1 let/A4/1/D us/B4/1/G a-/C5/1/C dore/B4/2/G him,/A4/1/D',
    'O/B4/1/G come,/C5/1/C let/B4/1/G us/A4/1/D a-/G4/1/Em dore/F#4/2/D him,/G4/1/G',
    'Christ/C5/1/C ~/B4/2/G the/A4/1.5/D7 ~/G4/.5 Lord!/G4/3.6/G'] },
];
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const acc = s => (s.includes('#') ? 1 : 0) - (s.slice(1).includes('b') ? 1 : 0);
const midi = s => PC[s[0]] + acc(s) + 12 * (+s.at(-1) + 1);
const hz = m => 440 * 2 ** ((m - 69) / 12);
function chordPcs(c) { const r = (PC[c[0]] + acc(c) + 12) % 12, m = c.includes('m'); const a = [r, (r + (m ? 3 : 4)) % 12, (r + 7) % 12]; if (c.endsWith('7')) a.push((r + 10) % 12); return a; }
const near = (pcs, target, lo, hi) => { let b = null; for (let n = lo; n <= hi; n++) if (pcs.includes(n % 12) && (b === null || Math.abs(n - target) < Math.abs(b - target))) b = n; return b; };

// Expand each song to timed notes with alto, tenor and bass voiced beneath the tune.
export const SCORE = SONGS.map(s => {
  let t = 0, chord = 'C', ten = 57, bas = 45; const beat = 60 / s.bpm, notes = [], lines = [];
  s.lines.forEach((ln, li) => {
    const syl = [];
    for (const tok of ln.split(' ')) {
      const [w, p, b, c] = tok.split('/');
      if (!p) { syl.push(w); continue; }
      if (c) chord = c; const pcs = chordPcs(chord), S = midi(p);
      let A = S - 3; while (!pcs.includes((A + 12) % 12)) A--;
      const lack = pcs.slice(0, 3).filter(q => q !== S % 12 && q !== A % 12);
      ten = near(lack.length ? lack : pcs, ten, 48, Math.min(64, A)) ?? near(pcs, ten, 48, 64); bas = near([pcs[0]], lerpI(bas, 45), 40, 53);
      const slur = w === '~'; if (!slur) syl.push(w);
      notes.push({ t, d: +b * beat, p: [S, A, ten, bas], w: slur ? null : w, line: li, k: syl.length - 1 }); t += +b * beat;
    }
    lines.push(syl); if (li % 2) { t += beat * .35; }
  });
  return { name: s.name, notes, lines, len: t };
});
function lerpI(a, b) { return Math.round(a * .6 + b * .4); }

const VOW = { a: [760, 1180, 2750], e: [520, 1780, 2560], i: [330, 2150, 2900], o: [460, 860, 2650], u: [340, 820, 2500] };
const vowel = w => { const s = (w || '').toLowerCase().replace(/[^a-z]/g, ''); if (/^(the|her)$/.test(s)) return 'e'; if (/igh|^my|^child|mild|^i|^night/.test(s)) return 'a'; if (/ee|ea(?!r|v)|ly$|ry$|^ye$|^be|^we$|peace/.test(s)) return 'i'; if (/oo|^to$|yu/.test(s)) return 'u'; const m = s.match(/[aeiou]/); return m ? m[0] : 'i'; };

export class Sound {
  constructor(ctx) {
    this.ctx = ctx; this.on = true; this.master = ctx.createGain(); this.master.gain.value = .85;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 7; lim.attack.value = .004; this.master.connect(lim).connect(ctx.destination);
    const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const e = Math.exp(-i / ctx.sampleRate * 2.6); lp += ((Math.random() * 2 - 1) - lp) * (.7 - .5 * i / len); d[i] = lp * e; } }
    this.rev = ctx.createConvolver(); this.rev.buffer = ir; const rg = ctx.createGain(); rg.gain.value = .5; this.rev.connect(rg).connect(this.master);
    const nb = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; this.nb = nb;
    this.choirBus = ctx.createGain(); this.choirBus.gain.value = 0; this.choirLP = ctx.createBiquadFilter(); this.choirLP.frequency.value = 8000; this.choirPan = ctx.createStereoPanner();
    this.choirBus.connect(this.choirLP).connect(this.choirPan).connect(this.master); this.wet = ctx.createGain(); this.wet.gain.value = .55; this.choirPan.connect(this.wet).connect(this.rev);
    this.parts = [0, 1, 2, 3].map(i => this.part(i)); this.vis = []; this.song = 0; this.i = 0; this.next = null;
    this.wind = this.loop('bandpass', 420, .6, .035); this.fire = this.loop('bandpass', 900, .5, 0);
    this.box = ctx.createGain(); this.box.gain.value = 0; this.box.connect(this.master); this.box.connect(this.rev); this.boxNext = 0;
  }
  noise(t, dur) { const s = this.ctx.createBufferSource(); s.buffer = this.nb; s.loop = true; s.start(t, Math.random() * 2.5); if (dur) s.stop(t + dur); return s; }
  loop(type, f, q, g) { const s = this.noise(0), b = this.ctx.createBiquadFilter(), a = this.ctx.createGain(); b.type = type; b.frequency.value = f; b.Q.value = q; a.gain.value = g; s.connect(b).connect(a).connect(this.master); return { b, a }; }
  part(i) {
    const c = this.ctx, src = c.createGain(), out = c.createGain(), amp = c.createGain(); src.gain.value = .3; amp.gain.value = 0; out.gain.value = [1.05, .72, .74, .9][i];
    const osc = [-8, -2, 4, 9].map((det, k) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 220; o.detune.value = det + (i - 1.5); const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 4.9 + k * .27 + i * .13; lg.gain.value = i === 3 ? 9 : 15; l.connect(lg).connect(o.detune); const g = c.createGain(); g.gain.value = .5; o.connect(g).connect(src); o.start(); l.start(k * .05); return o; });
    const breath = this.noise(0), bg = c.createGain(); bg.gain.value = .035; breath.connect(bg).connect(src);
    const tilt = c.createBiquadFilter(); tilt.type = 'lowpass'; tilt.frequency.value = 1500; tilt.Q.value = .3; src.connect(tilt);
    const body = c.createBiquadFilter(), bdg = c.createGain(); body.type = 'lowpass'; body.frequency.value = 620; bdg.gain.value = .42; tilt.connect(body).connect(bdg).connect(amp);
    const F = [0, 1, 2].map(k => { const f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.Q.value = [5, 8, 9][k]; g.gain.value = [1.7, 1.5, 1.5][k]; tilt.connect(f).connect(g).connect(amp); return f.frequency; });
    const pan = c.createStereoPanner(); pan.pan.value = [-.35, .35, -.15, .2][i]; amp.connect(out).connect(pan).connect(this.choirBus);
    return { osc, amp: amp.gain, F, k: i < 2 ? 1.13 : i === 2 ? 1 : .94 };
  }
  sing(n, t) {
    const v = VOW[vowel(n.w) || 'a'] || VOW.a;
    this.parts.forEach((p, i) => {
      const f = hz(n.p[i]), jit = Math.random() * .025;
      p.osc.forEach((o, k) => o.frequency.setTargetAtTime(f, t + jit + k * .006, .022));
      if (n.w) { p.F.forEach((q, k) => q.setTargetAtTime(v[k] * p.k, t + jit, .035)); p.amp.setTargetAtTime(.22, t - .055, .02); p.amp.setTargetAtTime(.95, t + jit, .05); }
      p.amp.setTargetAtTime(.74, t + n.d * .45, n.d * .3);
      if (n.end) p.amp.setTargetAtTime(0, t + n.d * .88, .09);
    });
    if (n.w) { const hiss = /^['"]?[^a-z]*(s|c(?!r|a|o)|j|ch|t|f|h|p|k)/i.exec(n.w); if (hiss) { const h = this.noise(t - .06, .11), b = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); b.type = 'bandpass'; b.frequency.value = /[sj]/i.test(hiss[1]) ? 6200 : 3400; b.Q.value = .8; g.gain.setValueAtTime(0, t - .06); g.gain.linearRampToValueAtTime(.05, t - .025); g.gain.linearRampToValueAtTime(0, t + .04); h.connect(b).connect(g).connect(this.choirBus); } }
  }
  // Queue notes slightly ahead of the clock; `vis` drives lyrics and moving mouths.
  tick() {
    const now = this.ctx.currentTime; this.next ??= { at: now + .6 };
    for (;;) {
      const s = SCORE[this.song], n = s.notes[this.i], t = this.next.at + n.t; if (t > now + .5) break;
      const nx = s.notes[this.i + 1]; if (t > now - .15) { this.sing({ ...n, end: !nx || nx.t > n.t + n.d + .02 }, Math.max(t, now + .06)); }
      this.vis.push({ t, d: n.d, n, s }); if (this.vis.length > 40) this.vis.shift();
      if (++this.i >= s.notes.length) { this.next = { at: this.next.at + s.len + 3.5 }; this.i = 0; this.song = (this.song + 1) % SCORE.length; }
    }
    if (this.box.gain.value > .004) { if (!this.boxAt || this.boxAt.base + SCORE[1].len + 3 < now) this.boxAt = { base: now + .4, i: 0 }; const N = SCORE[1].notes; while (this.boxAt.i < N.length && this.boxAt.base + N[this.boxAt.i].t * .92 < now + .5) { const n = N[this.boxAt.i++], t = this.boxAt.base + n.t * .92; if (t > now) { this.pluck(hz(n.p[0] + 12), t, .22); this.pluck(hz(n.p[2] + 12), t, .07); this.pluck(hz(n.p[1] + 12), t + n.d * .5, .06); } } }
  }
  current() { const now = this.ctx.currentTime; let r = null; for (const e of this.vis) if (now >= e.t && now < e.t + Math.max(e.d, .1) + .25) r = e; return r && { ...r, open: now < r.t + r.d * .9 }; }
  pluck(f, t, g) { for (const [m, a, d] of [[1, 1, 1.5], [3.01, .22, .5], [6.2, .08, .2]]) { const o = this.ctx.createOscillator(), e = this.ctx.createGain(); o.frequency.value = f * m; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g * a, t + .004); e.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(e).connect(this.box); o.start(t); o.stop(t + d); } }
  hoof(hard, vol) { const c = this.ctx, t = c.currentTime + .005, s = this.noise(t, .12), b = c.createBiquadFilter(), g = c.createGain(); b.type = 'bandpass'; b.frequency.value = (hard ? 950 : 380) * (.85 + Math.random() * .3); b.Q.value = hard ? 5 : 1.2; g.gain.setValueAtTime(vol * (hard ? 1.1 : .5), t); g.gain.exponentialRampToValueAtTime(.0008, t + (hard ? .07 : .11)); s.connect(b).connect(g).connect(this.master); if (hard) g.connect(this.rev); }
  jingle(vol, n = 3) { const c = this.ctx; for (let i = 0; i < n; i++) { const t = c.currentTime + .005 + Math.random() * .06, f = [3150, 3720, 4180, 4890, 5630][Math.floor(Math.random() * 5)]; for (const [m, a] of [[1, 1], [1.52, .5], [2.37, .25]]) { const o = c.createOscillator(), e = c.createGain(); o.frequency.value = f * m; e.gain.setValueAtTime(vol * a, t); e.gain.exponentialRampToValueAtTime(.00005, t + .16); o.connect(e).connect(this.master); o.start(t); o.stop(t + .18); } } }
  shake() { for (let k = 0; k < 7; k++) setTimeout(() => this.jingle(k % 2 ? .014 : .024, 5), k * 115); }
  toll(vol, pan) { const c = this.ctx, t = c.currentTime + .01, p = c.createStereoPanner(); p.pan.value = pan; p.connect(this.master); p.connect(this.rev); for (const [m, a, d] of [[.5, .5, 5], [1, .8, 4], [1.19, .5, 3], [1.5, .3, 2.6], [2, .6, 2.2], [2.52, .25, 1.4], [3.01, .2, 1], [4.1, .12, .6]]) { const o = c.createOscillator(), e = c.createGain(); o.frequency.value = 233 * m; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol * a, t + .006); e.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(e).connect(p); o.start(t); o.stop(t + d); } }
  crackle(v) { if (v < .01) return; const t = this.ctx.currentTime + .01, s = this.noise(t, .03), g = this.ctx.createGain(), b = this.ctx.createBiquadFilter(); b.type = 'highpass'; b.frequency.value = 1500; g.gain.setValueAtTime(v * Math.random(), t); g.gain.exponentialRampToValueAtTime(.0005, t + .025); s.connect(b).connect(g).connect(this.master); }
  mix(choir, lp, pan, box) { const t = this.ctx.currentTime; this.choirBus.gain.setTargetAtTime(choir, t, .15); this.choirLP.frequency.setTargetAtTime(lp, t, .15); this.choirPan.pan.setTargetAtTime(pan, t, .15); this.box.gain.setTargetAtTime(box, t, .3); }
  mute(m) { this.on = !m; this.master.gain.setTargetAtTime(m ? 0 : .85, this.ctx.currentTime, .06); }
}
