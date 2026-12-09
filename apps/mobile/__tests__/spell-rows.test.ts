import { evenRows, spellRows, spellSlots } from '@/review/spell';

// Walkthrough 2026-12-08: the answer boxes wrapped as 2 + 4 + 1, one box alone on the last line. The boxes are laid
// out in rows by the app now: one line when the word fits (the boxes may get smaller), else rows that never leave a
// box alone.
const SIZES = { box: 38, least: 30, gap: 8, wordGap: 12 };
const boxesIn = (slots: string[], row: number[]) => row.filter((i) => slots[i] !== ' ').length;
const widthOf = (slots: string[], row: number[], box: number) =>
  row.reduce((w, i) => w + (slots[i] === ' ' ? SIZES.wordGap : box), 0) + SIZES.gap * (row.length - 1);

test('a word that fits stays on one line at full size', () => {
  const slots = spellSlots('la sopa');
  const { box, rows } = spellRows(slots, 329, SIZES);
  expect(box).toBe(38);
  expect(rows).toEqual([[0, 1, 2, 3, 4, 5, 6]]);
});

test('a word a bit too long for one line gets smaller boxes, still one line', () => {
  const slots = spellSlots('la cuenta'); // 8 boxes and a gap: too wide at 38 in 329
  const { box, rows } = spellRows(slots, 329, SIZES);
  expect(rows).toHaveLength(1);
  expect(box).toBeLessThan(38);
  expect(box).toBeGreaterThanOrEqual(30);
  expect(widthOf(slots, rows[0]!, box)).toBeLessThanOrEqual(329);
});

test.each(['el agua fría', 'la tarjeta de crédito', 'a burning sensation', 'under the weather', 'a', 'acontecimiento', 'responsabilidades', 'de a uno'])(
  '%s: every box shows once, every line fits, and no line has one box alone',
  (word) => {
    for (const width of [200, 260, 329, 400]) {
      const slots = spellSlots(word);
      const { box, rows } = spellRows(slots, width, SIZES);
      const letters = slots.filter((l) => l !== ' ').length;
      expect(rows.flat().filter((i) => slots[i] !== ' ').sort((a, b) => a - b)).toEqual(slots.flatMap((l, i) => (l === ' ' ? [] : [i])));
      for (const row of rows) {
        expect(widthOf(slots, row, box)).toBeLessThanOrEqual(width);
        expect(slots[row[0]!]).not.toBe(' '); // a line never starts or ends with a gap
        expect(slots[row[row.length - 1]!]).not.toBe(' ');
        if (letters > 1) expect(boxesIn(slots, row)).toBeGreaterThan(1);
      }
    }
  },
);

test('a long word splits into even rows, never 2 + 4 + 1', () => {
  const slots = spellSlots('el agua fría'); // 2 + 4 + 4 letters
  const { rows } = spellRows(slots, 329, SIZES);
  expect(rows.map((r) => boxesIn(slots, r))).not.toContain(1);
});

test('tiles: even rows, never one tile alone', () => {
  expect(evenRows(7, 6)).toEqual([[0, 1, 2, 3], [4, 5, 6]]);
  expect(evenRows(9, 6)).toEqual([[0, 1, 2, 3, 4], [5, 6, 7, 8]]);
  expect(evenRows(6, 6)).toEqual([[0, 1, 2, 3, 4, 5]]);
  expect(evenRows(13, 6).map((r) => r.length)).toEqual([5, 4, 4]);
});
