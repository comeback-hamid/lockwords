// V3 (Figma r8NCAP58oDg6gIE0vaaFjl): turns the SVGs in assets/v3-src into the PNGs the app loads.
// (The plant stages left in b20: they are the 2.2 garden stills, drawn by `npm run garden:gen`.)
// - tab-*.svg: the tab icons (page Icons, Tab/*) → assets/tabs/*.png. NativeTabs takes pictures only, so they are PNGs.
// Each at 1x, 2x and 3x. Run: npm run icons:v3
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const src = new URL('../assets/v3-src/', import.meta.url);
const files = readdirSync(src).filter((f) => f.endsWith('.svg'));
for (const file of files) {
  const svg = readFileSync(new URL(file, src));
  const out = `../assets/tabs/${file.replace(/^tab-/, '').replace(/\.svg$/, '')}`;
  for (const scale of [1, 2, 3]) {
    const png = await sharp(svg, { density: 72 * scale }).png().toBuffer();
    writeFileSync(new URL(`${out}${scale === 1 ? '' : `@${scale}x`}.png`, import.meta.url), png);
  }
}
console.log(`wrote ${files.length} icons at 1x, 2x and 3x`);
