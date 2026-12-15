// The practice clock, pure (docs/product.md 7.2 "Practice minutes"; Hamid, 2026-12-13). It counts while it runs (the
// app in front, the learner past onboarding) and only up to 10 seconds after the learner's last touch, scroll or key:
// a longer pause counts as 10 seconds, then the clock stands still until the next touch.
// `ms` = time counted; `at` = counted up to this moment (null = stopped); `touch` = the last touch.
export const IDLE_MS = 10_000; // Hamid, 2026-12-13: "unless the user was idle for more than 10 seconds"
export type Clock = { ms: number; at: number | null; touch: number };

export const newClock = (ms = 0): Clock => ({ ms, at: null, touch: 0 });
export const seconds = (c: Clock) => Math.floor(c.ms / 1000);

// Counts the time from `at` to `now`, never past 10 s after the last touch.
export function advance(c: Clock, now: number): Clock {
  if (c.at === null || now <= c.at) return c;
  const until = Math.min(now, c.touch + IDLE_MS);
  return { ...c, ms: c.ms + Math.max(0, until - c.at), at: now };
}
// Starts counting. Coming to the front is a fresh moment, as a touch is.
export const run = (c: Clock, now: number): Clock => (c.at !== null ? c : { ...c, at: now, touch: now });
export const stop = (c: Clock, now: number): Clock => ({ ...advance(c, now), at: null });
// A wait for the app (loading): its time is not counted, and the moment after it is fresh, as a touch is (Hamid, 2026-12-15).
export const waited = (c: Clock, now: number): Clock => (c.at === null ? c : { ...c, at: now, touch: now });
// A touch counts only while the clock runs.
export function touched(c: Clock, now: number): Clock {
  if (c.at === null) return c;
  return { ...advance(c, now), touch: now };
}
