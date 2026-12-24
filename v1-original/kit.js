// Geometry batching, procedural textures and shared shaders.
import * as THREE from 'three';

let seed = 1224;
export const rnd = (a = 1, b) => { seed = (seed * 16807) % 2147483647; const r = seed / 2147483647; return b === undefined ? r * a : a + r * (b - a); };
export const pick = a => a[Math.floor(rnd(a.length))];
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const hex = h => new THREE.Color(h);
export const T = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

// --- Canvas textures ---
export function canvasTex(w, h, draw, repeat = true, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const grey = v => `rgb(${v},${v},${v})`;
const brickTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#e9e2da'; g.fillRect(0, 0, w, h);
  const rows = 12, cols = 4, bh = h / rows, bw = w / cols;
  for (let r = 0; r < rows; r++) for (let c = -1; c < cols; c++) {
    const v = 150 + ((r * 37 + ((c + cols) % cols) * 53) % 11) * 7;
    g.fillStyle = `rgb(${v + 12},${v},${v - 4})`;
    g.fillRect(c * bw + (r % 2) * bw / 2 + 3, r * bh + 3, bw - 6, bh - 6);
  }
});
const boardTex = canvasTex(64, 512, (g, w, h) => {
  for (let i = 0; i < 6; i++) {
    const y = i * h / 6, gr = g.createLinearGradient(0, y, 0, y + h / 6);
    gr.addColorStop(0, grey(120)); gr.addColorStop(.12, grey(225)); gr.addColorStop(1, grey(255));
    g.fillStyle = gr; g.fillRect(0, y, w, h / 6 + 1);
  }
});
const stoneTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = grey(110); g.fillRect(0, 0, w, h);
  for (let r = 0; r < 5; r++) { let x = -(r % 2) * 40; let k = r; while (x < w) { const bw = 70 + (k * 47 % 60); const v = 165 + (k * 31 % 70); g.fillStyle = grey(v); g.beginPath(); g.roundRect(x + 4, r * h / 5 + 4, bw - 8, h / 5 - 8, 14); g.fill(); x += bw; k++; } }
});
const plankTex = canvasTex(512, 256, (g, w, h) => {
  for (let i = 0; i < 8; i++) { const v = 190 + (i * 43 % 60); g.fillStyle = grey(v); g.fillRect(i * 64, 0, 64, h); g.fillStyle = grey(80); g.fillRect(i * 64, 0, 3, h); g.strokeStyle = '#00000018'; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(i * 64 + 9 + k * 11, 0); g.lineTo(i * 64 + 7 + k * 11 + (k * i) % 5, h); g.stroke(); } }
});
const noiseTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = grey(128); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) { const x = rnd(w), y = rnd(h), r = rnd(3, 16), v = rnd() > .5 ? 255 : 0; for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, `rgba(${v},${v},${v},.13)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r); } }
}, true, false);

// Atlas: four sash windows across the top half, four shop displays below.
function drawWindows(g, w, h) {
  const warm = (x, y, ww, hh, a = '#fff0bd', b = '#f0a54a') => { const gr = g.createLinearGradient(0, y, 0, y + hh); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(x, y, ww, hh); };
  const tree = (cx, by, s) => { g.fillStyle = '#28492f'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(cx, by - s * (1 - i * .14)); g.lineTo(cx - s * (.14 + i * .085), by - s * (.68 - i * .2)); g.lineTo(cx + s * (.14 + i * .085), by - s * (.68 - i * .2)); g.fill(); } for (let i = 0; i < 16; i++) { g.fillStyle = ['#ff5a4a', '#ffe27a', '#fff', '#7fd0ff'][i % 4]; g.beginPath(); g.arc(cx + Math.sin(i * 2.4) * s * .06 * (i / 4 + 1), by - s * (.88 - i * .052), s * .022, 0, 7); g.fill(); } };
  for (let i = 0; i < 4; i++) {
    const x = i * 256; warm(x, 0, 256, 512);
    if (i === 1) tree(x + 128, 490, 380);
    if (i === 2) { g.fillStyle = '#7a3d1c66'; g.beginPath(); g.arc(x + 95, 300, 34, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + 95, 440, 70, 110, 0, 0, 7); g.fill(); }
    if (i === 3) for (const cx of [50, 128, 206]) { g.fillStyle = '#fffbe8'; g.fillRect(x + cx - 6, 400, 12, 70); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x + cx, 384, 8, 18, 0, 0, 7); g.fill(); }
    g.fillStyle = i === 2 ? '#b9433bcc' : '#fff4dfcc';
    for (const s of [0, 1]) { g.beginPath(); if (s) { g.moveTo(x + 256, 0); g.lineTo(x + 140, 0); g.quadraticCurveTo(x + 200, 220, x + 214, 512); g.lineTo(x + 256, 512); } else { g.moveTo(x, 0); g.lineTo(x + 116, 0); g.quadraticCurveTo(x + 56, 220, x + 42, 512); g.lineTo(x, 512); } g.fill(); }
    g.fillStyle = '#efe6d6'; g.fillRect(x + 122, 0, 12, 512); g.fillRect(x, 248, 256, 18); g.fillRect(x, 122, 256, 7); g.fillRect(x, 384, 256, 7);
  }
  const W = 512, H = 256, shelf = (x, y, y2) => { g.fillStyle = '#6b3b1a'; g.fillRect(x, y + y2, W, 9); };
  for (let i = 0; i < 4; i++) {
    const x = (i % 2) * W, y = 512 + (i >> 1) * H; warm(x, y, W, H, '#ffeeb8', '#eb9a40');
    shelf(x, y, 92); shelf(x, y, 224);
    if (i === 0) { // toys
      for (let k = 0; k < 6; k++) { g.fillStyle = ['#b3202f', '#2b5d8c', '#2f6b45'][k % 3]; g.fillRect(x + 26 + k * 82, y + 48, 38, 44); g.fillStyle = '#ffe9a8'; g.fillRect(x + 42 + k * 82, y + 48, 6, 44); }
      for (let k = 0; k < 3; k++) { const cx = x + 90 + k * 165, b = y + 224; g.fillStyle = '#7a4522'; g.beginPath(); g.arc(cx, b - 36, 30, 0, 7); g.arc(cx, b - 82, 22, 0, 7); g.arc(cx - 18, b - 102, 9, 0, 7); g.arc(cx + 18, b - 102, 9, 0, 7); g.fill(); g.fillStyle = '#b3202f'; g.fillRect(cx - 16, b - 64, 32, 8); }
      g.fillStyle = '#2b5d8c'; g.fillRect(x + 150, y + 186, 54, 26); g.fillStyle = '#b3202f'; g.fillRect(x + 312, y + 176, 48, 36); g.fillStyle = '#222'; for (const c of [162, 192, 324, 350]) { g.beginPath(); g.arc(x + c, y + 215, 8, 0, 7); g.fill(); }
    } else if (i === 1) { // bakery
      for (let k = 0; k < 9; k++) { g.fillStyle = k % 2 ? '#a85c22' : '#c57b32'; g.beginPath(); g.ellipse(x + 36 + k * 55, y + 74, 24, 17, 0, 0, 7); g.fill(); }
      for (let k = 0; k < 4; k++) { const cx = x + 74 + k * 122, b = y + 224; g.fillStyle = '#fff6ea'; g.fillRect(cx - 34, b - 34, 68, 34); g.fillRect(cx - 24, b - 62, 48, 28); g.fillStyle = ['#b3202f', '#2f6b45'][k % 2]; g.fillRect(cx - 34, b - 12, 68, 6); g.beginPath(); g.arc(cx, b - 68, 8, 0, 7); g.fill(); }
    } else if (i === 2) { // books and clocks
      for (let r = 0; r < 2; r++) { let bx = x + 8, k = r * 5; while (bx < x + W - 16) { const bw = 10 + k * 7 % 12, bh = 48 + k * 13 % 28; g.fillStyle = ['#7c2430', '#254f6b', '#2e5b3f', '#8a5a22', '#46335c'][k % 5]; g.fillRect(bx, y + (r ? 224 : 92) - bh, bw, bh); bx += bw + 2; k++; } }
      for (const cx of [130, 380]) { g.fillStyle = '#5a3015'; g.beginPath(); g.arc(x + cx, y + 168, 32, 0, 7); g.fill(); g.fillStyle = '#fffbe9'; g.beginPath(); g.arc(x + cx, y + 168, 25, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + cx, y + 150); g.lineTo(x + cx, y + 168); g.lineTo(x + cx + 12, y + 172); g.stroke(); }
    } else { // general goods with a small tree
      for (let k = 0; k < 10; k++) { g.fillStyle = ['#e8d9b8', '#96b0a0', '#c98a5a'][k % 3]; g.fillRect(x + 16 + k * 50, y + 44, 30, 48); g.fillStyle = '#5a3015'; g.fillRect(x + 16 + k * 50, y + 40, 30, 8); }
      tree(x + 256, y + 224, 130);
      for (const [cx, c] of [[90, '#b3202f'], [150, '#2b5d8c'], [350, '#2f6b45'], [420, '#b3202f']]) { g.fillStyle = c; g.fillRect(x + cx, y + 174, 52, 50); g.fillStyle = '#ffe9a8'; g.fillRect(x + cx + 22, y + 174, 8, 50); }
    }
    g.fillStyle = '#f3ead8'; for (const m of [166, 340]) g.fillRect(x + m, y, 7, H); g.fillRect(x, y + 30, W, 6);
  }
}
const winTex = canvasTex(1024, 1024, drawWindows, false);
export const sashUV = i => [i / 4 + .002, .502, .246, .496];
export const shopUV = i => [(i % 2) / 2 + .001, i < 2 ? .251 : .001, .498, .248];

const glassTex = canvasTex(256, 512, (g, w, h) => {
  g.fillStyle = '#1a1420'; g.fillRect(0, 0, w, h);
  const cols = ['#e4483f', '#2f7fd6', '#f5b638', '#3fa564', '#8d4fc4', '#ffdf8e'];
  for (let r = 0; r < 14; r++) for (let c = 0; c < 6; c++) { g.fillStyle = cols[(r * 5 + c * c + (c > 2 ? 5 - c : c)) % 6]; g.beginPath(); const x = c * w / 6, y = r * h / 14; g.moveTo(x + 3, y + 3); g.lineTo(x + w / 6 - 3, y + 3 + (c % 2) * 4); g.lineTo(x + w / 6 - 3, y + h / 14 - 3); g.lineTo(x + 3, y + h / 14 - 3 - (c % 2) * 4); g.fill(); }
  g.strokeStyle = '#1a1420'; g.lineWidth = 7; g.fillStyle = '#ffe9a6'; g.beginPath(); g.arc(w / 2, h * .3, 58, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#d7433b'; for (let k = 0; k < 8; k++) { g.beginPath(); g.ellipse(w / 2 + Math.cos(k * .785) * 32, h * .3 + Math.sin(k * .785) * 32, 17, 9, k * .785, 0, 7); g.fill(); }
  g.fillStyle = '#ffe9a6'; g.fillRect(w / 2 - 9, h * .5, 18, h * .36); g.fillRect(w / 2 - 42, h * .58, 84, 18);
}, false);

const SIGN_ROWS = 16;
export const signUV = i => [0, 1 - (i + 1) / SIGN_ROWS, 1, 1 / SIGN_ROWS];
const makeSignTex = names => canvasTex(1024, 2048, (g, w, h) => {
  const rh = h / SIGN_ROWS, cols = ['#173a33', '#5e1722', '#1c2f4a', '#3c2415'];
  names.forEach(([t, sub, c], i) => {
    const y = i * rh; g.fillStyle = cols[c]; g.fillRect(0, y, w, rh);
    g.strokeStyle = '#d9ab55'; g.lineWidth = 4; g.strokeRect(12, y + 11, w - 24, rh - 22);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f3cf80';
    g.font = `${sub ? 62 : 74}px "Goudy Bookletter 1911",Georgia,serif`; g.fillText(t, w / 2, y + (sub ? 50 : 66), w - 90);
    if (sub) { g.font = '30px "Goudy Bookletter 1911",Georgia,serif'; g.fillText(sub, w / 2, y + 98, w - 90); }
  });
}, false);

export const roadTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#a7b0c2'; g.fillRect(0, 0, w, h);
  for (let r = 0; r < 24; r++) for (let c = -1; c < 20; c++) { const v = 128 + ((r * 7 + ((c + 20) % 20) * 13) % 9) * 6; g.fillStyle = `rgba(${v - 4},${v + 2},${v + 18},.26)`; g.beginPath(); g.roundRect(c * 25.6 + (r % 2) * 12.8 + 2, r * h / 24 + 2, 21.6, h / 24 - 4, 7); g.fill(); }
  for (let i = 0; i < 260; i++) { const x = rnd(w), y = rnd(h), r = rnd(14, 60), k = Math.abs(x / w - .5) * 2; for (const oy of [0, h, -h]) { const gr = g.createRadialGradient(x, y + oy, 0, x, y + oy, r); gr.addColorStop(0, `rgba(232,239,250,${.12 + k * .5})`); gr.addColorStop(1, 'rgba(232,239,250,0)'); g.fillStyle = gr; g.fillRect(x - r, y + oy - r, 2 * r, 2 * r); } }
  for (const x of [.27, .37, .63, .73]) { g.strokeStyle = '#7f88a070'; g.lineWidth = 13; g.beginPath(); for (let y = 0; y <= h; y += 16) g.lineTo(x * w + Math.sin(y / h * 6.283) * 5, y); g.stroke(); g.strokeStyle = '#eef3fb90'; g.lineWidth = 4; g.beginPath(); for (let y = 0; y <= h; y += 16) g.lineTo(x * w + 10 + Math.sin(y / h * 6.283) * 5, y); g.stroke(); }
  g.globalCompositeOperation = 'destination-in'; const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#0000'); gr.addColorStop(.13, '#000'); gr.addColorStop(.87, '#000'); gr.addColorStop(1, '#0000'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
export const discTex = canvasTex(128, 128, (g, w) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(.25, '#ffffff90'); gr.addColorStop(.6, '#ffffff28'); gr.addColorStop(1, '#fff0'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }, false);

// --- Materials ---
const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, metalness: 0, ...o });
export const mats = {
  plain: std({ side: THREE.DoubleSide }), brick: std({ map: brickTex }), board: std({ map: boardTex }), stone: std({ map: stoneTex }), plank: std({ map: plankTex }),
  gloss: std({ roughness: .32, metalness: .15 }), brass: std({ roughness: .3, metalness: .85, emissive: 0x2a1c08 }),
  snow: std({ roughness: .96, bumpMap: noiseTex, bumpScale: 1.4 }),
  ice: std({ roughness: .12, metalness: .1, transparent: true, opacity: .86 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  win: new THREE.MeshBasicMaterial({ vertexColors: true, map: winTex }),
  glass: new THREE.MeshBasicMaterial({ vertexColors: true, map: glassTex, side: THREE.DoubleSide }),
  sign: std({ roughness: .6 }),
};
export function initSigns(names) { mats.sign.map = makeSignTex(names); mats.sign.emissiveMap = mats.sign.map; mats.sign.emissive.set(0x555555); }
export const SNOW = hex('#e9f0fb');
mats.snow.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;\nfloat h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float dd=length(vViewPosition); vec3 cell=floor(vWp*34.); float sp=h31(cell+floor(cameraPosition*1.5)*7.);
      totalEmissiveRadiance+=vec3(.8,.92,1.2)*step(.9965,sp)*(1.-smoothstep(5.,26.,dd))*.9;`);
};

