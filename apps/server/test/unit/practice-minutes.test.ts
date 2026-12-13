import { expect, test } from 'vitest';

import { withMore, type DayWord } from '../../src/notifications/words.js';
import { countedDays, DAILY_MINUTES, DEFAULT_MINUTES, goalSeconds, keptSeconds, minutesOf, RISE_SLACK_S } from '../../src/review/practice-time.js';

// b20-practice-minutes (Hamid, build 20): a daily minimum of practice minutes; the phone counts active seconds and the
// server keeps them; the streak counts days the goal was reached.
const at = (iso: string) => new Date(iso);

test('the goals are 2, 3 or 4 minutes; a learner with none saved has 4', () => {
  expect(DAILY_MINUTES).toEqual([2, 3, 4]);
  expect(DEFAULT_MINUTES).toBe(4);
  expect(minutesOf(null)).toBe(4);
  expect(minutesOf(undefined)).toBe(4);
  expect(minutesOf(2)).toBe(2);
  expect(goalSeconds(4)).toBe(240);
  expect(goalSeconds(2)).toBe(120);
});

test('kept seconds never go down', () => {
  const keptAt = at('2026-12-12T10:00:00Z');
  expect(keptSeconds({ kept: 150, keptAt, firstAt: null, sent: 90, now: at('2026-12-12T10:00:30Z') })).toBe(150);
  expect(keptSeconds({ kept: 90, keptAt, firstAt: null, sent: 150, now: at('2026-12-12T10:01:30Z') })).toBe(150);
});

test('a rise faster than real time (plus the slack) is cut', () => {
  expect(RISE_SLACK_S).toBe(60);
  // The first send of the day, 10 s after the day's first swipe: at most 10 + 60.
  expect(keptSeconds({ kept: null, keptAt: null, firstAt: at('2026-12-12T10:00:00Z'), sent: 600, now: at('2026-12-12T10:00:10Z') })).toBe(70);
  // 30 s after the last send: at most 30 + 60 more.
  expect(keptSeconds({ kept: 100, keptAt: at('2026-12-12T10:00:00Z'), firstAt: null, sent: 400, now: at('2026-12-12T10:00:30Z') })).toBe(190);
  // Nothing known about the day yet: the slack only.
  expect(keptSeconds({ kept: null, keptAt: null, firstAt: null, sent: 500, now: at('2026-12-12T10:00:00Z') })).toBe(60);
  // An honest send passes as it is.
  expect(keptSeconds({ kept: 100, keptAt: at('2026-12-12T10:00:00Z'), firstAt: null, sent: 130, now: at('2026-12-12T10:00:30Z') })).toBe(130);
});

test('a steady clock (Hamid 2026-12-13: it counts on every screen, sends every 30 s) is kept whole, never cut', () => {
  // The learner opens the app and stays active on other screens before the first swipe: no swipe yet today.
  const start = at('2026-12-12T10:00:00Z').getTime();
  let kept: number | null = null;
  let keptAt: Date | null = null;
  for (let s = 30; s <= 600; s += 30) {
    const now = new Date(start + s * 1000);
    kept = keptSeconds({ kept, keptAt, firstAt: null, sent: s, now });
    keptAt = now;
    expect(kept).toBe(s);
  }
});

test('counted days: a timed day counts only with the goal; a day with no time counts by its swipes', () => {
  const swipeDays = ['2026-12-12', '2026-12-11', '2026-12-10', '2026-12-09'];
  const practice = [
    { day: '2026-12-12', met: false }, // practiced 2 of 4 minutes: not counted
    { day: '2026-12-11', met: true },
    { day: '2026-12-08', met: true }, // a goal day with no swipe row (only practice answers): counted
  ];
  expect(countedDays(swipeDays, practice).sort()).toEqual(['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']);
  expect(countedDays(swipeDays, [])).toEqual(swipeDays); // an old app: every swipe day counts, as before
});

const day = (n: number, id: string): DayWord => ({ day: `2026-12-1${n}`, cardId: id, word: `w-${id}`, translation: `t-${id}`, kind: 'hard' });

test('more words: up to 2 per day, never a word used in the 7 days', () => {
  const days = [day(0, 'a'), day(1, 'b'), day(2, 'c')];
  const pool = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => ({ id, word: `w-${id}` }));
  const out = withMore(days, pool);
  expect(out.map((d) => d.cardId)).toEqual(['a', 'b', 'c']);
  expect(out.map((d) => d.more.map((m) => m.cardId))).toEqual([['d', 'e'], ['f', 'g'], ['h']]);
  expect(out[0]!.more[0]).toEqual({ cardId: 'd', word: 'w-d' });
  const all = out.flatMap((d) => [d.cardId, ...d.more.map((m) => m.cardId)]);
  expect(new Set(all).size).toBe(all.length);
});

test('more words: too few words leave every day its own word and short or empty lists', () => {
  const days = [day(0, 'a'), day(1, 'b')];
  const out = withMore(days, [{ id: 'a', word: 'w-a' }, { id: 'b', word: 'w-b' }]);
  expect(out.map((d) => [d.cardId, d.more.length])).toEqual([['a', 0], ['b', 0]]);
});

test('more words with the real day picks: no word twice in the 7 days', async () => {
  const { dayWords, wordPool } = await import('../../src/notifications/words.js');
  const hard = [1, 2, 3, 4, 5, 6].map((n) => ({ id: `h${n}`, word: `hard${n}`, translation: 't', missedAt: new Date(`2026-12-0${n}T10:00:00Z`) }));
  const next = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ id: `n${n}`, word: `next${n}`, translation: 't', band: 'at_level' }));
  const out = withMore(dayWords({ hard, next, now: new Date('2026-12-09T12:00:00Z'), timeZone: 'UTC' }), wordPool(hard, next));
  expect(out).toHaveLength(7);
  const all = out.flatMap((d) => [d.cardId, ...d.more.map((m) => m.cardId)]);
  expect(all).toHaveLength(16); // 7 days' words and the 9 left over (2, 2, 2, 2, 1)
  expect(new Set(all).size).toBe(16);
});

test('Kai’s onboarding prompt names the daily minimum when it is known', async () => {
  const { onboardingPrompt } = await import('../../src/kai/onboarding.js');
  const learner = { learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate' as const, knownWords: 1800, cefr: 'B1', goal: 'work' as const, goalOther: null, exam: null, wordsPerDay: 10, name: 'Maya', occupation: null, targetDate: null, targetNote: null, firstWords: null };
  expect(onboardingPrompt({ learner, turns: [], today: '2026-12-12', dailyMinutes: 3 }).prompt).toContain('They promised to practice at least 3 minutes a day.');
  expect(onboardingPrompt({ learner, turns: [], today: '2026-12-12', dailyMinutes: 3 }).prompt).not.toContain('new words a day');
  expect(onboardingPrompt({ learner, turns: [], today: '2026-12-12' }).prompt).toContain('They want 10 new words a day.'); // an older caller
});
