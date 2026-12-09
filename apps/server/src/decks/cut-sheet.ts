import sharp, { type Sharp } from 'sharp';

import { PICTURE_BACKGROUND, type Grid } from '../llm/deck-pictures.js';

// Cuts a sheet of pictures into one WebP picture per item, left to right, top to bottom.
// The image model draws the grid by eye, so rows and columns are not exactly even (real sheets of 2026-11-23: a
// picture of the next row showed at the bottom of a cell). So each cut line is moved, near its even place, to where the
// sheet is emptiest: the gap between two rows or columns of pictures. A sheet with no gaps is cut evenly.
const INK = 24; // a pixel this far from the background's grey is part of a picture
const REACH = 0.18; // a cut line may move this share of a cell, each way

const EMPTY = 0.004; // a line with less picture on it than this share of its length counts as empty

// Where to cut along one side: `parts` + 1 places from 0 to `size`. ink[i] = how many picture pixels are on line i,
// `across` = how long a line is. A cut line that goes through a picture moves to the middle of the nearest empty band
// that starts in reach. No empty band in reach: the even place stays.
export function cutLines(ink: ArrayLike<number>, size: number, parts: number, across = size): number[] {
  const lines = [0];
  const reach = Math.floor((size / parts) * REACH);
  const empty = (i: number) => i > 0 && i < size && (ink[i] ?? 0) <= across * EMPTY;
  for (let k = 1; k < parts; k++) {
    const even = Math.round((k * size) / parts);
    let cut = even;
    if (!empty(even))
      for (let d = 1; d <= reach; d++) {
        const way = empty(even - d) ? -1 : empty(even + d) ? 1 : 0;
        if (!way) continue;
        let end = even + way * d;
        while (empty(end + way) && Math.abs(end + way - even) < size / parts / 2) end += way; // the whole band, at most half a cell away
        cut = Math.round((even + way * d + end) / 2);
        break;
      }
    lines.push(cut);
  }
  return [...lines, size];
}

// The app shows a word picture whole, on PICTURE_BACKGROUND, so on most phones there is room beside or above it. The
// image model draws the background a few shades off that colour (live pictures of 2026-12-08: 244 to 253 grey), and the
// room showed as a faint strip at the picture's edge. So a saved picture gets exactly that background: every pixel moves
// by the same small step (background → paper), and what is then very near the paper becomes the paper itself. A
// background far from the paper is not one of ours (a test sheet, another style): it is left alone.
const PAPER = [1, 3, 5].map((i) => parseInt(PICTURE_BACKGROUND.slice(i, i + 2), 16)) as [number, number, number];
const NEAR = 24; // the background is at most this far from the paper in each channel, or it is left alone
const SNAP = 8; // after the step, a pixel this near the paper in each channel becomes the paper
const WEBP = { quality: 88 } as const;
// An evened picture says so in its file (EXIF), so it is never evened twice: WebP is lossy, and a second pass would
// only blur it a little more.
const EVEN_MARK = 'lockwords: paper background';
const evenWebp = (image: Sharp) => image.webp(WEBP).withExif({ IFD0: { ImageDescription: EVEN_MARK } }).toBuffer();

