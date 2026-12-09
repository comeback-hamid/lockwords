import { expect, test } from 'vitest';
import { inlineSpareJobs, type SpareDeps } from '../../src/review/spare.js';

// The routes start `retry` without waiting for it (`void spareJobs.retry(...)`), then answer. A test then waits on
// `idle`. The look for stale cards takes a moment (a database query): `idle` must wait for it and the try it starts.
test('idle waits for a retry that was started but has not found its cards yet', async () => {
  const looked: string[] = [];
  let release!: () => void;
  const slowLook = new Promise<void>((r) => (release = r));
  const deps = {
    cards: {
      staleSpares: async () => {
        await slowLook;
        return ['card-1'];
      },
      spare: async (_userId: string, cardId: string) => {
        looked.push(cardId);
        return null; // already made: nothing more to do
      },
    },
  } as unknown as SpareDeps;
  const jobs = inlineSpareJobs(deps);
  void jobs.retry('user-1');
  let done = false;
  const idle = jobs.idle!().then(() => (done = true));
  await new Promise((r) => setTimeout(r, 10));
  expect(done).toBe(false); // the look is still running
  release();
  await idle;
  expect(looked).toEqual(['card-1']);
});
