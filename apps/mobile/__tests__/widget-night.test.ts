import { androidEntries } from '@/widgets/android-widget';
import { toTimeline } from '@/widgets/timeline';

// Hamid, 2026-12-03: "On the lock screen, the word is stuck for a while. […] you have to show the hard words in a
// loop: if it's 5 words, after showing the last word, come back to the first one."
// 1. The server's plan had no slots from 23:00 to 07:00. Now it has one every 30 minutes, day and night; a night slot
//    is not a look, so its look can be 0.
// 2. The plan covers 48 hours. The app repeats it after its end, so the words take turns for 7 days with no sync.
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));

const kai = { greeting: 'g', idle: 'i', thinking: 't', speaking: 's', celebrate: 'c' };
const HALF_HOUR = 30 * 60_000;
const HOUR = 2 * HALF_HOUR;
const DAY = 24 * HOUR;
const start = Date.parse('2026-12-03T19:30:00.000Z'); // 23:00 on a Tehran clock
// Slots as the server sends them: 5 words in turns, one every 30 minutes; the first 16 are night slots.
const slotsFrom = (from: number, count: number) => Array.from({ length: count }, (_, i) => ({ at: new Date(from + i * HALF_HOUR).toISOString(), cardId: `c${i % 5}`, word: `w${i % 5}`, translation: `t${i % 5}`, look: i < 16 ? 0 : 1 + (i % 5) }));
const planOf = (from: number, count: number) => ({ slots: slotsFrom(from, count), endsAt: new Date(from + count * HALF_HOUR).toISOString() });
const plan = planOf(start, 96); // 48 hours
const now = new Date(start + 14 * 60_000);
const shownAt = <E>(entries: E[], time: (e: E) => number, t: number) => entries.findLast((e) => time(e) <= t)!;

test('iPhone: a new word every 30 minutes for 7 days, with no hole, though the plan is 48 hours long', () => {
  const entries = toTimeline(plan, now, kai);
  const words = entries.slice(0, -1);
  expect(words).toHaveLength(7 * 48);
  expect(words.every((e) => e.props.kind === 'word')).toBe(true);
  for (let i = 1; i < words.length; i++) {
    expect(words[i]!.date.getTime() - words[i - 1]!.date.getTime()).toBe(HALF_HOUR);
    if (i % 96 !== 0) expect(words[i]!.props.word).not.toBe(words[i - 1]!.props.word); // where the plan starts again, its last and first word can be the same one
  }
});

test('after the plan’s last slot its first slot comes again: the same words in the same order, at the same time of day', () => {
  const entries = toTimeline(plan, now, kai);
  const at = (t: number) => shownAt(entries, (e) => e.date.getTime(), t).props;
  expect(at(start + 47.7 * HOUR).word).toBe('w0'); // the plan's last slot (slot 95)
  expect(at(start + 48.2 * HOUR)).toEqual(at(start + 0.2 * HOUR)); // the first again
  for (const hours of [0.2, 0.7, 9.2, 23.7, 30.2, 47.7]) {
    expect(at(start + (hours + 48) * HOUR)).toEqual(at(start + hours * HOUR)); // days 3 and 4 are days 1 and 2
    expect(at(start + (hours + 96) * HOUR)).toEqual(at(start + hours * HOUR)); // days 5 and 6 too
  }
  expect(at(start + 3 * DAY + 0.2 * HOUR).word).not.toBe(at(start + 3 * DAY + 0.7 * HOUR).word); // still changing 3 days later
});

test('after 7 days without the app the widget still shows a word (Hamid, 2026-12-23)', () => {
  const entries = toTimeline(plan, now, kai);
  expect(entries.at(-1)).toEqual({ date: new Date(start + 7 * DAY), props: expect.objectContaining({ kind: 'word' }) });
  expect(entries.every((e) => e.props.kind === 'word' && e.props.word)).toBe(true);
  expect(entries.at(-1)!.props.word).not.toBe(entries.at(-2)!.props.word);
});

test('a plan that starts inside a half hour (97 slots): its last 48 hours are repeated, with no hole and no slot twice', () => {
  const entries = toTimeline(planOf(start, 97), now, kai).slice(0, -1);
  expect(entries).toHaveLength(7 * 48);
  for (let i = 1; i < entries.length; i++) expect(entries[i]!.date.getTime() - entries[i - 1]!.date.getTime()).toBe(HALF_HOUR);
  expect(entries[97]!.props).toEqual(entries[1]!.props); // slot 1 comes after slot 96: 48 hours later, the same time of day
});

test('a plan shorter than a day is not repeated', () => {
  const entries = toTimeline(planOf(start, 10), now, kai);
  expect(entries).toHaveLength(11);
  expect(entries.at(-1)).toEqual({ date: new Date(start + 10 * HALF_HOUR), props: expect.objectContaining({ kind: 'word' }) });
});

test('one hard word stays for the 7 days; its look and Kai’s pose still change', () => {
  const one = { slots: Array.from({ length: 96 }, (_, i) => ({ at: new Date(start + i * HALF_HOUR).toISOString(), cardId: 'c1', word: 'w1', translation: 't1', look: 1 + (i % 5) })), endsAt: new Date(start + 2 * DAY).toISOString() };
  const entries = toTimeline(one, now, kai).slice(0, -1);
  expect(new Set(entries.map((e) => e.props.word))).toEqual(new Set(['w1']));
  expect(entries.slice(96, 101).map((e) => [e.props.look, e.props.kai])).toEqual([[1, 'g'], [2, 'i'], [3, 't'], [4, 's'], [5, 'c']]);
});

test('a night slot of a word with no look yet is still a word: no filled square, Kai rests, a tap opens that word', () => {
  expect(toTimeline(plan, now, kai)[0]!.props).toEqual({ kind: 'word', label: 'HARD WORD', word: 'w0', meaning: 't0', look: 0, kai: 'i', url: 'lockwords://review?first=c0' });
});

test('Android: the same entries, so the home screen widget also changes every 30 minutes for 7 days', () => {
  const entries = androidEntries(toTimeline(plan, now, kai));
  expect(entries).toHaveLength(7 * 48 + 1);
  expect(entries[0]).toMatchObject({ at: start, kind: 'word', word: 'w0', look: 0 });
  const at = (t: number) => shownAt(entries, (e) => e.at, t).word;
  expect([at(start + 0.2 * HOUR), at(start + 0.7 * HOUR), at(start + 2.7 * HOUR)]).toEqual(['w0', 'w1', 'w0']);
  expect(at(start + 48.2 * HOUR)).toBe('w0');
  expect(at(start + 5 * DAY + 0.2 * HOUR)).not.toBe(at(start + 5 * DAY + 0.7 * HOUR));
  expect(entries.at(-1)).toMatchObject({ at: start + 7 * DAY, kind: 'word' });
});
