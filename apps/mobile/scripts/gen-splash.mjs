// Makes the splash pictures with the V3 Kai (the sprout in a pot, src/kai/v3/parts.ts, idle mood). Run: npm run splash:gen
// - splash.png: Kai with the name under it (iOS, light). splash-dark.png: the same with a light name (iOS, dark).
// - splash-android.png: Kai alone. Android cuts the splash to a circle, so the name does not fit.
// The name (two cards + "Lockwords") is assets/images/splash-name.png; its dark parts become the V3 ink of each mode,
// its green card the V3 leaf green. Colors are the theme's (src/theme/theme.ts, Figma "Paper notebook").
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

import { KAI_BASE, KAI_BOX, KAI_MOODS } from '../src/kai/v3/parts.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const images = join(root, 'assets/images');
const INK = { light: '#2a2a22', dark: '#f2ede0' }; // ink.primary
const LEAF = '#7bb661'; // green.leaf

const idle = KAI_MOODS.idle;
// The same layer order as src/kai/v3/kai-figure.tsx.
const layers = [KAI_BASE.shadow, KAI_BASE.feet, KAI_BASE.pot, idle.sprout, idle.head, idle.face, idle.eyes, idle.armL, idle.armR, KAI_BASE.rim, idle.extra];
const kai = (height) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${KAI_BOX.width} ${KAI_BOX.height}">${layers.join('')}</svg>`), { density: 72 * (height / KAI_BOX.height) * 2 })
    .resize({ height })
    .png()
    .toBuffer();

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** The name picture, its dark parts in `ink` and its green card in leaf green. */
async function name(ink) {
  const { data, info } = await sharp(join(images, 'splash-name.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [ir, ig, ib] = rgb(ink);
  const [gr, gg, gb] = rgb(LEAF);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const green = data[i + 1] > data[i] + 40; // the green card; everything else is the dark card and the letters
    data.set(green ? [gr, gg, gb] : [ir, ig, ib], i);
  }
  return sharp(data, { raw: info }).png().toBuffer();
}

const clear = (size) => ({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });

// iOS: 960 × 960, Kai on top (as tall as the old Kai), the name under it.
const KAI_IOS = 440;
const kaiIos = await kai(KAI_IOS);
const kaiIosWidth = (await sharp(kaiIos).metadata()).width;
for (const [file, mode] of [['splash.png', 'light'], ['splash-dark.png', 'dark']]) {
  const picture = await sharp(clear(960))
    .composite([
      { input: kaiIos, left: Math.round((960 - kaiIosWidth) / 2), top: 175 },
      { input: await name(INK[mode]), left: 0, top: 660 },
    ])
    .png()
    .toBuffer();
  writeFileSync(join(images, file), picture);
}

// Android: 1024 × 1024, Kai alone in the middle, inside the circle Android keeps.
const KAI_ANDROID = 480;
const kaiAndroid = await kai(KAI_ANDROID);
const kaiAndroidWidth = (await sharp(kaiAndroid).metadata()).width;
writeFileSync(
  join(images, 'splash-android.png'),
  await sharp(clear(1024))
    .composite([{ input: kaiAndroid, left: Math.round((1024 - kaiAndroidWidth) / 2), top: Math.round((1024 - KAI_ANDROID) / 2) }])
    .png()
    .toBuffer(),
);
console.log('wrote splash.png, splash-dark.png and splash-android.png (the V3 Kai)');
