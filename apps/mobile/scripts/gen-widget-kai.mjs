// Makes Kai's still poses for the widget from the guide's parts (guide 2.2, docs/design/CHARACTER-KAI-V2.html, copied into
// src/kai/v3/kai-spec.json by `npm run kai:spec`; drawn by src/kai/v3/still.ts). Run: npm run widget:kai
// Lock screen widgets have no color: iOS keeps only how bright a pixel is. So Kai is white, the eyes and the mouth
// are cut out (see-through), and the ground shadow is left out. One PNG per pose, all the same size (372×264: 62×44
// points with room to spare), so Kai never jumps between poses.
import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

import { readFileSync } from 'node:fs';

import { stillSvg } from '../src/kai/v3/still.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SPEC = JSON.parse(readFileSync(join(root, 'src/kai/v3/kai-spec.json'), 'utf8'));
// Widget pose → the guide state it shows (the same pairs as src/kai/v3/moods.ts).
const POSES = { greeting: 'hello', idle: 'idle', thinking: 'thinking', speaking: 'speaking', celebrate: 'celebrate' };
const INK = /#24271C/i; // eyes, brows and mouth
const W = 372;
const H = 264;

// The inside of the guide's SVG (no ground shadow: the widget is not a ground), drawn at the widget's size.
const inner = (state, props) => stillSvg(SPEC, state, { shadow: false, props }).replace(/^<svg[^>]*>|<\/svg>$/g, '');
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${SPEC.box[0]} ${SPEC.box[1]}">${body}</svg>`;
const paint = /(fill|stroke)="(#[0-9a-f]{3,6}|white|black)"/gi;

// Everything white: the lock screen shape. A shape with no fill set is painted black by SVG, so each picture sets its own default fill.
const white = (state) => `<g fill="#ffffff">${inner(state, true).replace(paint, '$1="#ffffff"')}</g>`;
// Only the ink (eyes, brows and mouth), white, to punch out of the shape. Cheeks and eye shine are left out.
const ink = (state) => `<g fill="none">${inner(state, false).replace(paint, (all, attr, c) => (INK.test(c) ? `${attr}="#ffffff"` : `${attr}="none"`))}</g>`;

const png = (s) => sharp(Buffer.from(svg(s)), { density: 72 * 4 }).resize(W, H).png();

for (const [pose, state] of Object.entries(POSES)) {
  const cut = await png(ink(state)).toBuffer();
  const mono = await png(white(state)).composite([{ input: cut, blend: 'dest-out' }]).toBuffer();
  writeFileSync(join(root, `assets/widget/kai-mono-${pose}.png`), mono);
  // The home screen widgets have color: Kai as drawn.
  const color = await png(inner(state, true)).toBuffer();
  writeFileSync(join(root, `assets/widget/kai-color-${pose}.png`), color);
  // The Android widget is native code and takes its pictures from its own resources: the same file, under an Android name.
  writeFileSync(join(root, `modules/lockwords-widget/android/src/main/res/drawable-nodpi/lw_kai_${pose}.png`), color);
  console.log(`${pose} (${state}) done`);
}
