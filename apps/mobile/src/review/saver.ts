import type { Direction, SwipeResult } from '@/api/client';
import { Refused } from '@/api/refused';
import { api } from '@/auth/boot';
import type { CheckResult } from '@/review/types';

// Swipes and quick-check answers are saved in the background, one after another, in the order they were made (the
// server's Undo depends on the order). A failed save is tried again before the item is given back.
// The waits between tries: 15.7 s in all, so a server restarting for a deploy or a network blip does not give the card
// back (found on Android, 2026-12-06: three tries in about 2 s gave up). Saves are in order, so the ones after wait too.
export const RETRY_WAITS_MS = [700, 2000, 5000, 8000];
const TRIES = RETRY_WAITS_MS.length + 1;
const retryWait = (attempt: number) => (process.env.NODE_ENV === 'test' ? 0 : RETRY_WAITS_MS[attempt - 1]!);
const TIMEOUT_MS = 10_000; // a save that hangs counts as failed, so it cannot block the saves after it
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let queue: Promise<unknown> = Promise.resolve();

// The server's "no" is final, so it is never sent again: 409 = this swipe or answer is already there (a slow first send
// that timed out here, then arrived), 404 = the word or check is gone. Both count as 'saved': nothing is left to do,
// and giving the card back would only be refused again (a round that never ends). Any other 4xx is "not saved".
const DONE = [404, 409];
type Saved<T> = T | 'saved' | null;

function save<T>(send: () => Promise<T>): Promise<Saved<T>> {
  const job = queue.then(async (): Promise<Saved<T>> => {
    for (let attempt = 1; attempt <= TRIES; attempt += 1) {
      try {
        return await Promise.race([send(), wait(TIMEOUT_MS).then(() => Promise.reject(new Error('timeout')))]);
      } catch (error) {
        if (error instanceof Refused && error.status < 500) return DONE.includes(error.status) ? 'saved' : null;
        if (attempt < TRIES) await wait(retryWait(attempt));
      }
    }
    return null; // not saved
  }).then((result) => {
    if (result === null) noteFailedSave();
    return result;
  });
  queue = job;
  return job;
}

// How many swipes and answers could not be saved since the app started ("Could not save"). "Rate the app" reads it:
// no rating prompt after a round with a failed save (src/rate/ask.ts).
let failed = 0;
export const noteFailedSave = () => void (failed += 1);
export const failedSaves = () => failed;

export const saveSwipe = (cardId: string, direction: Direction): Promise<Saved<SwipeResult>> => save(() => api.swipeCard(cardId, direction));
// `choice` null = the check was skipped.
export const saveCheck = (checkId: string, choice: number | null, text?: string): Promise<Saved<CheckResult>> => save(() => (text === undefined ? api.answerCheck(checkId, choice) : api.answerCheck(checkId, choice, text)));

// Resolves when every swipe and answer made so far is saved (or given up on).
export const savesDone = (): Promise<unknown> => queue;

// Tests only: forget saves that are still open.
export function resetSaves() {
  queue = Promise.resolve();
  failed = 0;
}
