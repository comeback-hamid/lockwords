// Makes Kai's still poses for the widget from the V3 Kai (src/kai/v3/parts.ts: the sprout in a terracotta pot, Figma
// r8NCAP58oDg6gIE0vaaFjl "Kai · character"). Run: npm run widget:kai
// Lock screen widgets have no color: iOS keeps only how bright a pixel is. So Kai is white, the eyes and the mouth
// are cut out (see-through), and the ground shadow is left out. One PNG per pose, all the same size (372×264: 62×44
// points with room to spare), so Kai never jumps between poses.
import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

import { KAI_BASE, KAI_BOX, KAI_MOODS } from '../src/kai/v3/parts.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// Widget pose → the Figma mood it shows (the same pairs as src/kai/v3/moods.ts).
const POSES = { greeting: 'hello', idle: 'idle', thinking: 'thinking', speaking: 'speaking', celebrate: 'celebrate' };
const INK = /#2A2A22/i; // eyes and mouth
const W = 372;
const H = 264;

// A line in the Figma export (a stroke, no fill) would be filled black by SVG: give it fill="none".
const lines = (xml) => xml.replace(/<path(?![^>]*\sfill=)(?=[^>]*\sstroke=)/g, '<path fill="none"');
// The layers in the order KaiFigure draws them, without the ground shadow (the widget is not a ground).
const layers = (m) => [KAI_BASE.feet, KAI_BASE.pot, m.sprout, m.head, m.face, m.eyes, m.armL, m.armR, KAI_BASE.rim, m.extra].map(lines);
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${KAI_BOX.width} ${KAI_BOX.height}">${body}</svg>`;
const paint = /(fill|stroke)="(#[0-9a-f]{3,6}|white|black)"/gi;

// Everything white: the lock screen shape.
// A shape with no fill set is painted black by SVG, so each picture sets its own default fill.
const white = (m) => `<g fill="#ffffff">${layers(m).join('').replace(paint, '$1="#ffffff"')}</g>`;
// Only the ink (eyes and mouth), white, to punch out of the shape. Cheeks and eye shine are left out.
const ink = (m) => `<g fill="none">${[m.face, m.eyes].map(lines).join('').replace(paint, (all, attr, c) => (INK.test(c) ? `${attr}="#ffffff"` : `${attr}="none"`))}</g>`;

const png = (s) => sharp(Buffer.from(svg(s)), { density: 72 * 4 }).resize(W, H).png();

for (const [pose, mood] of Object.entries(POSES)) {
  const m = KAI_MOODS[mood];
  const cut = await png(ink(m)).toBuffer();
  const mono = await png(white(m)).composite([{ input: cut, blend: 'dest-out' }]).toBuffer();
  writeFileSync(join(root, `assets/widget/kai-mono-${pose}.png`), mono);
  // The home screen widgets have color: Kai as drawn.
  const color = await png(layers(m).join('')).toBuffer();
  writeFileSync(join(root, `assets/widget/kai-color-${pose}.png`), color);
  // The Android widget is native code and takes its pictures from its own resources: the same file, under an Android name.
  writeFileSync(join(root, `modules/lockwords-widget/android/src/main/res/drawable-nodpi/lw_kai_${pose}.png`), color);
  console.log(`${pose} (${mood}) done`);
}