// --- Geometry helpers ---
export function loft(secs, seg = 10, cap = true) {
  const pos = [], idx = [], P = secs.map(s => new THREE.Vector3(...s[0])), t = new THREE.Vector3(), side = new THREE.Vector3(), bin = new THREE.Vector3();
  secs.forEach((s, i) => {
    t.subVectors(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)]).normalize();
    side.set(1, 0, 0); if (Math.abs(t.x) > .85) side.set(0, 0, 1);
    side.addScaledVector(t, -side.dot(t)).normalize(); bin.crossVectors(t, side);
    for (let k = 0; k < seg; k++) { const a = k / seg * Math.PI * 2, c = Math.cos(a) * s[1], d = Math.sin(a) * (s[2] ?? s[1]); pos.push(P[i].x + side.x * c + bin.x * d, P[i].y + side.y * c + bin.y * d, P[i].z + side.z * c + bin.z * d); }
    if (i) for (let k = 0; k < seg; k++) { const a = (i - 1) * seg + k, b = (i - 1) * seg + (k + 1) % seg; idx.push(a, b, a + seg, b, b + seg, a + seg); }
  });
  if (cap) for (const e of [0, secs.length - 1]) { const n = pos.length / 3; pos.push(...secs[e][0]); for (let k = 0; k < seg; k++) { const a = e * seg + k, b = e * seg + (k + 1) % seg; e ? idx.push(a, b, n) : idx.push(b, a, n); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function gridGeo(nx, nz, f) {
  const pos = [], idx = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) pos.push(...f(i / nx, j / nz));
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const moundGeo = (w, d, h) => gridGeo(Math.max(6, Math.ceil(w * 1.3)), Math.max(5, Math.ceil(d * 1.3)), (u, v) => {
  const ease = t => Math.sin((t - .5) * Math.PI) * .5, x = lerp(u - .5, ease(u), .7), z = lerp(v - .5, ease(v), .7);
  const e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) * 2, 7)), .45) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z) * 2, 7)), .45);
  return [x * w, h * e * (.86 + .14 * Math.sin(x * w * 1.7 + d) * Math.cos(z * d * 1.3 + w)), z * d];
});
function boxGeo(w, h, d) {
  const p = [], n = [], uv = [], ix = [], X = w / 2, Z = d / 2;
  const f = (a, b, c, e, nn, U, V) => { const i = p.length / 3; p.push(...a, ...b, ...c, ...e); for (let k = 0; k < 4; k++) n.push(...nn); uv.push(0, 0, U, 0, U, V, 0, V); ix.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  f([-X, 0, Z], [X, 0, Z], [X, h, Z], [-X, h, Z], [0, 0, 1], w, h); f([X, 0, -Z], [-X, 0, -Z], [-X, h, -Z], [X, h, -Z], [0, 0, -1], w, h);
  f([X, 0, Z], [X, 0, -Z], [X, h, -Z], [X, h, Z], [1, 0, 0], d, h); f([-X, 0, -Z], [-X, 0, Z], [-X, h, Z], [-X, h, -Z], [-1, 0, 0], d, h);
  f([-X, h, Z], [X, h, Z], [X, h, -Z], [-X, h, -Z], [0, 1, 0], w, d); f([-X, 0, -Z], [X, 0, -Z], [X, 0, Z], [-X, 0, Z], [0, -1, 0], w, d);
  return raw(p, n, uv, ix);
}
export function raw(p, n, uv, ix) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); if (n) g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); else g.computeVertexNormals(); return g; }
export function prismGeo(w, rise, d) {
  const X = w / 2, Z = d / 2; const nl = Math.hypot(rise, Z);
  const p = [], n = [], uv = [], ix = [];
  for (const s of [1, -1]) { const i = p.length / 3; p.push(s * X, 0, s * Z, s * X, 0, -s * Z, s * X, rise, 0); n.push(s, 0, 0, s, 0, 0, s, 0, 0); uv.push(0, 0, d, 0, Z, rise); ix.push(i, i + 1, i + 2); }
  for (const s of [1, -1]) { const i = p.length / 3; p.push(-s * X, 0, s * Z, s * X, 0, s * Z, s * X, rise, 0, -s * X, rise, 0); for (let k = 0; k < 4; k++) n.push(0, Z / nl, s * rise / nl); uv.push(0, 0, w, 0, w, nl, 0, nl); ix.push(i, i + 1, i + 2, i, i + 2, i + 3); }
  return raw(p, n, uv, ix);
}
export function archGeo(w, h) {
  const s = new THREE.Shape(), r = w / 2; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI); s.lineTo(-r, 0);
  const g = new THREE.ShapeGeometry(s, 10), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / w + .5, u.getY(i) / h); return g;
}
const cache = {}; const memo = (k, f) => cache[k] ??= f();
const cylGeo = (rt, rb, h, n) => memo(`c${rt},${rb},${h},${n}`, () => new THREE.CylinderGeometry(rt, rb, h, n).translate(0, h / 2, 0));
const ballGeo = n => memo('b' + n, () => new THREE.SphereGeometry(1, n, Math.ceil(n * .7)));

