// People, horses, trees and other things that are built once and placed in the town.
import * as THREE from 'three';
import { Batch, T, hex, rnd, pick, SNOW, loft, raw, gridGeo, lerp, mats } from './kit.js';

export const lit = (c, k) => hex(c).multiplyScalar(k);
const SKIN = ['#f0c4a4', '#d9a27c', '#a86f49', '#7a4a2e', '#f3cdb2'];

// Faces +z. o: coat, skirt, hat (top|bonnet|knit|flat), hatCol, scarf, arms (book|down|wave|out|reins), sit
export function person(B, o = {}) {
  const skin = o.skin || pick(SKIN), coat = hex(o.coat || '#444'), dark = coat.clone().multiplyScalar(.6), P = 'plain';
  const lathe = (pts, c) => B.add(P, new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 14), c);
  if (o.sit) {
    lathe([[.24, .5], [.25, .7], [.21, .95], [.25, 1.25], [.21, 1.4], [.08, 1.49]], coat);
    for (const s of [-1, 1]) { B.loft(P, dark, [[[s * .11, .58, .05], .11], [[s * .13, .6, .42], .1], [[s * .13, .52, .5], .09], [[s * .13, .15, .56], .075]], 8); B.box(P, '#1b1512', .12, .1, .26, s * .13, .06, .62); }
  } else if (o.skirt) {
    lathe([[.43, .03], [.41, .2], [.33, .6], [.2, 1], [.25, 1.24], [.21, 1.39], [.08, 1.48]], coat);
    if (o.trim) { B.torus(P, o.trim, .425, .04, 0, .06, 0, Math.PI / 2); B.box(P, o.trim, .07, .95, .03, 0, .42, .27, 0, -.24); }
  } else {
    for (const s of [-1, 1]) { B.cyl(P, '#2a2624', .075, .065, .5, s * .11, .05, 0); B.box(P, '#17120f', .12, .1, .27, s * .11, 0, .05); }
    lathe([[.29, .42], [.25, .8], [.22, .98], [.26, 1.24], [.22, 1.39], [.08, 1.48]], coat);
    for (const y of [.95, 1.1, 1.25]) B.ball('brass', '#e2b45c', .018, 0, y, .245 + (y - .95) * .04);
  }
  if (o.cape) lathe([[.4, .78], [.36, 1], [.29, 1.25], [.22, 1.4], [.1, 1.49]], o.cape);
  B.cyl(P, skin, .055, .06, .1, 0, 1.44, 0);
  B.ball(P, skin, .125, 0, 1.63, 0, 1.14, .95, 1, 14); B.ball(P, skin, .022, 0, 1.62, .125, 1, 1, 1.2, 6);
  for (const s of [-1, 1]) { B.ball(P, '#1c1410', .014, s * .045, 1.665, .112, 1.2, 1, .6, 6); B.ball(P, '#d9685c', .025, s * .07, 1.605, .092, .8, 1, .5, 6); }
  const hair = o.hair || pick(['#2b1a10', '#5a3418', '#86582c', '#20160f', '#b9b2a8']);
  B.ball(P, hair, .134, 0, 1.655, -.022, 1.1, 1, .98, 12);
  const sc = o.scarf || pick(['#a51f30', '#2f6b45', '#d9b15a', '#2f4f7a', '#e9e0d0']);
  B.torus(P, sc, .1, .045, 0, 1.485, .01, Math.PI / 2 - .1); B.box(P, sc, .09, .36, .035, .07, 1.12, .24, 0, -.12);
  const hc = o.hatCol || '#1b1a1e';
  if (o.hat === 'top') { B.cyl(P, hc, .21, .21, .018, 0, 1.73, -.01, 18); B.cyl(P, hc, .14, .125, .23, 0, 1.74, -.01, 18); B.cyl(P, sc, .131, .128, .045, 0, 1.75, -.01, 18); }
  else if (o.hat === 'bonnet') { B.ball(P, hc, .158, 0, 1.67, -.045, 1.08, 1, 1, 14); B.torus(P, hc, .148, .024, 0, 1.655, .03, .1, 0, 18); B.ball(P, sc, .03, .07, 1.5, .1); }
  else if (o.hat === 'knit') { B.ball(P, hc, .142, 0, 1.7, -.012, .95, 1, 1, 14); B.torus(P, SNOW, .128, .028, 0, 1.7, 0, Math.PI / 2); B.ball(P, SNOW, .045, 0, 1.86, -.01); }
  else { B.cyl(P, hc, .15, .135, .06, 0, 1.735, 0, 16); B.box(P, hc, .19, .02, .1, 0, 1.735, .14); }
  const ac = o.cape ? hex(o.cape) : coat, arm = (s, e, h) => { B.loft(P, ac, [[[s * .2, 1.37, 0], .075], [[e[0], e[1], e[2]], .07], [[h[0], h[1], h[2]], .055]], 8); B.ball(P, o.glove || '#4a2f22', .05, ...h); };
  const a = o.arms || 'down';
  if (a === 'book') {
    arm(-1, [-.31, 1.1, .1], [-.11, 1.13, .37]); arm(1, [.31, 1.1, .1], [.11, 1.13, .37]);
    for (const s of [-1, 1]) { B.box(P, '#8c1f2c', .15, .012, .21, s * .073, 1.155, .37, 0, .6, s * .16); B.box(P, '#fff6e2', .14, .014, .19, s * .072, 1.166, .368, 0, .6, s * .16); }
  } else if (a === 'reins') { arm(-1, [-.3, 1.08, .1], [-.09, 1.02, .4]); arm(1, [.3, 1.08, .1], [.09, 1.02, .4]); }
  else if (a === 'out') { arm(-1, [-.46, 1.24, .05], [-.7, 1.16, .1]); arm(1, [.46, 1.24, -.05], [.7, 1.16, -.1]); }
  else { arm(-1, [-.3, 1.08, 0], [-.3, .84, .08]); a === 'wave' ? arm(1, [.38, 1.5, .05], [.36, 1.8, .1]) : arm(1, [.3, 1.08, 0], [.3, .84, .08]); }
  if (o.lantern) lantern(B, a === 'wave' ? -.3 : .3, .5, .1);
  if (o.basket) { B.cyl(P, '#8a5a2c', .16, .12, .16, -.32, .58, .14, 10); B.torus(P, '#8a5a2c', .13, .012, -.32, .72, .14); B.ball(P, '#a51f30', .08, -.3, .75, .14); B.ball(P, '#2f6b45', .07, -.37, .74, .1); }
}
export const lantern = (B, x, y, z, s = 1) => B.in(T(x, y, z, 0, 0, 0, s), b => { b.box('brass', '#caa055', .15, .025, .15); b.box('glow', lit('#ffb650', 2.4), .095, .17, .095, 0, .025, 0); for (const i of [-1, 1]) for (const j of [-1, 1]) b.box('brass', '#8d6b30', .014, .18, .014, i * .06, .02, j * .06); b.cyl('brass', '#8d6b30', .02, .11, .09, 0, .195, 0, 4, Math.PI / 4); b.torus('brass', '#8d6b30', .045, .008, 0, .31, 0, 0, 0, 10); });
export const gift = (B, c, r, w, h, d, x, y, z, ry = 0) => B.in(T(x, y, z, ry), b => { b.box('plain', c, w, h, d); b.box('gloss', r, w + .01, h + .01, d * .16); b.box('gloss', r, w * .16, h + .01, d + .01); b.ball('gloss', r, .055, -.05, h + .03, 0, .7, 1.2, .7, 8); b.ball('gloss', r, .055, .05, h + .03, 0, .7, 1.2, .7, 8); });
export function wreath(B, bulbs, x, y, z, R = .34, ry = 0) {
  B.in(T(x, y, z, ry), b => {
    b.torus('plain', '#1f4a2c', R, R * .27, 0, 0, 0, 0, 0, 18); b.torus('plain', '#2f6b3c', R * 1.02, R * .2, 0, 0, R * .14, 0, 0, 13);
    for (let i = 0; i < 9; i++) b.ball('gloss', '#c4283a', R * .085, Math.cos(i * .7) * R, Math.sin(i * .7) * R, R * .34, 1, 1, 1, 6);
    b.box('gloss', '#b3202f', R * .5, R * .24, .05, -R * .27, -R * 1.02, R * .32, 0, 0, .35); b.box('gloss', '#b3202f', R * .5, R * .24, .05, R * .27, -R * 1.14, R * .32, 0, 0, -.35);
    b.box('gloss', '#b3202f', R * .16, R * .66, .03, -R * .14, -R * 1.6, R * .3, 0, 0, -.2); b.box('gloss', '#b3202f', R * .16, R * .66, .03, R * .14, -R * 1.6, R * .3, 0, 0, .2);
    if (bulbs) for (let i = 0; i < 7; i++) { const p = b.world(Math.cos(i * .9 + .3) * R, Math.sin(i * .9 + .3) * R, R * .42); bulbs.add(p.x, p.y, p.z, '#ffd690', .05); }
  });
}
// A hanging swag of pine rope between two points, with bulbs.
export function swag(B, bulbs, a, b, sag, r = .09, cols = ['#ffd27a'], gap = .45, bow = true, size = .09) {
  const n = 12, pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)]); }
  B.loft('plain', '#234f30', pts.map((p, i) => [p, r * (i % 2 ? 1.25 : .85)]), 6);
  const L = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), m = Math.max(2, Math.round(L / gap));
  for (let i = 0; i <= m; i++) { const t = i / m, p = B.world(lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t) - r * .5, lerp(a[2], b[2], t) + r); bulbs.add(p.x, p.y, p.z, cols[i % cols.length], size); }
  if (bow) for (const p of [a, b]) { B.box('gloss', '#b3202f', .2, .12, .05, p[0] - .1, p[1], p[2] + r, 0, 0, .3); B.box('gloss', '#b3202f', .2, .12, .05, p[0] + .1, p[1] - .02, p[2] + r, 0, 0, -.3); }
}

