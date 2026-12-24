// The lay of the land and everything standing on it. The road runs from z=+30 down to the cabin at z=-460.
import * as THREE from 'three';
import { Batch, Bulbs, T, hex, rnd, pick, clamp, lerp, smooth, SNOW, mats, initSigns, signUV, sashUV, shopUV, archGeo, prismGeo, moundGeo, loft, raw, gridGeo, roadTex, discTex, smoke, snowfall } from './kit.js';
import { person, lantern, gift, wreath, swag, horse, pineGeo, bareTree, lit } from './props.js';

export const END = -443, STOPS = [['Main Street', 6], ['Carolers', -72], ['Church', -166], ['Bridge', -262], ['Cabin', -408]];
export const roadX = z => 10 * smooth(175, 250, -z) - 26 * smooth(302, 372, -z) + 8 * smooth(376, 430, -z);
export const roadY = z => 1.5 * smooth(178, 215, -z) - 1.1 * smooth(235, 270, -z) + 4 * smooth(305, 430, -z);
export const roadPsi = z => Math.atan(-(roadX(z + .5) - roadX(z - .5)) * -1);
const halfW = z => lerp(5, 3.7, smooth(168, 185, -z));
export const limit = z => lerp(lerp(3.3, 2.1, smooth(168, 190, -z)), .7, smooth(262, 274, -z) * (1 - smooth(300, 310, -z)));
const BR = [-277, -297], creekZ = x => -287 + 5 * Math.sin((x - 10) * .045);
const CH = { x: 25, z: -212 }, POND = { x: -19, z: -226, r: 11 }, CAB = { x: roadX(-460), z: -462 };
const pads = [[CH.x, CH.z, 16, 1.7, 14], [POND.x, POND.z, 12, .7, 9], [CAB.x, CAB.z, 13, 4.5, 16]];
export function ground(x, z) {
  const rx = roadX(z), d = Math.abs(x - rx), ry = roadY(z), town = smooth(58, 80, d) * (1 - smooth(168, 200, -z)) + smooth(6, 26, d) * smooth(168, 200, -z);
  let h = ry + town * ((Math.sin(x * .09 + z * .05) + Math.sin(z * .083 - x * .04) * .8 + 1.1) * 1.0 + smooth(24, 130, d) * 17 * (.75 + .25 * Math.sin(z * .021 + x * .013)));
  h += smooth(halfW(z), halfW(z) + 1.6, d) * (.22 + .1 * Math.sin(z * .9 + x)) * smooth(160, 185, -z);
  for (const [px, pz, r, y, f] of pads) h = lerp(h, y, (1 - smooth(r, r + f, Math.hypot(x - px, z - pz))) * smooth(5, 12, d));
  const c = (z - creekZ(x)) / 4.6; return h - 3.1 * Math.exp(-c * c * c * c);
}

