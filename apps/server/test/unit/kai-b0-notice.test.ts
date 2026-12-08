import { expect, test } from 'vitest';

import { decide, flow2Lines, signOf, WINDOW, type NoticeRow, type Swipe } from '../../src/kai/notice.js';
import { ENGLISH_SCRIPT } from '../../src/kai/script.js';

// V3 batch 0 (Hamid, 2026-12-08, feedback F23–F25): too easy / too hard.
// - Kai speaks after round 1 (10 words), friendlier, about "the next 10 cards" (never "10 words" or "20 words").
// - Too easy: Kai tells she is watching and will adjust; the button is casual ("Cool, I'll keep swiping").
// - Too hard: Kai asks if she should make it easier, like too easy.
// - The plan never changes: only the next cards.
const T0 = new Date('2026-12-08T10:00:00Z');
const at = (i: number) => new Date(T0.getTime() + i * 1000);
const swipes = (tooEasy: number, hard: number, total = WINDOW): Swipe[] => Array.from({ length: total }, (_, i) => ({ kind: i < tooEasy ? 'too_easy' : i < tooEasy + hard ? 'hard' : 'got_it', at: at(i + 1) }));
const row = (over: Partial<NoticeRow>): NoticeRow => ({ id: 'n1', userId: 'u1', kind: 'easy', step: 1, state: 'watching', countFrom: T0, quietUntil: null, planChangeId: null, flow: 2, ...over });

test('one round: the count is 10 new words, so Kai can speak after round 1', () => {
  expect(WINDOW).toBe(10);
  expect(signOf(swipes(4, 0))).toBe('easy');
  expect(signOf(swipes(3, 0))).toBeNull();
  expect(signOf(swipes(0, 5))).toBe('hard');
  expect(signOf(swipes(0, 4))).toBeNull();
  expect(decide(null, swipes(4, 0), T0)).toEqual({ do: 'ask', kind: 'easy', countFrom: at(10) });
});

test('the plan never changes: after the next 10 cards the watch just ends', () => {
  expect(decide(row({}), swipes(10, 0), T0)).toMatchObject({ do: 'done' });
  expect(decide(row({ kind: 'hard' }), swipes(0, 10), T0)).toMatchObject({ do: 'done' });
  expect(decide(row({ flow: 1 }), swipes(10, 0), T0)).toMatchObject({ do: 'done' });
  expect(decide(row({}), swipes(0, 0), T0)).toEqual({ do: 'forget', countFrom: at(10) });
  expect(decide(row({}), swipes(10, 0, 9), T0)).toEqual({ do: 'nothing' });
});

const text = (l: { text: string }) => l.text;
test('too easy: a friendly line about the next 10 cards, and one casual button', () => {
  const tell = flow2Lines('easy', 'tell', ENGLISH_SCRIPT, ENGLISH_SCRIPT);
  const said = tell.lines.map(text).join(' ');
  expect(said).toMatch(/next \*\*10 cards\*\*/);
  expect(said).not.toMatch(/\b(10|20) words\b/);
  expect(said).not.toMatch(/plan|decks/i);
  expect(tell.options).toEqual([{ key: 'ok', text: 'Cool, I’ll keep swiping 👍' }]);
});

test('too hard: Kai asks to make the next 10 cards easier, with yes and no', () => {
  const ask = flow2Lines('hard', 'tell', ENGLISH_SCRIPT, ENGLISH_SCRIPT);
  const said = ask.lines.map(text).join(' ');
  expect(said).toMatch(/next \*\*10 cards\*\*/);
  expect(said).toMatch(/\?$/);
  expect(said).not.toMatch(/plan|decks/i);
  expect(ask.options!.map((o) => o.key)).toEqual(['yes', 'no']);
});
