// The ride itself: loading, driving, cameras, tracks in the snow, and the controls.
import { trotting, stride } from './gait.js';
import * as THREE from 'three';
import { U, LITE, TRACK, load, json, setGrid, clamp, lerp, smooth, mats, roadX, roadE } from './kit.js';
import { buildStreet, lay, groundY, CHOIR } from './street.js';
import { BRIDGE, BELFRY, CABIN, YARD, creek, treadY } from './country.js';
import { makeSky, makeMoon, captureEnv, Finish } from './scene.js';
import { loadPeople, makeHorse, makeCarriage, makeTownsfolk, person } from './actors.js';
import { Sound } from './audio.js';

const $ = i => document.getElementById(i), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const fail = m => { $('go').textContent = m; $('bar').hidden = true; };
let gl; try { gl = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' }); } catch { fail('This browser cannot show 3D'); throw new Error('WebGL unavailable'); }
addEventListener('unhandledrejection', () => { if (!ready) fail('Could not load. Refresh to retry'); });
let ready = false, shown = 0; load.on = () => { shown = Math.max(shown, Math.min(.97, load.done / 107)); $('bar').firstElementChild.style.width = shown * 100 + '%'; };
const breathe = () => new Promise(r => setTimeout(r, 16)); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
await Promise.race([document.fonts.load('62px "Goudy Bookletter 1911"'), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(48, 1, .12, 1200), sky = makeSky(), moon = makeMoon(scene, LITE ? 1024 : 2048); scene.add(sky);
const TW = LITE ? 512 : 1024, trackRT = new THREE.WebGLRenderTarget(TW, TW * 8, { depthBuffer: false }); U.track.value = trackRT.texture;
const light = json('light.json'), people = loadPeople(); await breathe(); const town = await buildStreet(scene); await people; await breathe();
const nag = await makeHorse(), car = await makeCarriage(person); scene.add(nag.g, car.g, car.fore); await breathe(); const folk = makeTownsfolk(scene, CHOIR, groundY);
await Promise.all(load.jobs); setGrid(new Uint16Array(Uint8Array.from(atob((await light).d), c => c.charCodeAt(0)).buffer));
// Seventeen lamps can light the scene at once: always the ones nearest to where you are looking
let lampAt = [1e9, 0]; const lampOrder = town.lamps.slice(), lightLamps = (x, z) => { if (Math.hypot(x - lampAt[0], z - lampAt[1]) < 1.5) return; lampAt = [x, z]; lampOrder.sort((a, b) => Math.hypot(a[0] - x, a[2] - z) - Math.hypot(b[0] - x, b[2] - z)); for (let i = 0; i < 17; i++) { const l = lampOrder[i]; l ? U.lamps.value[i].set(l[0], l[1], l[2], 30 * (l[3] ?? 1)) : U.lamps.value[i].w = 0; } };

// --- The way: down Main Street, past the carolers and the great tree, by the church, over the creek and through the woods ---
const way = (() => { const country = []; for (let z = -82; z >= -204; z -= 5) country.push([roadX(z), z]); const c = new THREE.CatmullRomCurve3([[1.6, 32], [1.6, 20], [1.6, 0], [1.6, -20], [1.6, -36], [.7, -44], [-1.7, -50.5], [-5, -56.4], [-7.4, -62], [-7.2, -67.4], [-4.4, -72.2], [-1, -76.6], ...country, [-4.1, -209], [-4.2, -213], [-4.6, -217], [-5.4, -220]].map(p => V(p[0], 0, p[1])), false, 'centripetal'), n = Math.round(c.getLength() / .2), p = c.getSpacedPoints(n); return p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n, i + 1)]; return [q.x, q.z, Math.atan2(a.x - b.x, a.z - b.z)]; }); })();
const near = (x, z, a = 0, b = way.length - 1) => { let k = a, d = 1e9; for (let i = Math.max(0, a); i <= Math.min(way.length - 1, b); i++) { const e = (way[i][0] - x) ** 2 + (way[i][1] - z) ** 2; if (e < d) { d = e; k = i; } } return k; };
const FINISH = near(YARD.x, YARD.z), spot = z => near(roadX(z), z), STOPS = [['Main Street', near(1.6, 21)], ['Chestnuts', near(1.6, -25)], ['Carolers', near(.4, -45.4)], ['Church', spot(-79.5)], ['Bridge', spot(-126)], ['Cabin', spot(-195)]], LAST = STOPS.length - 1;
$('route').insertAdjacentHTML('beforeend', STOPS.map(([n], i) => `<button id="stop${i}">${n}</button>`).join(''));
const s = { i: 0, x: 0, z: 0, h: 0, ch: 0, v: 0, ph: 0, steer: 0 }, keys = {}, hold = {}; let playing = false, ended = false, view = 0, yaw = 0, pitch = 0, dragAt = -9, snap = true, snd = null, soundOn = true, now = 0; const VIEWS = ['Behind', 'Passenger seat', 'Street side'];
function put(i) { s.i = clamp(i, 20, way.length - 1); [s.x, s.z, s.h] = way[s.i]; s.ch = way[Math.max(0, s.i - 14)][2]; s.v = 0; yaw = pitch = 0; snap = true; } put(STOPS[0][1]);
const under = (x, z) => z < -80 ? treadY(x, z) : lay(x, z)[0], indoors = z => smooth(BRIDGE.half + 2, BRIDGE.half - .3, Math.abs(z - BRIDGE.z)), roadY = (x, z) => { if (Math.abs(z - BRIDGE.z) < BRIDGE.half) return BRIDGE.deck + .02; let y = 0; for (const [a, b] of [[-.5, 0], [.5, 0], [0, .5], [0, -.5]]) y += under(x + a, z + b); return y / 4 - .012; };

