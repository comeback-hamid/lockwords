import { expect, test } from 'vitest';

import { DAYS, dayWords, language, nextDecks, type HardCard, type NextCard } from '../../src/notifications/words.js';
import type { PlanRow } from '../../src/plan/order.js';

// The daily "Do you remember this word?" notification (feedback item 121): which word on which day.
const at = (iso: string) => new Date(iso);
const hard = (n: number, missed = `2026-12-0${n}T10:00:00Z`): HardCard => ({ id: `h${n}`, word: `hard${n}`, translation: `th${n}`, missedAt: at(missed) });
const next = (n: number, band: string | null = 'at_level'): NextCard => ({ id: `n${n}`, word: `next${n}`, translation: `tn${n}`, band });
const NOW = at('2026-12-09T12:00:00Z'); // day 20796 since 1970, an even number
const words = (h: HardCard[], n: NextCard[], now = NOW, zone = 'UTC') => dayWords({ hard: h, next: n, now, timeZone: zone });

test('one word a day for 7 days, from today on the learner’s clock', () => {
  const out = words([1, 2, 3, 4].map((n) => hard(n)), [1, 2, 3, 4].map((n) => next(n)));
  expect(out).toHaveLength(DAYS);
  expect(out.map((w) => w.day)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']);
  // Tehran is 3.5 hours ahead: at 21:00 UTC it is already the next day there.
  expect(words([hard(1)], [], at('2026-12-09T21:00:00Z'), 'Asia/Tehran')[0]!.day).toBe('2026-12-10');
  expect(words([hard(1)], [], at('2026-12-09T21:00:00Z'), 'Not/AZone')[0]!.day).toBe('2026-12-09'); // unknown zone: UTC
});

test('hard words and words of the next deck take turns, a day each; no word twice', () => {
  const out = words([1, 2, 3, 4].map((n) => hard(n)), [1, 2, 3, 4].map((n) => next(n)));
  expect(out.map((w) => w.kind)).toEqual(['hard', 'next', 'hard', 'next', 'hard', 'next', 'hard']);
  expect(new Set(out.map((w) => w.cardId)).size).toBe(DAYS);
  expect(out[0]).toEqual({ day: '2026-12-09', cardId: expect.stringMatching(/^h/), word: expect.stringMatching(/^hard/), translation: expect.stringMatching(/^th/), kind: 'hard' });
});

test('a day keeps its word when the app asks again the next day', () => {
  const h = [1, 2, 3, 4].map((n) => hard(n));
  const n = [1, 2, 3, 4].map((i) => next(i));
  const today = words(h, n);
  const tomorrow = words(h, n, at('2026-12-10T12:00:00Z'));
  expect(tomorrow[0]).toEqual(today[1]);
  expect(tomorrow[1]).toEqual(today[2]);
});

test('the hard words go newest miss first', () => {
  // Day 20796 is turn 10398 of the hard words, and 10398 % 3 = 0: the first of the list, the newest miss.
  expect(words([hard(1), hard(3), hard(2)], [next(1)])[0]!.cardId).toBe('h3');
});

test('words of the next deck: the ones the learner likely does not know first (stretch, at level, easy)', () => {
  // The order is n2, n4, n1, n3. 2026-12-07 is day 20794, and 20794 % 4 = 2: the day starts at place 2.
  const out = words([], [next(1, 'easy'), next(2, 'stretch'), next(3, null), next(4, 'at_level')], at('2026-12-07T12:00:00Z'));
  expect(out.map((w) => w.cardId)).toEqual(['n1', 'n3', 'n2', 'n4']);
});

test('only one kind: it has every day; fewer words than days: a shorter list, never a word twice', () => {
  expect(words([hard(1), hard(2)], []).map((w) => w.kind)).toEqual(['hard', 'hard']);
  expect(words([], [next(1), next(2), next(3)]).map((w) => w.kind)).toEqual(['next', 'next', 'next']);
  // After the one hard word, its days go to the other kind.
  expect(words([hard(1)], [1, 2, 3].map((n) => next(n))).map((w) => w.kind)).toEqual(['hard', 'next', 'next', 'next']);
  expect(words([], [])).toEqual([]);
});

test('the texts’ language follows the app language rule (docs/product.md 7.6)', () => {
  expect(language({ level: 'brand_new', appLanguage: null })).toBe('native');
  expect(language({ level: 'beginner', appLanguage: null })).toBe('native');
  expect(language({ level: 'intermediate', appLanguage: null })).toBe('target');
  expect(language({ level: 'advanced', appLanguage: 'native' })).toBe('native'); // the Profile switch wins
  expect(language({ level: 'beginner', appLanguage: 'target' })).toBe('target');
  expect(language(null)).toBe('native'); // no profile yet
});

test('the next deck: the deck in use and the one after it, when they are ready', () => {
  const deck = (id: string, position: number, state: PlanRow['state'], met: boolean[]): PlanRow => ({ id, title: id, titleTranslation: null, kind: 'plan', state, position, createdAt: at('2026-12-01T00:00:00Z'), pictureId: null, cards: met.map((m) => ({ stage: 0, known: false, reviewed: m, planted: m })) });
  const rows = [deck('d3', 3, 'ready', [false]), deck('d1', 1, 'ready', [true, true]), deck('d2', 2, 'ready', [true, false]), deck('d4', 4, 'ready', [false])];
  expect(nextDecks(rows)).toEqual(['d2', 'd3']); // d1 is finished; d4 is too far
  expect(nextDecks([deck('d1', 1, 'ready', [false]), deck('d2', 2, 'skeleton', [false])])).toEqual(['d1']); // a skeleton deck has no meanings yet
  expect(nextDecks([])).toEqual([]);
});