const v = new THREE.Vector3(), nm = new THREE.Matrix3(), m4 = new THREE.Matrix4();
export class Batch {
  constructor() { this.g = {}; this.M = new THREE.Matrix4(); this.st = []; }
  in(m, f) { this.st.push(this.M.clone()); this.M.multiply(m); f(this); this.M = this.st.pop(); return this; }
  world(x = 0, y = 0, z = 0) { return new THREE.Vector3(x, y, z).applyMatrix4(this.M); }
  add(key, geo, col, m, uvRect) {
    const o = this.g[key] ??= { p: [], n: [], u: [], c: [], i: [], k: 0 }, P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv;
    m4.copy(this.M); if (m) m4.multiply(m); nm.getNormalMatrix(m4);
    const flip = m4.determinant() < 0; const c = typeof col === 'function' ? null : col.isColor ? col : hex(col);
    for (let i = 0; i < P.count; i++) {
      const lx = P.getX(i), ly = P.getY(i), lz = P.getZ(i), ny = N.getY(i);
      v.set(lx, ly, lz).applyMatrix4(m4); o.p.push(v.x, v.y, v.z);
      v.set(N.getX(i), ny, N.getZ(i)).applyMatrix3(nm).normalize(); o.n.push(v.x, v.y, v.z);
      const uu = U ? U.getX(i) : 0, vv = U ? U.getY(i) : 0; uvRect ? o.u.push(uvRect[0] + uu * uvRect[2], uvRect[1] + vv * uvRect[3]) : o.u.push(uu, vv);
      const q = c || col(lx, ly, lz, ny); o.c.push(q.r, q.g, q.b);
    }
    const ix = geo.index, n = ix ? ix.count : P.count;
    for (let i = 0; i < n; i += 3) { const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, d = ix ? ix.getX(i + 2) : i + 2; flip ? o.i.push(o.k + a, o.k + d, o.k + b) : o.i.push(o.k + a, o.k + b, o.k + d); }
    o.k += P.count; return this;
  }
  // y is the bottom of the shape throughout.
  box(key, col, w, h, d, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { return this.add(key, boxGeo(w, h, d), col, T(x, y, z, ry, rx, rz)); }
  cyl(key, col, rt, rb, h, x = 0, y = 0, z = 0, n = 8, ry = 0, rx = 0, rz = 0) { return this.add(key, cylGeo(rt, rb, h, n), col, T(x, y, z, ry, rx, rz)); }
  ball(key, col, r, x, y, z, sy = 1, sx = 1, sz = 1, n = 10) { return this.add(key, ballGeo(n), col, T(x, y, z, 0, 0, 0, r * sx, r * sy, r * sz)); }
  torus(key, col, R, r, x, y, z, rx = 0, ry = 0, n = 16, rz = 0, sy = 1) { return this.add(key, memo(`t${R},${r},${n}`, () => new THREE.TorusGeometry(R, r, 6, n)), col, T(x, y, z, ry, rx, rz, 1, sy, 1)); }
  loft(key, col, secs, seg, m) { return this.add(key, loft(secs, seg), col, m); }
  quad(key, col, w, h, x, y, z, uv, ry = 0, rx = 0) { return this.add(key, memo('q', () => new THREE.PlaneGeometry(1, 1).translate(0, .5, 0)), col, T(x, y, z, ry, rx, 0, w, h, 1), uv); }
  mound(w, d, h, x, y, z, ry = 0) { return this.add('snow', moundGeo(w, d, h), SNOW, T(x, y, z, ry)); }
  tube(key, col, pts, r, seg = 5) { return this.loft(key, col, pts.map(p => [p, r]), seg); }
  build(parent, cast = true, receive = true) {
    for (const k in this.g) {
      const o = this.g[k], g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); g.setIndex(o.i);
      const m = new THREE.Mesh(g, mats[k]), lit = !['glow', 'win', 'glass'].includes(k); m.castShadow = cast && lit && k !== 'ice'; m.receiveShadow = receive && lit; parent.add(m);
    }
    this.g = {}; return parent;
  }
}

