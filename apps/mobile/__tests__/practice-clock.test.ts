import { GAP_MS, advance, newClock, run, seconds, stop, touched } from '@/practice/clock';

// b20-practice-minutes (specs/review/mobile, "Active time only"): the clock counts only while the practice screen is on
// screen, the app is in front, and the learner touched the screen in the last 20 seconds. A longer gap counts as 20 s.
const S = 1000;

test('it counts the time between touches while running', () => {
  let c = run(newClock(), 0);
  c = touched(c, 5 * S);
  c = touched(c, 12 * S);
  expect(seconds(advance(c, 15 * S))).toBe(15);
});

test('a gap with no touch counts 20 seconds, then the clock stands still', () => {
  let c = run(newClock(), 0);
  expect(seconds(advance(c, 19 * S))).toBe(19);
  c = advance(c, 30 * S);
  expect(seconds(c)).toBe(GAP_MS / S);
  c = touched(c, 45 * S); // the swipe after 45 s: still 20 s
  expect(seconds(c)).toBe(20);
  expect(seconds(advance(c, 50 * S))).toBe(25);
});

test('ticks every second give the same count as one look at the end', () => {
  let c = run(newClock(), 0);
  for (let t = 1; t <= 45; t++) c = advance(c, t * S);
  expect(seconds(c)).toBe(20);
});

test('stopped (the app in the background, another tab): nothing counts until it runs again', () => {
  let c = run(newClock(70 * S), 0);
  c = stop(c, 0);
  c = advance(c, 300 * S);
  expect(seconds(c)).toBe(70);
  c = run(c, 300 * S);
  expect(seconds(advance(c, 305 * S))).toBe(75);
});

test('a touch while stopped does not count', () => {
  let c = stop(run(newClock(), 0), 2 * S);
  c = touched(c, 10 * S);
  expect(seconds(advance(c, 12 * S))).toBe(2);
});
