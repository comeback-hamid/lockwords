import { Hono } from 'hono';

// Local test runs only, mounted next to `/dev/fixture-picture-ms` (never in production, never with a real image key).
// Not part of the app's API, so it is not in `openapi.json`.
//
// Why: a Maestro flow checks "the next day" (due words come back, today's new words start again). The review routes
// read the time from `reviewNow`; this route moves that clock forward by whole days. The flow puts it back to 0.
// GET says how far it is moved: a dev build on the local stack moves the phone's review day by as many days
// (apps/mobile/src/review/dev-clock.ts), because the open round kept on the phone belongs to the phone's day.
const DAY_MS = 86_400_000;
const MAX_DAYS = 400;

export type DevClock = { now(): Date; days(): number; set(days: number): void };

export function devClock(base: () => number = Date.now): DevClock {
  let days = 0;
  return { now: () => new Date(base() + days * DAY_MS), days: () => days, set: (next) => void (days = next) };
}

export function devClockRoutes(clock: DevClock) {
  const app = new Hono();
  app.get('/dev/clock', (c) => c.json({ days: clock.days(), now: clock.now().toISOString() }));
  app.post('/dev/clock', async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const days = body && typeof body === 'object' ? (body as { days?: unknown }).days : undefined;
    if (typeof days !== 'number' || !Number.isInteger(days) || days < 0 || days > MAX_DAYS) return c.json({ error: `days must be a whole number from 0 to ${MAX_DAYS}` }, 400);
    clock.set(days);
    return c.json({ days, now: clock.now().toISOString() });
  });
  return app;
}
