import { IDLE_MS, advance, newClock, run, seconds, stop, touched } from '@/practice/clock';

// b20-practice-minutes (specs/review/mobile, "Active time only"); Hamid 2026-12-13: the clock counts while the app is in
// front and the learner touched the screen a short time ago: 10 seconds at first, 30 since Hamid, 2026-12-23. A longer
// gap counts as 30 s.
const S = 1000;

test('it counts the time between touches while running', () => {
  let c = run(newClock(), 0);
  c = touched(c, 5 * S);
  c = touched(c, 12 * S);
  expect(seconds(advance(c, 15 * S))).toBe(15);
});

test('a gap with no touch counts 30 seconds, then the clock stands still', () => {
  let c = run(newClock(), 0);
  expect(seconds(advance(c, 29 * S))).toBe(29);
  c = advance(c, 60 * S);
  expect(seconds(c)).toBe(IDLE_MS / S);
  c = touched(c, 75 * S); // the swipe after 75 s: still 30 s
  expect(seconds(c)).toBe(30);
  expect(seconds(advance(c, 80 * S))).toBe(35);
});

test('ticks every second give the same count as one look at the end', () => {
  let c = run(newClock(), 0);
  for (let t = 1; t <= 45; t++) c = advance(c, t * S);
  expect(seconds(c)).toBe(30);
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
