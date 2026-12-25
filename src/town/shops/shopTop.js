import { transform } from '../../core/math.js';
import { random } from '../../core/random.js';
import { gableGeometry } from '../../geometry/shapes.js';
import { corniceProfile, icicles, signPanel, wall } from '../buildingParts.js';
import { QUARTER_TURN } from '../layout.js';
import { WINDOW_CAP } from '../sashWindow.js';
import { signIndex, signRow } from '../signs.js';

/**
 * A heavy cornice on brackets in front of a flat roof, with the year above it if there is one.
 */
export function addCorniceTop(batch, shop) {
  const { width, halfWidth, roofY, wallMaterial, wallColor, stone, trim, year } = shop;
  const isWood = wallMaterial === 'clap';
  const material = isWood ? 'paint' : 'stone';
  const tint = isWood ? trim : stone;

  batch.box(material, tint, width + 0.02, 0.5, 0.07, 0, roofY - 0.22, 0.03);
  addCorniceBrackets(batch, shop, material, tint);
  for (let x = -halfWidth + 0.08; x < halfWidth; x += 0.15) {
    batch.box(material, tint, 0.08, 0.09, 0.12, x, roofY + 0.25, 0.09);
  }
  const profile = corniceProfile(1.35, 1.25);
  batch.moulding(material, tint, width + 0.16, profile, 0, roofY + 0.32, 0.04);
  batch.snowDrift(width + 0.1, 0.66, random(0.18, 0.27), 0, roofY + 0.86, 0.32);
  icicles(batch, -halfWidth, halfWidth, roofY + 0.62, 0.7, 0.5);
  const parapet = [roofY + 0.3, roofY + 1.1];
  wall(batch, wallMaterial, wallColor, -halfWidth, halfWidth, ...parapet, [], -0.03);
  if (year) {
    addYearStone(batch, roofY, year, material, tint);
  }
}

/**
 * Brackets under the cornice, with a panel between each pair.
 */
function addCorniceBrackets(batch, { width, halfWidth, roofY }, material, tint) {
  const count = Math.round(width / 0.82);
  const span = width - 0.24;
  for (let i = 0; i <= count; i++) {
    const x = -halfWidth + 0.12 + (i * span) / count;
    const bracket = [
      [[x, roofY - 0.2, 0.08], 0.06, 0.03],
      [[x, roofY + 0.02, 0.12], 0.07, 0.08],
      [[x, roofY + 0.22, 0.26], 0.07, 0.15],
      [[x, roofY + 0.32, 0.3], 0.08, 0.19],
    ];
    batch.loft(material, tint, bracket, 6);
    if (i < count) {
      const panelX = x + span / count / 2;
      signPanel(batch, tint, span / count - 0.3, 0.3, panelX, roofY - 0.12, 0.07);
    }
  }
}

function addYearStone(batch, roofY, year, material, tint) {
  const pediment = gableGeometry(0.44, 0.55, 2.9);
  const yearUv = signRow(signIndex(year), 0.18);
  batch.box(material, tint, 2.5, 1.0, 0.3, 0, roofY + 0.85, -0.05);
  batch.add(material, pediment, tint, transform(0, roofY + 1.85, -0.02, QUARTER_TURN));
  batch.panel('sign', '#ffffff', 1.5, 0.52, 0, roofY + 1.12, 0.105, yearUv);
  for (const side of [-1, 1]) {
    batch.within(transform(side * 0.74, roofY + 2.14, -0.02, 0, 0, -side * 0.364), () =>
      batch.snowDrift(1.6, 0.5, 0.15, 0, 0, 0),
    );
  }
}

/**
 * A pitched roof with its gable to the street, an attic window and lights up both edges.
 */
export function addGableTop(batch, shop, { bulbs, sashWindow, wreath }) {
  const { width, halfWidth, depth, roofY, wallMaterial, wallColor, trim } = shop;
  const rise = width * 0.42;
  const gable = gableGeometry(depth - 0.04, rise, width);
  const gableFrame = transform(0, roofY + 0.28, -depth / 2, QUARTER_TURN);
  batch.add(wallMaterial, gable, wallColor, gableFrame);

  const slopeAngle = Math.atan2(rise, halfWidth);
  const slopeLength = Math.hypot(rise, halfWidth) + 0.45;
  for (const side of [-1, 1]) {
    batch.within(transform(0, roofY + 0.28 + rise, -depth / 2, 0, 0, 0), () =>
      // In this frame z runs down the slope from the ridge.
      batch.within(transform(0, 0, 0, side * QUARTER_TURN, slopeAngle), () => {
        const middle = slopeLength / 2;
        const edgeX = side * (depth / 2 + 0.36);
        batch.box('slate', '#ffffff', depth + 0.8, 0.1, slopeLength, 0, -0.02, middle);
        batch.snowDrift(depth + 0.84, slopeLength + 0.08, 0.26, 0, 0.07, middle + 0.02);
        batch.box('paint', trim, 0.1, 0.24, slopeLength, edgeX, -0.18, middle);
      }),
    );
  }

  const atticWindow = { trim, cap: WINDOW_CAP.wood, on: 1.1, kind: 0.5, z: 0.02 };
  sashWindow(batch, 0, roofY + 0.75, 0.9, 1.45, atticWindow);
  wreath(batch, 0, roofY + 2.75, 0.1, 0.3);
  for (const side of [-1, 1]) {
    for (let i = 1; i < 16; i++) {
      const t = i / 16;
      const x = side * (halfWidth + 0.25) * (1 - t);
      const bulb = batch.toWorld(x, roofY + 0.1 + rise * t * 1.02, 0.46);
      bulbs.add(bulb.x, bulb.y, bulb.z, '#ff9d45', 0.022, 0.3);
    }
  }
}
