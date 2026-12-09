import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

import { render, screen } from '@testing-library/react-native';

import { DeckPicture } from '@/decks/plan-view';

// Hamid, 2026-12-09: the "Random words" deck has its own V3 picture (a cup, a book, a leaf and a key on the paper),
// drawn with the server's deck-picture style and model, as in Figma V3 D1 (6014:4) and D2 (6062:7646).
// The drawing ships with the app: assets/decks/random-words.png.
const FILE = join(__dirname, '../assets/decks/random-words.png');

// Size and the top-left pixel of a PNG. The first pixel of the first row is stored as it is under every PNG filter.
function png(file: string) {
  const data = readFileSync(file);
  expect(data.subarray(1, 4).toString('latin1')).toBe('PNG');
  const width = data.readUInt32BE(16), height = data.readUInt32BE(20), colorType = data[25]!;
  const idat: Buffer[] = [];
  for (let at = 8; at < data.length; ) {
    const length = data.readUInt32BE(at), type = data.subarray(at + 4, at + 8).toString('latin1');
    if (type === 'IDAT') idat.push(data.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  return { width, height, colorType, first: [raw[1]!, raw[2]!, raw[3]!] };
}

test('the Random words picture is the V3 drawing: square, sharp on the 100 pt deck page, on the paper colour', () => {
  const { width, height, colorType, first } = png(FILE);
  expect(width).toBe(height); // a square, like the rows and the deck page show it
  expect(width).toBeGreaterThanOrEqual(300); // 100 pt at 3x (Figma D3 top picture)
  expect([2, 6]).toContain(colorType); // RGB or RGBA: the first three bytes are red, green, blue
  // The paper colour #fbf7ee (the server's PICTURE_BACKGROUND), so the picture sits on the card with no edge.
  [0xfb, 0xf7, 0xee].forEach((v, k) => expect(Math.abs(first[k]! - v)).toBeLessThanOrEqual(1));
});

test('a Random words deck shows that picture, in a row and framed', async () => {
  for (const inRow of [true, false]) {
    await render(<DeckPicture deck={{ kind: 'random' }} inRow={inRow} />);
    expect([screen.getByTestId('deck-picture-random').props.source].flat()).toContainEqual(require('../assets/decks/random-words.png'));
    expect(screen.queryByTestId('deck-picture-empty')).toBeNull();
  }
});
