import { expect, test } from 'vitest';

import { countPassed, emptyState, makePlan, type HardWord, type WidgetState } from '../../src/widget/plan.js';

// Hamid, 2026-12-03: "On the lock screen, the word is stuck for a while. […] you have to show the hard words in a
// loop: if it's 5 words, after showing the last word, come back to the first one."
// What was wrong: from 23:00 to 07:00 the plan had no slot, so one word stayed on the widget for 8 hours.
// The rule now: at night the hard words still take turns every 30 minutes. A night turn is not a look.
const HALF_HOUR = 30 * 60_000;
const ZONE = 'Europe/London'; // November: the same as UTC
const at = (iso: string) => new Date(iso);
const word = (n: number, looks = 0): HardWord => ({ cardId: `c${n}`, word: `w${n}`, translation: `t${n}`, createdAt: at(`2026-11-0${n}T00:00:00Z`), looks });
const five = () => [1, 2, 3, 4, 5].map((n) => word(n));
const hourOf = (d: Date) => d.getUTCHours();
const isNight = (s: { at: Date }) => hourOf(s.at) >= 23 || hourOf(s.at) < 7;

test('the plan has no hole: one slot every 30 minutes, day and night, from the half hour we are in', () => {
  const plan = makePlan(five(), at('2026-11-25T09:10:00Z'), ZONE);
  expect(plan.slots[0]!.at).toEqual(at('2026-11-25T09:00:00Z'));
  for (let i = 1; i < plan.slots.length; i++) expect(plan.slots[i]!.at.getTime() - plan.slots[i - 1]!.at.getTime()).toBe(HALF_HOUR);
  expect(plan.slots.some(isNight)).toBe(true);
  expect(plan.endsAt).toEqual(plan.slots.at(-1)!.end);
});

test('5 hard words: the word changes with every slot, also at night and on the next day, and no word is left out', () => {
  const plan = makePlan(five(), at('2026-11-25T09:10:00Z'), ZONE);
  for (let i = 1; i < plan.slots.length; i++) expect(plan.slots[i]!.cardId, `slot ${i}`).not.toBe(plan.slots[i - 1]!.cardId);
  const night = plan.slots.filter(isNight);
  expect(new Set(night.map((s) => s.cardId)).size).toBe(5);
  const nextDay = plan.slots.filter((s) => s.at.getTime() >= at('2026-11-26T07:00:00Z').getTime() && !isNight(s));
  expect(new Set(nextDay.map((s) => s.cardId)).size).toBe(5);
});

