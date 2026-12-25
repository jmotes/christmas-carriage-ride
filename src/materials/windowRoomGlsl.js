import { NOISE_GLSL } from './glsl.js';

// The room is a box behind the pane. Room space has its origin at the foot of the window: x along the wall,
// y up, z into the room, in meters. Every pixel follows its line of sight to the wall, floor or ceiling it hits.
const ROOM_DECLARATIONS = /* glsl */ `
varying vec2 vPane;
varying vec3 vTint, vNormalWorld, vWorld;
uniform samplerCube env;
uniform float time;
`;

const ROOM_HELPERS = /* glsl */ `
// 1 inside a rectangle given by its center and half size, else 0
float rectangle(vec2 point, vec2 center, vec2 halfSize) {
  vec2 inside = step(abs(point - center), halfSize);
  return inside.x * inside.y;
}

vec3 plasterColor(float seed) {
  if (seed < 0.33) return vec3(0.62, 0.36, 0.24);
  if (seed < 0.66) return vec3(0.42, 0.45, 0.33);
  return vec3(0.68, 0.55, 0.38);
}

vec3 stripedWallpaper(vec3 plaster, float along) {
  return plaster * (0.86 + 0.14 * smoothstep(0.35, 0.65, abs(fract(along * 3.2) * 2.0 - 1.0)));
}
`;

const SHOP_WALLS = /* glsl */ `
// Shelves of colored goods up to 2.9 m, bare wall above
vec3 shopBackWall(vec3 hit, float seed, vec3 plaster) {
  float shelfGap = step(0.07, fract(hit.y * 2.1));
  vec2 slot = vec2(floor(hit.x * 6.5), floor(hit.y * 2.1));
  float goodsSeed = h21(slot + seed * 9.0);
  vec2 inSlot = vec2(fract(hit.x * 6.5), fract(hit.y * 2.1));
  float isGoods = step(0.12, inSlot.x) * step(inSlot.x, 0.88)
    * step(inSlot.y, 0.35 + 0.5 * goodsSeed) * shelfGap;
  vec3 greenOrGold = mix(vec3(0.16, 0.3, 0.24), vec3(0.75, 0.6, 0.35), step(0.6, goodsSeed));
  vec3 goods = mix(vec3(0.5, 0.13, 0.09), greenOrGold, step(0.3, goodsSeed));
  if (!(hit.y < 2.9)) return plaster;
  return mix(vec3(0.2, 0.1, 0.05), goods, isGoods);
}

vec3 shopSideWall(vec3 hit) {
  float goodsShade = h21(vec2(floor(hit.z * 5.0), floor(hit.y * 2.1)));
  float isGoods = step(0.1, fract(hit.y * 2.1)) * step(hit.y, 2.9);
  return mix(vec3(0.22, 0.12, 0.06), vec3(0.55, 0.3, 0.18) * goodsShade + 0.1, isGoods);
}
`;

const HOME_WALLS = /* glsl */ `
// Wallpaper with a framed picture, a dark cupboard and a skirting board
vec3 homeBackWall(vec3 hit, float seed, vec3 wallpaper) {
  vec2 pictureCenter = vec2(-0.8 + seed, 1.55);
  vec3 painting = vec3(0.26, 0.28, 0.22) + 0.25 * fbm(vec3(hit.xy * 6.0, seed * 7.0));
  float isFrame = rectangle(hit.xy, pictureCenter, vec2(0.3, 0.36));
  float isPainting = rectangle(hit.xy, pictureCenter, vec2(0.24, 0.3));
  float isCupboard = rectangle(hit.xy, vec2(0.95 - seed * 0.5, 0.45), vec2(0.55, 0.5));
  vec3 surface = mix(wallpaper, vec3(0.5, 0.34, 0.12), isFrame);
  surface = mix(surface, painting, isPainting);
  surface = mix(surface, vec3(0.2, 0.1, 0.05), isCupboard);
  return mix(surface, vec3(0.32, 0.2, 0.12), step(hit.y, 0.16));
}

// A flat cut-out of a Christmas tree standing 1.1 m into the room
vec3 addTree(vec3 behind, vec3 eye, vec3 ray, float wallDistance, float seed) {
  float treeDistance = (1.1 - eye.z) / ray.z;
  vec2 onTree = (eye + ray * treeDistance).xy - vec2(seed > 0.5 ? 0.55 : -0.55, 0.0);
  // Narrows toward the top at 2.05 m, with a zigzag edge for the layers of branches
  float halfWidth = (2.05 - onTree.y) * 0.36 * (0.75 + 0.25 * abs(fract(onTree.y * 3.2) * 2.0 - 1.0));
  bool isTree = treeDistance < wallDistance && abs(onTree.x) < halfWidth
    && onTree.y < 2.05 && onTree.y > 0.3;
  if (!isTree) return behind;

  vec3 tree = vec3(0.05, 0.1, 0.045) * (1.0 + vn(vec3(onTree * 24.0, 1.0)));
  float candle = h21(floor(onTree * 7.0) + 3.0);
  vec2 fromCandle = fract(onTree * 7.0) - 0.5;
  if (candle > 0.45) {
    vec3 candleColor = mix(vec3(1.0, 0.55, 0.2), vec3(1.0, 0.3, 0.15), step(0.85, candle));
    float flicker = 0.85 + 0.15 * sin(time * 3.0 + candle * 40.0);
    tree += candleColor * exp(-dot(fromCandle, fromCandle) * 46.0) * 5.0 * flicker;
  }
  return tree;
}

// Curtains hang at both sides of the pane, their edges curved differently for each seed
vec3 addCurtains(vec3 behind, vec2 pane, float seed) {
  float fromMiddle = abs(pane.x);
  float edge = 0.3 + 0.13 * seed + 0.09 * sin(pane.y * 1.6 + seed * 5.0) * pane.y;
  if (fromMiddle <= edge) return behind;

  float folds = 0.62 + 0.38 * sin(fromMiddle * 62.0 + sin(pane.y * 3.0 + seed * 9.0) * 1.2);
  vec3 cloth = vec3(0.7, 0.66, 0.56);
  if (seed < 0.4) cloth = vec3(0.75, 0.62, 0.44);
  else if (seed < 0.7) cloth = vec3(0.5, 0.1, 0.07);
  return cloth * folds * vec3(1.0, 0.66, 0.34) * (0.55 + 0.3 * pane.y * 0.5);
}
`;

