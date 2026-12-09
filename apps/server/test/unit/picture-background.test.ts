import sharp from 'sharp';
import { expect, test } from 'vitest';

import { cutSheet, cutSingle, evenBackground } from '../../src/decks/cut-sheet.js';
import { PICTURE_BACKGROUND } from '../../src/llm/deck-pictures.js';

// The app puts a word picture on PICTURE_BACKGROUND (#fbf7ee) and shows it whole, so on most phones there is room
// beside or above it. The image model draws the background a few shades off (live pictures, 2026-12-08: 250/245/236
// and 244 to 253 grey), and that room showed as a faint light strip at the picture's edge. So every picture we save has
// exactly PICTURE_BACKGROUND as its background.
const PAPER = [0xfb, 0xf7, 0xee];

// A sheet on an off background (with a little noise, like the model's), with one dark box per cell.
async function offSheet(width: number, height: number, cols: number, rows: number, bg = [250, 245, 236]) {
  const w = width / cols, h = height / rows;
  const boxes = Array.from({ length: cols * rows }, (_, i) => `<rect x="${(i % cols) * w + w / 3}" y="${Math.floor(i / cols) * h + h / 3}" width="${w / 3}" height="${h / 3}" fill="#3a5a40"/>`).join('');
  const noise = Array.from({ length: 200 }, (_, i) => `<rect x="${(i * 37) % width}" y="${(i * 53) % height}" width="3" height="3" fill="rgb(${bg[0]! - 2},${bg[1]! + 1},${bg[2]! - 1})"/>`).join('');
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="rgb(${bg.join(',')})"/>${noise}${boxes}</svg>`)).png().toBuffer();
}

async function pixel(picture: Buffer, x: number, y: number) {
  const { data, info } = await sharp(picture).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * 3;
  return [data[i]!, data[i + 1]!, data[i + 2]!];
}

async function edgesArePaper(picture: Buffer) {
  const { width, height } = await sharp(picture).metadata();
  for (const [x, y] of [[0, 0], [0, height! >> 1], [1, 7], [width! - 1, height! >> 1], [width! >> 1, 0], [width! >> 1, height! - 1], [width! - 1, height! - 1]])
    for (const [k, v] of (await pixel(picture, x!, y!)).entries()) expect(Math.abs(v - PAPER[k]!)).toBeLessThanOrEqual(1);
}

test('the app background is PICTURE_BACKGROUND', () => {
  expect(PICTURE_BACKGROUND).toBe('#fbf7ee');
});

test('a cut sheet: every picture has exactly the app background at its edges, and the drawing is kept', async () => {
  const pictures = await cutSheet(await offSheet(1536, 1024, 2, 2), { cols: 2, rows: 2 }, 4);
  for (const picture of pictures) {
    await edgesArePaper(picture);
    const middle = await pixel(picture, 384, 256);
    expect(Math.max(...middle)).toBeLessThan(110); // the dark box is still dark (#3a5a40, moved a few shades at most)
  }
});

test('a single word picture: the same', async () => {
  const picture = await cutSingle(await offSheet(1024, 1024, 1, 1, [246, 243, 233]));
  await edgesArePaper(picture);
});

test('a picture already saved can be evened the same way', async () => {
  const saved = await sharp(await offSheet(768, 512, 1, 1)).webp({ quality: 88 }).toBuffer();
  const even = await evenBackground(saved);
  expect(even).not.toBeNull();
  await edgesArePaper(even!);
  expect((await sharp(even!).metadata()).format).toBe('webp');
});

test('a picture whose background is far from the paper colour is left alone', async () => {
  const gray = await sharp(await offSheet(768, 512, 1, 1, [120, 120, 120])).webp({ quality: 88 }).toBuffer();
  expect(await evenBackground(gray)).toBeNull();
  const [r] = await pixel(await cutSingle(await offSheet(1024, 1024, 1, 1, [120, 120, 120])), 0, 0);
  expect(Math.abs(r! - 120)).toBeLessThanOrEqual(2);
});

test('a picture already evened is not changed again', async () => {
  const even = await evenBackground(await sharp(await offSheet(768, 512, 1, 1)).webp({ quality: 88 }).toBuffer());
  expect(await evenBackground(even!)).toBeNull();
});

test('a picture whose background is right but whose edge is shaded gets an even edge too', async () => {
  // Live pictures, 2026-12-08: the sheet's background was the paper, but a band at its left edge was 250/245/236.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="512"><rect width="100%" height="100%" fill="#fbf7ee"/><rect width="6" height="512" fill="rgb(250,245,236)"/><rect x="300" y="200" width="160" height="120" fill="#3a5a40"/></svg>`;
  const saved = await sharp(await sharp(Buffer.from(svg)).png().toBuffer()).webp({ quality: 88 }).toBuffer();
  const even = await evenBackground(saved);
  expect(even).not.toBeNull();
  for (const y of [100, 256, 400]) for (const [k, v] of (await pixel(even!, 2, y)).entries()) expect(Math.abs(v - PAPER[k]!)).toBeLessThanOrEqual(1);
});
