import { wordLineHeight } from '@/review/word-size';
import { card } from '@/theme/theme';

// Batch 0 (Hamid's iPhone, 2026-12-08): the top of Persian words was cut (the dot of ف in «فامیل دور»). Vazirmatn's
// marks reach higher than Mona Sans's letters, so a line of size + 8 was too short for them.
test('Persian and Arabic words get a tall line, so dots and marks above the letters are never cut', () => {
  for (const size of card.wordSizes) {
    expect(wordLineHeight('فامیل دور', size)).toBeGreaterThanOrEqual(Math.ceil(size * 1.6));
    expect(wordLineHeight('صباح الخير', size)).toBeGreaterThanOrEqual(Math.ceil(size * 1.6));
  }
});

test('other scripts with tall marks (Hindi, Thai) get room too', () => {
  expect(wordLineHeight('नमस्ते', 44)).toBeGreaterThanOrEqual(Math.ceil(44 * 1.5));
  expect(wordLineHeight('สวัสดี', 44)).toBeGreaterThanOrEqual(Math.ceil(44 * 1.5));
});

test('Latin words keep the line they have (the look does not change)', () => {
  expect(wordLineHeight('negotiate', 44)).toBe(44 + card.wordLineGap);
});