// Horse (or stag) facing -z. Returns a group with legs, head and tail to animate.
export function horse({ coat = '#6e3a1e', mane = '#1c110b', deer = false } = {}) {
  const g = new THREE.Group(), c = hex(coat), belly = c.clone().multiplyScalar(.75), P = 'plain', B = new Batch();
  B.loft(P, (x, y) => y < 1.2 ? belly : c, [[[0, 1.4, .98], .1, .12], [[0, 1.41, .9], .24, .27], [[0, 1.42, .62], .33, .37], [[0, 1.37, .25], .32, .37], [[0, 1.35, -.15], .32, .38], [[0, 1.4, -.5], .29, .38], [[0, 1.44, -.76], .2, .29], [[0, 1.46, -.86], .08, .14]], 18);
  B.build(g);
  const head = new THREE.Group(); head.position.set(0, 1.55, -.62); g.add(head);
  B.loft(P, c, [[[0, -.08, .12], .19, .33], [[0, .2, -.12], .155, .26], [[0, .5, -.32], .12, .19], [[0, .72, -.42], .105, .15], [[0, .8, -.46], .07, .1]], 14);
  B.loft(P, (x, y, z) => !deer && z < -.72 && Math.abs(x) < .035 && y > .4 ? hex('#f1e8dc') : z < -.93 ? c.clone().multiplyScalar(.55) : c, [[[0, .77, -.36], .06, .07], [[0, .76, -.44], .115, .14], [[0, .68, -.6], .105, .135], [[0, .54, -.78], .075, .09], [[0, .42, -.92], .07, .078], [[0, .36, -.99], .045, .05]], 14);
  for (const s of [-1, 1]) {
    B.loft(P, c, [[[s * .06, .85, -.4], .035, .02], [[s * .085, .95, -.41], .038, .018], [[s * .08, 1.04, -.43], .006, .006]], 6);
    B.ball('gloss', '#0d0806', .022, s * .105, .7, -.56, 1.2, .6, 1, 8);
    if (deer) { const A = [[s * .05, .86, -.38], [s * .2, 1.1, -.3], [s * .34, 1.3, -.38], [s * .3, 1.52, -.5]]; B.tube(P, '#b99a72', A, .018); B.tube(P, '#b99a72', [A[1], [s * .2, 1.3, -.5]], .014); B.tube(P, '#b99a72', [A[2], [s * .46, 1.48, -.3]], .012); }
  }
  if (!deer) {
    for (let i = 0; i < 9; i++) { const t = i / 8, y = lerp(.12, .84, t), z = lerp(.2, -.33, t); B.loft(P, mane, [[[.0, y + .03, z + .03], .035, .06], [[.09, y - .06, z + .06], .035, .07], [[.13, y - .24, z + .04], .012, .03]], 6); }
    B.loft(P, mane, [[[0, .88, -.42], .04, .04], [[0, .84, -.54], .045, .03], [[0, .72, -.6], .015, .012]], 6);
    const L = '#2a1710'; B.torus(P, L, .1, .012, 0, .53, -.79, -.72, 0, 16); B.torus(P, L, .145, .013, 0, .74, -.47, -.55, 0, 16);
    for (const s of [-1, 1]) { B.tube(P, L, [[s * .125, .76, -.46], [s * .085, .53, -.79]], .011); B.ball('brass', '#e2b45c', .022, s * .09, .5, -.8); B.box(P, L, .012, .1, .1, s * .13, .67, -.55); }
    B.loft('gloss', '#a51f30', [[[0, .92, -.46], .02], [[0, 1.08, -.48], .045], [[0, 1.2, -.47], .008]], 7);
  }
  B.build(head);
  if (!deer) {
    B.torus('gloss', '#3a1d12', .33, .06, 0, 1.46, -.56, -.38, 0, 22, 0, 1.24); B.torus('brass', '#e2b45c', .37, .014, 0, 1.47, -.6, -.38, 0, 22, 0, 1.22);
    for (let i = 0; i < 9; i++) { const a = Math.PI * (i / 8) * 1.1 - .16; B.ball('brass', '#f0c263', .036, Math.cos(a) * .385, 1.42 + Math.sin(a) * .43, -.62 + Math.sin(a) * .17, 1, 1, 1, 8); }
    B.torus('gloss', '#2a1710', .365, .024, 0, 1.36, .05, 0, 0, 22, 0, 1.12); B.torus('gloss', '#2a1710', .36, .02, 0, 1.4, .62, 0, 0, 22, 0, 1.12);
    // Red blanket with a cream edge over the back.
    const bl = (o, c2, z0, z1) => B.add(P, gridGeo(14, 3, (u, v2) => { const a = lerp(-.25, Math.PI + .25, u); return [Math.cos(a) * (.37 + o), 1.37 + Math.sin(a) * (.42 + o), lerp(z0, z1, v2)]; }), c2);
    bl(0, '#9c1f2e', .02, .78); bl(.006, '#efe3cb', .72, .79); bl(.006, '#efe3cb', .01, .07); bl(.005, '#23523a', .36, .44);
    for (const s of [-1, 1]) { B.tube('gloss', '#3a1d12', [[s * .45, 1.18, -.85], [s * .47, 1.12, 0], [s * .5, 1.02, 1], [s * .46, .86, 1.85]], .032, 7); B.torus('brass', '#e2b45c', .045, .012, s * .46, 1.17, -.7, 0, Math.PI / 2, 10); }
  }
  B.build(g);
  const tail = new THREE.Group(); tail.position.set(0, 1.5, .96); g.add(tail);
  deer ? B.loft(P, SNOW, [[[0, 0, 0], .05], [[0, -.08, .08], .06], [[0, -.2, .08], .01]], 7) : B.loft(P, mane, [[[0, .02, -.02], .04], [[0, .0, .12], .06], [[0, -.3, .22], .09], [[0, -.7, .2], .08], [[0, -.95, .16], .015]], 9); B.build(tail);
  const legs = [];
  for (const [x, z, hind] of [[-.18, .72, 1], [.18, .72, 1], [-.17, -.55, 0], [.17, -.55, 0]]) {
    const hip = new THREE.Group(), knee = new THREE.Group(); hip.position.set(x, 1.22, z); hip.add(knee); g.add(hip);
    if (hind) { B.loft(P, c, [[[0, .22, .02], .15, .24], [[0, 0, -.02], .13, .2], [[0, -.28, .02], .085, .11], [[0, -.5, .12], .055, .07]], 10); knee.position.set(0, -.5, .12); }
    else { B.loft(P, c, [[[0, .2, 0], .12, .17], [[0, -.05, 0], .1, .13], [[0, -.35, 0], .065, .075], [[0, -.58, 0], .055, .06]], 10); knee.position.set(0, -.58, 0); }
    B.build(hip); const b = hind ? -.1 : 0, len = hind ? .72 : .64, sock = deer ? c.clone().multiplyScalar(.6) : hex('#eee4d6');
    B.loft(P, (xx, y) => y < -len * .55 ? sock : hex(mane).lerp(c, .35), [[[0, .03, 0], .053, .065], [[0, -.1, b * .5], .042, .05], [[0, -len * .68, b], .036, .042], [[0, -len * .78, b - .01], .05, .055], [[0, -len + .06, b - .05], .045, .05]], 9);
    if (!deer) B.loft(P, sock, [[[0, -len * .72, b], .045], [[0, -len + .07, b - .03], .085]], 9);
    B.cyl('gloss', '#1a1310', .055, .075, .09, 0, -len, b - .06, 10); B.build(knee); legs.push({ hip, knee, hind });
  }
  if (deer) g.scale.setScalar(.72);
  return { g, head, tail, legs };
}

