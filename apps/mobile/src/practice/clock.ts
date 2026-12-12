// b20-practice-minutes (docs/product.md 7.2 "Practice minutes"; specs/review/mobile, "Active time only"): the practice
// clock, pure. It counts only while it runs (the practice screen on screen, the app in front) and only up to 20 seconds
// after the last touch: a longer gap counts as 20 seconds, then the clock stands still until the next touch.
// `ms` = time counted; `at` = counted up to this moment (null = stopped); `touch` = the last touch.
export const GAP_MS = 20_000;
export type Clock = { ms: number; at: number | null; touch: number };

export const newClock = (ms = 0): Clock => ({ ms, at: null, touch: 0 });
export const seconds = (c: Clock) => Math.floor(c.ms / 1000);

// Counts the time from `at` to `now`, never past 20 s after the last touch.
export function advance(c: Clock, now: number): Clock {
  if (c.at === null || now <= c.at) return c;
  const until = Math.min(now, c.touch + GAP_MS);
  return { ...c, ms: c.ms + Math.max(0, until - c.at), at: now };
}
// Starts counting. Coming to the screen is a fresh moment, as a touch is.
export const run = (c: Clock, now: number): Clock => (c.at !== null ? c : { ...c, at: now, touch: now });
export const stop = (c: Clock, now: number): Clock => ({ ...advance(c, now), at: null });
// A touch counts only while the clock runs.
export function touched(c: Clock, now: number): Clock {
  if (c.at === null) return c;
  return { ...advance(c, now), touch: now };
}