// --- Tracks pressed into the snow ---
const stampGeo = new THREE.InstancedBufferGeometry(); { const q = new THREE.PlaneGeometry(1, 1); stampGeo.index = q.index; stampGeo.setAttribute('position', q.attributes.position); stampGeo.setAttribute('uv', q.attributes.uv); } const MAXS = 1200, sA = new Float32Array(MAXS * 4), sB = new Float32Array(MAXS * 2); let sN = 0; stampGeo.setAttribute('a', new THREE.InstancedBufferAttribute(sA, 4)); stampGeo.setAttribute('b', new THREE.InstancedBufferAttribute(sB, 2));
const stampM = new THREE.Mesh(stampGeo, new THREE.ShaderMaterial({ depthTest: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  vertexShader: 'attribute vec4 a;attribute vec2 b;varying vec2 v;varying float k;void main(){v=uv*2.-1.;k=b.y;vec2 s=k<.5?vec2(.17,.2):k<1.5?vec2(.14,.33):vec2(.085,b.x);vec2 p=position.xy*s;float c=cos(a.z),n=sin(a.z);vec2 o=vec2(p.x*c-p.y*n,-(p.x*n+p.y*c));gl_Position=vec4((a.x+o.x-a.w*o.y)/10.,(40.-a.y-o.y)/138.-1.,0.,1.);}',
  fragmentShader: 'varying vec2 v;varying float k;void main(){float d;if(k<.5){float r=length(v*vec2(1.,.95));d=smoothstep(1.,.72,r)*(1.-.06*smoothstep(.5,.3,length(v+vec2(0.,.25))));}else if(k<1.5){d=max(smoothstep(1.,.65,length((v-vec2(0.,.35))*vec2(1.,1.7))),smoothstep(1.,.6,length((v+vec2(0.,.62))*vec2(1.25,2.9))));}else d=smoothstep(1.,.5,abs(v.x));gl_FragColor=vec4(d);}' })); stampM.frustumCulled = false; const stampS = new THREE.Scene(); stampS.add(stampM); const stampC = new THREE.Camera();
