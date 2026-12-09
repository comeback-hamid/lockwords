import { HOUR, localDay, mayAsk, planFor, QUIET, roundEnded, START, type DayWord } from '@/notifications/rules';

// The daily "Do you remember this word?" notification (feedback item 121, docs/product.md 7.4): the phone's rules.
const word = (day: string, n = 1): DayWord => ({ day, cardId: `c${n}`, word: `w${n}`, translation: `t${n}`, kind: 'hard' });
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min); // the phone's own clock
const week = ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15'].map((day, i) => word(day, i + 1));

test('the hour is 19:00, far from the quiet hours (22:00 to 08:00)', () => {
  expect(HOUR).toBe(19);
  expect(HOUR).toBeGreaterThanOrEqual(QUIET.to);
  expect(HOUR).toBeLessThan(QUIET.from);
});

test('one notification a day at 19:00 on the phone’s clock, 7 at most', () => {
  const out = planFor(week, at(2026, 12, 9, 10), null);
  expect(out).toHaveLength(7);
  expect(out[0]).toEqual({ cardId: 'c1', word: 'w1', at: at(2026, 12, 9, 19) });
  expect(out[6]!.at).toEqual(at(2026, 12, 15, 19));
  expect(planFor([...week, word('2026-12-16', 8), word('2026-12-17', 9)], at(2026, 12, 9, 10), null)).toHaveLength(7);
});

test('a day never gets two, whatever the server sends', () => {
  const out = planFor([word('2026-12-10', 1), word('2026-12-10', 2), word('2026-12-11', 3)], at(2026, 12, 9, 10), null);
  expect(out.map((p) => p.cardId)).toEqual(['c1', 'c3']);
});

test('today is left out when 19:00 has passed, and days before today too', () => {
  expect(planFor(week, at(2026, 12, 9, 19, 0), null)[0]!.cardId).toBe('c2');
  expect(planFor(week, at(2026, 12, 9, 18, 59), null)[0]!.cardId).toBe('c1');
  expect(planFor([word('2026-12-01'), word('not-a-day', 2)], at(2026, 12, 9, 10), null)).toEqual([]);
});

test('a learner who finished a round today gets none today', () => {
  const out = planFor(week, at(2026, 12, 9, 10), '2026-12-09');
  expect(out.map((p) => p.cardId)).toEqual(['c2', 'c3', 'c4', 'c5', 'c6', 'c7']);
  // A round of yesterday does not stop today's.
  expect(planFor(week, at(2026, 12, 9, 10), '2026-12-08')[0]!.cardId).toBe('c1');
});

test('the day on the phone’s clock', () => {
  expect(localDay(at(2026, 12, 9, 23, 59))).toBe('2026-12-09');
  expect(localDay(at(2026, 1, 5, 0, 0))).toBe('2026-01-05');
});

test('a finished round is counted, with its day', () => {
  const one = roundEnded(START, '2026-12-09');
  expect(one).toEqual({ firstDay: '2026-12-09', rounds: 1, asked: false, on: false, doneDay: '2026-12-09' });
  expect(roundEnded(one, '2026-12-11')).toMatchObject({ firstDay: '2026-12-09', rounds: 2, doneDay: '2026-12-11' });
});

test('we ask for reminders after the 2nd finished round, or after a round on a later day; never after the very first', () => {
  const first = roundEnded(START, '2026-12-09');
  expect(mayAsk(START, '2026-12-09')).toBe(false); // nothing finished: never on first open
  expect(mayAsk(first, '2026-12-09')).toBe(false); // the first round (the Day 1 card)
  expect(mayAsk(roundEnded(first, '2026-12-09'), '2026-12-09')).toBe(true); // the 2nd round
  expect(mayAsk({ ...first, doneDay: '2026-12-10' }, '2026-12-10')).toBe(true); // a later day
  expect(mayAsk(first, '2026-12-10')).toBe(false); // a later day, but no round finished on it yet
});

test('we ask once: never again after an answer, and never when reminders are on', () => {
  const two = roundEnded(roundEnded(START, '2026-12-09'), '2026-12-09');
  expect(mayAsk({ ...two, asked: true }, '2026-12-09')).toBe(false);
  expect(mayAsk({ ...two, on: true }, '2026-12-09')).toBe(false);
});