// --- Points: twinkling bulbs, smoke, falling snow ---
export const clock = { value: 0 }, pxScale = { value: 800 };
export class Bulbs {
  constructor() { this.p = []; this.c = []; this.s = []; }
  add(x, y, z, col, size = .11, twinkle = 1) { const c = hex(col); this.p.push(x, y, z); this.c.push(c.r, c.g, c.b); this.s.push(size, rnd(6.28), twinkle); }
  build(parent) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(this.s, 3));
    const m = new THREE.ShaderMaterial({ uniforms: { t: clock, px: pxScale }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      vertexShader: `attribute vec3 s;uniform float t,px;varying vec3 vC;void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;float q=s.x*3.2*px/-m.z;gl_PointSize=clamp(q,1.6,60.);float fade=min(1.,q/1.6);vC=color*(1.+s.z*.45*sin(t*2.1+s.y*5.))*fade*exp(m.z*.004);}`,
      fragmentShader: `varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(.42,.12,r)*2.4+pow(max(0.,1.-r),2.5)*.55;gl_FragColor=vec4(vC*a,1.);}` });
    const o = new THREE.Points(g, m); parent.add(o); return o;
  }
}
export function smoke(parent, sources, per = 12) {
  const p = [], a = [];
  for (const s of sources) for (let i = 0; i < per; i++) { p.push(s.x, s.y, s.z); a.push(i / per + rnd(.04), rnd(6.28), s.k ?? 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('a', new THREE.Float32BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({ uniforms: { t: clock, px: pxScale, o: { value: 1 } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 a;uniform float t,px;varying float vA;void main(){float k=a.z;float g=fract(t*.075/max(k,.12)*.8+a.x);vec3 q=position+vec3(g*g*4.2+sin(t*.4+a.y+g*5.)*.35*g,g*7.5,-g*g*1.5+cos(t*.3+a.y)*.3*g)*k;vec4 m=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*m;gl_PointSize=(.5+g*3.1)*k*px/-m.z;vA=smoothstep(0.,.12,g)*(1.-g)*(1.-g);}`,
    fragmentShader: `varying float vA;uniform float o;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.62,.62,.76,smoothstep(1.,.1,r)*vA*.34*o);}` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; parent.add(o); return o;
}
export function snowfall(parent, n = 5200) {
  const p = [], a = []; for (let i = 0; i < n; i++) { p.push(rnd(70), rnd(34), rnd(70)); a.push(rnd(6.28), rnd(.5, 1.35)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('a', new THREE.Float32BufferAttribute(a, 2));
  const m = new THREE.ShaderMaterial({ uniforms: { t: clock, px: pxScale }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec2 a;uniform float t,px;varying float vA;void main(){vec3 b=vec3(70.,34.,70.);vec3 q=position+vec3(t*.55+sin(t*.7+a.x)*.7,-t*(1.05+a.y*.6),t*.2+cos(t*.6+a.x)*.7);q=mod(q-cameraPosition+b*.5,b)-b*.5+cameraPosition;vec4 m=viewMatrix*vec4(q,1.);gl_Position=projectionMatrix*m;float d=-m.z;gl_PointSize=clamp(.055*a.y*px/d,1.3,13.);vA=smoothstep(.6,2.5,d)*(1.-smoothstep(22.,35.,d));}`,
    fragmentShader: `varying float vA;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.93,.95,1.,smoothstep(1.,.25,r)*vA*.85);}` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; parent.add(o); return o;
}
