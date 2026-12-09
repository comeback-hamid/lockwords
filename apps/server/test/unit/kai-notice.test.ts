import { expect, test } from 'vitest';

import { changedLines, decide, noticeLines, signOf, type NoticeRow, type Swipe } from '../../src/kai/notice.js';
import { ENGLISH_SCRIPT, goodScript, SCRIPT_KEYS } from '../../src/kai/script.js';

// Kai notices that the new words are too easy or too hard (docs/v2/round-2.md 7). The pure parts.
const T0 = new Date('2026-12-03T10:00:00Z');
const at = (i: number) => new Date(T0.getTime() + i * 1000);
// A window of swipes on new words: so many Too easy, so many Hard, the rest Got it.
const swipes = (tooEasy: number, hard: number, total = 20, from = 0): Swipe[] =>
  Array.from({ length: total }, (_, i) => ({ kind: i < tooEasy ? 'too_easy' : i < tooEasy + hard ? 'hard' : 'got_it', at: at(from + i + 1) }));
const row = (over: Partial<NoticeRow>): NoticeRow => ({ id: 'n1', userId: 'u1', kind: 'easy', step: 1, state: 'closed', countFrom: T0, quietUntil: null, planChangeId: null, ...over });
const DAY = 86_400_000;

// Batch 0 (Hamid, 2026-12-08): the window is one round, 10 new words (it was 20; the numbers below were halved).
test('the signs: 4 or more of 10 Too easy = easy; 5 or more of 10 Hard = hard', () => {
  expect(signOf(swipes(4, 0, 10))).toBe('easy');
  expect(signOf(swipes(3, 0, 10))).toBe(null);
  expect(signOf(swipes(0, 5, 10))).toBe('hard');
  expect(signOf(swipes(0, 4, 10))).toBe(null);
  expect(signOf(swipes(4, 5, 10))).toBe('hard'); // both: the bigger one
  expect(signOf(swipes(5, 5, 10))).toBe('hard');
  expect(signOf([{ kind: 'known', at: at(1) }, ...swipes(3, 0, 9)])).toBe('easy'); // the V1 name of Too easy
});

// Build 18 (Hamid, 2026-12-09, item 115): 20 swipes are needed again, and the last 20 count (not a fixed block of 10).
// The numbers of 10 above are the watch's now; the full rule is in kai-b18-notice.test.ts.
test('step 1: after 20 new words with a sign Kai asks; before that, or with no sign, nothing', () => {
  expect(decide(null, swipes(8, 0, 19), T0)).toEqual({ do: 'nothing' });
  expect(decide(null, swipes(8, 0, 20), T0)).toEqual({ do: 'ask', kind: 'easy', countFrom: at(20) });
  expect(decide(null, swipes(0, 12, 20), T0)).toEqual({ do: 'ask', kind: 'hard', countFrom: at(20) });
  expect(decide(null, swipes(2, 2, 20), T0)).toEqual({ do: 'nothing' });
  // The last 20 count. 20 easy ones, then 20 normal ones: no sign any more.
  expect(decide(null, [...swipes(10, 0, 20), ...swipes(0, 0, 20, 20)], T0)).toEqual({ do: 'nothing' });
  expect(decide(null, [...swipes(0, 0, 20), ...swipes(8, 0, 20, 20)], T0)).toEqual({ do: 'ask', kind: 'easy', countFrom: at(40) });
});

test('while Kai asks or tells, nothing new starts', () => {
  expect(decide(row({ state: 'open' }), swipes(20, 0), T0)).toEqual({ do: 'nothing' });
  expect(decide(row({ state: 'ready', step: 2 }), swipes(20, 0), T0)).toEqual({ do: 'nothing' });
  expect(decide(row({ state: 'changing', step: 2 }), swipes(20, 0), T0)).toEqual({ do: 'nothing' });
});

