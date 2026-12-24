// Cuts single hoofbeats out of the raw recordings and saves them as one sound file per surface. Run in a page on the dev server.
const SR = 32000, N = 8, OUT = {};
const load = async n => (await new OfflineAudioContext(1, 1, SR).decodeAudioData(await (await fetch(`/assets-raw/hooves/${n}.mp3`)).arrayBuffer()));
async function filt(buf, chain) { const o = new OfflineAudioContext(1, buf.length, SR), s = o.createBufferSource(); s.buffer = buf; let n = s; for (const [type, f, q = .7, gain = 0] of chain) { const b = o.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; n.connect(b); n = b; } n.connect(o.destination); s.start(); return (await o.startRendering()).getChannelData(0); }
const H = 64, envOf = d => { const e = new Float32Array(Math.floor(d.length / H)); for (let i = 0; i < e.length; i++) { let m = 0; for (let k = 0; k < H; k++) m = Math.max(m, Math.abs(d[i * H + k])); e[i] = m; } return e; };
const ms = t => Math.round(t / 1000 * SR / H), maxIn = (e, a, b) => { let m = 0; for (let i = Math.max(0, a); i < Math.min(e.length, b); i++) m = Math.max(m, e[i]); return m; };
function pick(d, { from = 0, to = 1e9, len, gap }) {
  const e = envOf(d), c = []; for (let i = ms(from * 1000) + ms(90); i < Math.min(e.length - ms(len + 60), ms(to * 1000)); i++) {
    if (e[i] < 1.6 * maxIn(e, i - ms(12), i - 1) || e[i] < .02) continue; const pk = maxIn(e, i, i + ms(25)), pre = maxIn(e, i - ms(80), i - ms(4)) / pk, late = maxIn(e, i + ms(gap), i + ms(len)) / pk, tail = maxIn(e, i + ms(len * .85), i + ms(len)) / pk; if (pre < .5) c.push({ i, pk, score: pre * 1.4 + late + tail * .6 }); }
  c.sort((a, b) => a.score - b.score); const got = []; for (const x of c) { if (got.some(y => Math.abs(y.i - x.i) < ms(len))) continue; got.push(x); if (got.length >= 22) break; } return got;
}
// Of the cleanest steps, keep those most alike in tone, so no single one sticks out
function tone(d, at) { const bands = [120, 240, 480, 960, 1900, 3800, 7600], n = 2048; return bands.map(f => { let re = 0, im = 0, p = 0; for (const m of [.8, 1, 1.25]) { re = im = 0; for (let i = 0; i < n; i++) { const a = 2 * Math.PI * f * m * i / SR, w = .5 - .5 * Math.cos(2 * Math.PI * i / n); re += (d[at + i] || 0) * w * Math.cos(a); im += (d[at + i] || 0) * w * Math.sin(a); } p += re * re + im * im; } return Math.log(p + 1e-9); }); }
function cut(d, list, len, skip = 2) {
  const T = list.map(x => { const t = tone(d, x.i * H - 64), m = t.reduce((a, b) => a + b) / t.length; return t.map(v => v - m); }), med = T[0].map((_, k) => T.map(t => t[k]).sort((a, b) => a - b)[T.length >> 1]);
  const keep = list.map((x, i) => ({ ...x, off: x.score * 4 + Math.sqrt(T[i].reduce((a, v, k) => a + (v - med[k]) ** 2, 0) / 7) })).sort((a, b) => a.off - b.off).slice(0, N), n = Math.round(len / 1000 * SR), pre = Math.round(.012 * SR);
  return keep.map(x => { const o = new Float32Array(n); let hit = x.i * H, m = 0; for (let i = x.i * H; i < x.i * H + SR * .045; i++) if (Math.abs(d[i]) > m) { m = Math.abs(d[i]); hit = i; }
    // Fade out before a second hoof can be heard
    const s = hit - pre, e2 = envOf(d.subarray(s, s + n)); let end = n; for (let i = ms(62); i < e2.length; i++) if (e2[i] > .3 * m && e2[i] > 1.7 * maxIn(e2, i - ms(14), i - 1)) { end = i * H - Math.round(.004 * SR); break; } let e = 0; for (let i = 0; i < n; i++) { const t = Math.min(1, i / end); o[i] = (d[s + i] || 0) * Math.min(1, i / (pre * .7)) * (t < .3 ? 1 : Math.cos((t - .3) / .7 * Math.PI / 2) ** 2); if (i < SR * .09) e += o[i] ** 2; } const k = .13 / Math.sqrt(e / (SR * .09)); let p = 0; for (let i = 0; i < n; i++) { o[i] *= k; p = Math.max(p, Math.abs(o[i])); } if (p > .95) for (let i = 0; i < n; i++) o[i] *= .95 / p; return { o, at: +(x.i * H / SR).toFixed(2), score: +x.score.toFixed(2), peak: +Math.min(p, .95).toFixed(2) }; });
}
function wav(d) { const v = new DataView(new ArrayBuffer(44 + d.length * 2)), s = (p, t) => [...t].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, d.length * 2, true); d.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true)); return v.buffer; }
const save = async (n, d) => { OUT[n] = d; return (await fetch(`/site/assets/sound/${n}.wav`, { method: 'PUT', body: wav(d) })).status; };
const SETS = {
  snow: { src: 'sleigh_snow', chain: [['highpass', 260, .7], ['highpass', 200, .7], ['lowpass', 9000]], len: 230, gap: 130 },
  stone: { src: 'stone_slow', chain: [['highpass', 110], ['lowpass', 8000]], len: 260, gap: 150 },
  wood: { src: 'wooden_bridge', chain: [['highpass', 65]], len: 250, gap: 150 },
  soft: { src: 'foley_walk', chain: [['highpass', 60], ['lowpass', 7000]], len: 230, gap: 130 },
};
async function buildHooves(only) {
  const rep = {}; await Promise.all(Object.entries(SETS).filter(([k]) => !only || only.includes(k)).map(async ([k, c]) => { const d = await filt(await load(c.src), c.chain), s = cut(d, pick(d, c), c.len), n = s[0].o.length, all = new Float32Array(n * s.length); s.forEach((x, i) => all.set(x.o, i * n)); rep[k] = [await save('hoof_' + k, all), s.map(x => [x.at, x.score, x.peak])]; }));
  // Wheels on the bridge: a stretch of the buggy recording, folded over itself so that it loops
  const d = await filt(await load('covered_bridge'), [['highpass', 55], ['lowpass', 7000]]), n = SR * 7, f = SR * 1.2, o = new Float32Array(n), a = SR * 11; let e = 0; for (let i = 0; i < n; i++) { const w = Math.min(1, i / f); o[i] = d[a + i] * Math.sqrt(w) + (i < f ? d[a + n + i] * Math.sqrt(1 - w) : 0); e += o[i] ** 2; } const k = .12 / Math.sqrt(e / n); for (let i = 0; i < n; i++) o[i] *= k; rep.wheels = await save('bridge_wheels', o); return rep;
}
window.buildHooves = buildHooves; window.HOOF = OUT;
