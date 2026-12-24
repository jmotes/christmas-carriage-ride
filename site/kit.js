// Helpers, geometry batching, photo materials and the baked-light lookup shared by everything in the scene.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// --- Small maths ---
let seed = 1887;
export const reseed = s => { seed = s; };
export const rnd = (a = 1, b) => { seed = (seed * 16807) % 2147483647; const r = seed / 2147483647; return b === undefined ? r * a : a + r * (b - a); };
export const pick = a => a[Math.floor(rnd(a.length))];
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const LITE = /[?&]lite/.test(location.search) || (matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches);
export const hex = h => new THREE.Color(h);
export const T = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

// --- Loading, with byte progress for the start screen ---
const A = 'assets/';
export const load = { done: 0, total: 1, on: null, jobs: [] };
const bump = n => { load.done += n; load.on?.(Math.min(1, load.done / load.total)); };
const texCache = {};
export function tex(path, { srgb = true, repeat = 0, clampEdge = false } = {}) {
  const id = path + repeat; if (texCache[id]) return texCache[id];
  const t = texCache[id] = new THREE.Texture(); if (!clampEdge) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (repeat) t.repeat.setScalar(1 / repeat); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  load.jobs.push(new Promise((ok, no) => { const i = new Image(); i.onload = () => { t.image = i; t.needsUpdate = true; bump(1); ok(); }; let tries = 0; i.onerror = () => ++tries < 4 ? setTimeout(() => { i.src = A + path + '?r=' + tries; }, 400 * tries) : no(new Error('Could not load ' + path)); i.src = A + path; })); return t;
}
const pull = (p, n = 0) => fetch(A + p).then(r => { if (!r.ok) throw new Error('Could not load ' + p); return r.json(); }).catch(e => { if (n > 2) throw e; return new Promise(r => setTimeout(r, 400 * (n + 1))).then(() => pull(p, n + 1)); });
export const json = p => { const j = pull(p).then(d => (bump(1), d)); load.jobs.push(j); return j; };
export const model = async p => { const j = await json(p), b = Uint8Array.from(atob(j.glb), c => c.charCodeAt(0)); return (await new GLTFLoader().parseAsync(b.buffer, '')).scene; };