const stamp = (x, z, h, kind, len = .2) => { if (sN >= MAXS) press(); sA.set([x - roadX(z), z, h, roadX(z + .5) - roadX(z - .5)], sN * 4); sB.set([len, kind], sN * 2); sN++; };
function press() { if (!sN) return; stampGeo.attributes.a.needsUpdate = stampGeo.attributes.b.needsUpdate = true; stampGeo.instanceCount = sN; const c = gl.autoClear; gl.autoClear = false; gl.setRenderTarget(trackRT); gl.render(stampS, stampC); gl.setRenderTarget(null); gl.autoClear = c; sN = 0; }
{ gl.setRenderTarget(trackRT); gl.setClearColor(0, 0); gl.clear(); gl.setClearColor(0, 1); const steps = (pts, w = .13) => { const c = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], 0, p[1]))), n = Math.round(c.getLength() / .66); for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), t = c.getTangentAt(i / n), k = i % 2 ? w : -w; stamp(p.x - t.z * k + Math.random() * .08, p.z + t.x * k + Math.random() * .08, Math.atan2(-t.x, -t.z) + (i % 2 ? -.12 : .12), 1); } };
  steps([[-5.9, 30], [-6.4, 16], [-6.9, 0], [-6.2, -18], [-6.9, -34], [-6.8, -43], [-7.4, -48]]); steps([[-7.4, 28], [-7, 10], [-7.6, -4], [-7.2, -30], [-8, -47]]); steps([[6.2, 32], [6.8, 14], [6.3, -4], [7, -20], [5.9, -29]]); steps([[7.3, 26], [6.6, 4], [7.5, -14], [6.7, -34], [9.3, -49]]); steps([[-5.9, 9.4], [-3, 8.8], [2, 9.6], [6.5, 7.8]]); steps([[6, -34.2], [2, -36], [-3, -41], [-7.6, -47.6]]); steps([[9.2, -49.6], [4, -54], [0, -57.4], [-5, -55], [-7.2, -51.8]]); steps([[-7.8, -53], [-9.6, -62], [-7, -72], [-2.6, -79], [-1.6, -86.2], [-4.6, -87.2], [-8.4, -88.9]]); steps([[2, -84], [-1.2, -86.6], [-5, -88], [-8.2, -88.6]]); steps([[-1.6, -87], [-1.8, -93], [-2.2, -99.4]]); steps([[-4.6, -213], [-7.4, -215.6], [-10, -218.4]]); steps([[-10.2, -218], [-8, -214.5], [-7.4, -219], [-8.4, -223]]);
  for (let i = 40; i < way.length - 1; i += 1) { const [x, z, h] = way[i]; if (indoors(z) > .5) continue; if (z < -44) for (const k of [-.8, .8]) stamp(x + Math.cos(h) * k, z - Math.sin(h) * k, h, 2, .26); if (i % 4 === 0) for (const k of [-.12, .14]) stamp(x + k + (Math.random() - .5) * .2 - (z > -44 ? 3.2 * (i % 8 ? 1 : 0) : 0), z + Math.random() * .5, h + (Math.random() - .5) * .3, 0); } press(); }

// --- Reins ---
const RN = 14, reins = [-1, 1].map(() => { const g = new THREE.BufferGeometry(), ix = []; for (let i = 0; i < RN; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4; ix.push(a, a + 4, b, b, a + 4, b + 4); } g.setIndex(ix); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array((RN + 1) * 12).fill(k === 'color' ? .035 : 0), 3)); const m = new THREE.Mesh(g, mats.leather); m.frustumCulled = false; m.castShadow = true; scene.add(m); return m; });
const O4 = [[0, 1], [1, 0], [0, -1], [-1, 0]], hp = V(), bp = V();
function strapReins() { reins.forEach((m, j) => { car.hands[j].getWorldPosition(hp); const b = nag.bits(j ? 1 : -1); const P = m.geometry.attributes.position, N = m.geometry.attributes.normal, r = .007, sx = Math.cos(s.h), sz = -Math.sin(s.h), side = j ? 1 : -1; for (let i = 0; i <= RN; i++) { const t = i / RN, w = Math.sin(t * Math.PI), x = lerp(hp.x, b.x, t) + sx * side * w * .14, y = lerp(hp.y, b.y, t) - w * .1 + smooth(.35, .75, t) * smooth(1, .8, t) * .1, z = lerp(hp.z, b.z, t) + sz * side * w * .14; for (let k = 0; k < 4; k++) { const [a, c] = O4[k]; P.setXYZ(i * 4 + k, x + sx * a * r, y + c * r * 1.6, z + sz * a * r); N.setXYZ(i * 4 + k, sx * a, c, sz * a); } } P.needsUpdate = N.needsUpdate = true; }); }