test('5 hard words: after the last word the first one comes back, lap after lap', () => {
  const plan = makePlan(five(), at('2026-11-25T07:00:00Z'), ZONE);
  const day = plan.slots.filter((s) => !isNight(s));
  expect(day.slice(0, 6).map((s) => s.cardId)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c1']);
  expect(day[24]).toMatchObject({ cardId: 'c5', look: 5 }); // the last word had its last look
  expect(day[25]).toMatchObject({ cardId: 'c1', look: 1, newLap: true }); // back to the first
  expect(day[50]).toMatchObject({ cardId: 'c1', look: 1, newLap: true }); // and again
});

// Hamid's own case, from the kept plan on the server: his phone's clock said 23:14 when the app last got a plan.
test('a plan made at 23:14 on the learner’s clock changes the word at 23:30, not at 07:00', () => {
  const plan = makePlan(five(), at('2026-12-03T19:44:00Z'), 'Asia/Tehran');
  expect(plan.slots[0]!.at).toEqual(at('2026-12-03T19:30:00Z'));
  expect(plan.slots[1]!.at).toEqual(at('2026-12-03T20:00:00Z'));
  expect(plan.slots[1]!.cardId).not.toBe(plan.slots[0]!.cardId);
});

test('a night turn is not a look: the looks go on in the morning where they stopped', () => {
  const plan = makePlan(five(), at('2026-11-25T21:00:00Z'), ZONE);
  // 21:00 to 23:00 are 4 day slots: c1 to c4 get look 1.
  expect(plan.slots.slice(0, 4).map((s) => [s.cardId, s.look])).toEqual([['c1', 1], ['c2', 1], ['c3', 1], ['c4', 1]]);
  const night = plan.slots.slice(4, 20);
  expect(night.every((s) => isNight(s) && s.night === true)).toBe(true);
  expect(night.every((s) => s.look === (s.cardId === 'c5' ? 0 : 1))).toBe(true); // the look the word has, not one more
  expect(plan.slots[20]).toMatchObject({ at: at('2026-11-26T07:00:00Z'), cardId: 'c5', look: 1 }); // the day goes on with c5
  expect(plan.slots[20]!.night).toBeUndefined();
  expect(plan.slots[21]).toMatchObject({ cardId: 'c1', look: 2 });
});

test('the word before the morning is not the morning’s word', () => {
  for (const count of [2, 3, 4, 5]) {
    const plan = makePlan([1, 2, 3, 4, 5].slice(0, count).map((n) => word(n)), at('2026-11-25T21:00:00Z'), ZONE);
    const morning = plan.slots.findIndex((s, i) => i > 0 && !isNight(s));
    expect(plan.slots[morning - 1]!.cardId, `${count} words`).not.toBe(plan.slots[morning]!.cardId);
  }
});

test('passed night slots count no look', () => {
  const state: WidgetState = {
    slots: [
      { at: at('2026-11-25T22:30:00Z'), end: at('2026-11-25T23:00:00Z'), cardId: 'c1' },
      { at: at('2026-11-25T23:00:00Z'), end: at('2026-11-25T23:30:00Z'), cardId: 'c2', night: true },
      { at: at('2026-11-25T23:30:00Z'), end: at('2026-11-26T00:00:00Z'), cardId: 'c1', night: true },
    ],
    looks: {},
    countedUntil: at('2026-11-25T22:30:00Z'),
  };
  expect(countPassed(state, at('2026-11-26T06:00:00Z')).looks).toEqual({ c1: 1 });
});

test('the plan made again in the night keeps the looks and shows a word at once', () => {
  let state: WidgetState = emptyState(at('2026-11-25T22:00:00Z'));
  const words = five();
  const first = makePlan(words, at('2026-11-25T22:00:00Z'), ZONE);
  state = { ...state, slots: first.slots };
  const now = at('2026-11-26T02:10:00Z');
  state = countPassed(state, now);
  expect(state.looks).toEqual({ c1: 1, c2: 1 }); // 22:00 and 22:30 only
  const again = makePlan(words.map((w) => ({ ...w, looks: state.looks[w.cardId] ?? 0 })), now, ZONE);
  expect(again.slots[0]).toMatchObject({ at: at('2026-11-26T02:00:00Z'), night: true });
  expect(again.slots.find((s) => !s.night)).toMatchObject({ at: at('2026-11-26T07:00:00Z'), cardId: 'c3', look: 1 });
});

test('one hard word stays, day and night; its look goes 1 to 5 and starts again', () => {
  const plan = makePlan([word(1)], at('2026-11-25T21:00:00Z'), ZONE);
  expect(new Set(plan.slots.map((s) => s.cardId))).toEqual(new Set(['c1']));
  expect(plan.slots.filter((s) => !s.night).slice(0, 7).map((s) => s.look)).toEqual([1, 2, 3, 4, 5, 1, 2]);
});

test('every word had its 5 looks when the night starts: the words still take turns, and the new lap starts in the morning', () => {
  const plan = makePlan([word(1, 5), word(2, 5), word(3, 5)], at('2026-11-25T23:10:00Z'), ZONE);
  const night = plan.slots.filter((s) => s.night).slice(0, 16);
  expect(new Set(night.map((s) => s.cardId)).size).toBe(3);
  expect(night.every((s) => s.look === 5 && s.newLap === undefined)).toBe(true);
  expect(plan.slots.find((s) => !s.night)).toMatchObject({ at: at('2026-11-26T07:00:00Z'), cardId: 'c1', look: 1, newLap: true });
});