export function canvasTex(w, h, draw, repeat = true, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// --- Baked light: a grid of soft light over the street, sampled by every material ---
const blank = () => { const t = new THREE.Data3DTexture(new Float32Array([.25, .33, .5, 1]), 1, 1, 1); t.type = THREE.FloatType; t.needsUpdate = true; return t; }, zero = () => { const t = new THREE.Data3DTexture(new Float32Array(4), 1, 1, 1); t.type = THREE.FloatType; t.needsUpdate = true; return t; };
// The road runs straight through town, then bends and climbs. The grid of light bends with it; the shader copy is `bend` below.
export const roadX = z => 5 * smooth(74, 98, -z) + 11 * smooth(104, 134, -z) - 20 * smooth(160, 200, -z), roadE = z => 1.2 * smooth(108, 134, -z) + 1.3 * smooth(162, 196, -z);
export const TRACK = { top: 40, len: 276, wide: 20 };
export const GRID = { min: new THREE.Vector3(-15, .15, -240), n: [24, 9, 180], step: new THREE.Vector3(30 / 23, 12.4 / 8, 272 / 179) };
export const U = {
  g0: { value: blank() }, gx: { value: zero() }, gy: { value: zero() }, gz: { value: zero() }, gMin: { value: GRID.min }, gSize: { value: new THREE.Vector3(30, 12.4, 272) }, gN: { value: new THREE.Vector3(...GRID.n) }, gGain: { value: 1 },
  time: { value: 0 }, px: { value: 800 }, wet: { value: 1 }, track: { value: null }, env: { value: null },
  lamps: { value: Array.from({ length: 18 }, () => new THREE.Vector4(0, -99, 0, 0)) }, occ: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, -99, 0, .01)) },
};
export function setGrid(half) { // Uint16 half floats: four blocks of rgba
  const n = GRID.n[0] * GRID.n[1] * GRID.n[2] * 4; ['g0', 'gx', 'gy', 'gz'].forEach((k, i) => { const t = new THREE.Data3DTexture(half.slice(i * n, (i + 1) * n), ...GRID.n); t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U[k].value.dispose(); U[k].value = t; });
}
export const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return vn(p)*.55+vn(p*2.13)*.29+vn(p*4.7)*.16;}`;
export const GRID_GLSL = `
precision highp sampler3D; uniform sampler3D g0,gx,gy,gz; uniform vec3 gMin,gSize,gN; uniform float gGain;
vec2 bend(float z){float q=-z;return vec2(5.*smoothstep(74.,98.,q)+11.*smoothstep(104.,134.,q)-20.*smoothstep(160.,200.,q),1.2*smoothstep(108.,134.,q)+1.3*smoothstep(162.,196.,q));}
vec3 softLight(vec3 p,vec3 n,out float amt){p.xy-=bend(p.z);vec3 u=(p-gMin)/gSize;u=(clamp(u,0.,1.)*(gN-1.)+.5)/gN;vec3 a=texture(g0,u).rgb;amt=dot(a,vec3(.3,.59,.11));return max(a+texture(gx,u).rgb*n.x+texture(gy,u).rgb*n.y+texture(gz,u).rgb*n.z,a*.14)*gGain;}`;

// Adds world position, soft baked light, weathering and settled snow to a standard material.
export function dress(m, o = {}) {
  const { snow = 0, macro = .22, grime = 0, inside = 0, extra = '', pars = '', bough = false, wool = false, unit = 1 } = o;
  m.onBeforeCompile = s => {
    for (const k of ['g0', 'gx', 'gy', 'gz', 'gMin', 'gSize', 'gN', 'gGain', 'time', 'track', 'wet', 'lamps', 'occ']) s.uniforms[k] = U[k]; Object.assign(s.uniforms, o.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp,vWn,vLp;${bough ? 'attribute vec4 tile;varying vec4 vTile;varying vec2 vBu;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvec4 wP_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwP_=instanceMatrix*wP_;\n#endif\nvWp=(modelMatrix*wP_).xyz;vLp=position*float(${unit});vWn=inverseTransformDirection(transformedNormal,viewMatrix);${bough ? 'vTile=tile;vBu=uv;' : ''}`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp,vWn,vLp;uniform float time,wet;uniform vec4 lamps[18],occ[5];${bough ? 'varying vec4 vTile;varying vec2 vBu;uniform sampler2D bD,bN;vec4 bnT;' : ''}\n${NOISE}\n${GRID_GLSL}\n${pars}`);
    if (bough) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x*=1.+1.5*smoothstep(24.,100.,distance(cameraPosition,instanceMatrix[3].xyz))*step(instanceMatrix[3].z,-90.);');
    if (bough) f = f.replace('#include <map_fragment>', `vec2 bu=(vBu*.96+.02)*.5+vTile.xy;bnT=texture2D(bN,bu);vec2 bl=fwidth(bu)*1024.;float lod=log2(max(max(bl.x,bl.y),1.));if(bnT.b*(1.+lod*.42)<.42)discard;diffuseColor.rgb*=texture2D(bD,bu).rgb;`);
    f = f.replace('#include <color_fragment>', `#include <color_fragment>\nfloat mac=fbm(vLp*vec3(.9,1.3,.9));diffuseColor.rgb*=1.+${macro.toFixed(3)}*(mac*2.-1.);${grime ? `diffuseColor.rgb*=mix(1.,.55+.45*smoothstep(.0,1.5,vWp.y+mac*.8-.4),${grime.toFixed(2)});` : ''}`);
    f = f.replace('#include <normal_fragment_maps>', `${bough ? `vec3 bn=vec3(bnT.rg*2.-1.,0.);bn.z=sqrt(max(.05,1.-dot(bn.xy,bn.xy)));{vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 a0=dFdx(vBu),a1=dFdy(vBu);vec3 N=normal,t1=cross(q1,N)*a0.x+cross(N,q0)*a1.x,t2=cross(q1,N)*a0.y+cross(N,q0)*a1.y;float dt=max(dot(t1,t1),dot(t2,t2));float sc=dt==0.?0.:inversesqrt(dt);normal=normalize(t1*(bn.x*sc)+t2*(bn.y*sc)+N*bn.z);}` : '#include <normal_fragment_maps>'}
      vec3 wN=inverseTransformDirection(normal,viewMatrix);${bough ? 'if(vWn.y<0.)wN=normalize(wN*vec3(1.,-1.,1.));' : ''}
      ${snow ? `float sN=fbm(vLp*vec3(5.,7.,5.));float sn=smoothstep(.62,.86,wN.y*.75+max(${bough ? 'abs(vWn.y)' : 'vWn.y'},0.)*.25+(sN-.5)*.8)*${snow.toFixed(2)};diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.89,.94),sn);roughnessFactor=mix(roughnessFactor,.88,sn);metalnessFactor*=1.-sn;` : ''}
      ${wool ? `float wv=vn(vLp*900.)*.5+vn(vLp*260.)*.5;diffuseColor.rgb*=.78+.44*wv;` : ''}
      ${extra}`);
    f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${inside ? `totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.74,.42)*${inside.toFixed(2)}*(.5+.5*wN.y)*(.75+.5*mac);` : ''}${o.emissive || ''}`);
    // Every gas lamp lights every surface; soft round blockers stand in for the horse, carriage and driver.
    f = f.replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
      for(int i=0;i<18;i++){vec3 lv=lamps[i].xyz-vWp;float d2=dot(lv,lv);if(lamps[i].w<=0.||d2>340.)continue;float ld=sqrt(d2);vec3 ln=lv/ld;float sh=1.;
        ${o.noOcc || LITE ? '' : `for(int j=0;j<5;j++){vec3 oc=occ[j].xyz-vWp;float b=dot(oc,ln);if(b>0.&&b<ld){float h=length(oc-ln*b)/occ[j].w;sh*=smoothstep(.55,1.25+b*.12,h);}}`}
        float win=1.-d2/340.;IncidentLight ll;ll.color=vec3(1.,.6,.27)*lamps[i].w*sh*win*win/(d2+.35);ll.direction=normalize((viewMatrix*vec4(ln,0.)).xyz);ll.visible=true;RE_Direct(ll,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);}`);
    f = f.replace('#include <lights_fragment_maps>', `
      float gA;
      #if defined( RE_IndirectDiffuse )
        vec3 gE=softLight(vWp+normalize(vWn)*.55,wN,gA);irradiance+=gE;
      #endif
      #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
        radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*clamp(gA*3.2,.12,1.2);
        #ifdef USE_CLEARCOAT
          clearcoatRadiance+=getIBLRadiance(geometryViewDir,geometryClearcoatNormal,material.clearcoatRoughness)*clamp(gA*3.2,.2,1.2);
        #endif
      #endif`);
    if (o.uniforms?.bD) f = f.replace('#include <alphatest_fragment>', '');
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => JSON.stringify([!!o.noOcc, unit, snow, macro, grime, inside, extra, pars, bough, wool, o.emissive || '']); return m;
}

