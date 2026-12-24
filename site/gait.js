// The horse's gait. Each hoof is fixed to its spot in the snow while it carries weight, and the leg is solved from the
// hoof up. Angles are measured in the body's side view: 0 points straight down, positive points forwards (-z).
import * as THREE from 'three';
const PI = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, frac = x => ((x % 1) + 1) % 1;
const ang = (z, y) => Math.atan2(-z, -y), vec = (a, l) => [-l * Math.sin(a), -l * Math.cos(a)], acos = x => Math.acos(clamp(x, -1, 1));
// A smooth curve through [position, value] keys
function curve(k, u) {
  let i = 0; while (i < k.length - 2 && u > k[i + 1][0]) i++;
  const [a, b] = [k[i], k[i + 1]], h = b[0] - a[0], t = clamp((u - a[0]) / h, 0, 1), s = j => { const p = k[Math.max(0, j - 1)], n = k[Math.min(k.length - 1, j + 1)]; return (n[1] - p[1]) / (n[0] - p[0]); }, m0 = s(i) * h, m1 = s(i + 1) * h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * m1;
}

export const trotting = v => smooth(2.0, 2.8, Math.abs(v));
export function stride(v) { if (v < 0) return .55 - .3 * v; v = Math.abs(v); return lerp(.93 + .37 * v, .98 + .37 * v, trotting(v)); }
const dutyOf = v => { v = Math.max(.05, Math.abs(v)); return lerp(clamp(1 - .4 * v / stride(v), .59, .9), clamp(.53 - .045 * v, .315, .45), trotting(v)); };