// --- Driving ---
let lastW = null; const heard = [0, 0, 0, 0];
// Sound a foot that lands `left` seconds from now, once per landing
function strike(leg, left) {
  heard[leg] = now + left + .12; if (!snd) return; const T = trotting(s.v), wait = left - snd.lead, fore = leg < 2, wood = indoors(s.z) > .6;
  snd.hoof(.85 * (.13 + .07 * T) * (fore ? 1 : .8), wood, leg, wait, lerp(.35, 1, smooth(-84, -70, s.z))); if (fore || T < .5) snd.jingle(fore ? .4 : .2, wait);
}
function drive(dt) {
  const on = playing && !ended, up = on && (keys.up || hold.up), dn = on && (keys.dn || hold.dn), st = on ? (keys.l || hold.l ? 1 : 0) - (keys.r || hold.r ? 1 : 0) : 0;
  if (up) s.v += (s.v < 0 ? 4 : 1.7) * dt; else if (dn) s.v -= (s.v > 0 ? 4 : 1) * dt; else if (s.v > 1.5) s.v = Math.max(1.5, s.v - .7 * dt); else if (s.v < 0) s.v = Math.min(0, s.v + 2 * dt);
  s.v = clamp(s.v, -.7, (s.z < -46 && s.z > -78) || (s.z < BRIDGE.z + 15 && s.z > BRIDGE.z - 8) ? Math.max(2.6, s.v - 2.4 * dt) : 4.6); if (!on) s.v = Math.max(0, s.v - 3 * dt); if (s.i <= 24 && s.v < 0) s.v = 0; s.v = Math.min(s.v, Math.max(0, (FINISH - s.i) * .2 * .8 + .12)); if (s.i >= FINISH) s.v = 0;
  s.i = near(s.x, s.z, s.i - 15, s.i + 15); const [cx, cz, psi] = way[s.i], sq = smooth(-41, -47, s.z), room = lerp(1, .42, indoors(s.z)), rx = Math.cos(psi), rz = -Math.sin(psi), d = (s.x - cx) * rx + (s.z - cz) * rz, hi = lerp(1.45, room, sq), lo = -lerp(4.6, room, sq), soft = Math.min(.7, -lo * .5), over = d > hi * .7 ? d - hi * .7 : d < lo + soft ? d - lo - soft : 0;
  s.steer = lerp(s.steer, st, 1 - Math.exp(-dt * 5)); const k = clamp(Math.abs(s.v) / 1.4, 0, 1), ahead = way[Math.min(way.length - 1, s.i + 6)][2]; s.h += s.steer * .55 * dt * k * Math.sign(s.v || 1); s.h += wrap(ahead + clamp(over * .8, -.6, .6) - s.h) * (st ? .4 + Math.abs(over) * 2 : 1.9) * dt * k; s.h = psi + clamp(wrap(s.h - psi), -.6, .6);
  s.x -= Math.sin(s.h) * s.v * dt; s.z -= Math.cos(s.h) * s.v * dt; const e = (s.x - cx) * rx + (s.z - cz) * rz, f = clamp(e, lo, hi) - e; s.x += rx * f; s.z += rz * f; s.ch += clamp(s.v / 1.86 * Math.sin(wrap(s.h - s.ch)), -1.2, 1.2) * dt;
  const trot = trotting(s.v); s.ph += Math.abs(s.v) * dt / stride(s.v); nag.g.position.set(s.x, roadY(s.x, s.z), s.z); nag.g.rotation.set(Math.atan(roadY(s.x + Math.sin(s.h), s.z + Math.cos(s.h)) - roadY(s.x - Math.sin(s.h), s.z - Math.cos(s.h))) * .5, s.h, 0, 'YXZ'); const wood = indoors(s.z) > .6, hits = nag.pose(s.ph, s.v, s.steer, now);
  for (const h of hits) { if (!wood) stamp(h.x, h.z, s.h + (Math.random() - .5) * .14, 0); if (now > heard[h.leg]) strike(h.leg, 0); }
  if (snd && Math.abs(s.v) > .1) nag.gait.legs.forEach((L, i) => { const left = (1 - nag.gait.debug[i].p) * stride(s.v) / Math.abs(s.v); if (L.sw && now > heard[i] && left <= snd.lead + dt) strike(i, left); });
  const px = s.x + Math.sin(s.h) * 2.15, pz = s.z + Math.cos(s.h) * 2.15, gx = px + Math.sin(s.ch), gz = pz + Math.cos(s.ch), m = clamp(Math.abs(s.v) / 2, 0, 1), jolt = m * (Math.sin(s.ph * 23) * .004 + Math.sin(s.ph * 14.3) * .005), fy = roadY(px, pz), ry = roadY(gx + Math.sin(s.ch) * .86, gz + Math.cos(s.ch) * .86);
  car.fore.position.set(px, fy, pz); car.fore.rotation.y = s.h; car.g.position.set(gx, lerp(fy, ry, .54) + jolt, gz); car.g.rotation.set(Math.atan((fy - ry) / 1.86) + jolt * .5, s.ch, m * Math.sin(s.ph * 9.1) * .006, 'YXZ'); for (const w of [...car.wheels, ...car.fw]) w.rotation.x -= s.v * dt / w.userData.r;
  const wx = gx + Math.sin(s.ch) * .86, wz = gz + Math.cos(s.ch) * .86; if (!lastW || Math.hypot(wx - lastW[0], wz - lastW[1]) > .14) { if (lastW && Math.hypot(wx - lastW[0], wz - lastW[1]) < 1 && indoors(wz) < .5) for (const q of [-.82, .82]) stamp(wx + Math.cos(s.ch) * q, wz - Math.sin(s.ch) * q, s.ch, 2, .3); lastW = [wx, wz]; }
  scene.updateMatrixWorld(); strapReins(); const O = U.occ.value, F = (i, a, y, r, h, x, z) => O[i].set(x - Math.sin(h) * a, y, z - Math.cos(h) * a, r); F(0, .42, 1.15, .42, s.h, s.x, s.z); F(1, -.45, 1.15, .42, s.h, s.x, s.z); F(2, .85, 1.05, .55, s.ch, gx, gz); F(3, -.45, 1.05, .72, s.ch, gx, gz); F(4, .9, 1.95, .32, s.ch, gx, gz);
  U.lamps.value[17].set(gx - Math.sin(s.ch) * 1.25, 1.55, gz - Math.cos(s.ch) * 1.25, 4.6 * (1 + .04 * Math.sin(now * 13) + .03 * Math.sin(now * 7.3)));
  if (on && s.i >= FINISH - 1 && s.v < .2) { ended = true; $('end').classList.remove('off'); $('foot').classList.add('off'); setTimeout(() => $('again').focus({ preventScroll: true }), 700); }
  snd?.rumble(indoors(gz) * clamp(Math.abs(s.v) / 2.6, 0, 1.4) * .16);
}