// --- Materials ---
const pbr = (k, scale, o = {}, d = {}) => dress(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex(`tex/${k}_d.webp`, { repeat: scale }), normalMap: tex(`tex/${k}_n.webp`, { srgb: false, repeat: scale }), ...(o.noArm ? {} : { roughnessMap: tex(`tex/${k}_a.webp`, { srgb: false, repeat: scale }), aoMap: tex(`tex/${k}_a.webp`, { srgb: false, repeat: scale }) }), ...Object.fromEntries(Object.entries(o).filter(([q]) => q !== 'noArm')) }), d);
const flat = (o, d) => dress(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), d);
export const SNOWY = hex('#e6ebf3');
const SPARK = `float dd=length(vViewPosition);vec3 cq=vWp*85.,cl=floor(cq);float sp=step(.9975,h31(cl+floor(cameraPosition*2.2)*3.))*smoothstep(.5,.1,length(fract(cq)-.5));totalEmissiveRadiance+=vec3(.8,.9,1.1)*sp*(1.-smoothstep(4.,18.,dd))*1.6*clamp(softLight(vWp,vec3(0.,1.,0.),gA_)*1.5,0.,1.);`.replace('gA_', 'spA').replace('float dd', 'float spA;float dd');
export const mats = {
  brickA: pbr('red_brick_03', 1.55, { normalScale: new THREE.Vector2(1.1, 1.1) }, { snow: .5, grime: .5 }),
  brickB: pbr('brick_wall_006', 2.6, { normalScale: new THREE.Vector2(1.2, 1.2) }, { snow: .5, grime: .5 }),
  brickC: pbr('brick_wall_10', 1.9, { normalScale: new THREE.Vector2(1.1, 1.1) }, { snow: .5, grime: .4 }),
  clap: pbr('weathered_plank_siding', 1.57, { normalScale: new THREE.Vector2(1.1, 1.1) }, { snow: .6, grime: .5 }),
  plank: pbr('weathered_planks', 2, {}, { snow: .9 }),
  oak: pbr('wood_table_worn', .8, {}, { snow: 0 }),
  slate: pbr('roof_slates_03', 2.6, { normalScale: new THREE.Vector2(1.3, 1.3) }, { snow: .95 }),
  rubble: pbr('castle_wall_slates', 2.2, { normalScale: new THREE.Vector2(1.2, 1.2) }, { snow: .9, grime: .4 }),
  bark: pbr('pine_bark', 1, {}, { snow: .8 }),
  stone: flat({ roughness: .82 }, { snow: .85, macro: .3, grime: .5 }),
  paint: dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .46, normalMap: tex('tex/wood_table_worn_n.webp', { srgb: false, repeat: .7 }), normalScale: new THREE.Vector2(.35, .35) }), { snow: .8, macro: .28, grime: .4 }),
  leather: flat({ roughness: .38 }, { macro: .3 }),
  iron: flat({ roughness: .48, metalness: .55 }, { snow: .8, macro: .3 }),
  brass: flat({ roughness: .26, metalness: .95 }, { snow: .25, macro: .25 }),
  cloth: dress(new THREE.MeshStandardMaterial({ vertexColors: true, color: new THREE.Color(1.5, 1.5, 1.5), roughness: .95, side: THREE.DoubleSide }), { macro: .18, wool: true, snow: .3 }),
  snow: dress(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex('tex/snow_02_d.webp', { repeat: 2.2 }), normalMap: tex('tex/snow_02_n.webp', { srgb: false, repeat: 2.2 }), normalScale: new THREE.Vector2(.9, .9), roughness: .86 }), { macro: .07, emissive: SPARK }),
  ice: dress(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .08, transparent: true, opacity: .72, ior: 1.31, specularIntensity: 1 }), { macro: 0 }),
  goods: flat({ roughness: .62 }, { inside: 1.15, macro: .2 }),
  goodsOak: pbr('wood_table_worn', .8, {}, { inside: 1.3 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  sign: dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42 }), { macro: .3, snow: .5 }),
  dirt: flat({ roughness: .95 }, { snow: .9, macro: .5 }),
  water: dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .07 }), { macro: 0, extra: 'vec2 rp=vWp.xz*vec2(1.1,2.6)+vec2(time*.55,0.);float r0=fbm(vec3(rp,time*.25)),r1=fbm(vec3(rp+vec2(.06,0.),time*.25)),r2=fbm(vec3(rp+vec2(0.,.06),time*.25));wN=normalize(vec3((r0-r1)*2.2,1.,(r0-r2)*2.2));normal=normalize((viewMatrix*vec4(wN,0.)).xyz);' }),
};
export const UNLIT = ['glow', 'room', 'glass', 'stain'];

