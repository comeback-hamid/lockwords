// Draws the word garden's still pictures from src/garden/garden-spec.json (the guide's garden, `npm run kai:spec`):
// assets/garden/<still>.svg (empty, seed … bloom) and PNGs at 1x, 2x, 3x (52 points) for the widgets, plus the Android
// widget's own copies (lw_plant_N.png = the @3x of stage N). Screens draw WordPlant from the same data.
// Run: npm run garden:gen
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

import { GARDEN_STILLS, gardenStillSvg } from '../src/garden/still.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SPEC = JSON.parse(readFileSync(join(root, 'src/garden/garden-spec.json'), 'utf8'));
const out = join(root, 'assets/garden');
mkdirSync(out, { recursive: true });
const SIZE = 52; // points, as the V3 stage pictures were
for (const [i, id] of GARDEN_STILLS.entries()) {
  const svg = gardenStillSvg(SPEC, id);
  writeFileSync(join(out, `${id}.svg`), svg);
  for (const scale of [1, 2, 3]) {
    const px = SIZE * scale;
    const png = await sharp(Buffer.from(svg), { density: (72 * px) / SPEC.box[0] }).resize(px, px).png().toBuffer();
    writeFileSync(join(out, `${id}${scale === 1 ? '' : `@${scale}x`}.png`), png);
    if (scale === 3 && i > 0) writeFileSync(join(root, `modules/lockwords-widget/android/src/main/res/drawable-nodpi/lw_plant_${i - 1}.png`), png);
  }
}
console.log(`wrote ${GARDEN_STILLS.length} garden stills (svg, png 1x 2x 3x)`);
