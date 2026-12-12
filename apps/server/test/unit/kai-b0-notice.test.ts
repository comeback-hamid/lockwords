import { expect, test } from 'vitest';

import { decide, flow2Lines, signOf, WATCH, WINDOW, type NoticeRow, type Swipe } from '../../src/kai/notice.js';
import { ENGLISH_SCRIPT } from '../../src/kai/script.js';

// V3 batch 0 (Hamid, 2026-12-08, feedback F23–F25): too easy / too hard.
// - Kai speaks after round 1 (10 words), friendlier, about "the next 10 cards" (never "10 words" or "20 words").
// - Too easy: Kai tells she is watching and will adjust; the button is casual ("Cool, I'll keep swiping").
// - Too hard: Kai asks if she should make it easier, like too easy.
// - The plan never changes: only the next cards.
const T0 = new Date('2026-12-08T10:00:00Z');
const at = (i: number) => new Date(T0.getTime() + i * 1000);
const swipes = (tooEasy: number, hard: number, total = WATCH): Swipe[] => Array.from({ length: total }, (_, i) => ({ kind: i < tooEasy ? 'too_easy' : i < tooEasy + hard ? 'hard' : 'got_it', at: at(i + 1) }));
const row = (over: Partial<NoticeRow>): NoticeRow => ({ id: 'n1', userId: 'u1', kind: 'easy', step: 1, state: 'watching', countFrom: T0, quietUntil: null, planChangeId: null, flow: 2, ...over });

// Build 18 (Hamid, 2026-12-09, item 115) changed the count: Kai needs 20 swipes on new words before speaking (one
// round with 4 swipes up asked too soon). The watch after a yes is still one round of 10, with these numbers.
test('the watch is one round: 10 new words, with 4 Too easy or 5 Hard; Kai first speaks after 20', () => {
  expect(WATCH).toBe(10);
  expect(WINDOW).toBe(20);
  expect(signOf(swipes(4, 0, 10))).toBe('easy');
  expect(signOf(swipes(3, 0, 10))).toBeNull();
  expect(signOf(swipes(0, 5, 10))).toBe('hard');
  expect(signOf(swipes(0, 4, 10))).toBeNull();
  expect(decide(null, swipes(4, 0, 10), T0)).toEqual({ do: 'nothing' });
  expect(decide(null, swipes(8, 0, 20), T0)).toEqual({ do: 'ask', kind: 'easy', countFrom: at(20) });
});

test('the plan never changes: after the next 10 cards the watch just ends', () => {
  expect(decide(row({}), swipes(10, 0), T0)).toMatchObject({ do: 'done' });
  expect(decide(row({ kind: 'hard' }), swipes(0, 10), T0)).toMatchObject({ do: 'done' });
  expect(decide(row({ flow: 1 }), swipes(10, 0), T0)).toMatchObject({ do: 'done' });
  expect(decide(row({}), swipes(0, 0), T0)).toEqual({ do: 'forget', countFrom: at(10) });
  expect(decide(row({}), swipes(10, 0, 9), T0)).toEqual({ do: 'nothing' });
});

// b20-level-fit (Hamid, 2026-12-12) replaced "the next 10 cards": Kai checks the next decks one by one and changes
// only the ones that do not fit. The casual button and the yes/no question stay.
const text = (l: { text: string }) => l.text;
test('too easy: a friendly line about checking the next decks, and one casual button', () => {
  const tell = flow2Lines('easy', 'tell', ENGLISH_SCRIPT, ENGLISH_SCRIPT);
  const said = tell.lines.map(text).join(' ');
  expect(said).toMatch(/checking your next decks/);
  expect(said).toMatch(/only change the ones that don’t fit/);
  expect(said).not.toMatch(/\b(10|20) (words|cards)\b/);
  expect(tell.options).toEqual([{ key: 'ok', text: 'Cool, I’ll keep swiping 👍' }]);
});

test('too hard: Kai asks to check the next decks and make the too hard ones easier, with yes and no', () => {
  const ask = flow2Lines('hard', 'tell', ENGLISH_SCRIPT, ENGLISH_SCRIPT);
  const said = ask.lines.map(text).join(' ');
  expect(said).toMatch(/check your next decks and make the ones that are too hard easier\?$/);
  expect(said).not.toMatch(/\b(10|20) (words|cards)\b/);
  expect(ask.options!.map((o) => [o.key, o.text])).toEqual([['yes', 'Yes, please'], ['no', 'No, I like a challenge']]);
});
