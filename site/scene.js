// Renderer, dusk sky, moonlight, the light bake and the finishing passes.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { U, GRID, setGrid, NOISE, GRID_GLSL, mats, roadX, roadE } from './kit.js';

export const MOON = new THREE.Vector3(-.52, .62, .42).normalize();
const FOG = 'vec3(.075,.105,.18)';
export function makeSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { time: U.time },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform float time;${NOISE}void main(){vec3 v=normalize(d);float y=max(v.y,0.);float w=pow(max(dot(normalize(vec3(v.x,.0001,v.z)),normalize(vec3(.35,0.,-.94))),0.),2.);
    vec3 c=mix(vec3(.085,.15,.27),vec3(.01,.026,.075),smoothstep(0.,.75,pow(y,.7)));c+=w*(vec3(.42,.17,.07)*exp(-y*12.)+vec3(.09,.05,.06)*exp(-y*4.));
    vec2 q=v.xz/(y+.13);float n=fbm(vec3(q*.55+time*.002,2.))*.62+fbm(vec3(q*1.9,7.))*.38;float cl=smoothstep(.42,.72,n)*smoothstep(.0,.13,y);vec3 cc=mix(vec3(.045,.06,.115),vec3(.2,.13,.14),w*exp(-y*3.5));c=mix(c,cc*(.7+.8*(1.-n)),cl*.85);
    vec3 s=v*190.;vec3 g=floor(s);float h=h31(g);vec3 f=fract(s)-.5;float st=step(.9965,h)*smoothstep(.36,.0,length(f))*(.3+3.*fract(h*7919.))*(.75+.25*sin(time*(1.+h*3.)+h*900.));c+=vec3(.8,.88,1.)*st*(1.-cl)*smoothstep(.12,.45,y)*.5;gl_FragColor=vec4(c,1.);}` }));
  m.frustumCulled = false; m.renderOrder = -10; m.name = 'sky'; return m;
}
export function makeMoon(scene, q) {
  const l = new THREE.DirectionalLight('#9db8ff', .42); l.castShadow = true; l.shadow.mapSize.setScalar(q); l.shadow.bias = -.0004; l.shadow.normalBias = .04; l.shadow.radius = 3.5; Object.assign(l.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 140 }); scene.add(l, l.target);
  l.follow = (x, z) => { const s = 52 / q; l.target.position.set(Math.round(x / s / 8) * s * 8, 0, Math.round(z / s / 8) * s * 8); l.position.copy(l.target.position).addScaledVector(MOON, 70); }; return l;
}

// --- Light bake. Looks out from every grid point in six directions and records the light arriving there. ---
const ALB = { brickA: [.2, .1, .075], brickB: [.2, .12, .09], brickC: [.24, .15, .12], clap: [.42, .42, .42], plank: [.25, .22, .2], oak: [.3, .2, .13], slate: [.16, .17, .19], rubble: [.25, .24, .23], bark: [.2, .16, .13], stone: [.8, .8, .8], paint: [.9, .9, .9], iron: [.6, .6, .6], brass: [.7, .5, .3], cloth: [.8, .8, .8], snow: [.8, .82, .86], ice: [.5, .55, .6], goods: [.8, .8, .8], goodsOak: [.4, .28, .18], dirt: [.2, .15, .1], sign: [.2, .15, .1], ground: [.42, .43, .46] };
export async function bakeLight(gl, scene, sky, { bounces = 2, onStep, lamps = [], woods = [] } = {}) {
  const NL = Math.max(1, lamps.length), all = { value: Array.from({ length: NL }, (_, i) => new THREE.Vector4(...(lamps[i] ?? [0, -99, 0]).slice(0, 3), lamps[i] ? 30 * (lamps[i][3] ?? 1) : 0)) };
  const P = GRID.n[0] * GRID.n[1] * GRID.n[2], S = 12, B = 60, rt = new THREE.WebGLRenderTarget(B * S, 6 * S, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), swap = [], hid = [];
  const mk = (k) => { const a = ALB[k], emit = { room: 'vC.r*vec3(.62,.34,.14)', glow: 'min(vC,vec3(6.))', stain: 'vC*vec3(.62,.32,.13)', goods: 'vC*vec3(.6,.43,.24)', goodsOak: 'vC*vec3(.3,.2,.1)' }[k] || 'vec3(0.)';
    return new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexColors: k !== 'ground', uniforms: { g0: U.g0, gx: U.gx, gy: U.gy, gz: U.gz, gMin: U.gMin, gSize: U.gSize, gN: U.gN, gGain: { value: 1 }, lamps: all }, vertexShader: `varying vec3 vC,vN,vW;void main(){vC=${k === 'ground' ? 'vec3(1.)' : 'color'};vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `varying vec3 vC,vN,vW;uniform vec4 lamps[${NL}];${GRID_GLSL}void main(){vec3 N=normalize(vN);if(!gl_FrontFacing${k === 'room' || k === 'cloth' ? '&&false' : ''}){gl_FragColor=vec4(0.);return;}float q;vec3 e=softLight(vW+N*.55,N,q);for(int i=0;i<${NL};i++){vec3 l=lamps[i].xyz-vW;float d=dot(l,l);if(lamps[i].w>0.)e+=vec3(1.,.6,.27)*lamps[i].w*max(dot(N,l/sqrt(d)),0.)/(d+.35);}gl_FragColor=vec4(${a ? `vec3(${a.map(x => x.toFixed(3))})*vC*e/3.1416` : 'vec3(0.)'}+${emit},1.);}` }); };
  const bm = {}; scene.traverse(o => { if (o === sky || !o.visible) return; if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && (o.name in ALB || ['room', 'glow', 'stain'].includes(o.name))) { swap.push([o, o.material]); } else if (o.isMesh || o.isPoints || o.isLine) hid.push(o); });
  swap.forEach(([o]) => o.material = bm[o.name] ??= mk(o.name)); hid.forEach(o => o.visible = false);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(4.4, 13, 12).translate(0, 8, -64), new THREE.MeshBasicMaterial({ color: new THREE.Color(.34, .2, .09), side: THREE.DoubleSide })); scene.add(cone);
  // Dark cones stand in for the woods, seen only from outside
  const pines = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 9).translate(0, .5, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(.011, .017, .021) }), Math.max(1, woods.length)); woods.forEach((t, i) => pines.setMatrixAt(i, new THREE.Matrix4().makeScale(t.r * .85, t.h * .92, t.r * .85).setPosition(t.x, t.y + t.h * .08, t.z))); pines.count = woods.length; pines.frustumCulled = false; scene.add(pines);
  const au = gl.shadowMap.autoUpdate, tm = gl.toneMapping; gl.shadowMap.autoUpdate = false; gl.toneMapping = THREE.NoToneMapping;
  const c = new THREE.PerspectiveCamera(90, 1, .03, 1200), dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(a => new THREE.Vector3(...a)), ups = [[0, 1, 0], [0, 1, 0], [0, 0, 1], [0, 0, 1], [0, 1, 0], [0, 1, 0]].map(a => new THREE.Vector3(...a));
  const M = dirs.map((d, f) => { c.position.set(0, 0, 0); c.up.copy(ups[f]); c.lookAt(d); return c.quaternion.clone(); }), px = new Float32Array(B * S * 6 * S * 4), W = []; let ws = 0;
  for (let f = 0; f < 6; f++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x + .5) / S * 2 - 1, v = (y + .5) / S * 2 - 1, w = Math.pow(1 + u * u + v * v, -1.5), d = new THREE.Vector3(u, v, -1).normalize().applyQuaternion(M[f]); W.push([w, d.x, d.y, d.z]); ws += w; }
  const half = THREE.DataUtils.toHalfFloat, pos = i => { const x = i % GRID.n[0], y = Math.floor(i / GRID.n[0]) % GRID.n[1], z = Math.floor(i / GRID.n[0] / GRID.n[1]); const Z = GRID.min.z + z * GRID.step.z; return [GRID.min.x + x * GRID.step.x + roadX(Z), GRID.min.y + .3 + y * GRID.step.y + roadE(Z), Z]; }; let out;
  gl.autoClear = false;
  for (let b = 0; b < bounces; b++) {
    const F = new Float32Array(P * 13), t0 = performance.now(); if (b === 0) for (const k of ['g0', 'gx', 'gy', 'gz']) { const t = new THREE.Data3DTexture(new Float32Array(4), 1, 1, 1); t.type = THREE.FloatType; t.needsUpdate = true; U[k].value = t; }
    for (let s = 0; s < P; s += B) {
      gl.setRenderTarget(rt); rt.viewport.set(0, 0, B * S, 6 * S); rt.scissorTest = false; gl.clear();
      for (let i = 0; i < B && s + i < P; i++) { const q = pos(s + i); if (Math.abs(q[0]) > 9.6 && q[2] > -42 && q[1] < 10) continue; c.position.set(...q); sky.position.copy(c.position); for (let f = 0; f < 6; f++) { c.quaternion.copy(M[f]); rt.viewport.set(i * S, f * S, S, S); gl.setRenderTarget(rt); gl.render(scene, c); } }
      gl.readRenderTargetPixels(rt, 0, 0, B * S, 6 * S, px);
      for (let i = 0; i < B && s + i < P; i++) { const o = (s + i) * 13; let ok = 0; for (let f = 0, k = 0; f < 6; f++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, k++) { const a = ((f * S + y) * B * S + i * S + x) * 4, w = W[k], hit = px[a + 3]; ok += w[0] * hit; if (hit) for (let h = 0; h < 3; h++) { const l = Math.min(px[a + h], 8) * w[0]; F[o + h] += l; F[o + 3 + h] += l * w[1]; F[o + 6 + h] += l * w[2]; F[o + 9 + h] += l * w[3]; } }
        F[o + 12] = ok / ws > .74 ? 1 : 0; for (let h = 0; h < 12; h++) F[o + h] *= (h < 3 ? Math.PI : 2 * Math.PI) / ws; }
      if (s % (B * 8) === 0) { onStep?.(b, s / P, performance.now() - t0); await new Promise(r => setTimeout(r)); }
    }
    // Points inside walls take the light of their open neighbours.
    const [nx, ny, nz] = GRID.n; for (let pass = 0; pass < 5; pass++) { const add = []; for (let i = 0; i < P; i++) if (!F[i * 13 + 12]) { const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / nx / ny), acc = new Float32Array(12); let n = 0; for (const [a, e, g] of [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]]) { const X = x + a, Y = y + e, Z = z + g; if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue; const j = (X + nx * (Y + ny * Z)) * 13; if (F[j + 12]) { n++; for (let h = 0; h < 12; h++) acc[h] += F[j + h]; } } if (n) add.push([i, acc, n]); } for (const [i, acc, n] of add) { for (let h = 0; h < 12; h++) F[i * 13 + h] = acc[h] / n; F[i * 13 + 12] = 1; } }
    out = new Uint16Array(P * 16); for (let i = 0; i < P; i++) for (let k = 0; k < 4; k++) for (let h = 0; h < 4; h++) out[(k * P + i) * 4 + h] = h < 3 ? half(F[i * 13 + k * 3 + h]) : 15360; setGrid(out);
  }
  gl.autoClear = true; gl.setRenderTarget(null); gl.shadowMap.autoUpdate = au; gl.toneMapping = tm; sky.position.set(0, 0, 0); swap.forEach(([o, m]) => o.material = m); hid.forEach(o => o.visible = true); scene.remove(cone, pines); rt.dispose(); return out;
}

