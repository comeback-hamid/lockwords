import { expect, test } from 'vitest';

import { devClock, devClockRoutes } from '../../src/routes/dev-clock.js';

// A Maestro flow checks "the next day" on the local stack: it moves the review clock forward and back again.
const post = (app: ReturnType<typeof devClockRoutes>, body: unknown) =>
  app.request('/dev/clock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const T0 = Date.parse('2026-12-02T10:00:00Z');

test('the clock starts at the real time', () => {
  expect(devClock(() => T0).now().toISOString()).toBe('2026-12-02T10:00:00.000Z');
});

test('the route moves the review clock forward by whole days, and 0 puts it back', async () => {
  const clock = devClock(() => T0);
  const res = await post(devClockRoutes(clock), { days: 1 });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ days: 1, now: '2026-12-03T10:00:00.000Z' });
  expect(clock.now().toISOString()).toBe('2026-12-03T10:00:00.000Z');
  await post(devClockRoutes(clock), { days: 0 });
  expect(clock.now().toISOString()).toBe('2026-12-02T10:00:00.000Z');
});

test('a wrong value is refused and changes nothing', async () => {
  const clock = devClock(() => T0);
  clock.set(3);
  for (const body of [{ days: -1 }, { days: 1.5 }, { days: 'tomorrow' }, { days: 9999 }, {}, null]) {
    expect((await post(devClockRoutes(clock), body)).status).toBe(400);
  }
  expect(clock.days()).toBe(3);
});
