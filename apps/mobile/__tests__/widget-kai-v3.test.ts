/** @jest-environment node */
import { join } from 'node:path';

import sharp from 'sharp';

// V3 batch 6 (lead, 2026-12-08): the widget's Kai is the V3 Kai, the sprout in a terracotta pot (Figma "Kai · character"),
// not the pixel Kai. Made by `npm run widget:kai` from the guide 2.2 parts (src/kai/v3/still.ts).
const dir = join(__dirname, '../assets/widget');
const POSES = ['greeting', 'idle', 'thinking', 'speaking', 'celebrate'];

const pixels = async (file: string) => {
  const { data, info } = await sharp(join(dir, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const out: [number, number, number, number][] = [];
  for (let i = 0; i < data.length; i += info.channels) out.push([data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!]);
  return out;
};
const near = (p: number[], [r, g, b]: number[], d = 24) => p[3]! > 200 && Math.abs(p[0]! - r!) < d && Math.abs(p[1]! - g!) < d && Math.abs(p[2]! - b!) < d;

test.each(POSES)('home screen Kai (%s) has the terracotta pot and the green sprout', async (pose) => {
  const px = await pixels(`kai-color-${pose}.png`);
  expect(px.filter((p) => near(p, [0xc2, 0x53, 0x2d])).length).toBeGreaterThan(500); // the pot
  expect(px.filter((p) => near(p, [0x3f, 0x7d, 0x3a])).length).toBeGreaterThan(100); // the sprout
});

test.each(POSES)('lock screen Kai (%s) is white with see-through eyes, no color', async (pose) => {
  const px = await pixels(`kai-mono-${pose}.png`);
  const solid = px.filter((p) => p[3]! > 200);
  expect(solid.length).toBeGreaterThan(5000);
  expect(solid.every((p) => p[0]! > 235 && p[1]! > 235 && p[2]! > 235)).toBe(true);
});