test('after a no or a change Kai is quiet for 7 days', () => {
  const quiet = row({ state: 'closed', quietUntil: new Date(T0.getTime() + 7 * DAY) });
  expect(decide(quiet, swipes(20, 0), new Date(T0.getTime() + 6 * DAY))).toEqual({ do: 'nothing' });
  expect(decide(quiet, swipes(20, 0), new Date(T0.getTime() + 7 * DAY))).toEqual({ do: 'ask', kind: 'easy', countFrom: at(20) });
});

// Batch 0 (Hamid, 2026-12-08): the plan never changes. After the next 10 cards the watch just ends.
test('after a yes: the next 10 cards. The same sign: the watch ends, no plan change. The sign is gone: the count starts again', () => {
  const watching = row({ state: 'watching', kind: 'easy' });
  expect(decide(watching, swipes(10, 0, 9), T0)).toEqual({ do: 'nothing' });
  expect(decide(watching, swipes(4, 0, 10), T0)).toEqual({ do: 'done', countFrom: at(10) });
  expect(decide(watching, swipes(1, 0, 10), T0)).toEqual({ do: 'forget', countFrom: at(10) });
  expect(decide(watching, swipes(0, 6, 10), T0)).toEqual({ do: 'forget', countFrom: at(10) }); // another sign is not "still easy"
  expect(decide(row({ state: 'watching', kind: 'hard' }), swipes(0, 5, 10), T0)).toEqual({ do: 'done', countFrom: at(10) });
});

test("Kai's fixed lines are keys of the Kai script, with a translation under them when the learner has another language", () => {
  const es = Object.fromEntries(SCRIPT_KEYS.map((k) => [k, `es ${ENGLISH_SCRIPT[k]}`]));
  expect(goodScript(es)).toBe(true);
  const asked = noticeLines('easy', 1, ENGLISH_SCRIPT, es);
  expect(asked.lines).toEqual([{ text: 'I feel these words are **easy** for you. Is that right?', translation: 'es I feel these words are **easy** for you. Is that right?' }]);
  expect(asked.options).toEqual([
    { key: 'yes', text: 'Yes, too easy', translation: 'es Yes, too easy' },
    { key: 'no', text: 'No, they’re fine', translation: 'es No, they’re fine' },
  ]);
  expect(asked.yes).toEqual([{ text: 'OK. I’ll watch your next **20** words. If they are still easy, I’ll change your decks to match your level.', translation: expect.stringMatching(/^es OK/) }]);
  expect(asked.no).toEqual([{ text: 'OK, we keep going.', translation: 'es OK, we keep going.' }]);
  const hard = noticeLines('hard', 1, ENGLISH_SCRIPT, ENGLISH_SCRIPT);
  expect(hard.lines).toEqual([{ text: 'I feel these words are **hard** for you. Is that right?' }]); // the same language: no translation
  expect(hard.options!.map((o) => o.text)).toEqual(['Yes, too hard', 'No, they’re fine']);
  expect(hard.yes[0]!.text).toContain('still hard');
  // Step 2 has no options: the app draws the "What changed" card and "Show my plan".
  const told = noticeLines('easy', 2, ENGLISH_SCRIPT, es);
  expect(told.lines).toHaveLength(1);
  expect(told.lines[0]!.text).toContain('**easy**');
  expect(told.options).toBeUndefined();
});

test('the lines of the "What changed" card', () => {
  const summary = { added: ['Cooking at home'], harder: ['a', 'b', 'c'], changed: ['d'], removed: ['Travel problems'] };
  expect(changedLines('easy', summary, ENGLISH_SCRIPT)).toEqual(['New deck: Cooking at home', 'Decks one step harder: **3**', 'Decks with other words: **1**', 'Removed: Travel problems']);
  // Too hard: the decks whose words changed are the easier ones.
  expect(changedLines('hard', { added: [], harder: [], changed: ['a', 'b'], removed: [] }, ENGLISH_SCRIPT)).toEqual(['Decks that are easier now: **2**']);
});