// A lit room behind each upper window, worked out per pixel so it shifts correctly as you pass.
mats.room = new THREE.ShaderMaterial({ uniforms: { env: U.env, time: U.time }, vertexColors: true, fog: false,
  vertexShader: `varying vec2 vU;varying vec3 vC,vN,vW;void main(){vU=uv;vC=color;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  // colour channel r: brightness, g: seed, b: kind (0 bedroom, .5 parlour with tree, 1 shop interior)
  fragmentShader: `varying vec2 vU;varying vec3 vC,vN,vW;uniform samplerCube env;uniform float time;${NOISE}
  float bx(vec2 p,vec2 c,vec2 s){vec2 d=step(abs(p-c),s);return d.x*d.y;}
  void main(){vec3 V=normalize(vW-cameraPosition),N=normalize(vN),Tn=normalize(cross(vec3(0,1,0),N));float shop=step(.8,vC.b),tree=step(.3,vC.b)*(1.-shop);float sd=vC.g;
  vec3 R=shop>.5?vec3(4.2,3.4,6.):vec3(1.9,2.5,3.6);vec3 rd=vec3(dot(V,Tn),V.y,-dot(V,N));rd.z=max(rd.z,.02);vec3 ro=vec3(vU.x+(sd-.5)*(shop>.5?1.:.9),vU.y+(shop>.5?.2:.75),0.);
  vec3 lo=vec3(-R.x,0.,0.),hi=R,t3=max((lo-ro)/rd,(hi-ro)/rd);float t=min(t3.x,min(t3.y,t3.z));vec3 p=ro+rd*t;vec3 L=vec3(0.,R.y-.55,R.z*.45);
  vec3 wall=sd<.33?vec3(.62,.36,.24):sd<.66?vec3(.42,.45,.33):vec3(.68,.55,.38);vec3 c=wall;float st=.86+.14*smoothstep(.35,.65,abs(fract((t3.z<t3.x?p.x:p.z)*3.2)*2.-1.));c*=st;vec3 n;
  if(t==t3.y){n=vec3(0.,-sign(rd.y),0.);c=rd.y<0.?vec3(.34,.19,.1)*(.8+.3*step(.06,fract(p.x*5.))):vec3(.75,.68,.56);}
  else if(t==t3.z){n=vec3(0.,0.,-1.);if(shop>.5){float sh=step(.07,fract(p.y*2.1));vec2 g=vec2(floor(p.x*6.5),floor(p.y*2.1));float q=h21(g+sd*9.);vec2 f=vec2(fract(p.x*6.5),fract(p.y*2.1));float it=step(.12,f.x)*step(f.x,.88)*step(f.y,.35+.5*q)*sh;c=mix(vec3(.2,.1,.05),mix(vec3(.5,.13,.09),mix(vec3(.16,.3,.24),vec3(.75,.6,.35),step(.6,q)),step(.3,q)),it);if(!(p.y<2.9))c=wall;}
   else{float fr=bx(p.xy,vec2(-.8+sd,1.55),vec2(.3,.36));float in_=bx(p.xy,vec2(-.8+sd,1.55),vec2(.24,.3));c=mix(c,vec3(.5,.34,.12),fr);c=mix(c,vec3(.26,.28,.22)+.25*fbm(vec3(p.xy*6.,sd*7.)),in_);c=mix(c,vec3(.2,.1,.05),bx(p.xy,vec2(.95-sd*.5,.45),vec2(.55,.5)));c=mix(c,vec3(.32,.2,.12),step(p.y,.16));}}
  else{n=vec3(-sign(rd.x),0.,0.);if(shop>.5){float q=h21(vec2(floor(p.z*5.),floor(p.y*2.1)));c=mix(vec3(.22,.12,.06),vec3(.55,.3,.18)*q+.1,step(.1,fract(p.y*2.1))*step(p.y,2.9));}}
  vec3 lv=L-p;float d2=dot(lv,lv);float li=(.35+1.9*max(dot(n,normalize(lv)),0.)/(.55+d2*.42));vec3 col=c*li*vec3(1.,.72,.4);
  float ld=length(cross(rd/length(rd),L-ro));float front=step(0.,dot(L-ro,rd));col+=vec3(1.,.72,.38)*(exp(-ld*ld*90.)*5.+exp(-ld*7.)*.35)*front;
  if(tree>.5){float tz=1.1;float tt=(tz-ro.z)/rd.z;vec2 q=(ro+rd*tt).xy-vec2(sd>.5?.55:-.55,0.);float w=(2.05-q.y)*.36*(.75+.25*abs(fract(q.y*3.2)*2.-1.));if(tt<t&&abs(q.x)<w&&q.y<2.05&&q.y>.3){col=vec3(.05,.1,.045)*(1.+vn(vec3(q*24.,1.)));vec2 g=floor(q*7.);float h=h21(g+3.);vec2 f=fract(q*7.)-.5;if(h>.45)col+=mix(vec3(1.,.55,.2),vec3(1.,.3,.15),step(.85,h))*exp(-dot(f,f)*46.)*5.*(.85+.15*sin(time*3.+h*40.));}}
  if(shop<.5){float x=abs(vU.x),e=.3+.13*sd+.09*sin(vU.y*1.6+sd*5.)*vU.y;if(x>e){float fo=.62+.38*sin(x*62.+sin(vU.y*3.+sd*9.)*1.2);vec3 cc=sd<.4?vec3(.75,.62,.44):sd<.7?vec3(.5,.1,.07):vec3(.7,.66,.56);col=cc*fo*vec3(1.,.66,.34)*(.55+.3*vU.y*.5);}}
  col*=vC.r;float F=.03+.6*pow(1.-max(dot(-V,N),0.),4.);vec3 rf=textureCube(env,reflect(V,N)).rgb;float gr=.72+.28*smoothstep(.0,.22,min(.5-abs(vU.x)*.9,vU.y)+.25*fbm(vec3(vU*4.,sd*9.)));gl_FragColor=vec4(col*gr+rf*F,1.);}` });
// Leaded church glass with lamplight behind it. The picture is drawn once in country.js.
mats.stain = new THREE.ShaderMaterial({ uniforms: { env: U.env, map: { value: null } }, vertexColors: true,
  vertexShader: 'varying vec2 vU;varying vec3 vC,vN,vW;void main(){vU=uv;vC=color;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader: `varying vec2 vU;varying vec3 vC,vN,vW;uniform samplerCube env;uniform sampler2D map;${NOISE}void main(){vec3 V=normalize(vW-cameraPosition),N=normalize(vN);vec3 g=texture2D(map,vU).rgb;float k=.55+.9*fbm(vec3(vW*3.1))+.35*exp(-pow((vU.y-.42)*2.6,2.));vec3 c=g*g*k*vC*vec3(1.25,.92,.62);float F=.03+.5*pow(1.-max(dot(-V,N),0.),4.);gl_FragColor=vec4(c+textureCube(env,reflect(V,N)).rgb*F,1.);}` });
// Plate glass: only reflections, laid over whatever is behind.
mats.glass = new THREE.ShaderMaterial({ uniforms: { env: U.env }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexColors: true,
  vertexShader: `varying vec3 vN,vW;varying vec2 vU;void main(){vU=uv;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `varying vec3 vN,vW;varying vec2 vU;uniform samplerCube env;${NOISE}void main(){vec3 V=normalize(vW-cameraPosition),N=normalize(vN);if(dot(N,V)>0.)N=-N;N=normalize(N+(vec3(vn(vW*1.7),vn(vW*1.7+9.),vn(vW*1.7+17.))-.5)*.014);float F=.04+.75*pow(1.-max(dot(-V,N),0.),4.);vec3 r=textureCube(env,reflect(V,N)).rgb;vec2 e=min(vU,1.-vU);float fr=smoothstep(.13,.0,min(e.x,e.y)+.13*fbm(vW*9.))*.4;gl_FragColor=vec4(r*F+fr*vec3(.2,.22,.27),min(1.,F+fr*.8));}` });

// --- Geometry helpers ---
export function raw(p, n, uv, ix) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (ix) g.setIndex(ix); if (n) g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); else g.computeVertexNormals(); return g; }
export function loft(secs, seg = 10, cap = true) { // sections: [[x,y,z], radius, radius2?]
  const pos = [], uv = [], idx = [], P = secs.map(s => new THREE.Vector3(...s[0])), t = new THREE.Vector3(), side = new THREE.Vector3(), bin = new THREE.Vector3(), W = seg + 1; let len = 0;
  secs.forEach((s, i) => {
    if (i) len += P[i].distanceTo(P[i - 1]); t.subVectors(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)]).normalize(); side.set(1, 0, 0); if (Math.abs(t.x) > .85) side.set(0, 0, 1);
    side.addScaledVector(t, -side.dot(t)).normalize(); bin.crossVectors(t, side); const circ = Math.PI * (s[1] + (s[2] ?? s[1]));
    for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, c = Math.cos(a) * s[1], d = Math.sin(a) * (s[2] ?? s[1]); pos.push(P[i].x + side.x * c + bin.x * d, P[i].y + side.y * c + bin.y * d, P[i].z + side.z * c + bin.z * d); uv.push(k / seg * circ, len); }
    if (i) for (let k = 0; k < seg; k++) { const a = (i - 1) * W + k; idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
  });
  if (cap) for (const e of [0, secs.length - 1]) { const n = pos.length / 3; pos.push(...secs[e][0]); uv.push(0, 0); for (let k = 0; k < seg; k++) { const a = e * W + k; e ? idx.push(a, a + 1, n) : idx.push(a + 1, a, n); } }
  const g = raw(pos, null, uv, idx), N = g.attributes.normal; for (let i = 0; i < secs.length; i++) { const a = i * W, b = a + seg; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } return g;
}
export function gridGeo(nx, nz, f, uvScale = 1) {
  const pos = [], uv = [], idx = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const q = f(i / nx, j / nz); pos.push(...q); uv.push(q[0] * uvScale, q[2] * uvScale); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } return raw(pos, null, uv, idx);
}
const n2 = (x, y) => Math.sin(x * 1.7 + y * 2.3) * .5 + Math.sin(x * 3.9 - y * 1.3 + 2) * .3 + Math.sin(x * 7.3 + y * 6.1) * .2;
// A drift: rounded shoulders, uneven edge, lumpy top.
export function mound(w, d, h, s = 0) {
  return gridGeo(clamp(Math.ceil(w / .11), 6, 60), clamp(Math.ceil(d / .11), 5, 60), (u, v) => {
    const e = t => { const q = t * 2 - 1; return Math.sign(q) * Math.pow(Math.abs(q), .72); }, x = e(u), z = e(v), wob = 1 + .06 * n2(x * w * 1.3 + s, z * d * 1.3) / Math.max(.4, Math.min(w, d)), r = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x), 6)), .42) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z), 6)), .42);
    return [x * w / 2 * wob, h * r * (.84 + .2 * n2(x * w * 1.1 + s, z * d * 1.1 + s)), z * d / 2 * wob];
  });
}
export function boxGeo(w, h, d, bev = 0) {
  const p = [], n = [], uv = [], ix = [], X = w / 2, Z = d / 2, c = bev, quad = (P, nn, U) => { const i = p.length / 3; P.forEach(q => p.push(...q)); for (let k = 0; k < 4; k++) n.push(...nn); U.forEach(q => uv.push(...q)); ix.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const a = X - c, b = Z - c, lo = c, hi = h - c;
  quad([[-a, lo, Z], [a, lo, Z], [a, hi, Z], [-a, hi, Z]], [0, 0, 1], [[-a, lo], [a, lo], [a, hi], [-a, hi]]); quad([[a, lo, -Z], [-a, lo, -Z], [-a, hi, -Z], [a, hi, -Z]], [0, 0, -1], [[-a, lo], [a, lo], [a, hi], [-a, hi]]);
  quad([[X, lo, b], [X, lo, -b], [X, hi, -b], [X, hi, b]], [1, 0, 0], [[-b, lo], [b, lo], [b, hi], [-b, hi]]); quad([[-X, lo, -b], [-X, lo, b], [-X, hi, b], [-X, hi, -b]], [-1, 0, 0], [[-b, lo], [b, lo], [b, hi], [-b, hi]]);
  quad([[-a, h, b], [a, h, b], [a, h, -b], [-a, h, -b]], [0, 1, 0], [[-a, -b], [a, -b], [a, b], [-a, b]]); quad([[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b]], [0, -1, 0], [[-a, -b], [a, -b], [a, b], [-a, b]]);
  if (c) { const q = .7071, z4 = [[0, 0], [0, 0], [0, 0], [0, 0]];
    for (const s of [1, -1]) { // chamfered edges catch the light
      const f = (A, nn) => quad(s > 0 ? A : [A[1], A[0], A[3], A[2]], nn, z4);
      f([[-a, hi, s * Z], [a, hi, s * Z], [a, h, s * b], [-a, h, s * b]], [0, q, s * q]); f([[a, lo, s * Z], [-a, lo, s * Z], [-a, 0, s * b], [a, 0, s * b]], [0, -q, s * q]);
      f([[s * X, hi, b], [s * X, hi, -b], [s * a, h, -b], [s * a, h, b]], [s * q, q, 0]); f([[s * X, lo, -b], [s * X, lo, b], [s * a, 0, b], [s * a, 0, -b]], [s * q, -q, 0]);
      f([[a, lo, s * Z], [X, lo, s * b], [X, hi, s * b], [a, hi, s * Z]], [q, 0, s * q]); f([[-X, lo, s * b], [-a, lo, s * Z], [-a, hi, s * Z], [-X, hi, s * b]], [-q, 0, s * q]); } }
  return raw(p, n, uv, ix);
}
export function prismGeo(w, rise, d) { // gable solid, ridge along x
  const X = w / 2, Z = d / 2, nl = Math.hypot(rise, Z), p = [], n = [], uv = [], ix = [];
  for (const s of [1, -1]) { const i = p.length / 3; p.push(s * X, 0, s * Z, s * X, 0, -s * Z, s * X, rise, 0); n.push(s, 0, 0, s, 0, 0, s, 0, 0); uv.push(0, 0, d, 0, Z, rise); ix.push(i, i + 1, i + 2); }
  for (const s of [1, -1]) { const i = p.length / 3; p.push(-s * X, 0, s * Z, s * X, 0, s * Z, s * X, rise, 0, -s * X, rise, 0); for (let k = 0; k < 4; k++) n.push(0, Z / nl, s * rise / nl); uv.push(0, 0, w, 0, w, nl, 0, nl); ix.push(i, i + 1, i + 2, i, i + 2, i + 3); }
  { const i = p.length / 3; p.push(-X, 0, -Z, X, 0, -Z, X, 0, Z, -X, 0, Z); for (let k = 0; k < 4; k++) n.push(0, -1, 0); uv.push(0, 0, w, 0, w, d, 0, d); ix.push(i, i + 1, i + 2, i, i + 2, i + 3); }
  return raw(p, n, uv, ix);
}
const cache = {}, memo = (k, f) => cache[k] ??= f();
const v = new THREE.Vector3(), nm = new THREE.Matrix3(), m4 = new THREE.Matrix4();
const WALLS = /brick|clap|rubble|slate|plank|snow|glass|room|glow|stain|water/;
export class Batch {
  constructor() { this.g = {}; this.M = new THREE.Matrix4(); this.st = []; this.over = null; }
  in(m, f) { this.st.push(this.M.clone()); this.M.multiply(m); f(this); this.M = this.st.pop(); return this; }
  world(x = 0, y = 0, z = 0) { return new THREE.Vector3(x, y, z).applyMatrix4(this.M); }
  add(key, geo, col, m) {
    const o = this.g[key] ??= { p: [], n: [], u: [], c: [], i: [], k: 0 }, P = geo.attributes.position, N = geo.attributes.normal, Q = geo.attributes.uv; m4.copy(this.M); if (m) m4.multiply(m); nm.getNormalMatrix(m4); const flip = m4.determinant() < 0, c = typeof col === 'function' ? null : col.isColor ? col : hex(col);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); const q = c || col(v.x, v.y, v.z, N.getY(i)); v.applyMatrix4(m4); o.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); o.n.push(v.x, v.y, v.z); o.u.push(Q ? Q.getX(i) : 0, Q ? Q.getY(i) : 0); o.c.push(q.r, q.g, q.b);
    }
    const ix = geo.index, n = ix ? ix.count : P.count; for (let i = 0; i < n; i += 3) { const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, d = ix ? ix.getX(i + 2) : i + 2; flip ? o.i.push(o.k + a, o.k + d, o.k + b) : o.i.push(o.k + a, o.k + b, o.k + d); }
    o.k += P.count; return this;
  }
  // y is the underside of the shape throughout; lengths are metres.
  box(key, col, w, h, d, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { const e = WALLS.test(key) ? 0 : Math.min(.012, Math.min(w, h, d) * .22); return this.add(key, boxGeo(w, h, d, e), col, T(x, y, z, ry, rx, rz)); }
  cyl(key, col, rt, rb, h, x = 0, y = 0, z = 0, n = 10, ry = 0, rx = 0, rz = 0) { return this.add(key, memo(`c${rt},${rb},${h},${n}`, () => { const g = new THREE.CylinderGeometry(rt, rb, h, n).translate(0, h / 2, 0), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 6.28 * Math.max(rt, rb), u.getY(i) * h); return g; }), col, T(x, y, z, ry, rx, rz)); }
  ball(key, col, r, x, y, z, sy = 1, sx = 1, sz = 1, n = 14) { return this.add(key, memo('b' + n, () => new THREE.SphereGeometry(1, n, Math.ceil(n * .7))), col, T(x, y, z, 0, 0, 0, r * sx, r * sy, r * sz)); }
  torus(key, col, R, r, x, y, z, rx = 0, ry = 0, n = 24, rz = 0, sy = 1) { return this.add(key, memo(`t${R},${r},${n}`, () => new THREE.TorusGeometry(R, r, 8, n)), col, T(x, y, z, ry, rx, rz, 1, sy, 1)); }
  loft(key, col, secs, seg, m) { return this.add(key, loft(secs, seg), col, m); }
  tube(key, col, pts, r, seg = 6) { return this.loft(key, col, pts.map(p => [p, r]), seg); }
  lathe(key, col, prof, seg = 16, m) { return this.loft(key, col, prof.map(([y, r]) => [[0, y, 0], r]), seg, m); }
  quad(key, col, w, h, x, y, z, uv = [-w / 2, 0, w, h], ry = 0, rx = 0) { return this.add(key, raw([-w / 2, 0, 0, w / 2, 0, 0, w / 2, h, 0, -w / 2, h, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [uv[0], uv[1], uv[0] + uv[2], uv[1], uv[0] + uv[2], uv[1] + uv[3], uv[0], uv[1] + uv[3]], [0, 1, 2, 0, 2, 3]), col, T(x, y, z, ry, rx)); }
  snow(w, d, h, x, y, z, ry = 0, rx = 0, rz = 0) { return this.add('snow', mound(w, d, h, x * 3 + z * 5 + w), SNOWY, T(x, y, z, ry, rx, rz)); }
  // Moulding: a side profile [z, y] run along x, returned at the ends.
  run(key, col, w, prof, x = 0, y = 0, z = 0) { const p = [], uv = [], ix = [], n = prof.length; for (const s of [-1, 1]) prof.forEach(([pz, py], i) => { p.push(s * w / 2 + s * Math.max(0, pz) * .0, py, pz); uv.push(s * w / 2, i * .1); }); for (let i = 0; i < n - 1; i++) ix.push(i, n + i, i + 1, i + 1, n + i, n + i + 1); for (let i = 1; i < n - 1; i++) ix.push(0, i, i + 1, n, n + i + 1, n + i); const g = raw(p, null, uv, ix).toNonIndexed(); g.computeVertexNormals(); return this.add(key, g, col, T(x, y, z)); }
  build(parent, cast = true) {
    for (const k in this.g) {
      const o = this.g[k], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); g.setIndex(o.i);
      if (!mats[k]) throw new Error('No material ' + k); const m = new THREE.Mesh(g, mats[k]); m.castShadow = cast && !UNLIT.includes(k) && k !== 'ice'; m.receiveShadow = !UNLIT.includes(k); if (k === 'glass') m.renderOrder = 3; m.name = k; parent.add(m);
    } this.g = {}; return parent;
  }
}