const ROOM_MAIN = /* glsl */ `
void main() {
  vec3 viewRay = normalize(vWorld - cameraPosition);
  vec3 paneNormal = normalize(vNormalWorld);
  vec3 alongWall = normalize(cross(vec3(0, 1, 0), paneNormal));
  float seed = vTint.g;
  bool isShop = vTint.b >= 0.8;
  bool hasTree = vTint.b >= 0.3 && !isShop;

  // Half width, height and depth
  vec3 roomSize = isShop ? vec3(4.2, 3.4, 6.0) : vec3(1.9, 2.5, 3.6);
  vec3 ray = vec3(dot(viewRay, alongWall), viewRay.y, -dot(viewRay, paneNormal));
  ray.z = max(ray.z, 0.02);
  // Where the line of sight enters: windows sit off center in their room, on a sill
  vec3 eye = vec3(vPane.x + (seed - 0.5) * (isShop ? 1.0 : 0.9), vPane.y + (isShop ? 0.2 : 0.75), 0.0);

  // Distance to the wall ahead on each axis; the nearest one is what we see
  vec3 toWalls = max((vec3(-roomSize.x, 0.0, 0.0) - eye) / ray, (roomSize - eye) / ray);
  float wallDistance = min(toWalls.x, min(toWalls.y, toWalls.z));
  vec3 hit = eye + ray * wallDistance;

  vec3 plaster = plasterColor(seed);
  vec3 wallpaper = stripedWallpaper(plaster, toWalls.z < toWalls.x ? hit.x : hit.z);
  vec3 surface, normal;
  if (wallDistance == toWalls.y) {
    vec3 floorboards = vec3(0.34, 0.19, 0.1) * (0.8 + 0.3 * step(0.06, fract(hit.x * 5.0)));
    normal = vec3(0.0, -sign(ray.y), 0.0);
    surface = ray.y < 0.0 ? floorboards : vec3(0.75, 0.68, 0.56);
  } else if (wallDistance == toWalls.z) {
    normal = vec3(0.0, 0.0, -1.0);
    surface = isShop ? shopBackWall(hit, seed, plaster) : homeBackWall(hit, seed, wallpaper);
  } else {
    normal = vec3(-sign(ray.x), 0.0, 0.0);
    surface = isShop ? shopSideWall(hit) : wallpaper;
  }

  // One lamp hangs from the ceiling
  vec3 lamp = vec3(0.0, roomSize.y - 0.55, roomSize.z * 0.45);
  vec3 toLamp = lamp - hit;
  float lampFacing = max(dot(normal, normalize(toLamp)), 0.0);
  float lampLight = 0.35 + 1.9 * lampFacing / (0.55 + dot(toLamp, toLamp) * 0.42);
  vec3 color = surface * lampLight * vec3(1.0, 0.72, 0.4);

  // The lamp itself: a bright core and a wide halo, by how closely the line of sight passes it
  float lampMiss = length(cross(ray / length(ray), lamp - eye));
  float lampAhead = step(0.0, dot(lamp - eye, ray));
  color += vec3(1.0, 0.72, 0.38)
    * (exp(-lampMiss * lampMiss * 90.0) * 5.0 + exp(-lampMiss * 7.0) * 0.35) * lampAhead;

  if (hasTree) color = addTree(color, eye, ray, wallDistance, seed);
  if (!isShop) color = addCurtains(color, vPane, seed);
  color *= vTint.r;

  // The glass in front: reflections, and grime gathered along the edges
  float fresnel = 0.03 + 0.6 * pow(1.0 - max(dot(-viewRay, paneNormal), 0.0), 4.0);
  vec3 reflection = textureCube(env, reflect(viewRay, paneNormal)).rgb;
  float toPaneEdge = min(0.5 - abs(vPane.x) * 0.9, vPane.y);
  float cleanness = 0.72
    + 0.28 * smoothstep(0.0, 0.22, toPaneEdge + 0.25 * fbm(vec3(vPane * 4.0, seed * 9.0)));
  gl_FragColor = vec4(color * cleanness + reflection * fresnel, 1.0);
}
`;

/**
 * Fragment shader of the lit rooms behind windows. The vertex color carries settings, not a color:
 * r brightness, g a random seed, b the kind of room (0 bedroom, 0.5 parlor with a tree, 1 shop).
 */
export const ROOM_FRAGMENT_GLSL = [
  ROOM_DECLARATIONS,
  NOISE_GLSL,
  ROOM_HELPERS,
  SHOP_WALLS,
  HOME_WALLS,
  ROOM_MAIN,
].join('\n');
