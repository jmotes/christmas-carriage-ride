import * as THREE from 'three';
import { IS_LITE } from '../core/device.js';
import { TRACK_MAP, roadX } from '../core/road.js';
import { uniforms } from '../core/uniforms.js';

const MAP_WIDTH = IS_LITE ? 512 : 1024; // pixels
const PIXELS_PER_METER = MAP_WIDTH / 34.5; // along the road
const MAX_MARKS = 1200; // marks that can wait to be drawn together

const HOOF = 0;
const BOOT = 1;
const WHEEL = 2;

const glslFloat = (number) => number.toFixed(1);

const MARK_VERTEX_GLSL = /* glsl */ `
  // Meters right of the road's middle, z, heading, and how far the road shifts sideways per meter
  attribute vec4 placement;
  // Length in meters (wheel tracks only), and kind
  attribute vec2 mark;
  varying vec2 fromCenter; // -1 to 1 across the mark
  varying float kind;

  void main() {
    fromCenter = uv * 2.0 - 1.0;
    kind = mark.y;

    vec2 size; // meters
    if (kind < 0.5) {
      size = vec2(0.17, 0.2);
    } else if (kind < 1.5) {
      size = vec2(0.14, 0.33);
    } else {
      size = vec2(0.085, mark.x);
    }

    vec2 corner = position.xy * size;
    float cosine = cos(placement.z);
    float sine = sin(placement.z);
    vec2 offset = vec2(
      corner.x * cosine - corner.y * sine,
      -(corner.x * sine + corner.y * cosine)
    );

    // The map bends with the road, so a mark leans back by as much as the road leans there
    float across = placement.x + offset.x - placement.w * offset.y;
    float along = ${glslFloat(TRACK_MAP.top)} - placement.y - offset.y;
    gl_Position = vec4(
      across / ${glslFloat(TRACK_MAP.wide / 2)},
      along / ${glslFloat(TRACK_MAP.len / 2)} - 1.0,
      0.0,
      1.0
    );
  }
`;

const MARK_FRAGMENT_GLSL = /* glsl */ `
  varying vec2 fromCenter;
  varying float kind;

  float hoofDepth() {
    float rim = smoothstep(1.0, 0.72, length(fromCenter * vec2(1.0, 0.95)));
    float frog = smoothstep(0.5, 0.3, length(fromCenter + vec2(0.0, 0.25)));
    return rim * (1.0 - 0.06 * frog);
  }

  float bootDepth() {
    float sole = smoothstep(1.0, 0.65, length((fromCenter - vec2(0.0, 0.35)) * vec2(1.0, 1.7)));
    float heel = smoothstep(1.0, 0.6, length((fromCenter + vec2(0.0, 0.62)) * vec2(1.25, 2.9)));
    return max(sole, heel);
  }

  void main() {
    float depth;
    if (kind < 0.5) {
      depth = hoofDepth();
    } else if (kind < 1.5) {
      depth = bootDepth();
    } else {
      depth = smoothstep(1.0, 0.5, abs(fromCenter.x));
    }
    gl_FragColor = vec4(depth);
  }
`;

/**
 * Hoofprints, footprints and wheel tracks, pressed into a texture the snow reads its depth from.
 *
 * Marks collect in a list, and `press` draws the whole list at once.
 */
export function createTracks(renderer) {
  const height = Math.min(
    renderer.capabilities.maxTextureSize,
    Math.round(TRACK_MAP.len * PIXELS_PER_METER),
  );
  const map = new THREE.WebGLRenderTarget(MAP_WIDTH, height, { depthBuffer: false });
  uniforms.track.value = map.texture;

  const placements = new Float32Array(MAX_MARKS * 4);
  const marks = new Float32Array(MAX_MARKS * 2);
  let waiting = 0;

  const geometry = createMarkGeometry(placements, marks);
  const mesh = new THREE.Mesh(geometry, createMarkMaterial());
  mesh.frustumCulled = false;
  const markScene = new THREE.Scene();
  markScene.add(mesh);
  // The vertex shader places marks on the map itself, so this camera does nothing
  const markCamera = new THREE.Camera();

  renderer.setRenderTarget(map);
  renderer.setClearColor(0, 0);
  renderer.clear();
  renderer.setClearColor(0, 1);
  renderer.setRenderTarget(null);

  function addMark(kind, x, z, heading, length) {
    if (waiting >= MAX_MARKS) {
      press();
    }
    const roadShift = roadX(z + 0.5) - roadX(z - 0.5);
    placements.set([x - roadX(z), z, heading, roadShift], waiting * 4);
    marks.set([length, kind], waiting * 2);
    waiting++;
  }

  function press() {
    if (!waiting) {
      return;
    }
    geometry.attributes.placement.needsUpdate = true;
    geometry.attributes.mark.needsUpdate = true;
    geometry.instanceCount = waiting;
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.setRenderTarget(map);
    renderer.render(markScene, markCamera);
    renderer.setRenderTarget(null);
    renderer.autoClear = autoClear;
    waiting = 0;
  }

  return {
    addHoofprint: (x, z, heading) => addMark(HOOF, x, z, heading, 0),
    addBootprint: (x, z, heading) => addMark(BOOT, x, z, heading, 0),
    addWheelTrack: (x, z, heading, length) => addMark(WHEEL, x, z, heading, length),
    press,
  };
}

function createMarkGeometry(placements, marks) {
  const square = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = square.index;
  geometry.setAttribute('position', square.attributes.position);
  geometry.setAttribute('uv', square.attributes.uv);
  geometry.setAttribute('placement', new THREE.InstancedBufferAttribute(placements, 4));
  geometry.setAttribute('mark', new THREE.InstancedBufferAttribute(marks, 2));
  return geometry;
}

function createMarkMaterial() {
  return new THREE.ShaderMaterial({
    depthTest: false,
    transparent: true,
    // Where marks overlap, the deepest one counts
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    vertexShader: MARK_VERTEX_GLSL,
    fragmentShader: MARK_FRAGMENT_GLSL,
  });
}
