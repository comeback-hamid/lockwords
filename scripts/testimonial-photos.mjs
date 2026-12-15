// Prints the testimonials' photos as one JSON line for EXPO_PUBLIC_TESTIMONIAL_PHOTOS (docs/paywall.md).
//   node scripts/testimonial-photos.mjs preview|production
// The photos are real people and this repository is public: they live in a private folder on the Mac, never in git.
// Nothing is printed for production while TESTIMONIALS_APPROVED is false (apps/mobile/src/config/purchases.ts): the App Store build does
// then not even carry them. A missing photo is said on stderr and the app shows the first letter instead.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PEOPLE = ['mina', 'lucas', 'sofia'];
const MAX = 40_000; // bytes of one photo: a round face of 32 points needs no more

export const isApproved = (config) => /export const TESTIMONIALS_APPROVED = true;/.test(config);

export function photosFor(channel, folder, approved, warn = () => {}) {
  if (channel !== 'preview' && !(channel === 'production' && approved)) return {};
  const photos = {};
  for (const id of PEOPLE) {
    const file = join(folder, `${id}.jpg`);
    const data = existsSync(file) ? readFileSync(file) : null;
    if (!data) warn(`No photo ${id}.jpg in ${folder}: the paywall shows the first letter.`);
    else if (data.length > MAX || data[0] !== 0xff || data[1] !== 0xd8) warn(`${id}.jpg is not a JPEG under ${MAX} bytes: the paywall shows the first letter.`);
    else photos[id] = `data:image/jpeg;base64,${data.toString('base64')}`;
  }
  return photos;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const config = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../apps/mobile/src/config/purchases.ts'), 'utf8');
  const folder = process.env.LOCKWORDS_TESTIMONIALS_DIR || join(homedir(), '.config/lockwords/testimonials');
  console.log(JSON.stringify(photosFor(process.argv[2], folder, isApproved(config), (line) => console.error(line))));
}