// --- Cameras ---
const cp = V(), ct = V(), want = V(), look = V(); let camH = 0;
function shoot(dt) {
  const g = car.g.position;
  if (!playing) { const a = calm ? 0 : now * .045, q = Math.sin(a), wide = clamp(cam.aspect - 1, 0, .8); want.set(-2.5 + q * .5, 1.7 + .12 * Math.sin(a * .7), s.z + 5.2 + Math.sin(a * .8) * .5); look.set(lerp(1.5, -.2, wide), 2.35, s.z - 4); if (cam.aspect < 1) { want.x = -2.1; want.z += 2.2; look.x = .9; look.y = 1.2; } }
  else {
    if (now - dragAt > 2.8 && s.v > .5) { yaw *= Math.exp(-dt * 1.5); pitch *= Math.exp(-dt * 1.5); } camH = snap ? s.ch : camH + wrap(s.ch - camH) * (1 - Math.exp(-dt * 2.4)); const a = camH + yaw;
    if (ended && view !== 1) { const q = calm ? 0 : Math.sin(now * .09) * .35; const wide = clamp(cam.aspect, .5, 1.6); want.set(-8.6 + q * 1.6, roadE(YARD.z) + 1.95, YARD.z + lerp(12.5, 8.6, (wide - .5) / 1.1) + q * .5); look.set(lerp(-9.4, -7.7, (wide - .5) / 1.1), roadE(YARD.z) + 1.35, CABIN.z + 1); if (yaw || pitch) look.set(want.x - Math.sin(yaw + .9) * 6, want.y - pitch * 6, want.z - Math.cos(yaw + .9) * 6); }
    else if (view === 1) { const o = s.ch; want.set(g.x + Math.sin(o) * .5 + Math.cos(o) * -.34, g.y + 2.2, g.z + Math.cos(o) * .5 + Math.sin(o) * .34); const y = s.ch + yaw; look.set(want.x - Math.sin(y) * 10, want.y - .75 - pitch * 10, want.z - Math.cos(y) * 10); }
    else if (view === 2) { const o = s.h + 2.55 + yaw; const y = nag.g.position.y; want.set(s.x + Math.sin(o) * 5.4, y + 1.47 + pitch * 4, s.z + Math.cos(o) * 5.4); look.set(lerp(s.x, g.x, .42), y + 1.37, lerp(s.z, g.z, .42)); }
    else { const R = cam.aspect < 1 ? 7.6 : 6.3, H = 2.9 + pitch * 5, o = a - .16; want.set(g.x + Math.sin(o) * R, g.y + Math.max(.8, H), g.z + Math.cos(o) * R); look.set(g.x - Math.sin(a) * 5, g.y + 1.95, g.z - Math.cos(a) * 5); }
    if (want.z > -42.5 && view !== 1) want.x = clamp(want.x, -8.3, 8.3); if (want.z > 34) want.z = 34; const box = indoors(want.z); if (box > 0 && view !== 1) { const m = lerp(3.6, 1.75, box); want.x = clamp(want.x, BRIDGE.x - m, BRIDGE.x + m); want.y = Math.min(want.y, lerp(9, BRIDGE.deck + 3.3, box)); } want.y = Math.max(want.y, groundY(want.x, want.z) + .45);
  }
  const f = snap || view === 1 ? 1 : 1 - Math.exp(-dt * (ended ? 1 : playing ? 5.5 : 2)); cp.lerp(want, f); ct.lerp(look, f); snap = false; cam.position.copy(cp); cam.lookAt(ct);
}

