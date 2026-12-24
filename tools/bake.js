// Turns the raw downloads into small web files. Run each step from the bake page's console: await bake.textures(), ...
import * as THREE from 'three'; import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
const load = u => u.endsWith('.tga') ? B.tga(u) : new THREE.TextureLoader().loadAsync('/assets-raw/' + u);
export function canvasOf(tex, w, h = w) {
  let src = tex.image; const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
  if (src.data) { const t = document.createElement('canvas'); t.width = src.width; t.height = src.height; const id = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height); t.getContext('2d').putImageData(id, 0, 0); src = t; }
  g.drawImage(src, 0, 0, w, h); return c;
}
export const save = async (c, p, q = .84, type = 'image/webp') => { const b = await new Promise(r => c.toBlob(r, type, q)); await B.put(p, b); return [p, Math.round(b.size / 1024)]; };
export const px = (c, f) => { const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height); f(d.data, c.width, c.height); g.putImageData(d, 0, 0); return c; };
// Divide out a photo's own colour so the wood grain can be painted any colour in the scene.
const neutral = (k, target = 205) => (d) => { let s = 0; for (let i = 0; i < d.length; i += 4) s += .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]; const m = s / (d.length / 4); for (let i = 0; i < d.length; i += 4) { const l = .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2], v = Math.min(255, target * (1 + (l / m - 1) * k)); d[i] = d[i + 1] = d[i + 2] = v; } };
export async function textures() {
  const L = { red_brick_03: 1024, brick_wall_006: 1024, brick_wall_10: 1024, weathered_plank_siding: 1024, white_planks_clean: 512, wood_peeling_paint_weathered: 512, roof_slates_03: 1024, snow_02: 1024, snow_floor: 512, cobblestone_floor_08: 1024, weathered_planks: 1024, wood_table_worn: 512, castle_wall_slates: 1024, pine_bark: 512 }, out = [];
  for (const [k, s] of Object.entries(L)) for (const m of ['diffuse', 'nor_gl', 'arm']) { if (/snow/.test(k) && m === 'arm') continue; const c = canvasOf(await load(`tex/${k}_${m}.jpg`), s); if (m === 'diffuse' && /siding|white_planks/.test(k)) px(c, neutral(k.startsWith('white') ? .9 : .55)); out.push(await save(c, `tex/${k}_${m === 'diffuse' ? 'd' : m === 'nor_gl' ? 'n' : 'a'}.webp`, m === 'nor_gl' ? .88 : .8)); }
  return out;
}
function split(sm, keep) { // one indexed mesh per material, only the wanted face shapes
  const g = sm.geometry, mats = [].concat(sm.material), groups = g.groups.length ? g.groups : [{ start: 0, count: g.attributes.position.count, materialIndex: 0 }], dict = sm.morphTargetDictionary || {}, res = [];
  mats.forEach((m, mi) => {
    const gs = groups.filter(q => q.materialIndex === mi); if (!gs.length) return; const n = gs.reduce((a, q) => a + q.count, 0), o = new THREE.BufferGeometry();
    const grab = a => { const A = new a.array.constructor(n * a.itemSize); let k = 0; for (const q of gs) { A.set(a.array.subarray(q.start * a.itemSize, (q.start + q.count) * a.itemSize), k); k += q.count * a.itemSize; } return new THREE.BufferAttribute(A, a.itemSize, a.normalized); };
    for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) o.setAttribute(k, grab(g.attributes[k]));
    const names = keep.filter(k => dict[k] !== undefined); if (/head/.test(m.name) && names.length) { o.morphTargetsRelative = true; const base = g.attributes.position; o.morphAttributes.position = names.map(k => { const a = grab(g.morphAttributes.position[dict[k]]); if (!g.morphTargetsRelative) { const b = o.attributes.position; for (let i = 0; i < a.array.length; i++) a.array[i] -= b.array[i]; } return a; }); }
    const mm = BGU.mergeVertices(o, 1e-3), r = new THREE.SkinnedMesh(mm, new THREE.MeshStandardMaterial({ name: m.name.replace(/^.*?_(?=body|head|opacity)/, '') })); r.name = r.material.name; if (o.morphAttributes.position) { r.updateMorphTargets(); r.morphTargetDictionary = Object.fromEntries(names.map((k, i) => [k.split('_').pop(), i])); r.geometry.userData = { targetNames: names.map(k => k.split('_').pop()) }; }
    r.bind(sm.skeleton, sm.bindMatrix); res.push(r);
  }); return res;
}
const FACE = ['25_JawOpen', '32_MouthFunnel', '09_EyeBlinkLeft', '10_EyeBlinkRight', '44_MouthSmileLeft', '45_MouthSmileRight'].map(k => 'blendShape1.AK_' + k);
export const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
export async function glb(obj, path, o = {}) { const buf = await new B.GLTFExporter().parseAsync(obj, { binary: true, onlyVisible: false, ...o }); await B.put(path, JSON.stringify({ glb: b64(buf) })); return [path, Math.round(buf.byteLength / 1024)]; }
async function rig(fbx, name, tex) {
  const o = await B.fbx(fbx), sm = []; o.traverse(n => n.isSkinnedMesh && sm.push(n)); const g = new THREE.Group(); g.name = name; const root = o.children.find(c => c.isBone) || o.getObjectByName('Bip01'); g.add(root); for (const s of sm) for (const m of split(s, FACE)) g.add(m);
  const out = [await glb(g, `rig/${name}.json`)]; for (const [src, dst, s, q] of tex) out.push(await save(canvasOf(await load(src), s), `rig/${name}_${dst}.webp`, q)); return out;
}
export const horse = () => { const p = 'rocketbox/Animals/Horse_Brown_01/'; return rig(p + 'Export/Horse_Brown_01.fbx', 'horse', [[p + 'Textures/horse_brown_color.tga', 'd', 2048, .82], [p + 'Textures/horse_brown_bump.tga', 'b', 1024, .8]]); };
export const WHO = { Female_Adult_02: 'f002', Female_Adult_09: '', Female_Adult_14: '', Female_Adult_15: '', Male_Adult_05: '', Male_Adult_07: '', Male_Adult_13: '', Female_Child_01: '', Male_Child_01: '' };
export async function person(w) {
  const d = `rocketbox/Avatars/${w.includes('Child') ? 'Children' : 'Adults'}/${w}/`, ls = await (await fetch('/assets-raw/' + d + 'Textures/')).text(), f = [...ls.matchAll(/href="([^"]+\.tga)"/g)].map(m => m[1]), t = k => { const n = f.find(x => x.endsWith(k)); return n && d + 'Textures/' + n; };
  return rig(d + `Export/${w}_facial.fbx`, w, [[t('head_color.tga'), 'head', 1024, .84], [t('head_normal.tga'), 'headn', 512, .85], [t('body_color.tga'), 'body', 512, .8], [t('opacity_color.tga'), 'hair', 1024, .85]].filter(x => x[0]));
}
export async function moves() {
  const out = {}; for (const [k, f] of Object.entries({ f_idle: 'f_idle_neutral_01', m_idle: 'm_idle_neutral_01', f_walk: 'f_walk_neutral', m_walk: 'm_walk_neutral' })) {
    const a = (await B.fbx(`rocketbox/anim/${f}.max.fbx`)).animations[0], fps = k.includes('walk') ? 24 : 12, n = Math.round(a.duration * fps), tr = {}; for (const t of a.tracks) { const [b, p] = t.name.split('.'); if (p !== 'quaternion' || /Finger|Nub|Eye|Lip|Mouth|Cheek|Nose|Jaw|Tongue|Masseter|Caninus|Footsteps/i.test(b)) continue; const I = t.createInterpolant(), v = []; for (let i = 0; i <= n; i++) v.push(...I.evaluate(Math.min(a.duration, i / fps)).slice(0, 4)); tr[b] = Array.from(v, x => Math.round(x * 1e4) / 1e4); }
    const h = a.tracks.find(t => t.name === 'Bip01.position'), H = []; if (h) { const I = h.createInterpolant(); for (let i = 0; i <= n; i++) H.push(...Array.from(I.evaluate(Math.min(a.duration, i / fps)), x => Math.round(x * 100) / 100)); } out[k] = { fps, n, dur: a.duration, tr, hip: H };
  } const s = JSON.stringify(out); await B.put('rig/moves.json', s); return [Math.round(s.length / 1024), Object.keys(out.m_idle.tr).join(' '), out.m_walk.hip.slice(0, 6), out.m_walk.hip.slice(-3)];
}
export async function props() {
  const res = []; for (const k of ['street_lamp_02', 'wicker_basket_01', 'wine_barrel_01', 'wooden_crate_02', 'painted_wooden_bench', 'wooden_lantern_01']) {
    const s = (await B.gltf(`model/${k}/${k}.gltf`)).scene, g = new THREE.Group(), info = []; s.updateMatrixWorld(true); const texs = {};
    s.traverse(n => { if (!n.isMesh) return; const geo = n.geometry.clone().applyMatrix4(n.matrixWorld); for (const a of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(a)) geo.deleteAttribute(a); const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: n.material.name })); m.name = n.name; g.add(m); texs[n.material.name] = n.material; const b = new THREE.Box3().setFromObject(m); info.push([n.name, n.material.name, n.material.transparent, geo.attributes.position.count, b.min.toArray().map(v => +v.toFixed(2)), b.max.toArray().map(v => +v.toFixed(2))]); });
    const out = [await glb(g, `prop/${k}.json`)]; for (const [n, m] of Object.entries(texs)) { if (m.map) out.push(await save(canvasOf(m.map, 512), `prop/${n}_d.webp`)); if (m.normalMap) out.push(await save(canvasOf(m.normalMap, 512), `prop/${n}_n.webp`)); if (m.roughnessMap) out.push(await save(canvasOf(m.roughnessMap, 256), `prop/${n}_a.webp`)); } res.push([k, info, out]);
  } return res;
}
// A small fir seen from the side makes a convincing bough. Colour in one picture; normal xy plus cut-out in the other.
export async function boughs() {
  const s = (await B.gltf('model/fir_sapling/fir_sapling.gltf')).scene; s.updateMatrixWorld(true); const N = 2048, gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); gl.setSize(N, N); gl.setClearColor(0, 0); gl.outputColorSpace = THREE.SRGBColorSpace;
  const box = [[-.02, .43, .67], [.99, .3, .5], [1.99, .24, .4]], C = document.createElement('canvas'), M = document.createElement('canvas'); C.width = C.height = M.width = M.height = 1024; const c = C.getContext('2d'), m = M.getContext('2d');
  const ms = []; s.traverse(n => { if (n.isMesh) { ms.push(n); n.userData.a = new THREE.MeshBasicMaterial({ map: n.material.map }); n.userData.b = new THREE.MeshNormalMaterial({ normalMap: n.material.normalMap }); } });
  const defs = [[0, 0, 0], [1, 0, 1], [0, 1, 2], [1, 1, 0]];
  c.fillStyle = '#26321c'; c.fillRect(0, 0, 1024, 1024); m.fillStyle = '#808000'; m.fillRect(0, 0, 1024, 1024); const acc = document.createElement('canvas'); acc.width = acc.height = 512; const a = acc.getContext('2d', { willReadFrequently: true });
  for (const [ix, iy, k] of defs) {
    const top = [1.3, .96, .75][k], cx = [-.01, .99, 1.99][k], cam = new THREE.OrthographicCamera(cx - top / 2, cx + top / 2, top, 0, -5, 5), ang = iy && ix ? Math.PI / 2 : 0; if (ang) { cam.left = -top / 2; cam.right = top / 2; } cam.position.set(ang ? 0 : 0, 0, 0); if (ang) cam.rotation.y = ang; cam.updateProjectionMatrix();
    for (const n of ms) { const b = n.geometry.boundingBox || (n.geometry.computeBoundingBox(), n.geometry.boundingBox), x = (b.min.x + b.max.x) / 2 + n.matrixWorld.elements[12]; n.visible = Math.abs(x - [0, 1, 2][k]) < .3; }
    gl.setClearColor(0, 0); for (const n of ms) n.material = n.userData.a; gl.render(s, cam); a.clearRect(0, 0, 512, 512); a.imageSmoothingQuality = 'high'; a.drawImage(gl.domElement, 0, 0, 512, 512); const d = a.getImageData(0, 0, 512, 512), al = new Uint8ClampedArray(512 * 512); for (let i = 0; i < al.length; i++) al[i] = d.data[i * 4 + 3];
    for (let i = 0; i < 6; i++) { c.save(); c.globalAlpha = 1; for (const [x, y] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) { c.beginPath(); c.save(); c.rect(ix * 512, iy * 512, 512, 512); c.clip(); c.drawImage(acc, ix * 512 + x * (1 - i / 6), iy * 512 + y * (1 - i / 6)); c.restore(); } c.restore(); } c.drawImage(acc, ix * 512, iy * 512);
    for (const n of ms) n.material = n.userData.b; gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.render(s, cam); gl.outputColorSpace = THREE.SRGBColorSpace; a.fillStyle = '#8080ff'; a.fillRect(0, 0, 512, 512); a.drawImage(gl.domElement, 0, 0, 512, 512); const e = a.getImageData(0, 0, 512, 512); for (let i = 0; i < al.length; i++) { e.data[i * 4 + 2] = al[i]; e.data[i * 4 + 3] = 255; } m.putImageData(e, ix * 512, iy * 512);
  }
  gl.dispose(); return [await save(C, 'tex/bough_d.webp', .85), await save(M, 'tex/bough_n.webp', .92)];
}
// Carols and bells to MP3, mono, levelled.
export async function audio() {
  const lame = await new Promise((r, j) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js'; s.onload = () => r(window.lamejs); s.onerror = j; document.head.append(s); });
  const out = [], ac = new OfflineAudioContext(1, 1, 44100); for (const [f, kb] of [['silent_night.ogg', 96], ['midnight_clear_deck_the_halls.mp3', 96], ['o_come_all_ye_faithful.mp3', 96], ['joy_to_the_world.ogg', 80], ['sleigh_bells.wav', 96]]) {
    const b = await ac.decodeAudioData(await (await fetch('/assets-raw/audio/' + f)).arrayBuffer()), n = b.length, x = new Float32Array(n); for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) x[i] += d[i] / b.numberOfChannels; }
    let pk = 0, e = 0; for (const v of x) { pk = Math.max(pk, Math.abs(v)); e += v * v; } const rms = Math.sqrt(e / n), g = Math.min(.95 / pk, .12 / rms), I = Int16Array.from(x, v => Math.max(-1, Math.min(1, v * g)) * 32767), enc = new lame.Mp3Encoder(1, 44100, kb), parts = []; for (let i = 0; i < n; i += 1152) { const q = enc.encodeBuffer(I.subarray(i, i + 1152)); if (q.length) parts.push(q); } parts.push(enc.flush());
    const env = []; const w = 44100; for (let i = 0; i < n; i += w * 4) { let s = 0; const m = Math.min(n, i + w * 4); for (let k = i; k < m; k++) s += x[k] * x[k]; env.push(Math.round(Math.sqrt(s / (m - i)) * g * 100)); }
    const blob = new Blob(parts); await B.put('sound/' + f.replace(/\.\w+$/, '.mp3'), blob); out.push([f, +b.duration.toFixed(1), Math.round(blob.size / 1024), env.join(' ')]);
  } return out;
}
