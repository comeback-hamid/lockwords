import type { Direction, SwipeResult } from '@/api/client';
import { api } from '@/auth/boot';
import type { CheckResult } from '@/review/types';

// Swipes and quick-check answers are saved in the background, one after another, in the order they were made (the
// server's Undo depends on the order). A failed save is tried again before the item is given back.
const TRIES = 3;
const RETRY_MS = process.env.NODE_ENV === 'test' ? 0 : 700;
const TIMEOUT_MS = 10_000; // a save that hangs counts as failed, so it cannot block the saves after it
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let queue: Promise<unknown> = Promise.resolve();

function save<T>(send: () => Promise<T>): Promise<T | null> {
  const job = queue.then(async () => {
    for (let attempt = 1; attempt <= TRIES; attempt += 1) {
      try {
        return await Promise.race([send(), wait(TIMEOUT_MS).then(() => Promise.reject(new Error('timeout')))]);
      } catch {
        if (attempt < TRIES) await wait(RETRY_MS * attempt);
      }
    }
    return null; // not saved
  });
  queue = job;
  return job;
}

export const saveSwipe = (cardId: string, direction: Direction): Promise<SwipeResult | null> => save(() => api.swipeCard(cardId, direction));
// `choice` null = the check was skipped.
export const saveCheck = (checkId: string, choice: number | null): Promise<CheckResult | null> => save(() => api.answerCheck(checkId, choice));

// Resolves when every swipe and answer made so far is saved (or given up on).
export const savesDone = (): Promise<unknown> => queue;

// Tests only: forget saves that are still open.
export function resetSaves() {
  queue = Promise.resolve();
}