export function buildWorld(scene) {
  const chunks = {}, W = z => chunks[Math.floor(-z / 70)] ??= new Batch(), at = (x, z, ry, f, y) => W(z).in(T(x, y ?? ground(x, z), z, ry), f);
  const bulbs = new Bulbs(), lamps = [], chimneys = [], glows = [], anim = [];
  const glow = (x, z, r, c = '#ff9c42', k = .5, y) => glows.push([x, (y ?? ground(x, z)) + .07, z, r, c, k]);
  const signs = [['Hartwell & Sons', 'General store, est. 1874', 0], ['The Gilded Crust', 'Bakery & confections', 1], ['Tinker & Thimble', 'Toys and dolls', 2], ['Post Office', 'Juniper Falls', 0], ['Marlowe & Finch', 'Booksellers', 3], ['The Copper Kettle', 'Tea room', 1], ['Aldous Wren', 'Clockmaker', 2], ['Juniper Inn', 'Rooms, suppers, stabling', 0], ['Penrose Apothecary', '', 3], ['Fairweather', 'Hats and woolens', 1], ['Bell & Taper', 'Candles', 2], ['Oakes Hardware', 'Lamps, sleds, skates', 0], ['Juniper Falls Town Hall', '', 3], ['Hot chestnuts', '', 1], ['Hope Creek Bridge  1881', '', 1], ['Juniper Falls', 'Mind your horses', 0]];
  initSigns(signs);

  // --- Terrain and road ---
  const NX = 92, z0 = 90, z1 = -600, NZ = 300, tp = [], ti = [];
  for (let j = 0; j <= NZ; j++) { const z = lerp(z0, z1, j / NZ); for (let i = 0; i <= NX; i++) { const u = i / NX * 2 - 1, x = roadX(z) + Math.sign(u) * (Math.abs(u) * 14 + Math.abs(u) ** 3 * 170); tp.push(x, ground(x, z) - .02, z); } }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; ti.push(a, a + 1, b, a + 1, b + 1, b); }
  const tuv = []; for (let i = 0; i < tp.length; i += 3) tuv.push(tp[i] / 5, tp[i + 2] / 5);
  const tg = raw(tp, null, tuv, ti), tc = []; for (let i = 0; i < tp.length / 3; i++) { const k = .9 + .1 * tg.attributes.normal.getY(i); tc.push(SNOW.r * k * .97, SNOW.g * k, SNOW.b * k); }
  tg.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3)); const terrain = new THREE.Mesh(tg, mats.snow); terrain.receiveShadow = true; scene.add(terrain);
  const rp = [], ru = [], ri = []; let n = 0;
  for (let z = 34; z >= END - 12; z -= 1.5, n++) { const w = halfW(z) + .5; for (let i = 0; i < 7; i++) { const u = i / 6 - .5; rp.push(roadX(z) + u * 2 * w, roadY(z) + .035 + (.25 - u * u) * .12, z); ru.push(u + .5, -z / 9); } if (n) for (let i = 0; i < 6; i++) { const a = (n - 1) * 7 + i; ri.push(a, a + 1, a + 7, a + 1, a + 8, a + 7); } }
  const road = new THREE.Mesh(raw(rp, null, ru, ri), new THREE.MeshStandardMaterial({ map: roadTex, transparent: true, roughness: .75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); road.receiveShadow = true; road.renderOrder = 1; scene.add(road);

  // --- Street furniture ---
  function lampPost(x, z, y = ground(x, z)) {
    at(x, z, 0, b => {
      const ir = '#1d2a28'; b.cyl('gloss', ir, .13, .19, .45, 0, 0, 0, 10); b.cyl('gloss', ir, .055, .085, 2.9, 0, .4, 0, 10); b.torus('gloss', ir, .09, .03, 0, 1.1, 0, Math.PI / 2); b.torus('gloss', ir, .08, .025, 0, 3.1, 0, Math.PI / 2);
      b.cyl('gloss', ir, .13, .06, .14, 0, 3.24, 0, 6); b.cyl('glow', lit('#ffa845', 2.1), .17, .11, .42, 0, 3.38, 0, 6);
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; b.tube('gloss', ir, [[Math.sin(a) * .115, 3.38, Math.cos(a) * .115], [Math.sin(a) * .178, 3.8, Math.cos(a) * .178]], .013, 4); }
      b.cyl('gloss', ir, .04, .23, .2, 0, 3.8, 0, 6); b.cyl('snow', SNOW, .05, .21, .13, 0, 3.88, 0, 8); b.ball('gloss', ir, .04, 0, 4.05, 0);
      const pts = []; for (let i = 0; i < 18; i++) pts.push([Math.cos(i * .9) * .1, .5 + i * .145, Math.sin(i * .9) * .1]); b.tube('plain', '#234f30', pts, .045, 5);
      for (const s of [0, Math.PI]) b.in(T(0, 0, 0, s), q => { q.box('gloss', '#b3202f', .2, .12, .05, -.1, 2.72, .13, 0, 0, .35); q.box('gloss', '#b3202f', .2, .12, .05, .1, 2.65, .13, 0, 0, -.35); q.box('gloss', '#b3202f', .07, .34, .03, -.05, 2.36, .13, 0, 0, -.16); q.box('gloss', '#b3202f', .07, .34, .03, .05, 2.36, .13, 0, 0, .16); });
      b.mound(.9, .9, .22, 0, -.02, 0);
    }, y);
    bulbs.add(x, y + 3.6, z, '#ffb45e', .34, .15); lamps.push([x, y + 3.5, z, 1]); glow(x, z, 5.2, '#ffa04a', .5, y);
  }
  // Pavements with ploughed snow along the curb.
  for (const s of [-1, 1]) for (let z = 28; z > -168; z -= 14) {
    at(s * 8, z - 7, 0, b => { b.box('snow', '#c3cadb', 5.6, .16, 14, 0, 0, 0); b.mound(5.7, 14.2, .1, 0, .15, 0); }, 0);
    const k = 4; for (let i = 0; i < k; i++) at(s * (5.25 + rnd(-.08, .12)), z - 1.75 - i * 3.5, 0, b => b.mound(rnd(1.1, 1.5), rnd(4.6, 5.6), rnd(.28, .55), 0, 0, 0), 0);
  }
  for (let i = 0; i < 10; i++) { const z = 14 - i * 19; lampPost(-6.1, z, .16); lampPost(6.1, z - 9.5, .16); }
  for (const [s, z] of [[-1, -188], [1, -192], [-1, -206], [1, -243], [-1, -262], [-1, -312], [1, -334], [-1, -356], [1, -378], [-1, -400], [1, -418]]) lampPost(roadX(z) + s * (halfW(z) + .9), z);

  // --- Buildings: fronts face +z in their own frame ---
  const DARK = lit('#33425f', .55);
  const sash = (b, x, y, w, h, on, trim, o = {}) => {
    b.box('plain', trim, w + .26, h + .22, .1, x, y - .1, 0); b.quad('win', on ? lit('#ffc67c', rnd(.8, 1.15)) : DARK, w, h, x, y, .056, sashUV(on ? Math.floor(rnd(4)) : 0));
    b.box('plain', trim, w + .42, .1, .24, x, y - .18, .06); b.mound(w + .4, .24, .09, x, y - .085, .07); b.box('plain', trim, w + .46, .17, .2, x, y + h + .1, .05); b.mound(w + .44, .2, .07, x, y + h + .265, .06);
    if (o.shut) for (const s of [-1, 1]) { b.box('plain', o.shut, w * .44, h + .06, .06, x + s * (w * .72 + .14), y - .03, .02); for (let i = 0; i < 5; i++) b.box('plain', hex(o.shut).multiplyScalar(.7), w * .34, .03, .02, x + s * (w * .72 + .14), y + .12 + i * h / 5, .055); }
    if (o.wreath) wreath(b, null, x, y + h * .62, .12, w * .23);
  };
  const door = (b, x, y, c, z = 0, w = 1, h = 2.2) => {
    b.box('plain', '#f0e8d8', w + .3, h + .5, .1, x, y, z); b.box('gloss', c, w, h, .08, x, y, z + .05); b.quad('win', lit('#ffdf9c', 1.1), w, .26, x, y + h + .07, z + .056, [.01, .97, .1, .02]);
    for (const s of [-1, 1]) { b.box('gloss', hex(c).multiplyScalar(.65), w * .34, h * .3, .02, x + s * w * .22, y + .18, z + .09); b.box('gloss', hex(c).multiplyScalar(.65), w * .34, h * .42, .02, x + s * w * .22, y + h * .48, z + .09); }
    b.ball('brass', '#e2b45c', .045, x + w * .38, y + h * .45, z + .12); wreath(b, bulbs, x, y + h * .72, z + .14, .24);
  };
  const icicles = (b, x0, x1, y, z) => { for (let x = x0; x < x1; x += rnd(.12, .5)) { const h = rnd(.12, .5); b.cyl('ice', '#cfe4f7', .028, .003, h, x, y - h, z, 5); } };
  const chimney = (b, x, y, z, h = 1.6, c = '#7c3a2c') => { b.box('brick', c, .8, h, .7, x, y, z); b.box('stone', '#a9a59c', .98, .16, .88, x, y + h, z); b.mound(.96, .86, .2, x, y + h + .15, z); for (const s of [-.18, .18]) b.cyl('plain', '#9c5a40', .11, .13, .36, x + s, y + h + .14, z, 8); const p = b.world(x, y + h + .6, z); chimneys.push({ x: p.x, y: p.y, z: p.z }); };
  function gableRoof(b, w, d, y, rise, over = .45, snow = .3, col = '#4a4038') { // ridge along x
    const a = Math.atan2(rise, d / 2), L = Math.hypot(rise, d / 2) + over / Math.cos(a) * .9;
    for (const s of [1, -1]) b.in(T(0, y + rise, 0, s > 0 ? 0 : Math.PI), q => q.in(T(0, 0, 0, 0, a), r => { r.box('plank', col, w + over * 2, .14, L, 0, -.03, L / 2); r.add('snow', moundGeo(w + over * 2 + .1, L + .3, snow), SNOW, T(0, .1, L / 2 + .02)); }));
    b.loft('snow', SNOW, [[[-w / 2 - over, y + rise + .12, 0], .2, .28], [[0, y + rise + .16, 0], .24, .32], [[w / 2 + over, y + rise + .12, 0], .2, .28]], 8);
  }
  let signNo = 0;
  function shop(o) {
    const { w, fl = 2, d = 11, mat = 'brick', c, trim = '#efe5d2', paint, disp = 0, roof = 'flat', aw } = o, H = 4.1 + (fl - 1) * 3.2;
    return b => {
      b.box(mat, c, w, H, d, 0, 0, -d / 2); if (mat === 'brick') for (const s of [-1, 1]) b.box('stone', '#cfc7b8', .36, H, .12, s * (w / 2 - .18), 0, .03);
      // Painted shopfront with two lit displays and a recessed door
      b.box('gloss', paint, w - .7, 3.4, .22, 0, 0, .04); const ww = (w - 3) / 2;
      for (const s of [-1, 1]) { const x = s * (w / 2 - .62 - ww / 2); b.box('plain', trim, ww + .2, 2.02, .08, x, .72, .13); b.quad('win', lit('#ffd090', 1.05), ww, 1.82, x, .82, .18, shopUV(disp)); b.box('gloss', hex(paint).multiplyScalar(.7), ww * .9, .4, .04, x, .2, .15); b.box('plain', trim, ww + .3, .08, .3, x, .66, .2); b.mound(ww + .3, .3, .12, x, .73, .22); for (let i = 0; i <= 6; i++) { const p = b.world(x - ww / 2 + i * ww / 6, 2.66, .24); bulbs.add(p.x, p.y, p.z, pick(['#ffcf7a', '#ff6a58', '#7fd08a', '#8cc4ff']), .055); } }
      door(b, 0, .1, o.door || '#8c1f2c', .12, 1.02, 2.15); b.box('stone', '#a9a59c', 1.6, .12, .7, 0, 0, .45);
      b.box('gloss', paint, w - .5, .92, .2, 0, 3.12, .1); b.quad('sign', '#ffffff', w - 1.0, .8, 0, 3.18, .21, signUV(signNo++)); b.box('plain', trim, w - .2, .14, .5, 0, 4.02, .16); b.mound(w - .2, .52, .2, 0, 4.15, .17); icicles(b, -w / 2 + .3, w / 2 - .3, 4.03, .38);
      if (aw) { const m = Math.round((w - .8) / .5), sw = (w - .8) / m; for (let i = 0; i < m; i++) b.box('plain', i % 2 ? '#efe5d2' : aw, sw, .05, 1.35, -(w - .8) / 2 + (i + .5) * sw, 2.76, .78, 0, .36); b.in(T(0, 2.86, .74, 0, .36), q => q.mound(w - .9, 1.25, .16, 0, 0, 0)); }
      swag(b, bulbs, [-w / 2 + .2, 4.0, .46], [0, 4.0, .46], .32, .08, ['#ffd27a'], .36); swag(b, bulbs, [0, 4.0, .46], [w / 2 - .2, 4.0, .46], .32, .08, ['#ffd27a'], .36);
      const nW = Math.max(2, Math.round(w / 2.5)); for (let f = 1; f < fl; f++) for (let i = 0; i < nW; i++) sash(b, (i - (nW - 1) / 2) * (w - 1) / nW, 4.95 + (f - 1) * 3.2, 1.02, 1.8, rnd() < .74, trim, { shut: mat === 'board' && o.shut, wreath: f === 1 });
      if (roof === 'flat') {
        b.box('plain', trim, w + .16, .22, .36, 0, H - .1, .06); for (let x = -w / 2 + .3; x < w / 2; x += .62) b.box('plain', trim, .16, .34, .34, x, H + .12, .1); b.box('plain', trim, w + .4, .2, .74, 0, H + .46, .12); b.box(mat, c, w, .5, .4, 0, H, -.1);
        b.mound(w + .4, .8, .3, 0, H + .65, .12); b.mound(w - .2, d - .6, .34, 0, H + .02, -d / 2 - .2); icicles(b, -w / 2, w / 2, H + .47, .46);
        if (o.ped) { b.add(mat, prismGeo(.3, 1.1, w * .46), c, T(0, H + .66, .1, Math.PI / 2)); for (const s of [-1, 1]) b.box('plain', trim, w * .265, .12, .42, s * w * .118, H + 1.17, .1, 0, 0, -s * .44); }
        for (let i = 0; i <= w * 2; i++) { const p = b.world(-w / 2 + i * .5, H + .44, .54); bulbs.add(p.x, p.y, p.z, '#ffd27a', .075); }
        chimney(b, w * .3, H, -d * .35);
      } else {
        const rise = w * .46; b.add(mat, prismGeo(d - .06, rise, w), c, T(0, H, -d / 2, Math.PI / 2)); b.in(T(0, 0, -d / 2, Math.PI / 2), q => gableRoof(q, d, w, H, rise)); sash(b, 0, H + .55, .95, 1.5, true, trim, { wreath: true });
        const e = w / 2 + .3; for (const s of [-1, 1]) for (let i = 0; i <= 11; i++) { const t = i / 11, p = b.world(s * e * (1 - t), H - .22 + rise * t * 1.05, .52); bulbs.add(p.x, p.y, p.z, pick(['#ffd27a', '#ff6a58', '#7fd08a', '#8cc4ff']), .09); }
        chimney(b, w * .28, H + rise * .3, -d * .5, rise);
      }
      const p = b.world(0, 0, 1.6); glow(p.x, p.z, w * .62, '#ff9a40', .42, .27);
    };
  }
  const brick = ['#8a3d2d', '#7a3428', '#a35a3e', '#6d3a32'], C = (x, z, ry, o) => at(x, z, ry, shop(o), .1), L = Math.PI / 2, X = 10.6;
  C(-X, 16, L, { w: 10, fl: 2, c: brick[0], paint: '#17443a', disp: 3, ped: 1 });
  C(-X, 5.6, L, { w: 9, fl: 2, mat: 'board', c: '#ead9b2', paint: '#7d1f2b', disp: 1, roof: 'gable', aw: '#a51f30', door: '#17443a', shut: '#2f5a49' });
  C(-X, -5, L, { w: 10, fl: 3, c: brick[1], paint: '#203a5c', disp: 0, ped: 1 });
  C(-X, -15.6, L, { w: 9.6, fl: 2, c: brick[2], paint: '#17443a', disp: 3 });
  C(-X, -26, L, { w: 9.4, fl: 2, mat: 'board', c: '#8fa9a0', paint: '#4a2c1a', disp: 2, roof: 'gable', shut: '#7d1f2b' });
  C(-X, -36.4, L, { w: 9.4, fl: 3, c: brick[3], paint: '#7d1f2b', disp: 1, aw: '#23523a' });
  C(X, 15, -L, { w: 9.4, fl: 3, c: brick[2], paint: '#203a5c', disp: 2, ped: 1 });
  C(X, 4, -L, { w: 11, fl: 3, mat: 'board', c: '#d8c4a0', paint: '#17443a', disp: 3, roof: 'flat', aw: '#23523a', shut: '#17443a', ped: 1 });
  C(X, -7, -L, { w: 9.4, fl: 2, c: brick[0], paint: '#4a2c1a', disp: 2 });
  C(X, -17.4, -L, { w: 9, fl: 2, mat: 'board', c: '#b0564a', paint: '#efe0c2', disp: 0, roof: 'gable', door: '#17443a', shut: '#efe0c2' });
  C(X, -28, -L, { w: 10, fl: 3, c: brick[1], paint: '#203a5c', disp: 3, ped: 1 });
  C(X, -39, -L, { w: 10, fl: 2, c: brick[3], paint: '#17443a', disp: 1, aw: '#a51f30' });

  // Houses with porches further along
  const house = (w, c, trim, dc, o = {}) => b => {
    const d = 8, H = 5.9, rise = 3; b.box('stone', '#8b8f9b', w + .2, .5, d + .2, 0, 0, -d / 2); b.box('board', c, w, H, d, 0, .4, -d / 2);
    b.add('board', prismGeo(w - .05, rise, d), c, T(0, H + .4, -d / 2)); b.in(T(0, 0, -d / 2), q => gableRoof(q, w, d, H + .38, rise));
    b.in(T(-w * .22, 0, .1), q => { q.box('board', c, w * .4, H + 1.4, 1.2, 0, .4, -.3); q.add('board', prismGeo(2.6, w * .22, w * .4), c, T(0, H + 1.8, -.98, Math.PI / 2)); q.in(T(0, 0, -.9, Math.PI / 2), r => gableRoof(r, 2.6, w * .4, H + 1.78, w * .22, .25, .22)); sash(q, 0, 4.2, 1.1, 1.7, true, trim, { wreath: true }); sash(q, 0, 6.5, .7, .9, true, trim); });
    sash(b, w * .14, 4.2, .95, 1.6, rnd() < .7, trim, { shut: dc }); sash(b, w * .36, 4.2, .95, 1.6, true, trim, { shut: dc });
    b.box('plank', '#9b8f80', w, .16, 2.4, 0, .46, 1.2); b.box('stone', '#8b8f9b', w - .2, .46, 2.2, 0, 0, 1.2); b.in(T(0, 3.36, .1, 0, .2), q => { q.box('plank', '#4a4038', w + .3, .12, 2.7, 0, 0, 1.3); q.mound(w + .4, 2.8, .3, 0, .1, 1.32); });
    for (const x of [-w / 2 + .15, -w * .17, w * .17, w / 2 - .15]) { b.box('plain', trim, .15, 2.5, .15, x, .6, 2.25); b.box('plain', trim, .3, .14, .3, x, 2.9, 2.25); }
    for (const [a, e] of [[-w / 2 + .15, -w * .17], [w * .17, w / 2 - .15]]) { b.box('plain', trim, e - a, .08, .08, (a + e) / 2, 1.42, 2.25); for (let x = a + .25; x < e; x += .27) b.box('plain', trim, .05, .8, .05, x, .62, 2.25); b.mound(e - a, .13, .09, (a + e) / 2, 1.49, 2.25); swag(b, bulbs, [a, 1.4, 2.32], [e, 1.4, 2.32], .22, .06, ['#ffd27a'], .3); }
    sash(b, -w * .3, 1.35, 1.2, 1.6, true, trim); sash(b, w * .3, 1.35, 1.2, 1.6, true, trim); door(b, 0, .62, dc, .04); for (let i = 0; i < 3; i++) b.box('stone', '#a9a59c', 1.8, .16 * (3 - i), .34, 0, 0, 2.6 + i * .32);
    for (let i = 0; i <= w * 2.2; i++) { const p = b.world(-w / 2 + i / 2.2, 2.95, 2.72); bulbs.add(p.x, p.y, p.z, pick(o.cols || ['#ffd27a']), .08); } icicles(b, -w / 2, w / 2, 3.0, 2.75);
    chimney(b, w * .32, H + 1.6, -d * .5, 2.7); for (let x = -w / 2 - 1; x < w / 2 + 1; x += .3) if (Math.abs(x) > .9) { b.box('plain', '#efe9dc', .11, .78, .035, x, 0, 4.4); b.cyl('snow', SNOW, .01, .08, .1, x, .77, 4.4, 5); } for (const s of [-1, 1]) for (const y of [.25, .58]) b.box('plain', '#efe9dc', w / 2 + .1, .06, .04, s * (w / 4 + .95), y, 4.36);
    for (const s of [-1, 1]) b.in(T(s * (w / 2 + .02), 0, -d / 2, s * L), q => { for (const x of [-2, 2]) { sash(q, x, 1.35, 1, 1.6, rnd() < .75, trim); sash(q, x, 4.2, 1, 1.6, rnd() < .7, trim); } sash(q, 0, 6.9, .7, 1, true, trim); });
    const p = b.world(0, 0, 3.4); glow(p.x, p.z, w * .55, '#ff9a40', .42);
  };
  const many = ['#ffd27a', '#ff6a58', '#7fd08a', '#8cc4ff'];
  at(17, -55, -L, house(10, '#5f7f8c', '#f3ecdc', '#8c1f2c', { cols: many }), 0); at(17, -69.5, -L, house(9.6, '#d9c08a', '#f7f1e4', '#17443a'), 0); at(17, -84, -L, house(10, '#8a3d3a', '#f3ecdc', '#203a5c', { cols: many }), 0); at(17, -98.5, -L, house(9.6, '#e7ddcb', '#f7f1e4', '#8c1f2c'), 0); at(17, -113, -L, house(10, '#6b8a74', '#f3ecdc', '#7d1f2b', { cols: many }), 0); at(17, -128, -L, house(10, '#cda27a', '#f7f1e4', '#17443a'), 0); at(17.5, -143, -L, house(9.4, '#7a86a3', '#f3ecdc', '#8c1f2c', { cols: many }), 0);
  at(-17, -117, L, house(10, '#e2cfa2', '#f7f1e4', '#8c1f2c', { cols: many }), 0); at(-17, -132, L, house(9.6, '#73908f', '#f3ecdc', '#7d1f2b'), 0); at(-17.5, -147, L, house(10, '#a8544a', '#f7f1e4', '#17443a', { cols: many }), 0);

  // Town hall closes the street behind the start.
  at(0, 42, Math.PI, b => {
    b.box('stone', '#c9c0ae', 19, 9, 10, 0, 0, -5); b.box('stone', '#b7ae9c', 19.4, .5, 10.4, 0, 8.8, -5); b.in(T(0, 0, -5), q => gableRoof(q, 19, 10, 9.2, 3)); b.add('stone', prismGeo(3, 2.6, 8), '#c9c0ae', T(0, 9.2, 0, L)); b.in(T(0, 0, -.4, L), q => gableRoof(q, 3.4, 8, 9.2, 2.6, .3));
    for (let i = 0; i < 4; i++) { const x = -3.3 + i * 2.2; b.cyl('plain', '#e6decd', .3, .36, 7.8, x, .8, 1.3, 14); b.box('plain', '#e6decd', .85, .3, .85, x, 8.6, 1.3); } b.box('stone', '#a9a59c', 9, .8, 3, 0, 0, 1);
    for (const x of [-7.8, -5.6, 5.6, 7.8]) { sash(b, x, 1.6, 1.2, 2.2, true, '#efe5d2', { wreath: true }); sash(b, x, 5.6, 1.2, 2, true, '#efe5d2'); } door(b, 0, .8, '#8c1f2c', .05, 1.8, 3); b.quad('sign', '#ffffff', 6.4, .8, 0, 5.4, .1, signUV(12));
    b.box('stone', '#c9c0ae', 3.4, 5, 3.4, 0, 12, -3.5); b.cyl('glow', lit('#ffe6ae', 1.5), 1.05, 1.05, .1, 0, 14.4, -1.75, 24, 0, Math.PI / 2); b.box('gloss', '#1b1512', .09, .8, .05, 0, 14.4, -1.6); b.box('gloss', '#1b1512', .08, .55, .05, .1, 14.4, -1.6, 0, 0, -1.1); b.cyl('plank', '#3d5a52', .1, 2.6, 4, 0, 17, -3.5, 4, L / 2); b.cyl('snow', SNOW, .1, 2.2, 3.2, 0, 17.9, -3.5, 4, L / 2);
  }, 0);

  // Strings of lights across the street
  for (const z of [10, -10.5, -31, -52, -108, -138]) W(z).in(T(0, 0, z), b => { const y = z > -45 ? 7.6 : 5.4, e = z > -45 ? 10.3 : 9.6; if (z < -45) for (const s of [-1, 1]) b.cyl('gloss', '#1d2a28', .06, .08, y, s * e, 0, 0, 8); swag(b, bulbs, [-e, y, 0], [0, y - .5, 0], .5, .1, ['#ffdc96', '#ffdc96', '#ff6a58'], .42, false, .1); swag(b, bulbs, [0, y - .5, 0], [e, y, 0], .5, .1, ['#ffdc96', '#ffdc96', '#7fd08a'], .42, false, .1); wreath(b, bulbs, 0, y - 1.15, .05, .5); });

  // --- Town square: the great tree, the choir, a snowman and a chestnut cart ---
  const TREE = [-21.5, -103], big = pineGeo(13, 34, .28, .3), S = 17;
  const tm = new THREE.Mesh(big, mats.plain); tm.scale.setScalar(S); tm.position.set(TREE[0], 0, TREE[1]); tm.castShadow = tm.receiveShadow = true; scene.add(tm);
  at(TREE[0], TREE[1], 0, b => {
    for (let i = 0; i < 620; i++) { const t = Math.pow(rnd(), 1.5) * .93, r = (.3 * (1 - t) ** .82 + .02) * S * rnd(.8, .98), a = rnd(6.283); bulbs.add(TREE[0] + Math.cos(a) * r, (.1 + t * .81) * S + rnd(-.1, .25), TREE[1] + Math.sin(a) * r, pick(['#ffd27a', '#ffd27a', '#ffeec2', '#ff5a4a', '#69c47c', '#7ab8ff']), rnd(.11, .19)); }
    for (let i = 0; i < 120; i++) { const t = rnd(.9), r = (.3 * (1 - t) ** .82 + .02) * S * .94, a = rnd(6.283); b.ball('gloss', pick(['#c4283a', '#e2b45c', '#dfe6ee', '#2f6fa8']), rnd(.13, .22), Math.cos(a) * r, (.095 + t * .81) * S, Math.sin(a) * r); }
    const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? .34 : .85; i ? st.lineTo(Math.cos(a) * r, Math.sin(a) * r) : st.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const sg = new THREE.ExtrudeGeometry(st, { depth: .16, bevelEnabled: false }); for (const r of [0.5, 0.5 + L]) b.add('glow', sg, lit('#ffd46e', 2.2), T(0, S * .985, 0, r));
    b.cyl('stone', '#9a9ca6', 3.2, 3.3, .5, 0, 0, 0, 20); b.mound(6.4, 6.4, .3, 0, .46, 0); for (let i = 0; i < 16; i++) { const a = i * .39; gift(b, pick(['#a51f30', '#2f5d86', '#2f6b45', '#efe3cb', '#d9ab55']), pick(['#f0d48a', '#efe3cb', '#7d1524']), rnd(.4, .8), rnd(.3, .7), rnd(.4, .8), Math.cos(a) * 2.5, .55, Math.sin(a) * 2.5, a); }
  }, .05); bulbs.add(TREE[0], S + .1, TREE[1], '#ffcf6a', 1.1, .3); lamps.push([TREE[0] + 6, 4, TREE[1] + 4, 1.6]); glow(TREE[0], TREE[1], 13, '#ffa851', .55, .12);
  for (const [x, z, h] of [[-24, -72, 8], [-40, -60, 9], [-41, -90, 8], [-13.5, -54, 7]]) at(x, z, 0, b => { bareTree(b, bulbs, 0, 0, 0, h); b.mound(1.6, 1.6, .3, 0, 0, 0); });
  for (const [x, z, r] of [[-46, -58, L], [-46, -72, L], [-46, -87, L]]) at(x, z, r, house(10, pick(['#8a3d3a', '#d9c08a', '#5f7f8c']), '#f3ecdc', '#17443a', { cols: many }), 0);
  const bench = (x, z, ry) => at(x, z, ry, b => { for (const s of [-.7, .7]) { b.box('gloss', '#1d2a28', .06, .45, .45, s, 0, 0); b.box('gloss', '#1d2a28', .06, .5, .06, s, .42, -.22, 0, -.15); } for (let i = 0; i < 3; i++) { b.box('plank', '#7a4f2e', 1.7, .05, .12, 0, .44, -.13 + i * .15); b.box('plank', '#7a4f2e', 1.7, .11, .04, 0, .56 + i * .14, -.24 - i * .02); } b.mound(1.6, .45, .14, 0, .48, .02); });
  bench(-17, -84, 2.4); bench(-19, -68, .8); bench(-9.4, -22, L); bench(9.4, -12, -L); bench(9.4, -34, -L);

  // Choir of seven in an arc, turned toward the approaching carriage
  const choir = new THREE.Vector3(-8.6, .2, -86), singers = [];
  const cast = [['#7d1524', 1, 'bonnet', '#7d1524', '#efe3cb'], ['#23324a', 0, 'top'], ['#1f5140', 1, 'bonnet', '#1f5140', '#efe3cb'], ['#4a2c1a', 0, 'flat', '#5b4430'], ['#5a2f55', 1, 'bonnet', '#5a2f55', '#e9e0d0'], ['#2f5d86', 1, 'knit', '#a51f30', '#fff', .7], ['#a3622c', 0, 'knit', '#1f5140', 0, .66]];
  const place = [[-2.4, .5], [-1.45, 0], [-.5, -.25], [.5, -.25], [1.45, 0], [-.5, .85], [.45, .85]];
  cast.forEach(([coat, skirt, hat, hatCol, trim, s = 1], i) => {
    const g = new THREE.Group(), b = new Batch(), a = 1.12; person(b, { coat, skirt, hat, hatCol, trim, arms: 'book', cape: i === 1 ? '#17161a' : i === 2 ? '#7d1524' : 0, skin: SK[i] }); b.build(g);
    const m = new THREE.Mesh(new THREE.SphereGeometry(.03, 10, 8), new THREE.MeshStandardMaterial({ color: '#3a0d10', roughness: .8 })); m.position.set(0, 1.565, .113); g.add(m);
    const [px, pz] = place[i]; g.scale.setScalar(s); g.position.set(choir.x + Math.cos(a) * px + Math.sin(a) * pz, .27, choir.z - Math.sin(a) * px + Math.cos(a) * pz); g.rotation.y = a - px * .13; scene.add(g); singers.push({ g, m, k: i * 1.7 });
  });
  at(choir.x + 1.6, choir.z - 3, 0, b => lantern(b, 0, .02, 0, 2.2), .27); at(choir.x + 1.1, choir.z + 2.8, 0, b => { lantern(b, 0, .02, 0, 2.2); }, .27); lamps.push([choir.x + 2.6, 2.3, choir.z + 1.2, .75]); glow(choir.x + 1.2, choir.z, 4.5, '#ffa04a', .22, .28);

  at(-13.5, -70, 1.0, b => { // snowman and his builders
    b.ball('snow', SNOW, .62, 0, .5, 0, .92, 1, 1, 18); b.ball('snow', SNOW, .45, 0, 1.3, 0, .95, 1, 1, 18); b.ball('snow', SNOW, .31, 0, 1.9, 0, 1, 1, 1, 18); b.cyl('plain', '#e07a2c', .005, .045, .3, 0, 1.9, .28, 8, 0, L); for (const s of [-1, 1]) { b.ball('gloss', '#15110f', .038, s * .1, 1.98, .28); b.tube('plain', '#3b2b25', [[s * .38, 1.4, 0], [s * .8, 1.7, .1], [s * 1.0, 1.95, .1]], .022); }
    for (let i = 0; i < 5; i++) b.ball('gloss', '#15110f', .024, -.12 + i * .06, 1.77 - Math.sin(i / 4 * 3.14) * .035, .28); for (const y of [1.15, 1.32, 1.48]) b.ball('gloss', '#15110f', .035, 0, y, .43); b.torus('plain', '#a51f30', .27, .075, 0, 1.66, 0, L); b.box('plain', '#a51f30', .15, .6, .06, .18, 1.08, .4, 0, -.1); b.cyl('plain', '#17161a', .33, .33, .03, 0, 2.13, 0, 18); b.cyl('plain', '#17161a', .22, .2, .36, 0, 2.15, 0, 18);
    b.in(T(-1.2, 0, .5, 1.6, 0, 0, .66), q => person(q, { coat: '#a51f30', hat: 'knit', hatCol: '#2f4f7a', arms: 'wave' })); b.in(T(1.15, 0, .7, -1.7, 0, 0, .6), q => person(q, { coat: '#2f6b45', skirt: 1, trim: '#efe3cb', hat: 'knit', hatCol: '#d9ab55', arms: 'out' }));
  });
  at(8.4, -47, -L - .3, b => { // chestnut cart
    b.box('plank', '#8c1f2c', 1.7, .55, .95, 0, .62, 0); b.box('plank', '#5a3018', 1.85, .06, 1.1, 0, 1.17, 0); for (const s of [-1, 1]) { b.torus('gloss', '#d9ab55', .4, .035, s * .92, .42, 0, 0, L, 22); for (let i = 0; i < 8; i++) b.cyl('gloss', '#d9ab55', .014, .014, .38, s * .92, .42, 0, 5, 0, i * L / 2); for (const z of [-.45, .45]) b.cyl('gloss', '#3a1d12', .025, .025, 1.3, s * .8, 1.2, z, 6); }
    for (let i = 0; i < 8; i++) b.box('plain', i % 2 ? '#efe5d2' : '#a51f30', .25, .05, 1.5, -.875 + i * .25, 2.5, 0); b.mound(2, 1.5, .2, 0, 2.54, 0); b.quad('sign', '#fff', 1.8, .3, 0, 2.2, .56, signUV(13)); b.cyl('gloss', '#26262a', .3, .26, .3, -.4, 1.22, 0, 14); b.cyl('glow', lit('#ff6a24', 2), .24, .24, .02, -.4, 1.51, 0, 14); for (let i = 0; i < 12; i++) b.ball('gloss', '#5e2f15', .05, -.4 + Math.cos(i * 2.4) * .16, 1.55, Math.sin(i * 2.4) * .16); for (let i = 0; i < 4; i++) b.cyl('plain', '#efe3cb', .07, .03, .2, .15 + i * .18, 1.22, .15, 8);
    b.in(T(.2, 0, -.95, 0), q => person(q, { coat: '#4a2c1a', hat: 'flat', hatCol: '#3a2c22', arms: 'reins' })); const p = b.world(-.4, 1.6, 0); chimneys.push({ x: p.x, y: p.y, z: p.z, k: .22 }); lantern(b, .75, 1.85, .4, 1.1);
  }, .25); lamps.push([7.4, 2.4, -47, 1]);
  // Barrels, crates and small pines outside the shops
  for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, z = 19 - i * 2.9; if (z < -42) break; at(s * 9.7, z - 1.3, rnd(6), b => { const k = i % 4; if (k === 0) { b.loft('plank', '#7a4f2e', [[[0, 0, 0], .24], [[0, .4, 0], .31], [[0, .8, 0], .24]], 14); for (const y of [.15, .62]) b.torus('gloss', '#3a3a3c', .275, .018, 0, y, 0, L); b.mound(.5, .5, .14, 0, .78, 0); } else if (k === 1) { b.box('plank', '#8a6238', .6, .45, .5, 0, 0, 0); gift(b, '#a51f30', '#f0d48a', .3, .24, .3, 0, .45, 0); } else if (k === 2) { b.cyl('plain', '#7d3a28', .24, .18, .36, 0, 0, 0, 12); b.add('plain', PINE_S, (x, y, z, n) => hex('#2a5a3c'), T(0, .3, 0, 0, 0, 0, 1.5)); for (let q = 0; q < 14; q++) { const t = rnd(.8), a = rnd(6.28), p = b.world(Math.cos(a) * .4 * (1 - t), .5 + t * 1.35, Math.sin(a) * .4 * (1 - t)); bulbs.add(p.x, p.y, p.z, pick(many), .05); } } else { b.in(T(0, .05, 0, 0, -1.2), q => { for (const x of [-.18, .18]) q.tube('gloss', '#a51f30', [[x, .02, -.7], [x, .02, .5], [x, .16, .72]], .02); for (const x of [-.14, 0, .14]) q.box('plank', '#b98a52', .12, .03, 1.15, x, .12, -.05); }); } }, .26); }

  // Strollers on the pavement
  const looks = [{ coat: '#5a2f55', skirt: 1, hat: 'bonnet', hatCol: '#3e1f3b', trim: '#efe3cb', basket: 1 }, { coat: '#26324a', hat: 'top', lantern: 1 }, { coat: '#1f5140', skirt: 1, hat: 'bonnet', hatCol: '#7d1524' }, { coat: '#6b4a2c', hat: 'flat', hatCol: '#4a3626' }, { coat: '#8c1f2c', skirt: 1, hat: 'knit', hatCol: '#efe3cb', trim: '#efe3cb' }, { coat: '#3c3c44', hat: 'top', cape: '#23232a' }];
  [[-7.6, 2, 1, 0], [7.9, -14, -1, 1], [7.5, 8, 1, 2], [-8, -28, -1, 3], [7.8, -62, 1, 4], [-7.8, -112, 1, 5], [7.6, -120, -1, 0], [-8.1, -140, -1, 2]].forEach(([x, z, dir, k], i) => { const g = new THREE.Group(), b = new Batch(); person(b, looks[k]); if (i % 3 === 0) b.in(T(.62, 0, .1, 0, 0, 0, i ? .64 : 1), q => person(q, looks[(k + 1) % 6])); b.build(g); g.position.set(x, .27, z); g.rotation.y = dir > 0 ? 0 : Math.PI; scene.add(g); anim.push(t => { const u = (t * .62 + i * 7) % 48, back = u > 24, zz = back ? 48 - u : u; g.position.z = z + dir * (zz - 12); g.rotation.y = (dir > 0) !== back ? 0 : Math.PI; g.position.y = .27 + Math.abs(Math.sin(t * 3.4 + i)) * .035; g.rotation.z = Math.sin(t * 3.4 + i) * .025; }); });

  // --- Church on its knoll ---
  let bell; const chA = -.95;
  at(CH.x, CH.z, chA, b => {
    const w = '#f1ede4', tr = '#fbf8f1', nW = 9.4, nD = 18, nH = 6.4;
    b.box('stone', '#80848f', nW + .5, .9, nD + .5, 0, 0, -nD / 2 - 2); b.box('board', w, nW, nH, nD, 0, .8, -nD / 2 - 2); b.add('board', prismGeo(nD - .05, 5.4, nW), w, T(0, nH + .8, -nD / 2 - 2, L)); b.in(T(0, 0, -nD / 2 - 2, L), q => gableRoof(q, nD, nW, nH + .78, 5.4, .5, .36));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.in(T(s * (nW / 2 + .02), 1.9, -4.6 - i * 4.1, s * L), q => { q.add('plain', archGeo(1.75, 4.1), tr, T(0, -.16, .02)); q.add('glass', archGeo(1.4, 3.75), lit('#ffffff', 1.25), T(0, 0, .05)); q.mound(1.9, .3, .12, 0, -.16, .12); const p = q.world(0, 0, 3); glow(p.x, p.z, 3.4, ['#ff7a4a', '#ffae55', '#8f7bff', '#ffae55'][i], .4); });
    b.box('stone', '#80848f', 5, .9, 5, 0, 0, -.6); b.box('board', w, 4.5, 11.4, 4.5, 0, .8, -.6); for (const x of [-1, 1]) for (const z of [-1, 1]) b.box('plain', tr, .34, 11.4, .34, x * 2.2, .8, -.6 + z * 2.2);
    b.box('plain', tr, 5.1, .3, 5.1, 0, 12.1, -.6); b.mound(5.2, 5.2, .3, 0, 12.38, -.6); for (const x of [-1, 1]) for (const z of [-1, 1]) b.box('plain', tr, .42, 3, .42, x * 1.6, 12.4, -.6 + z * 1.6); b.box('plain', tr, 4.1, .34, 4.1, 0, 15.3, -.6);
    for (const r of [0, L]) b.in(T(0, 0, -.6, r), q => { for (const z of [-1.6, 1.6]) { q.box('plain', tr, 3.2, .5, .1, 0, 14.8, z); for (let i = 0; i < 9; i++) q.box('plain', tr, .06, .7, .06, -1.35 + i * .34, 12.45, z); q.box('plain', tr, 3.2, .1, .14, 0, 13.12, z); } });
    b.cyl('plank', '#5f6b70', .06, 2.75, 10.5, 0, 15.6, -.6, 8, Math.PI / 8); b.cyl('snow', SNOW, .05, 2.2, 7.4, .12, 17.5, -.68, 8, Math.PI / 8); b.box('brass', '#f0c263', .12, 1.9, .12, 0, 26, -.6); b.box('brass', '#f0c263', 1.05, .12, .12, 0, 27.1, -.6);
    b.box('glow', lit('#ffb860', .9), 2.6, .06, 2.6, 0, 12.7, -.6); const q0 = b.world(0, 13.6, -.6); bulbs.add(q0.x, q0.y + .8, q0.z, '#ffb45e', .55, .1);
    b.in(T(0, .9, 1.68), q => { q.add('plain', archGeo(2.7, 3.9), tr, T(0, 0, .02)); q.add('gloss', archGeo(2.2, 3.5), '#8c1f2c', T(0, 0, .06)); q.box('plain', '#4d0f18', .05, 3.4, .03, 0, 0, .07); for (const s of [-1, 1]) { q.box('brass', '#d9ab55', .9, .07, .03, s * .55, .7, .08); q.box('brass', '#d9ab55', .9, .07, .03, s * .55, 1.9, .08); wreath(q, bulbs, s * .55, 2.35, .16, .34); lantern(q, s * 1.75, 1.7, .2, 1.8); } });
    b.in(T(0, 7.4, 1.67), q => { q.add('plain', new THREE.CircleGeometry(1.15, 28), tr, T(0, 0, .02)); q.add('glass', new THREE.CircleGeometry(.92, 28), lit('#ffffff', 1.4), T(0, 0, .05), [.22, .58, .56, .24]); });
    for (let i = 0; i < 4; i++) { b.box('stone', '#a4a5aa', 4 + i * .5, .2 * (4 - i), .45, 0, 0, 1.9 + i * .42); b.mound(4 + i * .5, .42, .06, 0, .2 * (4 - i), 1.9 + i * .42); }
    swag(b, bulbs, [-2.2, 5.4, 1.75], [0, 5.4, 1.75], .4, .1); swag(b, bulbs, [0, 5.4, 1.75], [2.2, 5.4, 1.75], .4, .1); const d = b.world(0, 0, 5); glow(d.x, d.z, 5.5, '#ffa851', .55); const lp = b.world(0, 3, 3.6); lamps.push([lp.x, lp.y, lp.z, 1.5]);
    b.in(T(-1.2, .02, 5.2, 2.6), q => person(q, { coat: '#17161a', hat: 'flat', hatCol: '#17161a', scarf: '#fff', arms: 'wave', lantern: 1 })); b.in(T(1.6, .02, 6, -2.4), q => person(q, { coat: '#7d1524', skirt: 1, hat: 'bonnet', hatCol: '#7d1524', trim: '#efe3cb' })); b.in(T(2.3, .02, 6.3, -2.6, 0, 0, .62), q => person(q, { coat: '#2f5d86', skirt: 1, hat: 'knit', hatCol: '#efe3cb' }));
    for (let i = 0; i < 16; i++) { const x = -9 - (i % 4) * 2.2 + rnd(.6), z = -4 - (i >> 2) * 3 + rnd(.6), k = i % 3; b.in(T(x, 0, z, rnd(-.2, .2), 0, rnd(-.08, .08)), q => { if (k === 2) { q.box('stone', '#8e929c', .22, 1.3, .18); q.box('stone', '#8e929c', .8, .22, .18, 0, .8, 0); q.mound(.8, .22, .1, 0, 1.01, 0); } else { q.add('stone', new THREE.ExtrudeGeometry(new THREE.Shape(archGeo(.8, 1).parameters.shapes.getPoints(8)), { depth: .16, bevelEnabled: false }), '#8e929c'); q.mound(.84, .24, .2, 0, .9, .08); } q.mound(1.3, 1, .22, 0, -.02, .1); }); }
    bell = b.world(0, 14.7, -.6);
  }, 1.62);
  const bellG = new THREE.Group(), bb = new Batch(); bb.add('brass', new THREE.LatheGeometry([[.02, -.02], [.3, -.05], [.42, -.4], [.5, -.85], [.72, -1.15], [.68, -1.2]].map(p => new THREE.Vector2(...p)), 22), '#d9a54c'); bb.ball('gloss', '#2a1d12', .12, 0, -1.18, 0); bb.build(bellG); bellG.position.copy(bell); bellG.rotation.order = 'YXZ'; bellG.rotation.y = chA; scene.add(bellG);
  // Dry-stone wall along the churchyard, opened for the path
  for (let z = -190; z > -246; z -= 2.2) { const x = roadX(z) + halfW(z) + 3; if (z < -199 && z > -208) continue; at(x, z, -Math.atan(roadX(z + 1) - roadX(z - 1)) * -.5, b => { b.box('stone', '#7f838d', .55, .8, 2.3, 0, -.1, 0, 0, 0, rnd(-.03, .03)); b.mound(.68, 2.4, .24, 0, .68, 0); }); }

  // --- Skating pond ---
  const py = .74, ice = new THREE.Mesh(new THREE.CircleGeometry(POND.r, 48).rotateX(-L), new THREE.MeshStandardMaterial({ color: '#8fb1cf', roughness: .13, metalness: .25 })); ice.position.set(POND.x, py + .05, POND.z); ice.receiveShadow = true; scene.add(ice);
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; at(POND.x + Math.cos(a) * (POND.r + .2), POND.z + Math.sin(a) * (POND.r + .2), -a, b => b.mound(rnd(1.2, 2), rnd(2.8, 3.6), rnd(.3, .55), 0, 0, 0), py - .05); }
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + .3; lampPost2(POND.x + Math.cos(a) * (POND.r + 1.2), POND.z + Math.sin(a) * (POND.r + 1.2)); }
  function lampPost2(x, z) { at(x, z, 0, b => { b.cyl('plank', '#5a3a22', .05, .07, 2.3, 0, 0, 0, 7); b.tube('plank', '#5a3a22', [[0, 2.2, 0], [.35, 2.3, 0]], .03); lantern(b, .35, 1.85, 0, 1.4); }); const y = ground(x, z); bulbs.add(x + .35, y + 1.98, z, '#ffb45e', .2, .2); glow(x, z, 3.4, '#ffa04a', .45); }
  lamps.push([POND.x + 5, 3.4, POND.z + 4, 1.3]); glow(POND.x, POND.z, 9, '#ffa04a', .16, py + .02);
  [[8.4, .36, { coat: '#8c1f2c', skirt: 1, hat: 'bonnet', hatCol: '#8c1f2c', trim: '#efe3cb', arms: 'out' }, 1], [6.6, -.42, { coat: '#26324a', hat: 'top', arms: 'out' }, 1], [4.6, .55, { coat: '#2f6b45', hat: 'knit', hatCol: '#d9ab55', arms: 'out' }, .66], [8.0, .33, { coat: '#6b4a2c', hat: 'flat', arms: 'out' }, 1], [2.4, -.9, { coat: '#5a2f55', skirt: 1, hat: 'knit', hatCol: '#efe3cb', arms: 'out' }, .7]].forEach(([r, w, o, s], i) => { const g = new THREE.Group(), b = new Batch(); person(b, o); b.build(g); g.scale.setScalar(s); scene.add(g); g.rotation.order = 'YXZ'; anim.push(t => { const a = t * w + i * 1.5, q = r + Math.sin(t * .4 + i) * .7; g.position.set(POND.x + Math.cos(a) * q, py + .06, POND.z + Math.sin(a) * q); g.rotation.y = -a + (w > 0 ? 0 : Math.PI); g.rotation.x = .12; g.rotation.z = (w > 0 ? 1 : -1) * .1 + Math.sin(t * 1.7 + i) * .09; }); });

  // --- Covered bridge over the frozen creek ---
  { const z = (BR[0] + BR[1]) / 2, len = BR[0] - BR[1], y = roadY(z), hw = 3.1, red = '#8f2f28';
    W(z).in(T(roadX(z), y - .02, z), b => {
      b.box('plank', '#8a7560', hw * 2, .12, len + 1, 0, -.06, 0); for (const s of [-1, 1]) {
        b.box('plank', red, .16, 1.5, len, s * hw, -.3, 0); b.box('plank', red, .16, .8, len, s * hw, 3.6, 0); for (let i = 0; i <= 8; i++) b.box('plank', '#5e3a28', .22, 4.6, .22, s * (hw - .12), -.2, -len / 2 + i * len / 8); for (let i = 0; i < 8; i++) for (const k of [-1, 1]) b.box('plank', '#6b4630', .1, 3.3, .16, s * (hw - .2), .85, -len / 2 + (i + .5) * len / 8, 0, k * .72); b.mound(.3, len, .12, s * hw, 1.2, 0);
        for (const e of [-1, 1]) { b.box('stone', '#7f838d', 1.6, 3.6, 2.2, s * hw, -3.6, e * (len / 2 - .6)); b.box('plank', red, 1.2, 4.4, .16, s * (hw + .35), 0, e * len / 2); lantern(b, s * (hw - .1), 2.7, e * (len / 2 + .25), 1.6); const p = b.world(s * (hw - .1), 2.9, e * (len / 2 + .25)); bulbs.add(p.x, p.y, p.z, '#ffb45e', .24, .2); }
      }
      for (const e of [-1, 1]) { b.box('plank', red, hw * 2 + 1.5, .9, .18, 0, 3.75, e * len / 2); b.add('plank', prismGeo(.18, 2.3, hw * 2 + 1.5), red, T(0, 4.6, e * len / 2, L)); b.in(T(0, 0, e * (len / 2 + .12), e > 0 ? 0 : Math.PI), q => { q.quad('sign', '#fff', 5, .62, 0, 3.86, .02, signUV(14)); wreath(q, bulbs, 0, 5.5, .06, .55); swag(q, bulbs, [-3.6, 3.75, .1], [0, 3.75, .1], .35, .1, ['#ffd27a'], .3); swag(q, bulbs, [0, 3.75, .1], [3.6, 3.75, .1], .35, .1, ['#ffd27a'], .3); }); }
      b.in(T(0, 0, 0, L), q => gableRoof(q, len, hw * 2 + 1.5, 4.5, 2.4, .5, .4, '#5a463a'));
      for (const s of [-1, 1]) for (let i = 0; i < 44; i++) bulbs.add(roadX(z) + s * 2.7, y + 3.9 - Math.abs(Math.sin(i * .57)) * .22, z - len / 2 + i * len / 43, '#ffd28a', .06);
    }); lamps.push([roadX(z), y + 3, BR[0] + 1.5, 1.1], [roadX(z), y + 3, BR[1] - 1.5, 1.1]); glow(roadX(z), BR[0] + 3, 5, '#ffa04a', .5, roadY(BR[0] + 3) + .1); glow(roadX(z), BR[1] - 3, 5, '#ffa04a', .5, roadY(BR[1] - 3) + .1);
    const cp = [], ci = []; for (let i = 0; i <= 80; i++) { const x = 10 - 160 + i * 4, cz = creekZ(x); cp.push(x, Math.min(roadY(z) - 1.9, 9), cz + 4.6, x, roadY(z) - 1.9, cz - 4.6); if (i) { const a = i * 2 - 2; ci.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const cr = new THREE.Mesh(raw(cp, null, null, ci), new THREE.MeshStandardMaterial({ color: '#7fa3c4', roughness: .16, metalness: .25, side: THREE.DoubleSide })); cr.receiveShadow = true; scene.add(cr); }
  for (let z = -304; z > -430; z -= 2.6) for (const s of [-1, 1]) if (rnd() < .86) { const x = roadX(z) + s * (halfW(z) + 2.1); at(x, z, Math.atan((roadX(z + 1.3) - roadX(z - 1.3)) / 2.6), b => { b.cyl('plank', '#6b4a34', .07, .08, 1.1, 0, -.1, 0, 6); b.ball('snow', SNOW, .11, 0, 1.03, 0, .7); for (const y of [.42, .8]) b.cyl('plank', '#7a5840', .045, .05, 2.75, 0, y, 1.3, 6, 0, -L + rnd(-.02, .02)); b.mound(.16, 2.5, .07, 0, .84, 0); }); }

  // --- The cabin ---
  let hearth; at(CAB.x, CAB.z, 0, b => {
    const w = 11, d = 8, R = .19, log = ['#7d5233', '#8a5b38', '#6f472c'], H = 13; b.box('stone', '#80848f', w + .5, .5, d + 3.2, 0, 0, -d / 2 + 1.4);
    for (let i = 0; i < H; i++) { const y = .5 + R + i * R * 1.86, c = log[i % 3]; for (const z of [0, -d]) b.cyl('plain', c, R, R, w + .9, (w + .9) / 2, y, z, 9, 0, 0, L); for (const x of [-w / 2, w / 2]) b.cyl('plain', c, R, R, d + .9, x, y + R * .9, .45, 9, 0, -L); }
    b.box('plain', '#5a3a24', w - .1, H * R * 1.86, d - .1, 0, .5, -d / 2); const top = .5 + H * R * 1.86; b.add('plank', prismGeo(w, 3.2, d), '#7d5233', T(0, top, -d / 2)); b.in(T(0, 0, -d / 2), q => gableRoof(q, w, d, top - .05, 3.2, .8, .55, '#4f3626'));
    b.in(T(0, top - .15, .25, 0, .22), q => { q.box('plank', '#4f3626', w + 1.2, .13, 3, 0, 0, 1.4); q.mound(w + 1.3, 3.1, .42, 0, .12, 1.4); }); b.box('plank', '#8a6a4c', w, .12, 2.8, 0, .5, 1.5);
    for (const x of [-w / 2 + .3, -1.8, 1.8, w / 2 - .3]) { b.cyl('plain', '#6f472c', .13, .15, top - 1.3, x, .6, 2.7, 9); swagPost(b, x); }
    function swagPost(q, x) { const pts = []; for (let i = 0; i < 16; i++) pts.push([x + Math.cos(i) * .17, .8 + i * .125, 2.7 + Math.sin(i) * .17]); q.tube('plain', '#234f30', pts, .05, 5); for (let i = 0; i < 16; i += 1) { const p = q.world(pts[i][0], pts[i][1], pts[i][2] + .08); bulbs.add(p.x, p.y, p.z, '#ffd27a', .06); } }
    for (const [a, e] of [[-w / 2 + .3, -1.8], [1.8, w / 2 - .3]]) { for (const y of [.95, 1.35]) b.cyl('plain', '#7d5233', .055, .055, e - a, e, y, 2.7, 7, 0, 0, L); b.mound(e - a, .16, .12, (a + e) / 2, 1.39, 2.7); swag(b, bulbs, [a, 1.4, 2.78], [e, 1.4, 2.78], .22, .07, ['#ffd27a'], .3); }
    for (const x of [-3.4, 3.4]) b.in(T(x, 0, .2), q => { sash(q, 0, 1.45, 1.9, 1.6, true, '#efe5d2', { shut: '#8c1f2c' }); }); door(b, 0, .6, '#8c1f2c', .2, 1.15, 2.15); for (let i = 0; i < 2; i++) b.box('stone', '#a4a5aa', 2.6, .25 * (2 - i), .5, 0, 0, 3.1 + i * .5);
    for (let i = 0; i <= 34; i++) { const p = b.world(-w / 2 - .5 + i * (w + 1) / 34, top - .82, 3.18); bulbs.add(p.x, p.y, p.z, pick(many), .1); } icicles(b, -w / 2 - .4, w / 2 + .4, top - .75, 3.1); lantern(b, -.95, 1.9, .36, 1.6); lantern(b, .95, 1.9, .36, 1.6);
    b.box('stone', '#8b8f9b', 1.8, 8.2, 1.4, w / 2 + .75, 0, -d / 2); b.box('stone', '#8b8f9b', 1.3, 2.4, 1.1, w / 2 + .75, 7.8, -d / 2); b.mound(1.5, 1.3, .3, w / 2 + .75, 10.15, -d / 2); const p = b.world(w / 2 + .75, 10.5, -d / 2); chimneys.push({ x: p.x, y: p.y, z: p.z, k: 1.5 });
    for (let r = 0; r < 5; r++) for (let i = 0; i < 9 - r; i++) { b.cyl('plain', log[(i + r) % 3], .13, .13, .9, -w / 2 - 2.6 + i * .27 + r * .135, .14 + r * .235, 1, 8, 0, L); b.cyl('plain', '#d9b887', .115, .115, .01, -w / 2 - 2.6 + i * .27 + r * .135, .14 + r * .235, 1.9, 8, 0, L); } b.mound(2.7, 1, .3, -w / 2 - 1.5, 1.2, 1.45);
    b.in(T(-1.05, .62, 2.1, .25), q => person(q, { coat: '#8c1f2c', skirt: 1, hat: 'knit', hatCol: '#efe3cb', trim: '#efe3cb', arms: 'wave' })); b.in(T(1.0, .62, 2.2, -.25), q => person(q, { coat: '#2f5a49', hat: 'flat', hatCol: '#4a3626', arms: 'wave' })); b.in(T(.45, .62, 2.5, -.1, 0, 0, .62), q => person(q, { coat: '#2f5d86', hat: 'knit', hatCol: '#a51f30', arms: 'wave' }));
    const g1 = b.world(0, 0, 5.5); glow(g1.x, g1.z, 8, '#ff9a40', .6); const l1 = b.world(0, 2.4, 4.2); lamps.push([l1.x, l1.y, l1.z, 2]); hearth = b.world(0, 2, 0);
    b.add('plain', pineGeo(8, 18, .4), hex('#5c8a6a'), T(7.6, 0, 5, 0, 0, 0, 4.6)); for (let i = 0; i < 110; i++) { const t = rnd() ** 1.4 * .92, a = rnd(6.28), r = (.3 * (1 - t) ** .82 + .02) * 4.6; const q = b.world(7.6 + Math.cos(a) * r, (.1 + t * .81) * 4.6 + .08, 5 + Math.sin(a) * r); bulbs.add(q.x, q.y, q.z, pick(many), .075); } const sp = b.world(7.6, 4.65, 5); bulbs.add(sp.x, sp.y, sp.z, '#ffd070', .5, .2);
  }, 4.45);
  for (const [x, z, r] of [[-13, -389, 1.2], [-15.5, -392, .5], [-31, -424, 2.2]]) { const h = horse({ coat: '#8a6547', deer: true }); h.g.position.set(x, ground(x, z), z); h.g.rotation.y = r; scene.add(h.g); anim.push(t => { h.head.rotation.x = Math.sin(t * .5 + x) * .16 - .05; h.head.rotation.y = Math.sin(t * .33 + z) * .35; }); }

  // --- Forest ---
  const clear = (x, z) => { const d = Math.abs(x - roadX(z)); if (Math.abs(z - creekZ(x)) < 5.5) return false; for (const [px, pz, r] of pads) if (Math.hypot(x - px, z - pz) < r + (r > 14 ? 5 : 3)) return false; if (z > END - 30 && z < END + 22 && d < 12) return false; return z > -168 ? d > 58 || (z > 58) : z > -186 ? d > 24 : d > halfW(z) + 4.2; };
  const pv = [pineGeo(8, 14, .62, .27), pineGeo(7, 12, .75, .33), pineGeo(9, 14, .5, .22)], lots = {};
  for (let i = 0; i < 5200; i++) { const z = rnd(-590, 85), sgn = rnd() < .5 ? -1 : 1, far = 6 + rnd() ** 1.7 * 120, x = roadX(z) + sgn * far; if (!clear(x, z) || (z > -275 && z < -186 && far < 40 && rnd() < .72)) continue; const key = Math.floor(-z / 75) + '|' + (i % 3); (lots[key] ??= []).push([x, z, rnd(5, 12.5)]); if (Object.values(lots).reduce((a, l) => a + l.length, 0) > 1250) break; }
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  for (const k in lots) { const L2 = lots[k], im = new THREE.InstancedMesh(pv[+k.split('|')[1]], mats.plain, L2.length); L2.forEach(([x, z, s], i) => { m4.copy(T(x, ground(x, z) - .25, z, rnd(6.28), 0, 0, s * rnd(.9, 1.15), s, s)); im.setMatrixAt(i, m4); im.setColorAt(i, col.setScalar(rnd(.82, 1.08))); }); im.castShadow = im.receiveShadow = true; scene.add(im); }
  for (const [x, z, h] of [[-13, -176, 8], [15, -174, 8], [21, -238, 9], [-7, -205, 8]]) at(x, z, 0, b => bareTree(b, bulbs, 0, 0, 0, h, z > -180));
  at(-6.8, -171, 0, b => { for (const s of [-1.5, 1.5]) { b.box('plank', '#5a3a22', .16, 2.5, .16, s, 0, 0); b.ball('snow', SNOW, .13, s, 2.52, 0, .7); } b.box('plank', '#17443a', 3.3, .95, .1, 0, 1.3, 0); b.quad('sign', '#fff', 3.1, .8, 0, 1.38, .06, signUV(15)); b.mound(3.4, .3, .16, 0, 2.24, 0); });

  for (const k in chunks) chunks[k].build(scene);
  bulbs.build(scene).frustumCulled = false; smoke(scene, chimneys, 14); snowfall(scene);
  // Warm pools of light painted on the snow
  const gm = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-L), new THREE.MeshBasicMaterial({ map: discTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 }), glows.length);
  glows.forEach(([x, y, z, r, c, k], i) => { gm.setMatrixAt(i, T(x, y, z, 0, 0, 0, r, 1, r)); gm.setColorAt(i, hex(c).multiplyScalar(k * .55)); }); gm.renderOrder = 2; gm.frustumCulled = false; scene.add(gm);
  return { lamps, anim, singers, choir, bell: bellG, bellPos: bell, hearth };
}
const SK = ['#f0c4a4', '#7a4a2e', '#d9a27c', '#f3cdb2', '#a86f49', '#f0c4a4', '#8a5a3a'];
const PINE_S = pineGeo(6, 10, .4);