// Reflections: one look around from the middle of the street.
export function captureEnv(gl, scene, hide, at = new THREE.Vector3(0, 3.2, -8), size = 512) {
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), c = new THREE.CubeCamera(.2, 1200, rt); c.position.copy(at); const v = hide.map(o => o.visible); hide.forEach(o => o.visible = false); c.update(gl, scene); hide.forEach((o, i) => o.visible = v[i]); const pm = new THREE.PMREMGenerator(gl), soft = pm.fromCubemap(rt.texture).texture; pm.dispose(); return () => { U.env.value = rt.texture; scene.environment = soft; };
}

// --- Finishing passes: contact shading, haze, glow, film grade ---
const quadV = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Finish {
  constructor(gl, { samples = 4, ao = true } = {}) {
    this.gl = gl; this.ao = ao; const H = THREE.HalfFloatType, t = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: H, depthBuffer: false, ...o });
    this.main = t({ depthBuffer: true, samples }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); this.a = t({ type: THREE.UnsignedByteType }); this.b = t({ type: THREE.UnsignedByteType }); this.out = t();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .34, .72, .9); this.bloom.renderToScreen = false;
    const D = `uniform sampler2D dt;uniform mat4 pi;uniform vec2 px;float dz(vec2 u){return texture2D(dt,u).r;}vec3 vp(vec2 u){vec4 p=pi*vec4(vec3(u,dz(u))*2.-1.,1.);return p.xyz/p.w;}`, sh = (u, f) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: quadV, fragmentShader: 'varying vec2 v;' + f });
    const com = this.com = { dt: { value: this.main.depthTexture }, pi: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, pr: { value: 1 } };
    this.mAO = sh({ ...com }, `${D}uniform float pr;vec2 sn(vec2 u){return (floor(u/px)+.5)*px;}void main(){vec2 v0=sn(v+px*.25);float z=dz(v0);if(z>.99999){gl_FragColor=vec4(1.);return;}vec3 p=vp(v0);vec3 r=vp(v0+vec2(px.x,0.))-p,l=p-vp(v0-vec2(px.x,0.)),t=vp(v0+vec2(0.,px.y))-p,b=p-vp(v0-vec2(0.,px.y));vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
      float a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));float o=0.,o2=0.,n1=.001,n2=.001;for(int i=0;i<14;i++){float f=(float(i)+a0)/14.;float a=float(i)*2.39996+a0*6.283;float R=i<7?.95:.28;f=i<7?(float(i)+a0)/7.:(float(i)-7.+a0)/7.;vec2 d=vec2(cos(a),sin(a))*R*(f*.95+.05)*pr/-p.z;d*=min(1.,.13/max(length(d),1e-4));d*=vec2(px.x/px.y,1.);vec2 su=sn(v0+d);if(su.x<0.||su.x>1.||su.y<0.||su.y>1.)continue;vec3 q=vp(su)-p;float L=length(q);float c=max(dot(q,n)/max(L,1e-3)-.09,0.)*smoothstep(R*2.2,R*.4,L);if(i<7){o+=c;n1+=1.;}else{o2+=c;n2+=1.;}}
      float k=clamp(1.-o/n1*2.3,0.,1.)*clamp(1.-o2/n2*1.8,0.,1.);gl_FragColor=vec4(k,clamp(-p.z/80.,0.,1.),0.,1.);}`);
    this.mBlur = sh({ t: { value: null }, d: { value: new THREE.Vector2() } }, `uniform sampler2D t;uniform vec2 d;void main(){vec4 c=texture2D(t,v);float s=c.r,w=1.;for(int i=-3;i<=3;i++){if(i==0)continue;vec4 q=texture2D(t,v+d*float(i));float k=exp(-abs(q.g-c.g)*160.)*(1.-abs(float(i))*.2);s+=q.r*k;w+=k;}gl_FragColor=vec4(s/w,c.g,0.,1.);}`);
    this.mMix = sh({ ...com, t: { value: this.main.texture }, ao: { value: null }, cw: { value: new THREE.Matrix4() } }, `${D}uniform sampler2D t,ao;uniform mat4 cw;void main(){vec3 c=min(texture2D(t,v).rgb,vec3(40.));float z=dz(v);if(z<.99999){vec3 p=vp(v);float d=length(p);vec3 w=(cw*vec4(p,1.)).xyz;float a=texture2D(ao,v).r;a=mix(a,1.,smoothstep(40.,90.,d));float lum=dot(c,vec3(.3,.59,.11));c*=mix(pow(vec3(a),vec3(.92,1.,1.1)),vec3(1.),smoothstep(.8,3.,lum));
      float f=1.-exp(-pow(d*.0078,1.5)*mix(1.,.45,smoothstep(2.,24.,w.y)));vec3 fc=${FOG}+vec3(.12,.055,.025)*exp(-max(w.y-1.,0.)*.12)*smoothstep(-90.,-20.,w.z);c=mix(c,fc,clamp(f,0.,.94));}gl_FragColor=vec4(c,1.);}`);
    this.mEnd = sh({ t: { value: this.out.texture }, time: U.time, asp: { value: 1 }, fade: { value: 1 }, exp: { value: 2.2 } }, `uniform sampler2D t;uniform float time,asp,fade,exp;float h(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
      vec3 film(vec3 x){return clamp((x*(2.2*x+.04))/(x*(2.12*x+.55)+.12),0.,1.);}
      void main(){vec2 q=v-.5;vec3 c=texture2D(t,v).rgb;c*=exp;c*=1.-.5*smoothstep(.2,1.05,dot(q,q)*2.6);float m=max(c.r,max(c.g,c.b));c=mix(c,vec3(dot(c,vec3(.3,.59,.11))),.06);c=film(c);
      float l=dot(c,vec3(.3,.59,.11));c=mix(c,c*vec3(1.05,1.,.9)+vec3(.012,.006,-.004),smoothstep(.2,.9,l));c+=vec3(.006,.009,.016)*(1.-l);c=mix(c,c*c*(3.-2.*c),.42);c=pow(max(c,0.),vec3(1./2.2));float g=h(v*vec2(asp,1.)*913.+fract(time*7.)*17.)-.5;c+=g*.028*(1.-l*.6);gl_FragColor=vec4(c*fade,1.);}`);
  }
  size(w, h, d) { const W = Math.round(w * d), Hh = Math.round(h * d); this.main.setSize(W, Hh); this.out.setSize(W, Hh); this.a.setSize(W >> 1, Hh >> 1); this.b.setSize(W >> 1, Hh >> 1); this.bloom.setSize(W, Hh); this.com.px.value.set(1 / W, 1 / Hh); this.mEnd.uniforms.asp.value = w / h; }
  pass(m, t) { this.q.material = m; this.gl.setRenderTarget(t); this.gl.render(this.q, this.cam); }
  render(scene, cam) {
    const gl = this.gl; gl.setRenderTarget(this.main); gl.render(scene, cam); this.com.pi.value.copy(cam.projectionMatrixInverse); this.com.pr.value = cam.projectionMatrix.elements[5] * .5; this.mMix.uniforms.cw.value.copy(cam.matrixWorld); const e = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false;
    if (this.ao) { this.pass(this.mAO, this.a); const u = this.mBlur.uniforms; for (const [x, y, s, d] of [[1, 0, this.a, this.b], [0, 1, this.b, this.a]]) { u.t.value = s.texture; u.d.value.set(x / this.a.width, y / this.a.height); this.pass(this.mBlur, d); } } else { gl.setRenderTarget(this.a); gl.setClearColor(0xffffff, 1); gl.clear(); gl.setClearColor(0, 1); }
    this.mMix.uniforms.ao.value = this.a.texture; this.pass(this.mMix, this.out); this.bloom.render(gl, null, this.out, 0, false); this.pass(this.mEnd, null); gl.shadowMap.autoUpdate = e;
  }
}
