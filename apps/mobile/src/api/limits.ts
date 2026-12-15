// How long a call may stay open (2026-12-15). React Native sets no network time limit on Android, so a call on a dead
// connection stayed open for minutes. Android sends at most 5 calls at a time to one server: five dead ones (one swipe
// is tried five times) held back the next cards and "Try again" too. A call over its limit is cancelled, which frees its
// place. Calls that wait for the AI (Kai's talk, a plan, a deck, pictures, a new sound) have no limit here.
const SAVE_MS = 10_000; // the same as a try in src/review/saver.ts
const READ_MS = 20_000; // more than a screen waits (src/platform/in-time.ts)
const SAVES = [/^\/v1\/cards\/[^/]+\/swipe$/, /^\/v1\/review\/practice-time$/];
const READS = [/^\/v1\/review\/(next|undo)$/];

export function limitOf(method: string, url: string): number | null {
  const path = url.replace(/^[a-z]+:\/\/[^/]+/i, '').replace(/[?#].*$/, '');
  if (method === 'GET') return READ_MS;
  if (SAVES.some((r) => r.test(path))) return SAVE_MS;
  return READS.some((r) => r.test(path)) ? READ_MS : null;
}

// `fetch` that cancels a call when its limit is over. `base` is read at each call (tests change the global one).
export function limitedFetch(base: () => typeof fetch) {
  return async (input: Request): Promise<Response> => {
    const ms = limitOf(input.method, input.url);
    if (ms === null) return base()(input);
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), ms);
    try {
      // The limit stays on while the answer is read: it may stop halfway. A cancel after the end does nothing.
      return await base()(input, { signal: stop.signal });
    } catch (error) {
      clearTimeout(timer);
      throw error;
    }
  };
}