export function wheel(R) {
  const g = new THREE.Group(), B = new Batch(), t = Math.PI / 2;
  B.torus('gloss', '#8f1a28', R - .04, .038, 0, 0, 0, 0, t, 34); B.torus('brass', '#a8a29a', R, .02, 0, 0, 0, 0, t, 34);
  for (let i = 0; i < 12; i++) B.cyl('gloss', '#a51f30', .016, .024, R - .05, 0, 0, 0, 6, 0, i * Math.PI / 6);
  B.cyl('gloss', '#8f1a28', .075, .075, .18, .09, 0, 0, 12, 0, 0, t); B.cyl('brass', '#e2b45c', .045, .055, .24, .12, 0, 0, 10, 0, 0, t);
  return B.build(g);
}
// A Victoria carriage facing -z; the hitch is 1.9 in front of its origin.
export function carriage(Bulbs) {
  const g = new THREE.Group(), B = new Batch(), bulbs = new Bulbs(), green = '#1b5c4c';
  const s = new THREE.Shape(); s.moveTo(-.62, .62); s.lineTo(.62, .62); s.bezierCurveTo(1.0, .62, 1.2, .82, 1.24, 1.12); s.lineTo(1.3, 1.62); s.lineTo(1.16, 1.64); s.bezierCurveTo(1.02, 1.3, .75, 1.3, .55, 1.27); s.bezierCurveTo(.3, 1.24, .3, 1.0, .05, .95); s.lineTo(-.55, .95); s.quadraticCurveTo(-.72, .9, -.62, .62);
  const side = new THREE.ExtrudeGeometry(s, { depth: .08, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2, curveSegments: 10 }).rotateY(-Math.PI / 2);
  for (const x of [-.56, .64]) B.add('gloss', side, green, T(x, 0, 0));
  const line = s.getPoints(14); for (const x of [-.665, .665]) B.loft('brass', '#e2b45c', line.map(p => [[x, p.y * .96 + .035, p.x * .95 + .01], .008]), 4);
  B.box('gloss', '#10352d', 1.2, .08, 1.5, 0, .6, .02);
  B.loft('gloss', green, [[[0, .64, .72], .62, .03], [[0, .8, 1.08], .62, .03], [[0, 1.12, 1.24], .62, .03], [[0, 1.64, 1.29], .62, .035]], 14);
  B.box('plain', '#7d1524', 1.08, .2, .6, 0, .98, .72); for (let i = 0; i < 4; i++) B.ball('plain', '#96202f', .15, -.41 + i * .273, 1.2, .72, .4, .92, 1.9, 10);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) B.ball('plain', '#96202f', .15, -.41 + i * .273, 1.37 + r * .21, 1.1 + r * .05, .85, .92, .5, 10);
  // Driver's box
  B.box('gloss', green, 1.0, .62, .5, 0, .78, -1.08); B.box('plain', '#7d1524', .98, .13, .52, 0, 1.4, -1.06); B.box('gloss', '#10352d', 1.0, .05, .62, 0, .78, -1.55, 0, .35); B.box('gloss', green, 1.0, .4, .05, 0, .84, -1.86, 0, -.35);
  for (const x of [-.5, .5]) B.tube('brass', '#e2b45c', [[x, 1.5, -.83], [x, 1.66, -.85], [x, 1.66, -1.2], [x, 1.5, -1.3]], .014);
  // Undercarriage
  for (const [z, r] of [[.85, .62], [-1, .47]]) { B.cyl('gloss', '#7d1524', .035, .035, 1.5, .75, r, z, 8, 0, 0, Math.PI / 2); for (const x of [-.45, .45]) for (const k of [-1, 1]) B.torus('gloss', '#1b1512', .34, .018, x, r + (k > 0 ? -.18 : .3), z, k > 0 ? 0 : Math.PI, Math.PI / 2, 14, 0, .001 + .3); }
  B.tube('gloss', '#7d1524', [[0, .5, 1], [0, .46, 0], [0, .55, -1.2], [0, .75, -1.95]], .035);
  for (const [x] of [[-1], [1]]) { B.loft('gloss', '#10352d', [[[x * .78, 1.12, .3], .13, .02], [[x * .78, 1.3, .62], .13, .02], [[x * .78, 1.33, .9], .13, .02], [[x * .78, 1.2, 1.25], .13, .02], [[x * .78, .95, 1.48], .13, .02]], 8); lantern(B, x * .62, 1.42, -.8, 1.25); }
  // Rack of presents behind, wreath and greenery
  B.box('gloss', '#3a1d12', 1.05, .05, .5, 0, .72, 1.5); B.box('plain', '#5a3018', .78, .4, .4, 0, .77, 1.5); for (const x of [-.24, .24]) B.box('brass', '#caa055', .05, .41, .42, x, .77, 1.5);
  gift(B, '#a51f30', '#f0d48a', .34, .24, .3, -.2, 1.17, 1.5, .2); gift(B, '#efe3cb', '#a51f30', .28, .2, .28, .2, 1.17, 1.5, -.3); gift(B, '#2f5d86', '#efe3cb', .22, .17, .2, -.16, 1.42, 1.5, -.2);
  gift(B, '#2f6b45', '#f0d48a', .3, .26, .3, -.3, .96, .1, .3); gift(B, '#a51f30', '#efe3cb', .26, .2, .32, .2, .96, .05, -.2); gift(B, '#d9ab55', '#7d1524', .2, .2, .2, .02, .96, -.25, .5);
  wreath(B, bulbs, 0, 1.38, 1.37, .22);
  swag(B, bulbs, [-.66, 1.64, 1.27], [0, 1.68, 1.3], .1, .045, ['#ffe0a0', '#ff6a58'], .13, false, .045); swag(B, bulbs, [0, 1.68, 1.3], [.66, 1.64, 1.27], .1, .045, ['#ffe0a0', '#7fd08a'], .13, false, .045);
  for (const x of [-.69, .69]) swag(B, bulbs, [x, 1.6, 1.2], [x, 1.02, .02], .06, .04, ['#ffe0a0'], .16, false, .04);
  B.in(T(0, .9, -1.04, Math.PI), b => person(b, { sit: 1, coat: '#34466b', cape: '#2c3d63', hat: 'top', hatCol: '#1d1c22', scarf: '#b3202f', arms: 'reins', skin: '#f0c4a4', hair: '#b9b2a8' }));
  B.build(g); bulbs.build(g);
  const wheels = [[-.76, .62, .85], [.76, .62, .85], [-.72, .47, -1], [.72, .47, -1]].map(([x, r, z]) => { const w = wheel(r); w.position.set(x, r, z); g.add(w); w.userData.r = r; return w; });
  return { g, wheels };
}

