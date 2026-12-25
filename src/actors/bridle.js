import { measureRing, strapGeometry, wear } from './bodyFit.js';
import { HALF_PI, vec3, worldPosition } from './vectors.js';

const BRIDLE_LEATHER = '#2a1712';
const BRASS = '#d8a850';
const BRIGHT_BRASS = '#e0b25a';

const HEAD_BONES = /Head|Mouth|Eye/;
const MOUTH_BONES = /Mouth/;

const averageOf = (points, axis) =>
  points.reduce((sum, point) => sum + point[axis], 0) / points.length;

/**
 * The point of a ring furthest out on one side: 1 for +x, -1 for -x.
 */
const widestPoint = (ring, side) => ring.reduce((a, b) => (b.x * side > a.x * side ? b : a));

/**
 * A cheek strap from the browband past the noseband to the bit ring, with its brass.
 */
function addCheekpiece(batch, side, brow, nose, bit) {
  batch.loft(
    'leather',
    BRIDLE_LEATHER,
    [
      [[brow.x + side * 0.004, brow.y, brow.z], 0.005, 0.014],
      [[nose.x + side * 0.006, nose.y, nose.z], 0.005, 0.014],
      [[bit.x, bit.y, bit.z], 0.005, 0.012],
    ],
    6,
  );
  batch.torus('brass', BRASS, 0.034, 0.006, bit.x + side * 0.008, bit.y, bit.z, 0, HALF_PI, 16);
  batch.sphere('brass', BRIGHT_BRASS, 0.021, brow.x + side * 0.01, brow.y, brow.z);
  batch.sphere('brass', BRASS, 0.014, nose.x + side * 0.012, nose.y, nose.z);
}

/**
 * Puts a bridle on the horse's head. `skin` comes from `readSkin`, and `bone(name)` finds a bone.
 * Returns the middle of the mouth, where the bit lies, in the head bone's own coordinates.
 */
export function addBridle(skin, bone) {
  const headSkin = skin.filter((point) => HEAD_BONES.test(point.bone));
  const mouthSkin = skin.filter((point) => MOUTH_BONES.test(point.bone));
  const poll = worldPosition(bone('Head')); // where the head joins the neck
  const mouth = vec3(0, averageOf(mouthSkin, 'y'), averageOf(mouthSkin, 'z'));
  const downTheFace = mouth.clone().sub(poll).setX(0).normalize();
  const bitInHead = bone('Head').worldToLocal(mouth.clone());

  const headLength = Math.max(
    ...headSkin.map(
      (point) => (point.y - poll.y) * downTheFace.y + (point.z - poll.z) * downTheFace.z,
    ),
  );

  wear(bone('Head'), (batch) => {
    // `position` is a share of the way from poll to muzzle; `tilt` leans the band's axis up.
    const addBand = (position, tilt) => {
      const center = vec3(0, poll.y, poll.z).addScaledVector(downTheFace, headLength * position);
      const axis = downTheFace.clone();
      axis.y += tilt;
      axis.normalize();
      const band = measureRing(headSkin, center, axis, {
        padding: 0.007,
        slab: 0.035,
        count: 28,
        maxRadius: 0.32,
        smoothPasses: 3,
      });
      batch.add('leather', strapGeometry(band, center, axis, 0.03, 0.009), BRIDLE_LEATHER);
      return band;
    };
    const noseband = addBand(0.62, 0);
    const browband = addBand(0.1, 0.5);

    for (const side of [-1, 1]) {
      const bit = vec3(side * 0.058, mouth.y, mouth.z).addScaledVector(downTheFace, -0.01);
      addCheekpiece(batch, side, widestPoint(browband, side), widestPoint(noseband, side), bit);
    }
  });
  return bitInHead;
}