type Raw = { data: Buffer; width: number; height: number; channels: number };
async function rawOf(image: Buffer | Sharp): Promise<Raw> {
  const { data, info } = await (Buffer.isBuffer(image) ? sharp(image) : image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}

// The colour the picture has most of: counted on every 3rd pixel in steps of 4, then the true average of those
// pixels. Small typed arrays only: a whole sheet is 1.5 million pixels and this runs on every sheet.
const STRIDE = 3;
const bin = (d: Buffer, i: number) => ((d[i]! >> 2) << 12) | ((d[i + 1]! >> 2) << 6) | (d[i + 2]! >> 2);
function backgroundOf({ data, channels }: Raw): [number, number, number] {
  const seen = new Uint32Array(1 << 18);
  const step = channels * STRIDE;
  let best = 0;
  for (let i = 0; i < data.length; i += step) {
    const key = bin(data, i);
    if (++seen[key]! > seen[best]!) best = key;
  }
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += step)
    if (bin(data, i) === best) {
      r += data[i]!;
      g += data[i + 1]!;
      b += data[i + 2]!;
      n++;
    }
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
}
// The picture's pixels with the paper as background. Null = keep the picture as it is: its background is far from the
// paper. The model
// also shades parts of the background (live pictures: a left edge at 250/245/236 on a 251/247/238 sheet), so every
// pixel near the paper is snapped, not only the background as a whole.
function evenRaw(raw: Raw): Raw | null {
  const bg = backgroundOf(raw);
  if (bg.some((v, k) => Math.abs(v - PAPER[k]!) > NEAR)) return null;
  // Per channel: where a value moves to, and whether it is then near the paper.
  const moved = [0, 1, 2].map((k) => Uint8Array.from({ length: 256 }, (_, v) => Math.min(255, Math.max(0, v + PAPER[k]! - bg[k]!))));
  const near = moved.map((m, k) => Uint8Array.from(m, (v) => (Math.abs(v - PAPER[k]!) <= SNAP ? 1 : 0)));
  const [m0, m1, m2] = moved as [Uint8Array, Uint8Array, Uint8Array];
  const [n0, n1, n2] = near as [Uint8Array, Uint8Array, Uint8Array];
  const data = Buffer.from(raw.data);
  for (let i = 0; i < data.length; i += raw.channels) {
    const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
    const paper = n0[r]! & n1[g]! & n2[b]!;
    const nr = paper ? PAPER[0] : m0[r]!, ng = paper ? PAPER[1] : m1[g]!, nb = paper ? PAPER[2] : m2[b]!;
    data[i] = nr;
    data[i + 1] = ng;
    data[i + 2] = nb;
  }
  return { ...raw, data };
}
const fromRaw = ({ data, width, height, channels }: Raw) => sharp(data, { raw: { width, height, channels: channels as 3 } });

// A picture already saved (WebP), with the paper as background. Null = nothing to do: it was evened already, or its
// background is far from the paper.
export async function evenBackground(picture: Buffer): Promise<Buffer | null> {
  if ((await sharp(picture).metadata()).exif?.toString('latin1').includes(EVEN_MARK)) return null;
  const even = evenRaw(await rawOf(picture));
  return even ? evenWebp(fromRaw(even)) : null;
}

export async function cutSheet(sheet: Buffer, grid: Grid, count: number): Promise<Buffer[]> {
  // The sheet is read once: its pixels give the cut lines, the background and the pictures.
  const raw = await rawOf(sheet);
  const { data, width, height, channels } = raw;
  if (!width || !height) throw new Error('the sheet is not a picture');
  const grey = new Uint8Array(width * height);
  for (let p = 0, i = 0; p < grey.length; p++, i += channels) grey[p] = Math.round(0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!);
  // The background is the grey the sheet has most of.
  const seen = new Uint32Array(256);
  for (const g of grey) seen[g]!++;
  const background = seen.indexOf(Math.max(...seen));
  const columns = new Uint32Array(width), rows = new Uint32Array(height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (Math.abs(grey[y * width + x]! - background) > INK) {
        columns[x]!++;
        rows[y]!++;
      }
  const xs = cutLines(columns, width, grid.cols, height), ys = cutLines(rows, height, grid.rows, width);
  const even = evenRaw(raw);
  return Promise.all(
    Array.from({ length: Math.min(count, grid.cols * grid.rows) }, (_, i) => {
      const c = i % grid.cols, r = Math.floor(i / grid.cols);
      const piece = fromRaw(even ?? raw).extract({ left: xs[c]!, top: ys[r]!, width: xs[c + 1]! - xs[c]!, height: ys[r + 1]! - ys[r]! });
      return even ? evenWebp(piece) : piece.webp(WEBP).toBuffer();
    }),
  );
}

// A single word's picture: the square image cut to the shape of a deck picture (5 : 4, from the middle) and made small.
export const WORD_PICTURE = { width: 512, height: 410 } as const;
export async function cutSingle(image: Buffer): Promise<Buffer> {
  const small = sharp(image).resize(WORD_PICTURE.width, WORD_PICTURE.height, { fit: 'cover', position: 'centre' });
  const even = evenRaw(await rawOf(small.clone()));
  return even ? evenWebp(fromRaw(even)) : small.webp(WEBP).toBuffer();
}