// --- Evergreen: every tree, wreath and garland is made of these boughs ---
const bmat = dress(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8, color: '#8fa594' }), { snow: .38, bough: true, macro: .3, uniforms: { bD: { value: tex('tex/bough_d.webp', { clampEdge: true }) }, bN: { value: tex('tex/bough_n.webp', { srgb: false, clampEdge: true }) } } });
const bdepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); bdepth.onBeforeCompile = s => { s.uniforms.bN = { value: tex('tex/bough_n.webp', { srgb: false, clampEdge: true }) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tile;varying vec2 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=(uv*.96+.02)*.5+tile.xy;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D bN;varying vec2 vB;').replace('#include <map_fragment>', 'if(texture2D(bN,vB).b<.3)discard;'); };
const bgeo = (() => { const g = new THREE.PlaneGeometry(1, 1, 2, 4).translate(0, .5, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, -x * x * .5 - y * y * .16); } g.computeVertexNormals(); return g; })();
export class Boughs {
  constructor() { this.m = []; this.t = []; this.c = []; }
  // Bough from (x,y,z) growing along dir, `up` side facing the sky.
  add(p, dir, len, roll = 0, wide = 1, tint = 1) { const y = dir.clone().normalize(), ref = Math.abs(y.y) > .97 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), x = new THREE.Vector3().crossVectors(y, ref).normalize(), z = new THREE.Vector3().crossVectors(x, y); const m = new THREE.Matrix4().makeBasis(x.multiplyScalar(len * wide * (LITE ? 1.25 : 1)), y.multiplyScalar(len), z.multiplyScalar(len)); if (roll) m.multiply(new THREE.Matrix4().makeRotationY(roll)); m.setPosition(p); this.m.push(m); this.t.push(pick([0, .5]), pick([0, .5]), 0, 0); const g = tint * rnd(.75, 1.15); this.c.push(g * rnd(.9, 1.05), g, g * rnd(.9, 1.1)); }
  tree(x, y, z, H, spread = .34, dense = 1) {
    const R = H * spread, n = Math.round((H * 34 + 50) * dense * (LITE ? .5 : 1)), d = new THREE.Vector3(), p = new THREE.Vector3(); for (let i = 0; i < n; i++) { const t = Math.pow(i / n, 1.25), a = i * 2.39996 + rnd(-.3, .3), r = R * Math.pow(1 - t, .86) + H * .02, lift = lerp(-.32, .75, Math.pow(t, 1.6)) + rnd(-.1, .1); d.set(Math.cos(a), lift, Math.sin(a)); const len = r * rnd(.85, 1.12) + .1; p.set(x + Math.cos(a) * r * .06, y + H * (.07 + t * .87), z + Math.sin(a) * r * .06); this.add(p, d, len, rnd(-.45, .45), 1.15, lerp(.72, 1.05, t)); if (i % 2 === 0) { p.x += Math.cos(a) * r * .3; p.z += Math.sin(a) * r * .3; p.y += lift * r * .3; this.add(p, d, len * .72, rnd(-.8, .8), 1.2, .9); } }
    this.add(p.set(x, y + H * .9, z), d.set(0, 1, 0), H * .11, 0, .8); this.add(p, d, H * .11, 1.57, .8);
  }
  // Rope of greenery along points (world space).
  rope(pts, r = .16, gap = .042) { const c = new THREE.CatmullRomCurve3(pts), L = c.getLength(), n = Math.max(3, Math.round(L / gap)), p = new THREE.Vector3(), t = new THREE.Vector3(), d = new THREE.Vector3(); for (let i = 0; i <= n; i++) { c.getPointAt(i / n, p); c.getTangentAt(i / n, t); const a = i * 2.4; d.set(Math.cos(a), Math.sin(a), Math.cos(a * 1.7)).addScaledVector(t, -d.dot(t)).normalize().multiplyScalar(.8).add(t); this.add(p, d, r * rnd(1.4, 2.1), rnd(6), 1, .95); } return c; }
  wreath(c, n, R) { const x = new THREE.Vector3(n.z, 0, -n.x), p = new THREE.Vector3(), d = new THREE.Vector3(); for (let i = 0; i < 78; i++) { const a = i / 78 * 6.283, q = i % 3 - 1; p.copy(c).addScaledVector(x, Math.cos(a) * R).addScaledVector({ x: 0, y: 1, z: 0 }, Math.sin(a) * R); d.copy(x).multiplyScalar(-Math.sin(a) + q * .55 * Math.cos(a)); d.y += Math.cos(a) + q * .55 * Math.sin(a); d.addScaledVector(n, .35); this.add(p, d, R * .95, rnd(6), 1.1); } }
  // One mesh per stretch of road. Out in the woods, far boughs thin out while the shader widens the rest to cover for them.
  split(parent, size = 26) { const bins = {}; this.m.forEach((m, i) => (bins[Math.floor((40 - m.elements[14]) / size)] ??= []).push(i)); return Object.entries(bins).map(([k, ix]) => { const wild = k >= 5; if (wild) for (let i = ix.length - 1; i > 0; i--) { const j = Math.floor(rnd(i + 1)); [ix[i], ix[j]] = [ix[j], ix[i]]; } const q = new Boughs(); for (const i of ix) { q.m.push(this.m[i]); q.t.push(...this.t.slice(i * 4, i * 4 + 4)); q.c.push(...this.c.slice(i * 3, i * 3 + 3)); } const o = q.build(parent); o.computeBoundingSphere(); o.frustumCulled = true; o.userData = { wild, n: ix.length, z0: 40 - k * size, z1: 40 - (+k + 1) * size }; return o; }); }
  build(parent) { const n = this.m.length, g = bgeo.clone(); g.setAttribute('tile', new THREE.InstancedBufferAttribute(new Float32Array(this.t), 4)); const o = new THREE.InstancedMesh(g, bmat, n); this.m.forEach((m, i) => o.setMatrixAt(i, m)); o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.c), 3); o.customDepthMaterial = bdepth; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; parent.add(o); return o; }
}

