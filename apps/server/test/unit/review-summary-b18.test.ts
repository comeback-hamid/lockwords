import { expect, test } from 'vitest';

import { todayNumbers, type TodayEvent } from '../../src/review/summary.js';

// Build 18, item 126 (Hamid, 2026-12-09, photo 6: "3 planted" on a round card): the server's count checked on a normal
// first round. The server was right; this test keeps it so. (That card's number is the app's own count of its round.)
const T0 = new Date('2026-12-09T05:30:00Z');
let n = 0;
const ev = (cardId: string, kind: TodayEvent['kind'], fresh: boolean, stage = 0): TodayEvent => ({ cardId, kind, at: new Date(T0.getTime() + n++ * 4000), stage, fresh, from: 0 });

test('a first round of 10 new words: Got it and Hard are planted, Too easy is not, its harder word is; checks add nothing', () => {
  const events = [
    ...['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ev(id, 'got_it', true)),
    ev('g', 'hard', true),
    ev('h', 'hard', true),
    ev('i', 'too_easy', true), // replaced: not planted
    ev('j', 'too_easy', true),
    ev('i2', 'got_it', true), // the harder words that took their place
    ev('j2', 'hard', true),
    ev('a', 'check_right', false, 1), // the practice checks of the same round: the word is counted once
    ev('g', 'check_wrong', false),
    ev('b', 'use_it', false, 1),
  ];
  const today = todayNumbers(events);
  expect(today.planted).toBe(10);
  expect(today.watered).toBe(0);
  expect(today.tooEasy).toBe(2);
  expect(today.words).toBe(12);
});

test('3 planted is right when 3 new words were met: the other words of the round were seen before', () => {
  const events = [ev('x', 'got_it', true), ev('y', 'hard', true), ev('z', 'got_it', true), ev('old1', 'got_it', false, 2), ev('old2', 'hard', false, 1), ev('k', 'too_easy', true)];
  expect(todayNumbers(events)).toMatchObject({ planted: 3, watered: 2, tooEasy: 1 });
});