// --- Singers, townsfolk and the sound of it all ---
let bellN = 0; const fwd = V(), to = V(), frus = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(V(), 1.4); let bellAt = 6, titleT = '';
function perform(dt) {
  const lev = snd ? snd.voice() : 0; frus.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  for (const p of folk.walkers) { const y = p.g.position; y.z += p.dir * 1.02 * dt; if (y.z > 31) p.dir = -1; if (y.z < -41) p.dir = 1; p.g.rotation.y += wrap((p.dir > 0 ? 0 : Math.PI) - p.g.rotation.y) * Math.min(1, dt * 2.4); y.x = lerp(y.x, p.x + (p.x > 0 ? 1 : -1) * p.dir * .3, dt); y.y = .19 + lay(y.x, y.z)[1] * .5; const st = Math.floor(now * p.rate * 1.75 + p.phase); if (st !== p.st) { p.st = st; const k = st % 2 ? .1 : -.1; stamp(y.x + k, y.z, p.g.rotation.y, 1); } }
  for (const p of folk.all) { sph.center.copy(p.g.position).y += 1; const far = cam.position.distanceToSquared(sph.center), see = frus.intersectsSphere(sph); sph.radius = 6; p.g.visible = far < 8100 && frus.intersectsSphere(sph); sph.radius = 1.4; if (see && far < 3600) p.animate(dt, now); }
  folk.choir.forEach((p, i) => { const w = .55 + .45 * Math.sin(now * (3.1 + p.tone * .5) + i * 1.7) * Math.sin(now * 1.9 + p.tone * 2); p.mouth = lerp(p.mouth || 0, clamp(lev * 1.5 * (.55 + w * .6), 0, 1), .3); p.jaw(p.mouth); p.breath.material.uniforms.o.value = .2 + p.mouth * 1.1; });
  { const d = car.driver; d.B.Bip01_Head.rotation.y += 0; d.animate(dt, now); }
  if (!snd) return; const D = cam.position.distanceTo(CHOIR); cam.getWorldDirection(fwd); to.subVectors(CHOIR, cam.position).normalize(); const pan = clamp(fwd.x * to.z - fwd.z * to.x, -1, 1), t = snd.ctx.currentTime; snd.mix(clamp(1.25 * Math.exp(-D / 30), ended ? .3 : .035, .95), clamp(15000 * Math.exp(-D / 24), ended ? 2600 : 900, 15000), pan * smooth(2, 14, D) * .75, .16 + .3 * smooth(8, 50, D)); snd.roll(playing && !ended ? Math.abs(s.v) : 0); snd.wind.a.gain.setTargetAtTime(.02 + .01 * Math.sin(now * .31), t, .5); snd.wind.b.frequency.setTargetAtTime(380 + 130 * Math.sin(now * .23), t, .6);
  { const w = Math.abs(cam.position.z - creek(cam.position.x)), c = Math.hypot(cam.position.x - CABIN.x, cam.position.z - CABIN.z); snd.creek.a.gain.setTargetAtTime(.075 * Math.exp(-w / 9), t, .3); snd.creek.b.frequency.setTargetAtTime(1150 + 260 * Math.sin(now * 2.3) * Math.sin(now * 1.1), t, .2); if (c < 24 && Math.random() < dt * 5) snd.burst(1800 + Math.random() * 2600, 3, .05 * Math.exp(-c / 9), .03); }
  if (playing && now > bellAt && D > 30) { bellAt = now + 26; const e = to.copy(BELFRY).sub(cam.position).length(); to.normalize(); const pan = clamp(fwd.x * to.z - fwd.z * to.x, -1, 1) * .5; if (e < 130) for (let i = 0; i < 4; i++) setTimeout(() => snd?.toll(clamp(2.2 / (e + 10), .02, .1), pan), i * 2600); }
  const show = playing && soundOn && D < 42 ? snd.title : ''; if (show !== titleT) { titleT = show; if (show) $('carol').textContent = show; $('carol').style.opacity = show ? 1 : 0; }
}

