// Scene, driving, camera and interface.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clock, pxScale, clamp, lerp, smooth, canvasTex, smoke, hex, discTex } from './kit.js';
import { horse, carriage } from './props.js';
import { Bulbs } from './kit.js';
import { buildWorld, roadX, roadY, roadPsi, limit, ground, STOPS, END } from './world.js';
import { Sound } from './audio.js';

const $ = i => document.getElementById(i), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
$('route').insertAdjacentHTML('beforeend', STOPS.map(([n], i) => `<button id="stop${i}">${n}</button>`).join(''));
await Promise.race([Promise.all([document.fonts.load('62px "Goudy Bookletter 1911"'), document.fonts.ready]), new Promise(r => setTimeout(r, 2500))]).catch(() => {});

let gl; try { gl = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' }); } catch { $('go').textContent = 'This browser cannot show 3D'; throw new Error('WebGL unavailable'); }
gl.shadowMap.enabled = true; gl.shadowMap.autoUpdate = false; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(52, 1, .1, 1400);
scene.fog = new THREE.FogExp2(hex('#3d4576'), .0062);

// --- Sky, moon, stars, far hills ---
const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  void main(){vec3 v=normalize(d);float y=max(v.y,0.);float west=pow(max(dot(normalize(vec3(v.x,0.,v.z)),vec3(-.28,0.,-.96)),0.),2.2);
  vec3 c=mix(vec3(.085,.105,.27),vec3(.012,.022,.085),smoothstep(.0,.6,y));c=mix(c,vec3(.33,.19,.36),west*exp(-y*6.5)*.95);c=mix(c,vec3(.98,.42,.25),west*exp(-y*15.)*.85);
  vec2 q=v.xz/(y+.16);float cl=n(q*1.6)*.55+n(q*3.7)*.3+n(q*8.)*.15;c=mix(c,mix(vec3(.1,.12,.27),vec3(.9,.42,.36),west*exp(-y*4.)),smoothstep(.5,.85,cl)*smoothstep(.02,.16,y)*.5);gl_FragColor=vec4(c,1.);}` })); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
{ const p = []; for (let i = 0; i < 900; i++) { const a = Math.random() * 6.283, y = .12 + Math.random() * .88, r = Math.sqrt(1 - y * y); p.push(Math.cos(a) * r * 900, y * 900, Math.sin(a) * r * 900); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); sky.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.7, sizeAttenuation: false, fog: false, transparent: true, opacity: .8, depthWrite: false }))); }
const moonDir = new THREE.Vector3(.33, .235, -.9).normalize();
const moonTex = canvasTex(256, 256, g => { const h = g.createRadialGradient(128, 128, 30, 128, 128, 128); h.addColorStop(0, '#fdf3d890'); h.addColorStop(.18, '#dfd9f048'); h.addColorStop(.45, '#c9d3ff16'); h.addColorStop(.75, '#c9d3ff06'); h.addColorStop(1, '#c9d3ff00'); g.fillStyle = h; g.fillRect(0, 0, 256, 256); g.fillStyle = '#fff6df'; g.beginPath(); g.arc(128, 128, 38, 0, 7); g.fill(); g.fillStyle = '#d9cfbb70'; for (const [x, y, r] of [[116, 118, 9], [138, 110, 6], [134, 136, 11], [112, 142, 6]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }, false);
const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, fog: false, depthWrite: false, color: new THREE.Color(.92, .9, .88) })); moon.scale.setScalar(215); moon.position.copy(moonDir).multiplyScalar(880); moon.renderOrder = -9; sky.add(moon);
const santaTex = canvasTex(512, 128, g => { g.fillStyle = g.strokeStyle = '#0b1024'; g.lineWidth = 3; for (let i = 0; i < 4; i++) { const x = 60 + i * 74, y = 44 + i * 7; g.beginPath(); g.ellipse(x, y, 20, 8, .12, 0, 7); g.fill(); g.beginPath(); g.ellipse(x - 22, y - 13, 9, 5, -.5, 0, 7); g.fill(); for (const [a, b, c, d] of [[-14, 4, -30, 16], [-10, 5, -20, 22], [14, 5, 26, 18], [10, 5, 30, 10], [-22, -17, -26, -32], [-18, -17, -14, -32], [-16, -6, -20, -14]]) { g.beginPath(); g.moveTo(x + a, y + b); g.lineTo(x + c, y + d); g.stroke(); } } g.beginPath(); g.moveTo(80, 48); g.lineTo(380, 80); g.stroke(); g.beginPath(); g.moveTo(370, 66); g.quadraticCurveTo(392, 92, 430, 88); g.quadraticCurveTo(462, 84, 462, 46); g.quadraticCurveTo(470, 104, 440, 104); g.lineTo(380, 104); g.quadraticCurveTo(360, 100, 370, 66); g.fill(); g.beginPath(); g.arc(404, 66, 15, 0, 7); g.arc(402, 46, 8, 0, 7); g.arc(440, 64, 21, 0, 7); g.fill(); }, false);
const santa = new THREE.Sprite(new THREE.SpriteMaterial({ map: santaTex, fog: false, transparent: true, depthWrite: false })); santa.scale.set(84, 21, 1); santa.visible = false; santa.renderOrder = -8; sky.add(santa); let santaT = -1;
for (const [R, base, amp, c, s] of [[620, -8, 64, '#3a4170', 3], [470, -14, 40, '#4a5486', 7]]) { const p = [], ix = [], cc = [], A = hex(c), B = hex('#8d8fb8'); for (let i = 0; i <= 150; i++) { const a = i / 150 * 6.283, q = a * s, h = base + amp * (.55 + .28 * Math.sin(q) + .2 * Math.sin(q * 2.7 + 1) + .1 * Math.sin(q * 6.3)); p.push(Math.cos(a) * R, -50, Math.sin(a) * R, Math.cos(a) * R, h, Math.sin(a) * R); cc.push(A.r, A.g, A.b, ...A.clone().lerp(B, clamp(h / 90, 0, .7)).toArray()); if (i) { const k = i * 2 - 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = -5; sky.add(m); }

// --- Lights ---
scene.add(new THREE.HemisphereLight(0x7f90de, 0x55557e, 1.05));
const key = new THREE.DirectionalLight(0xaebfff, 1.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .05; Object.assign(key.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 220 }); scene.add(key, key.target);
const fill = new THREE.DirectionalLight(0xff9c78, .32); fill.position.set(-.3, .25, .9); scene.add(fill);
const pool = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xff9238, 0, 20, 1.6); scene.add(l); return l; });

// --- Town, horse and carriage ---
const world = buildWorld(scene), nag = horse(), car = carriage(Bulbs); scene.add(nag.g, car.g);
const carLight = new THREE.PointLight(0xff9238, 5, 12, 1.7); carLight.position.set(0, 1.9, -1.6); car.g.add(carLight);
const breath = smoke(nag.head, [{ x: 0, y: .42, z: -1.0, k: .13 }], 10);
const rein = [-1, 1].map(() => { const l = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(39), 3)), new THREE.LineBasicMaterial({ color: 0x2a1710 })); l.frustumCulled = false; scene.add(l); return l; });

const s = { z: 6, x: 1.5, h: 0, ch: 0, v: 0, ph: 0, steer: 0 }; let playing = false, ended = false, seat = false, yaw = 0, pitch = 0, dragAt = -9, snd = null, soundOn = true, t0 = 0;
const key$ = {}, hold = {};
function put(z) { s.z = z; s.x = roadX(z) + Math.min(1.5, limit(z)); s.h = s.ch = roadPsi(z); s.v = 0; yaw = pitch = 0; snapCam = true; }
let snapCam = true; put(6);

// --- Rendering ---
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), comp = new EffectComposer(gl, rt), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .55, .7, .82);
comp.addPass(new RenderPass(scene, cam)); comp.addPass(bloom); comp.addPass(new OutputPass());
let quality = 1; function size() { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 1.75) * quality; if (!w || !h) return; gl.setPixelRatio(d); gl.setSize(w, h, false); comp.setPixelRatio(d); comp.setSize(w, h); cam.aspect = w / h; cam.fov = w < h ? 70 : 52; cam.updateProjectionMatrix(); pxScale.value = h * d / (2 * Math.tan(cam.fov * Math.PI / 360)); }
addEventListener('resize', size); size();

// --- Driving ---
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); let bellAt = 0, jing = 0, crack = 0;
function drive(dt) {
  const on = playing && !ended, up = on && (key$.up || hold.up), dn = on && (key$.dn || hold.dn), st = on ? (key$.l || hold.l ? 1 : 0) - (key$.r || hold.r ? 1 : 0) : 0;
  if (up) s.v += (s.v < 0 ? 5 : 2.6) * dt; else if (dn) s.v -= (s.v > 0 ? 5.5 : 1.4) * dt; else if (s.v > 2.5) s.v = Math.max(2.5, s.v - 1.1 * dt); else if (s.v < 0) s.v = Math.min(0, s.v + 3 * dt);
  s.v = clamp(s.v, -1.1, 8.6); if (!on) s.v = Math.max(0, s.v - 4 * dt); if (s.z < END + 9) s.v = Math.min(s.v, Math.max(0, (s.z - END) * .7)); if (s.z > 16 && s.v < 0) s.v = 0;
  s.steer = lerp(s.steer, st, 1 - Math.exp(-dt * 6));
  // The horse knows the road: with slack reins it follows the lane and shies from the verge.
  const c = roadX(s.z), L = limit(s.z), d = s.x - c, psi = roadPsi(s.z - 3), over = Math.sign(d) * Math.max(0, Math.abs(d) - L * .72), k = clamp(Math.abs(s.v) / 2, 0, 1);
  s.h += s.steer * .72 * dt * k * Math.sign(s.v || 1); s.h += wrap(psi + over * .5 - s.h) * (st ? .35 + Math.abs(over) * 1.2 : 1.7) * dt * k;
  s.h = psi + clamp(wrap(s.h - psi), -.75, .75); s.x -= Math.sin(s.h) * s.v * dt; s.z -= Math.cos(s.h) * s.v * dt; const c2 = roadX(s.z); s.x = c2 + clamp(s.x - c2, -L, L);
  s.ch += clamp(s.v / 3.6 * Math.sin(wrap(s.h - s.ch)), -1.5, 1.5) * dt * (s.v >= 0 ? 1 : -.4);
  // Gait
  const trot = smooth(3.2, 5, s.v), str = lerp(1.65, 2.9, trot), old = s.ph; s.ph += s.v * dt / str; const amp = clamp(Math.abs(s.v) / 2, 0, 1) * lerp(.36, .52, trot), off = [[0, .5, .25, .75], [0, .5, .5, 0]];
  nag.legs.forEach((l, i) => { const o = lerp(off[0][i], off[1][i], trot), p = (s.ph + o) * 6.2832; l.hip.rotation.x = Math.sin(p) * amp; const lift = Math.max(0, Math.cos(p + .5)) * amp * (l.hind ? 1.5 : 2.1); l.knee.rotation.x = -lift; if (snd && Math.floor(s.ph + o + .25) !== Math.floor(old + o + .25)) snd.hoof(s.z > -170 || (s.z < -276 && s.z > -298), .1 + .05 * trot); });
  const bob = Math.sin(s.ph * 12.566) * amp; nag.head.rotation.x = bob * .09 + (s.v < .1 ? Math.sin(clock.value * .6) * .05 : 0); nag.head.rotation.y = s.steer * .22; nag.tail.rotation.z = Math.sin(clock.value * 1.7) * .14; nag.tail.rotation.x = .1 + trot * .4;
  const hy = roadY(s.z); nag.g.position.set(s.x, hy + .05 + Math.abs(bob) * lerp(.03, .1, trot), s.z); nag.g.rotation.set(Math.atan((roadY(s.z - 1) - roadY(s.z + 1)) / 2), s.h, 0, 'YXZ');
  const hx = s.x + Math.sin(s.h) * 1.7, hz = s.z + Math.cos(s.h) * 1.7, cx = hx + Math.sin(s.ch) * 1.9, cz = hz + Math.cos(s.ch) * 1.9, jolt = Math.abs(s.v) > .2 ? Math.sin(clock.value * 9) * .006 + Math.sin(clock.value * 13.7) * .005 : 0;
  car.g.position.set(cx, roadY(cz) + .05 + jolt, cz); car.g.rotation.set(Math.atan((roadY(cz - 1) - roadY(cz + 1)) / 2), s.ch, jolt * 1.5, 'YXZ'); car.wheels.forEach(w => w.rotation.x -= s.v * dt / w.userData.r);
  scene.updateMatrixWorld(); rein.forEach((l, i) => { const a = car.g.localToWorld(new THREE.Vector3(i ? .09 : -.09, 1.94, -1.45)), b = nag.head.localToWorld(new THREE.Vector3(i ? .09 : -.09, .5, -.8)), p = l.geometry.attributes.position; for (let q = 0; q <= 12; q++) { const u = q / 12; p.setXYZ(q, lerp(a.x, b.x, u), lerp(a.y, b.y, u) - Math.sin(u * 3.14159) * .24, lerp(a.z, b.z, u)); } p.needsUpdate = true; });
  if (snd && s.v > .5 && (jing -= dt * s.v) < 0) { jing = 1.35; snd.jingle(.0035 + .002 * trot, 2); }
  if (playing && !ended && s.z < END + 3 && s.v < .4) { ended = true; s.v = 0; santaT = 0; $('end').classList.remove('off'); $('foot').classList.add('off'); setTimeout(() => $('again').focus({ preventScroll: true }), 700); }
}

// --- Camera ---
const cp = new THREE.Vector3(), ct = new THREE.Vector3(), want = new THREE.Vector3(), look = new THREE.Vector3(); let camH = 0;
function shoot(dt, t) {
  if (!playing) { const a = calm ? 0 : t * .05, z = 1 - Math.sin(a) * 7; want.set(-2.6 + Math.sin(a * 1.3) * .6, 3.2, 21 - Math.sin(a) * 1.5); look.set(.4, 3.1, -20); if (snapCam) cp.copy(want), ct.copy(look), snapCam = false; cp.lerp(want, .03); ct.lerp(look, .03); cam.position.copy(cp); cam.lookAt(ct); return; }
  if (t - dragAt > 2.6 && s.v > .5) { yaw *= Math.exp(-dt * 1.6); pitch *= Math.exp(-dt * 1.6); }
  const br = smooth(262, 276, -s.z + 2) * (1 - smooth(304, 318, -s.z)), g = car.g.position; camH = snapCam ? s.ch : camH + wrap(s.ch - camH) * (1 - Math.exp(-dt * 3)); const a = (seat ? s.ch : camH) + yaw;
  if (ended && !seat) { const q = calm ? .5 : .5 + Math.sin(t * .1) * .22; want.set(g.x + 5.6 * Math.sin(q), g.y + 2.7, g.z + 6.2); look.set(roadX(-460), g.y + 3.1, -458); if (yaw || pitch) look.set(want.x - Math.sin(yaw) * 10, want.y - pitch * 10, want.z - Math.cos(yaw) * 10); }
  else if (seat) { want.set(g.x - Math.sin(s.ch) * 1.32, g.y + 2.72, g.z - Math.cos(s.ch) * 1.32); look.set(want.x - Math.sin(a) * 10, want.y - 1.5 - pitch * 10, want.z - Math.cos(a) * 10); }
  else { const R = lerp(cam.aspect < 1 ? 10.4 : 9.4, 6.6, br), H = lerp(4.5, 3.05, br) + pitch * 7; { const o = a - .2 * (1 - br); want.set(g.x + Math.sin(o) * R, Math.max(g.y + .7, g.y + H), g.z + Math.cos(o) * R); } if (br > .4) want.x = clamp(want.x, roadX(-287) - 2.2, roadX(-287) + 2.2); want.y = Math.max(want.y, ground(want.x, want.z) + .6); look.set(g.x - Math.sin(a) * 6, g.y + lerp(2.5, 2.1, br), g.z - Math.cos(a) * 6); }
  const f = snapCam || seat ? 1 : 1 - Math.exp(-dt * (ended ? 1.1 : 7)); cp.lerp(want, f); ct.lerp(look, f); snapCam = false; cam.position.copy(cp); cam.lookAt(ct);
}

// --- Choir, lyrics and distance mixing ---
let lyricKey = ''; const fwd = new THREE.Vector3(), to = new THREE.Vector3();
function perform(t) {
  const cur = snd?.current(); let open = 0; if (cur) open = cur.open ? 1 : 0;
  world.singers.forEach((q, i) => { const m = open ? .75 + .35 * Math.sin(t * 9 + q.k) : .12; q.m.scale.y = lerp(q.m.scale.y, m * 1.5, .3); q.m.scale.x = lerp(q.m.scale.x, open ? .85 : 1.1, .3); q.g.rotation.z = Math.sin(t * 1.5 + q.k * .3) * .035; q.g.position.y = .27 + (open ? Math.abs(Math.sin(t * 2.2 + q.k)) * .014 : 0); });
  const D = nag.g.position.distanceTo(world.choir), c = clamp(Math.exp(-D / 26) * 1.25, .035, 1) * (1 - smooth(190, 300, -s.z)); cam.getWorldDirection(fwd); to.subVectors(world.choir, cam.position).normalize(); const pan = clamp(fwd.x * to.z - fwd.z * to.x, -1, 1);
  const H = nag.g.position.distanceTo(world.hearth), box = playing ? smooth(95, 14, H) * .5 : 0;
  if (snd) { snd.mix(ended ? 0 : c, clamp(9500 * Math.exp(-D / 45), 700, 9500), pan * smooth(3, 16, D) * .7, box); snd.tick(); snd.fire.a.gain.setTargetAtTime(smooth(30, 12, H) * .02, snd.ctx.currentTime, .3); snd.wind.a.gain.setTargetAtTime(.02 + .012 * Math.sin(t * .31) + .012 * smooth(170, 230, -s.z), snd.ctx.currentTime, .5); snd.wind.b.frequency.setTargetAtTime(380 + 130 * Math.sin(t * .23), snd.ctx.currentTime, .6);
    if (H < 30 && Math.random() < .16) snd.crackle(.12 * smooth(30, 10, H)); }
  const B = nag.g.position.distanceTo(world.bellPos), near = smooth(85, 26, B); if (near > 0 && playing && t > bellAt) { bellAt = t + 3.4; to.subVectors(world.bellPos, cam.position).normalize(); snd?.toll(.16 * near + .02, clamp(fwd.x * to.z - fwd.z * to.x, -1, 1) * .6); }
  world.bell.rotation.x = Math.sin((t - bellAt + 3.4) * 1.85) * .5 * Math.exp(-Math.max(0, t - bellAt) * .8) * (near > 0 ? 1 : .1);
  const show = cur && playing && !ended && D < 48, el = $('lyric'); el.style.opacity = show ? 1 : 0; if (show) { const li = `${cur.s.name}|${cur.n.line}`; if (li !== lyricKey) { lyricKey = li; el.replaceChildren(...cur.s.lines[cur.n.line].flatMap(w => { const e = document.createElement('span'); e.textContent = w.replace(/-$/, ''); return w.endsWith('-') ? [e] : [e, ' ']; })); } [...el.children].forEach((e, i) => e.classList.toggle('on', i <= cur.n.k)); }
}

// --- Loop ---
let last = 0, slow = 0, frames = 0, stopI = -1; const byD = [];
function frame(ms) {
  requestAnimationFrame(frame); const now = ms / 1000, raw = now - last, dt = Math.min(.05, raw || .016); last = now; clock.value = now;
  drive(dt); shoot(dt, now); for (const f of world.anim) f(now); perform(now);
  sky.position.copy(cam.position); const g = car.g.position; const fx = Math.round(g.x / 2) * 2, fz = Math.round((g.z - 22) / 2) * 2; key.target.position.set(fx, g.y, fz); key.position.set(fx + 62, g.y + 74, fz - 62);
  byD.length = 0; for (const l of world.lamps) { const d = (l[0] - g.x) ** 2 + (l[2] - (g.z - 8)) ** 2; byD.push([d, l]); } byD.sort((a, b) => a[0] - b[0]); const edge = Math.sqrt(byD[pool.length]?.[0] ?? 1e6); pool.forEach((p, i) => { const e = byD[i]; if (!e) return; p.position.set(e[1][0], e[1][1], e[1][2]); p.intensity = 13 * e[1][3] * (1 - smooth(edge - 9, edge - .5, Math.sqrt(e[0]))) * (1 + .03 * Math.sin(now * 11 + i * 2)); });
  breath.material.uniforms.o.value = 2.4;
  if (santaT >= 0) { santaT += dt; const u = santaT / 26; santa.visible = u < 1; santa.position.copy(moonDir).multiplyScalar(860); santa.position.x += lerp(340, -640, u); santa.position.y += 6 + Math.sin(u * 5) * 26; }
  const prog = clamp((6 - s.z) / (6 - END), 0, 1); let seg = 0; while (seg < 3 && s.z <= STOPS[seg + 1][1] + 4) seg++; const u = clamp((STOPS[seg][1] - s.z) / (STOPS[seg][1] - STOPS[seg + 1][1]), 0, 1); $('track').firstElementChild.style.left = (seg + u) * 25 + '%'; const at = s.z <= STOPS[4][1] + 4 ? 4 : seg; if (at !== stopI) { stopI = at; STOPS.forEach((_, i) => i === at ? $('stop' + i).setAttribute('aria-current', 'step') : $('stop' + i).removeAttribute('aria-current')); }
  if (frames % 2 === 0 || snapCam) gl.shadowMap.needsUpdate = true; comp.render(dt);
  if (++frames > 60 && raw < .3) { slow = lerp(slow, raw, .03); if (slow > .037 && quality > .5) { quality -= .17; slow = .016; frames = 0; if (quality < .7) { key.shadow.mapSize.set(1024, 1024); key.shadow.map?.dispose(); key.shadow.map = null; } size(); } }
}

// --- Interface ---
function begin() {
  playing = true; $('start').classList.add('off'); $('tools').classList.remove('off'); $('foot').classList.remove('off'); $('pads').classList.add('play'); snapCam = true; $('go').blur(); $('c').focus?.();
  if (!snd) { const A = window.AudioContext || window.webkitAudioContext; if (A) { snd = new Sound(new A()); snd.mute(!soundOn); } } snd?.ctx.resume();
}
const fadeTo = f => { $('fade').style.opacity = 1; setTimeout(() => { f(); $('fade').style.opacity = 0; }, 380); };
const revive = () => { ended = false; santaT = -1; santa.visible = false; $('end').classList.add('off'); $('foot').classList.remove('off'); };
$('go').onclick = begin; $('again').onclick = () => fadeTo(() => { revive(); put(6); }); $('stay').onclick = () => $('end').classList.add('off');
STOPS.forEach(([, z], i) => $('stop' + i).onclick = e => { e.currentTarget.blur(); fadeTo(() => { revive(); put(z); s.v = 2.4; }); });
const view = () => { seat = !seat; snapCam = true; yaw = pitch = 0; $('view').textContent = seat ? 'Follow view' : "Driver's seat"; }, sound = () => { soundOn = !soundOn; snd?.mute(!soundOn); $('snd').textContent = soundOn ? 'Sound on' : 'Sound off'; $('snd').setAttribute('aria-pressed', soundOn); };
$('view').onclick = e => { view(); e.currentTarget.blur(); }; $('snd').onclick = e => { sound(); e.currentTarget.blur(); };
const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'dn', ArrowDown: 'dn', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || !playing) return; const k = KEYS[e.code]; if (k) { key$[k] = 1; e.preventDefault(); } else if (e.repeat) return; else if (e.code === 'Space' && !e.target.closest?.('button')) { snd?.shake(); e.preventDefault(); } else if (e.code === 'KeyC') view(); else if (e.code === 'KeyM') sound(); });
addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) key$[k] = 0; }); addEventListener('blur', () => { for (const k in key$) key$[k] = 0; for (const k in hold) hold[k] = 0; });
document.addEventListener('visibilitychange', () => { if (snd) document.hidden ? snd.ctx.suspend() : snd.ctx.resume(); });
for (const [id, k] of [['pL', 'l'], ['pR', 'r'], ['pG', 'up'], ['pB', 'dn']]) { const e = $(id); e.onpointerdown = v => { hold[k] = 1; e.setPointerCapture(v.pointerId); }; e.onpointerup = e.onpointercancel = e.onlostpointercapture = () => hold[k] = 0; e.oncontextmenu = v => v.preventDefault(); }
let drag = null; $('c').onpointerdown = e => { drag = [e.clientX, e.clientY]; $('c').setPointerCapture(e.pointerId); }; $('c').onpointermove = e => { if (!drag) return; yaw = clamp(yaw + (drag[0] - e.clientX) * .005, -2.9, 2.9); pitch = clamp(pitch + (e.clientY - drag[1]) * .004, -.45, .8); drag = [e.clientX, e.clientY]; dragAt = clock.value; }; $('c').onpointerup = $('c').onpointercancel = () => drag = null;

const hot = window.claude?.hot; hot?.snapshot?.(() => ({ z: s.z, playing })); const boot = d => { if (d?.playing && Number.isFinite(d.z)) put(clamp(d.z, END + 6, 6)); };
hot?.ready ? hot.ready(boot) : boot(hot?.data);
window.ride = { s, put, gl, scene, cam, world, get snd() { return snd; } };
requestAnimationFrame(t => { frame(t); $('go').disabled = false; $('go').textContent = 'Take the reins'; });
