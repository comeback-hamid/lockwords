import { fitChips, type ChipBox } from '@/practice/chip-fit';

// Hamid, 2026-12-14: "show just about 8 words, and for the rest say '+10 words'. Never let the words overflow."
// fitChips packs the chips as flex-wrap does (rows, a gap between chips and between rows) and returns how many words
// to show: at most `max`, and only as many as fit together with the "+N more" chip.
const GAP = 8;
const chip = (width: number, height = 36): ChipBox => ({ width, height });
const same = (n: number, width = 100) => Array.from({ length: n }, () => chip(width));
const more = () => chip(80);
const big = { width: 340, height: 36 * 5 + GAP * 4 }; // a big iPhone: 5 rows, 3 chips of 100 in a row
const small = { width: 280, height: 36 * 2 + GAP }; // iPhone SE: 2 rows, 2 chips of 100 in a row

describe('fitChips', () => {
  test('3 words: all 3, no "+N more"', () => {
    expect(fitChips({ chips: same(3), more, area: big, gap: GAP, max: 8 })).toBe(3);
    expect(fitChips({ chips: same(3), more, area: small, gap: GAP, max: 8 })).toBe(3);
  });
  test('8 words on a big phone: all 8', () => {
    expect(fitChips({ chips: same(8), more, area: big, gap: GAP, max: 8 })).toBe(8);
  });
  test('9 words on a big phone: 8, then "+1 more"', () => {
    expect(fitChips({ chips: same(9), more, area: big, gap: GAP, max: 8 })).toBe(8);
  });
  test('20 words on a big phone: 8, then "+12 more"', () => {
    expect(fitChips({ chips: same(20), more, area: big, gap: GAP, max: 8 })).toBe(8);
  });
  test('on a small phone fewer words fit: 2 rows of 2 chips = 3 words and the "+N more" chip', () => {
    expect(fitChips({ chips: same(8), more, area: small, gap: GAP, max: 8 })).toBe(3);
    expect(fitChips({ chips: same(9), more, area: small, gap: GAP, max: 8 })).toBe(3);
    expect(fitChips({ chips: same(20), more, area: small, gap: GAP, max: 8 })).toBe(3);
  });
  test('when all words fit, no room is kept for the "+N more" chip', () => {
    expect(fitChips({ chips: same(4), more, area: small, gap: GAP, max: 8 })).toBe(4);
  });
  test('a long word takes a whole row, and a word that wraps to two lines takes a taller row', () => {
    const chips = [chip(340), chip(100), chip(340, 64), chip(100), chip(100)];
    expect(fitChips({ chips, more, area: { width: 340, height: 36 + GAP + 36 + GAP + 64 }, gap: GAP, max: 8 })).toBe(2);
  });
  test('never less than one word, even when the space is tiny', () => {
    expect(fitChips({ chips: same(5), more, area: { width: 100, height: 10 }, gap: GAP, max: 8 })).toBe(1);
  });
  test('no words: 0', () => {
    expect(fitChips({ chips: [], more, area: big, gap: GAP, max: 8 })).toBe(0);
  });
});
