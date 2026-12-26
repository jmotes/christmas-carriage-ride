import * as THREE from 'three';
import { IS_LITE } from '../core/device.js';
import { OPEN_TRACK_MAP, TRACK_MAP, roadX } from '../core/road.js';
import { uniforms } from '../core/uniforms.js';
import { ROAD_STRIP_HALF_WIDTH } from '../town/town.js';

const MAP_WIDTH = IS_LITE ? 512 : 1024; // pixels
const PIXELS_PER_METER = MAP_WIDTH / 34.5; // along the road
const OPEN_PIXELS_PER_METER = IS_LITE ? 18 : 28;
const MAX_MARKS = 1200; // marks that can wait to be drawn together

const HOOF = 0;
const BOOT = 1;
const WHEEL = 2;

const MARK_VERTEX_GLSL = /* glsl */ `
  // Meters right of the map's middle, meters down from its top, heading, and how far the map shifts sideways per meter
  attribute vec4 placement;
  // Length in meters (wheel tracks only), and kind
  attribute vec2 mark;
  uniform vec2 mapSize; // meters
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
    float along = placement.y - offset.y;
    gl_Position = vec4(vec2(across, along) / mapSize * 2.0 - vec2(0.0, 1.0), 0.0, 1.0);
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
 * Hoofprints, footprints and wheel tracks, pressed into textures the snow reads its depth from: a fine one that
 * follows the road, and a coarser one for the open ground beside it.
 *
 * Marks collect in lists, and `press` draws the whole lists at once.
 */
export function createTracks(renderer) {
  const road = createTrackMap(renderer, uniforms.track, {
    wide: TRACK_MAP.wide,
    len: TRACK_MAP.len,
    pixelsWide: MAP_WIDTH,
    pixelsPerMeter: PIXELS_PER_METER,
    toMap: (x, z) => [x - roadX(z), TRACK_MAP.top - z, roadX(z + 0.5) - roadX(z - 0.5)],
  });
  // The texture is large, so it is only made once someone leaves the road
  let open = null;
  const createOpenMap = () =>
    createTrackMap(renderer, uniforms.openTrack, {
      wide: OPEN_TRACK_MAP.wide,
      len: OPEN_TRACK_MAP.len,
      pixelsWide: OPEN_TRACK_MAP.wide * OPEN_PIXELS_PER_METER,
      pixelsPerMeter: OPEN_PIXELS_PER_METER,
      toMap: (x, z) => [
        x - OPEN_TRACK_MAP.left - OPEN_TRACK_MAP.wide / 2,
        OPEN_TRACK_MAP.top - z,
        0,
      ],
    });

  function addMark(kind, x, z, heading, length) {
    const roadDistance = Math.abs(x - roadX(z));
    if (roadDistance < ROAD_STRIP_HALF_WIDTH + 0.5) {
      road.add(kind, x, z, heading, length);
    }
    if (roadDistance > ROAD_STRIP_HALF_WIDTH - 0.5 && z < OPEN_TRACK_MAP.top) {
      open ??= createOpenMap();
      open.add(kind, x, z, heading, length);
    }
  }

  return {
    addHoofprint: (x, z, heading) => addMark(HOOF, x, z, heading, 0),
    addBootprint: (x, z, heading) => addMark(BOOT, x, z, heading, 0),
    addWheelTrack: (x, z, heading, length) => addMark(WHEEL, x, z, heading, length),
    press() {
      road.press();
      open?.press();
    },
  };
}

/**
 * One texture of tracks, `wide` by `len` meters. `toMap(x, z)` returns the first, second and last number of a
 * mark's placement in the vertex shader.
 */
function createTrackMap(renderer, uniform, { wide, len, pixelsWide, pixelsPerMeter, toMap }) {
  const largest = renderer.capabilities.maxTextureSize;
  const map = new THREE.WebGLRenderTarget(
    Math.min(largest, pixelsWide),
    Math.min(largest, Math.round(len * pixelsPerMeter)),
    { depthBuffer: false, format: THREE.RedFormat },
  );
  uniform.value = map.texture;

  const placements = new Float32Array(MAX_MARKS * 4);
  const marks = new Float32Array(MAX_MARKS * 2);
  let waiting = 0;

  const geometry = createMarkGeometry(placements, marks);
  const mesh = new THREE.Mesh(geometry, createMarkMaterial(new THREE.Vector2(wide, len)));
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

  function add(kind, x, z, heading, length) {
    if (waiting >= MAX_MARKS) {
      press();
    }
    const [across, along, shift] = toMap(x, z);
    placements.set([across, along, heading, shift], waiting * 4);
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

  return { add, press };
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

function createMarkMaterial(mapSize) {
  return new THREE.ShaderMaterial({
    uniforms: { mapSize: { value: mapSize } },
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