// --- Drawing ---
const fin = new Finish(gl, { samples: LITE ? 2 : 4, ao: !LITE }); let q = 1, lastQ = 1, before = 0, settled = false, frames = 0, ema = .016, last = 0; if (LITE) town.flakes.geometry.setDrawRange(0, 3500);
function size() { const w = innerWidth, h = innerHeight; if (!w || !h) return; const d = Math.min(devicePixelRatio || 1, LITE ? 1.3 : 1.6) * q; gl.setPixelRatio(d); gl.setSize(w, h, false); fin.size(w, h, d); cam.aspect = w / h; cam.fov = w < h ? 62 : 48; cam.updateProjectionMatrix(); U.px.value = h * d / (2 * Math.tan(cam.fov * Math.PI / 360)); } addEventListener('resize', size); size();
let inWoods = null; const envs = []; let at = -1; function route() { let k = 0; while (k < LAST - 1 && s.i >= STOPS[k + 1][1]) k++; const u = clamp((s.i - STOPS[k][1]) / (STOPS[k + 1][1] - STOPS[k][1]), 0, 1); $('track').firstElementChild.style.left = (k + u) * 100 / LAST + '%'; const c = s.i >= STOPS[LAST][1] ? LAST : k; if (c !== at) { at = c; STOPS.forEach((_, i) => i === c ? $('stop' + i).setAttribute('aria-current', 'step') : $('stop' + i).removeAttribute('aria-current')); } }
function frame(ms, still) {
  if (!still) requestAnimationFrame(frame); const raw = ms / 1000 - last; last = ms / 1000; const dt = clamp(raw, .001, .05); now += dt; U.time.value = now % 3600;
  drive(dt); shoot(dt); cam.updateMatrixWorld(); perform(dt); press(); route(); sky.position.copy(cam.position); nag.breath.material.uniforms.o.value = 2.2; cam.getWorldDirection(fwd); moon.follow(cam.position.x + fwd.x * 12, cam.position.z + fwd.z * 12); lightLamps(cam.position.x + fwd.x * 14, cam.position.z + fwd.z * 14); town.cull(cam.position.z); { const w = cam.position.z < -76; if (w !== inWoods) { inWoods = w; envs[+w](); } }
  { const L = town.flakes.material.uniforms.lamps.value, c = cam.position, r = U.lamps.value.filter(l => l.w > 5).sort((a, b) => (a.x - c.x) ** 2 + (a.z - c.z) ** 2 - (b.x - c.x) ** 2 - (b.z - c.z) ** 2); for (let i = 0; i < 4; i++) L[i].copy(r[i]); }
  if (!LITE || frames % 3 === 0) gl.shadowMap.needsUpdate = true; fin.render(scene, cam); frames++;
  // Lower the resolution only while doing so helps: a browser that caps its refresh rate gains nothing from it
  if (!still && raw < .25 && !settled) { ema = lerp(ema, raw, frames < 40 ? .2 : .04); if (frames > 100) { if (before && ema > before * .93) { q = lastQ; size(); settled = true; } else if (ema > .0205 && q > .55) { before = ema; lastQ = q; q = Math.max(.55, q - .15); size(); frames = 0; } else before = 0; } }
}