export function pineGeo(layers, seg, snowy = .5, wide = .3) {
  const p = [], c = [], ix = [], green = [hex('#143528'), hex('#23553b'), hex('#2f6b47')], q = (x, y, z, col) => { p.push(x, y, z); c.push(col.r, col.g, col.b); };
  for (let l = 0; l < layers; l++) {
    const t = l / layers, y0 = .12 + t * .8, R = wide * (1 - t) ** .82 + .022, H = 1.75 / layers * (1 - t * .3), tw = l * 1.3;
    const rad = k => R * (k % 2 ? 1 : .74) * (.88 + ((k % seg * 7 + l * 5) % 9) * .03), ring = [[.12, H], [.5, H * .46], [.86, H * .13], [1, 0]];
    // Three bands with hard colour breaks: shaded green, a shelf of snow, green needle tips.
    for (let m = 0; m < 3; m++) { const base = p.length / 3; for (let k = 0; k <= seg; k++) { const a = k % seg / seg * 6.2832 + tw; for (const e of [m, m + 1]) { const r = ring[e][0] * (e ? rad(k) : R), y = y0 + ring[e][1] - (e === 3 ? (k % 2) * H * .2 : e === 2 ? (k % 2) * H * .1 : 0); const snow = ((k % seg * 5 + l * 3) % 10) / 10 < snowy; q(Math.cos(a) * r, y, Math.sin(a) * r, m === 0 ? (e ? green[1] : green[0]) : m === 1 ? (snow ? SNOW : green[2]) : e === 2 ? green[2] : green[1]); }
      if (k < seg) { const u = base + k * 2; ix.push(u, u + 2, u + 1, u + 2, u + 3, u + 1); } } }
  }
  const tr = new THREE.CylinderGeometry(.016, .024, .2, 6).translate(0, .08, 0), b = p.length / 3; const tp = tr.attributes.position; for (let i = 0; i < tp.count; i++) q(tp.getX(i), tp.getY(i), tp.getZ(i), hex('#3a2415')); for (let i = 0; i < tr.index.count; i++) ix.push(b + tr.index.getX(i));
  const g = raw(p, null, null, ix); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); return g;
}
export function bareTree(B, bulbs, x, y, z, h = 7, lights = true) {
  const grow = (p, d, len, r, n) => {
    const e = [p[0] + d.x * len, p[1] + d.y * len, p[2] + d.z * len]; B.loft('plain', '#3b2b25', [[p, r], [e, r * .66]], n > 2 ? 7 : 4);
    if (n < 3) B.loft('plain', SNOW, [[[p[0], p[1] + r * .8, p[2]], r * .7], [[e[0], e[1] + r * .6, e[2]], r * .45]], 4);
    if (lights && n < 4) for (let i = 1; i < 4; i++) { const w = B.world(lerp(p[0], e[0], i / 3), lerp(p[1], e[1], i / 3) + r, lerp(p[2], e[2], i / 3)); bulbs.add(w.x, w.y, w.z, '#ffd58a', .07); }
    if (!n) return; const k = n > 3 ? 4 : 3; for (let i = 0; i < k; i++) { const a = i / k * 6.28 + rnd(1.2), s = rnd(.45, .8); grow(e, new THREE.Vector3(d.x + Math.cos(a) * s, d.y * .8 + .25, d.z + Math.sin(a) * s).normalize(), len * rnd(.62, .8), r * .62, n - 1); }
  };
  grow([x, y, z], new THREE.Vector3(0, 1, 0), h * .32, h * .024, 4);
}