// --- Points: candle bulbs, smoke, breath, falling snow ---
export class Bulbs {
  constructor() { this.p = []; this.c = []; this.s = []; }
  add(x, y, z, col = '#ffb05a', size = .05, tw = .5) { const c = hex(col); this.p.push(x, y, z); this.c.push(c.r, c.g, c.b); this.s.push(size, rnd(6.28), tw); }
  build(parent) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(this.s, 3));
    const m = new THREE.ShaderMaterial({ uniforms: { t: U.time, px: U.px }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      vertexShader: `attribute vec3 s;uniform float t,px;varying vec3 vC;void main(){vec4 m=modelViewMatrix*vec4(position,1.);m.z+=.06;gl_Position=projectionMatrix*m;float q=s.x*4.4*px/-m.z;gl_PointSize=clamp(q,1.5,90.);float fade=min(1.,q/1.5);vC=color*(1.+s.z*.3*sin(t*5.1+s.y*9.)*sin(t*3.3+s.y*5.))*fade*fade*exp(m.z*.006);}`,
      fragmentShader: `varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*(smoothstep(.3,.06,r)*7.+pow(max(0.,1.-r),3.)*.42),1.);}` });
    const o = new THREE.Points(g, m); o.frustumCulled = false; parent.add(o); return o;
  }
}
export function smoke(parent, src, per = 16, col = '.42,.45,.55') {
  const p = [], a = []; for (const s of src) for (let i = 0; i < per; i++) { p.push(s.x, s.y, s.z); a.push(i / per + rnd(.04), rnd(6.28), s.k ?? 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('a', new THREE.Float32BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({ uniforms: { t: U.time, px: U.px, o: { value: 1 } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 a;uniform float t,px;varying float vA,vS;void main(){float k=a.z;float g=fract(t*.06/max(k,.12)*.8+a.x);vS=a.y;vec3 q=position+vec3(g*g*3.6+sin(t*.4+a.y+g*5.)*.3*g,g*6.5,-g*g*1.5+cos(t*.3+a.y)*.3*g)*k;vec4 m=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*m;gl_PointSize=(.5+g*3.4)*k*px/-m.z;vA=smoothstep(0.,.1,g)*(1.-g)*(1.-g);}`,
    fragmentShader: `${NOISE}varying float vA,vS;uniform float o,t;void main(){vec2 q=gl_PointCoord-.5;float r=length(q)*2.;float n=fbm(vec3(q*3.4+vS,t*.2+vS));gl_FragColor=vec4(${col},smoothstep(1.,.0,r+(n-.5)*.9)*vA*.3*o);}` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 4; parent.add(o); return o;
}
export function snowfall(parent, n = 9000) {
  const p = [], a = []; for (let i = 0; i < n; i++) { p.push(rnd(44), rnd(20), rnd(44)); a.push(rnd(6.28), Math.pow(rnd(), 2) * 1.1 + .45); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('a', new THREE.Float32BufferAttribute(a, 2)); const u = {}; for (const k of ['g0', 'gx', 'gy', 'gz', 'gMin', 'gSize', 'gN', 'gGain', 'px']) u[k] = U[k]; u.t = U.time; u.lamps = { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, 0)) };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `${GRID_GLSL}attribute vec2 a;uniform float t,px;uniform vec4 lamps[4];varying vec4 vA;void main(){vec3 b=vec3(44.,20.,44.);vec3 q=position+vec3(t*.42+sin(t*.8+a.x)*.55,-t*(.75+a.y*.55),t*.12+cos(t*.65+a.x*2.)*.55);q=mod(q-cameraPosition+b*.5,b)-b*.5+cameraPosition;vec4 m=viewMatrix*vec4(q,1.);gl_Position=projectionMatrix*m;float d=-m.z,k;vec3 L=softLight(q,vec3(0.,.3,0.),k)*.55;for(int i=0;i<4;i++){float e=distance(q,lamps[i].xyz);L+=vec3(1.,.66,.33)*lamps[i].w/(.6+e*e)*.16;}float s=.028*a.y*px/d;gl_PointSize=clamp(s,1.4,26.);float soft=1.-smoothstep(9.,26.,s);vA=vec4(L,smoothstep(.5,1.6,d)*(1.-smoothstep(13.,22.,d))*min(1.,s/1.4)*mix(.28,.85,soft));}`,
    fragmentShader: `varying vec4 vA;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vA.rgb,smoothstep(1.,.15,r)*vA.a);}` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; parent.add(o); return o;
}