// bone(name) finds a bone; toe is how far the hoof's tip lies ahead of its joint
export function makeGait(g, in_, bone, toe) {
  const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qg = new THREE.Quaternion(), v = new THREE.Vector3(), wp = b => b.getWorldPosition(new THREE.Vector3()), wq = b => b.getWorldQuaternion(new THREE.Quaternion());
  g.updateMatrixWorld(true);
  const FORE = ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger0', 'Finger01'], HIND = ['Thigh', 'Calf', 'Foot', 'Toe0', 'Toe01'];
  // Order: left fore, right fore, left hind, right hind. A walk lands left hind, left fore, right hind, right fore.
  const legs = ['L', 'R', 'L', 'R'].map((s, i) => {
    const hind = i > 1, b = (hind ? HIND : FORE).map(n => bone(`${s}_${n}`)), p = b.map(wp), seg = p.slice(1).map((c, j) => { const dz = c.z - p[j].z, dy = c.y - p[j].y; return { a: ang(dz, dy), l: Math.hypot(dz, dy) }; }), end = p[p.length - 1], tz = -(hind ? toe[1] : toe[0]);
    return { hind, b, rest: b.map(wq), seg, toe: { a: ang(tz, -end.y), l: Math.hypot(tz, end.y) }, top: p[0], home: { x: end.x, z: end.z + tz }, plant: new THREE.Vector3(), from: new THREE.Vector3(), at: new THREE.Vector3(), sw: false, ready: true, u: 0, u0: 0, lift: 0, lift0: 0, k: 1, walk: [.25, .75, 0, .5][i], trot: [.5, 1, 0, .5][i] };
  });
  const world = (x, z, o) => o.set(x, 0, z).applyQuaternion(g.quaternion).add(g.position), local = (p, o) => o.copy(p).sub(g.position).applyQuaternion(qg.copy(g.quaternion).invert());
  const place = (L, i, a, side) => { const b = L.b[i], par = i ? L.q[i - 1] : qa.copy(g.quaternion).invert().multiply(b.parent.getWorldQuaternion(qb)); const want = new THREE.Quaternion().setFromAxisAngle(Z, side).multiply(q.setFromAxisAngle(X, a)).multiply(L.rest[i]); b.quaternion.copy(par).invert().multiply(want); L.q[i] = want; };

  // Foreleg with the knee locked: elbow from the shoulder and fetlock
  const [, hum, rad, can] = legs[0].seg, kr = vec(rad.a, rad.l), kc = vec(can.a, can.l), low = { a: ang(kr[0] + kc[0], kr[1] + kc[1]), l: Math.hypot(kr[0] + kc[0], kr[1] + kc[1]) }, foreMax = (hum.l + low.l) * .992;
  // Hind leg: stifle and hock fold together, as the horse's tendons make them
  const [fem, tib, hoc] = legs[2].seg, fold = d => { const a = tib.a - fem.a - d, b = a + hoc.a - tib.a + d * .92, p = vec(0, fem.l), r = vec(a, tib.l), s = vec(b, hoc.l), z = p[0] + r[0] + s[0], y = p[1] + r[1] + s[1]; return [Math.hypot(z, y), ang(z, y), a, b]; }, STRAIGHT = -.36, hindMax = fold(STRAIGHT)[0];

  // From the toe's place and the heel's lift, find the fetlock
  const fetlock = (L, tz, ty, heel, sink) => { const past = L.seg[L.seg.length - 1], t = vec(L.toe.a - heel, L.toe.l), pa = past.a + sink - heel * .85, p = vec(pa, past.l); return [tz - t[0] - p[0], ty - t[1] - p[1], pa - past.a]; };
  const scap = (L, z) => clamp((L.home.z - z) / .5, -1, 1) * .21, shoulder = (c, L, s) => { const o = vec(L.seg[0].a + s, L.seg[0].l); return [c[0] + o[0], c[1] + o[1]]; };

  let lastT = 0, lastPos = null, rest = 0; const debug = legs.map(() => ({}));
  return {
    legs, debug,
    step(ph, speed, t, body) {
      const dt = clamp(t - lastT, 0, .1); lastT = t; const vv = Math.abs(speed), dir = speed < -.02 ? -1 : 1, T = trotting(vv), S = stride(speed), duty = clamp(dutyOf(vv) * (dir < 0 ? .9 : 1), .3, .9), moving = vv > .1, amt = clamp(vv / 1.1, 0, 1), hits = [];
      const reach = L => (L.hind ? lerp(.1, .15, T) : lerp(.05, .115, T)) * amt - dir * duty * S * .5, phase = L => frac(ph - lerp(L.walk, L.trot, T));
      if (!lastPos || lastPos.distanceTo(g.position) > .9) for (const L of legs) { const p = phase(L), st = !moving || p < duty; L.sw = false; L.lift = 0; world(L.home.x, L.home.z + (moving ? reach(L) + dir * S * (st ? p : duty) : 0), L.plant); L.at.copy(L.plant); }
      lastPos = (lastPos || new THREE.Vector3()).copy(g.position);

      // The trunk vaults over each leg at a walk and springs off the diagonal pairs at a trot
      const c2 = o => Math.cos(4 * PI * (ph - o)), wither = lerp(.016 * c2(.25 + duty / 2) - .024, -.028 * c2(duty / 2) - .036, T) * amt, croup = lerp(.02 * c2(duty / 2) - .03, -.03 * c2(duty / 2 + .015) - .042, T) * amt, pitch = (wither - croup) / 1.17, roll = Math.sin(2 * PI * (ph - .1)) * lerp(.02, .008, T) * amt;
      in_.position.set(-roll * .5, wither - .45 * pitch, -1.25 * pitch); in_.rotation.set(pitch, PI, -roll); body({ ph, T, amt, c2, duty }); g.updateMatrixWorld(true);

      // Standing still: shuffle any badly placed foot back under the body, one at a time
      rest -= dt; if (!moving && rest <= 0 && !legs.some(L => L.sw)) { let far = .06, who = null; for (const L of legs) { local(L.plant, v); const d = Math.hypot(v.x - L.home.x, v.z - L.home.z); if (d > far) { far = d; who = L; } } if (who) begin(who, 0); }
      function begin(L, u0) { L.sw = true; L.u = 0; L.u0 = u0; L.from.copy(L.plant); L.lift0 = L.lift; }

      legs.forEach((L, i) => {
        const p = phase(L), w = (p - duty) / (1 - duty), zT = L.home.z + (moving ? reach(L) : 0), wide = L.home.x * lerp(1, .82, amt); let ty = 0, heel, sink = 0, u = 0;
        // A step starts on the beat, or early if changing pace has left the foot too far behind
        if (p < duty) L.ready = true; if (moving && !L.sw) { local(L.plant, v); const late = dir * (v.z - zT) - duty * S; if ((p >= duty && w < .6 && L.ready) || ((late > .1 || L.lift > .55) && p < duty * .92 && legs.filter(o => o.sw).length < 2)) { const on = p >= duty && w < .6; begin(L, on ? w : 0); if (on) L.ready = false; } }
        if (L.sw) {
          const on = moving && p >= duty; L.u = on ? Math.min(L.u + dt * 4.6, Math.max(L.u, (w - L.u0) / (1 - L.u0))) : L.u + dt * (moving ? 3.8 : 2.4); world(wide, zT + dir * S * (on ? -(1 - w) * (1 - duty) : moving ? Math.min(p, duty * .5) : 0), v); const len = v.distanceTo(L.from); L.k = Math.max(L.u < .1 ? 0 : L.k, clamp(len / .7, .3, 1));
          if (L.u >= 1 || (moving && p < duty && L.u > .93)) { L.sw = false; L.plant.copy(v); L.at.copy(v); L.lift = 0; rest = .12; hits.push({ x: v.x, z: v.z, leg: i }); }
          else { u = L.u; const e = u ** .86; L.at.lerpVectors(L.from, v, e - Math.sin(2 * PI * e) / (2 * PI)); }
        } else L.at.copy(L.plant);
        const a = local(L.at, v), tx = a.x, tz = a.z, pivot = local(wp(L.b[0]), new THREE.Vector3()), C = [pivot.z, pivot.y], s = L.hind ? 0 : scap(L, tz), top = L.hind ? C : shoulder(C, L, s), max = L.hind ? hindMax : foreMax;
        if (L.sw) {
          const h = L.hind ? lerp(.075, .13, T) : lerp(.1, .17, T), top1 = L.hind ? lerp(1.0, 1.25, T) : lerp(1.3, 1.6, T);
          ty = L.k * h * Math.max(0, curve([[0, 0], [.36, 1], [.7, .62], [1, 0]], u)); heel = curve([[0, L.lift0], [.27, Math.max(L.lift0, top1 * L.k)], [.62, (L.hind ? .4 : .7) * L.k], [.87, -.1 * L.k], [1, 0]], u);
        } else {
          const t1 = moving && p < duty ? p / duty : 0; sink = Math.sin(PI * clamp(t1 * 1.08, 0, 1)) ** 1.3 * lerp(.24, .44, T) * amt; heel = moving ? .95 * smooth(.7, 1.1, t1) * amt : L.lift * Math.exp(-dt * 6);
        }
        let F = fetlock(L, tz, ty, heel, sink), D = Math.hypot(F[0] - top[0], F[1] - top[1]);
        // On the ground a leg at full stretch rolls up onto its toe; past that, the body carries the hoof along
        if (!L.sw) { for (let n = 0; D > max && tz > top[0] && n < 120; n++) { heel += .01; F = fetlock(L, tz, ty, heel, sink); D = Math.hypot(F[0] - top[0], F[1] - top[1]); } if (heel > L.lift + dt * 18) { heel = L.lift + dt * 18; F = fetlock(L, tz, ty, heel, sink); D = Math.hypot(F[0] - top[0], F[1] - top[1]); } }
        if (D > max) { F[0] = top[0] + Math.sign(F[0] - top[0]) * Math.sqrt(Math.max(0, max * max - (F[1] - top[1]) ** 2)); D = max; }
        L.lift = heel; const over = Math.max(0, D - max), side = Math.atan2(tx - L.home.x - (pivot.x - L.top.x), pivot.y); L.q = []; const N = L.b.length;
        if (L.hind) {
          let lo = STRAIGHT, hi = 1.9; for (let n = 0; n < 22; n++) { const m = (lo + hi) / 2; fold(m)[0] > D ? lo = m : hi = m; } const [, base, ra, rb] = fold((lo + hi) / 2), f = ang(F[0] - top[0], F[1] - top[1]) - base;
          place(L, 0, f - fem.a, side); place(L, 1, f + ra - tib.a, side); place(L, 2, f + rb - hoc.a, side); Object.assign(debug[i], { fold: (lo + hi) / 2 });
        } else {
          // In the air the knee folds on its own curve, and the elbow and shoulder follow
          const k = L.sw ? Math.max(0, curve([[0, 0], [.18, .42], [.44, 1], [.74, .46], [.93, .03], [1, 0]], u)) * lerp(1.02, 1.5, T) * L.k : 0, r = vec(rad.a, rad.l), c = vec(can.a - k, can.l), z = r[0] + c[0], y = r[1] + c[1], dl = Math.hypot(z, y), D2 = Math.min(D, (hum.l + dl) * .996), f = ang(F[0] - top[0], F[1] - top[1]), th = f - acos((hum.l ** 2 + D2 * D2 - dl * dl) / (2 * hum.l * D2)), o = vec(th, hum.l), ar = ang(F[0] - top[0] - o[0], F[1] - top[1] - o[1]) - ang(z, y), ac = ar - k;
          place(L, 0, s, side * .3); debug[i].hum = th; place(L, 1, th - hum.a, side); place(L, 2, ar, side); place(L, 3, ac, side); Object.assign(debug[i], { knee: ar - ac });
        }
        place(L, N - 2, F[2], side); place(L, N - 1, -heel, side); Object.assign(debug[i], { p, sw: L.sw, u, over, heel, tz, ty });
      });
      g.updateMatrixWorld(true); return hits;
    },
  };
}
