import { expect, test } from 'vitest';

import { createKaiNotices, decide, EASY_MIN, HARD_MAX_FOR_EASY, HARD_MIN, MAX_AGE_MS, QUIET_MS, signOf, WATCH, WINDOW, type NoticeRow, type NoticeStore, type Swipe } from '../../src/kai/notice.js';

// Build 18, item 115 (Hamid, 2026-12-09): "only ask when the swipes clearly show it (mostly right/up = too easy;
// mostly left = too hard) ... real data and enough of it. Hamid rarely swiped up but was asked anyway."
// The rule now: the last 20 swipes on new words. Too easy = 8 or more Too easy and at most 2 Hard. Too hard = 10 or
// more Hard. Never before 20 swipes, never from swipes older than 14 days or made in a quiet time, never twice in 7 days.
const T0 = new Date('2026-12-09T10:00:00Z');
const DAY = 86_400_000;
const at = (i: number, from = T0) => new Date(from.getTime() + i * 1000);
const swipes = (tooEasy: number, hard: number, total = WINDOW, from = T0): Swipe[] => Array.from({ length: total }, (_, i) => ({ kind: i < tooEasy ? 'too_easy' : i < tooEasy + hard ? 'hard' : 'got_it', at: at(i + 1, from) }));
const row = (over: Partial<NoticeRow>): NoticeRow => ({ id: 'n1', userId: 'u1', kind: 'easy', step: 1, state: 'closed', countFrom: T0, quietUntil: null, planChangeId: null, flow: 2, ...over });

test('the numbers: 20 swipes on new words; 8 Too easy with at most 2 Hard; 10 Hard', () => {
  expect([WINDOW, EASY_MIN, HARD_MAX_FOR_EASY, HARD_MIN, WATCH]).toEqual([20, 8, 2, 10, 10]);
});

test('Got it alone never asks: it is the normal case', () => {
  expect(signOf(swipes(0, 0))).toBeNull();
  expect(decide(null, swipes(0, 0), T0)).toEqual({ do: 'nothing' });
  expect(decide(null, swipes(0, 0, 200), T0)).toEqual({ do: 'nothing' });
});

test('too easy needs clear swipes: 8 of the 20 Too easy, and almost no Hard', () => {
  expect(signOf(swipes(7, 0))).toBeNull(); // "rarely swiped up": no question
  expect(signOf(swipes(8, 0))).toBe('easy');
  expect(signOf(swipes(8, 2))).toBe('easy');
  expect(signOf(swipes(8, 3))).toBeNull(); // mixed: some too easy, some hard. Not clear
  expect(signOf(swipes(20, 0))).toBe('easy');
});

test('too hard needs half of the 20 Hard', () => {
  expect(signOf(swipes(0, 9))).toBeNull();
  expect(signOf(swipes(0, 10))).toBe('hard');
  expect(signOf(swipes(8, 10))).toBe('hard');
});

test('never before 20 swipes on new words (it was 10: one round with 4 swipes up asked)', () => {
  expect(decide(null, swipes(4, 0, 10), T0)).toEqual({ do: 'nothing' });
  expect(decide(null, swipes(10, 0, 10), T0)).toEqual({ do: 'nothing' });
  expect(decide(null, swipes(19, 0, 19), T0)).toEqual({ do: 'nothing' });
  expect(decide(null, swipes(0, 19, 19), T0)).toEqual({ do: 'nothing' });
  expect(decide(null, swipes(8, 0, 20), T0)).toEqual({ do: 'ask', kind: 'easy', countFrom: at(20) });
});

test('the last 20 count, not an older block: a sign that the newest swipes do not show is gone', () => {
  // The fault of build 17: the count was the newest FULL block of 10. With 15 swipes that was swipes 1 to 10, however
  // old, and the 5 newest ones were not looked at.
  const old = swipes(8, 0, 20);
  const fine = swipes(0, 0, 13, at(100));
  expect(decide(null, [...old, ...fine], T0)).toEqual({ do: 'nothing' }); // the last 20: 7 old ones (Got it) + 13 fine ones
  const easyNow = swipes(8, 0, 20, at(100));
  expect(decide(null, [...swipes(0, 0, 7), ...easyNow], T0)).toEqual({ do: 'ask', kind: 'easy', countFrom: at(20, at(100)) });
});

// ---- the service: which swipes are read, and how often Kai may speak ----
function setUp(latest: NoticeRow | null, now: Date) {
  const asked: (Date | null)[] = [];
  const moves: { to: string; patch: { countFrom?: Date; quietUntil?: Date | null } }[] = [];
  const opened: unknown[] = [];
  let list: Swipe[] = [];
  const store: NoticeStore = {
    latest: async () => latest,
    get: async () => latest,
    swipes: async (_userId, after) => (asked.push(after), list.filter((s) => !after || s.at > after)),
    open: async (r) => void opened.push(r),
    move: async (_id, _from, to, patch) => (moves.push({ to, patch }), true),
    startChange: async () => null,
  };
  const notices = createKaiNotices({ store, script: async () => ({}), languages: async () => ({ learningLanguage: 'en', nativeLanguage: 'fa' }), now: () => now });
  return { notices, asked, moves, opened, give: (s: Swipe[]) => (list = s) };
}

test('old swipes never count: only the last 14 days are read', async () => {
  expect(MAX_AGE_MS).toBe(14 * DAY);
  const now = new Date(T0.getTime() + 30 * DAY);
  const s = setUp(null, now);
  // 12 Too easy swipes a month ago (an old build, other words), 8 Got it today.
  s.give([...swipes(12, 0, 12, T0), ...swipes(0, 0, 8, new Date(now.getTime() - 3600_000))]);
  await s.notices.check('u1');
  expect(s.asked).toEqual([new Date(now.getTime() - MAX_AGE_MS)]);
  expect(s.opened).toEqual([]);
});

test('swipes made in a quiet time never count: after 7 quiet days the count starts fresh', async () => {
  const closedAt = T0;
  const quietUntil = new Date(closedAt.getTime() + QUIET_MS);
  const now = new Date(quietUntil.getTime() + 3600_000);
  const s = setUp(row({ countFrom: closedAt, quietUntil }), now);
  // 20 swipes in the quiet week with a clear sign, 3 Got it after it.
  s.give([...swipes(10, 0, 20, at(60, closedAt)), ...swipes(0, 0, 3, at(1, quietUntil))]);
  await s.notices.check('u1');
  expect(s.asked).toEqual([quietUntil]);
  expect(s.opened).toEqual([]);
});

test('never twice in a short time: when the watch ends Kai is quiet for 7 days, with the sign still there or gone', async () => {
  for (const next of [swipes(10, 0, WATCH, at(10)), swipes(0, 0, WATCH, at(10))]) {
    const s = setUp(row({ state: 'watching', countFrom: T0 }), at(500));
    s.give(next);
    await s.notices.check('u1');
    expect(s.moves).toEqual([{ to: 'closed', patch: { countFrom: at(500), quietUntil: new Date(at(500).getTime() + QUIET_MS) } }]);
  }
});

test('a clear sign in fresh swipes still asks', async () => {
  const s = setUp(null, at(1000));
  s.give(swipes(0, 12));
  await s.notices.check('u1');
  expect(s.opened).toEqual([{ userId: 'u1', kind: 'hard', countFrom: at(20) }]);
});