// --- Controls ---
function begin() { playing = true; $('start').classList.add('off'); for (const k of ['tools', 'foot']) $(k).classList.remove('off'); $('pads').classList.add('play'); $('go').blur(); s.v = Math.max(s.v, 1.2); if (!snd) { const A = window.AudioContext || window.webkitAudioContext; if (A) { snd = new Sound(new A()); snd.mute(!soundOn); snd.next(); } } snd?.ctx.resume(); bellAt = now + 3; }
const fade = f => { $('fade').style.opacity = 1; setTimeout(() => { f(); $('fade').style.opacity = 0; }, 380); }, revive = () => { ended = false; $('end').classList.add('off'); $('foot').classList.remove('off'); };
$('go').onclick = begin; $('again').onclick = () => fade(() => { revive(); put(STOPS[0][1]); s.v = 1.2; }); $('stay').onclick = () => $('end').classList.add('off'); STOPS.forEach(([, i], k) => $('stop' + k).onclick = e => { e.currentTarget.blur(); fade(() => { revive(); put(i); s.v = 1.5; }); });
const setView = () => { view = (view + 1) % 3; snap = true; yaw = pitch = 0; $('view').textContent = 'View: ' + VIEWS[view]; }, sound = () => { soundOn = !soundOn; snd?.mute(!soundOn); $('snd').textContent = soundOn ? 'Sound on' : 'Sound off'; $('snd').setAttribute('aria-pressed', soundOn); };
$('view').onclick = e => { setView(); e.currentTarget.blur(); }; $('snd').onclick = e => { sound(); e.currentTarget.blur(); }; for (const b of document.querySelectorAll('.credit')) b.onclick = () => $('credits').showModal(); $('shut').onclick = () => $('credits').close();
const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'dn', ArrowDown: 'dn', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || !playing || $('credits').open) return; const k = KEYS[e.code]; if (k) { keys[k] = 1; e.preventDefault(); } else if (e.repeat) return; else if (e.code === 'Space' && !e.target.closest?.('button')) { snd?.shake(); e.preventDefault(); } else if (e.code === 'KeyC') setView(); else if (e.code === 'KeyM') sound(); });
addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) keys[k] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; for (const k in hold) hold[k] = 0; });
document.addEventListener('visibilitychange', () => { if (snd) { if (document.hidden) { snd.ctx.suspend(); snd.el.pause(); } else { snd.ctx.resume(); snd.el.play().catch(() => {}); } } });
for (const [id, k] of [['pL', 'l'], ['pR', 'r'], ['pG', 'up'], ['pB', 'dn']]) { const e = $(id); e.onpointerdown = v => { hold[k] = 1; e.setPointerCapture(v.pointerId); }; e.onpointerup = e.onpointercancel = e.onlostpointercapture = () => hold[k] = 0; e.oncontextmenu = v => v.preventDefault(); }
let drag = null; $('c').onpointerdown = e => { drag = [e.clientX, e.clientY]; $('c').setPointerCapture(e.pointerId); }; $('c').onpointermove = e => { if (!drag || !playing) return; yaw = clamp(yaw + (drag[0] - e.clientX) * .005, -2.9, 2.9); pitch = clamp(pitch + (e.clientY - drag[1]) * .004, -.42, .8); drag = [e.clientX, e.clientY]; dragAt = now; }; $('c').onpointerup = $('c').onpointercancel = () => drag = null;
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ i: s.i, playing })); const boot = d => { if (d?.playing && Number.isFinite(d.i)) put(clamp(d.i, 20, FINISH - 20)); }; hot?.ready ? hot.ready(boot) : boot(hot?.data);

// --- First light ---
sky.position.set(0, 0, 0); drive(.001); scene.updateMatrixWorld(); gl.shadowMap.needsUpdate = true; { folk.all.forEach(p => { p.g.visible = true; }); const hide = [town.flakes, nag.g, car.g, car.fore, ...folk.all.map(p => p.g)]; for (const [x, y, z, n] of [[0, 3.2, -8, 512], [12, 4.2, -122, 256]]) { moon.follow(x, z); lightLamps(x, z); town.cull(z); sky.position.set(x, 0, z); gl.shadowMap.needsUpdate = true; envs.push(captureEnv(gl, scene, hide, V(x, y, z), n)); envs[0](); } } gl.shadowMap.needsUpdate = true; frame(performance.now(), true); ready = true;
window.ride = { s, put, gl, scene, cam, fin, folk, nag, car, way, STOPS, FINISH, U, step(n, dt = 1 / 60) { for (let i = 0; i < n; i++) { last = 0; frame(dt * 1000, true); } }, set view(v) { view = v; snap = true; }, get q() { return q; }, get ema() { return ema; }, get snd() { return snd; }, get ended() { return ended; } };
$('bar').firstElementChild.style.width = '100%'; $('go').disabled = false; $('go').textContent = 'Take the reins'; setTimeout(() => $('bar').classList.add('off'), 300); $('veil').classList.add('off'); requestAnimationFrame(t => { last = t / 1000; frame(t); });
