import { expect, test } from 'vitest';
import type { PgBoss } from 'pg-boss';

import { createQueuedVoiceJobs, VOICE_QUEUE } from '../../src/voice/jobs.js';
import type { VoiceStore } from '../../src/voice/voices.js';

// 2026-12-08: a failed sound left the card silent for good: the job never failed, so the queue never tried again.
// Now a sound that could not be made fails the job, and the queue tries again later, waiting longer each time.
test('a sound that could not be made fails the job; the queue tries again with growing waits', async () => {
  let handler: ((jobs: { data: unknown }[]) => Promise<void>) | null = null;
  const sent: { name: string; data: unknown; options: Record<string, unknown> }[] = [];
  const boss = {
    createQueue: async () => {},
    work: async (_name: string, _o: unknown, h: typeof handler) => void (handler = h),
    send: async (name: string, data: unknown, options: Record<string, unknown>) => void sent.push({ name, data, options }),
  } as unknown as PgBoss;
  const voices: VoiceStore = { card: async () => ({ word: 'share your screen', language: 'en' }), find: async () => null, save: async () => 'v', link: async () => {}, missing: async () => ['c'], read: async () => null };
  const jobs = await createQueuedVoiceJobs(boss, { voices, speech: { say: async () => Promise.reject(new Error('speech said something else')) } });
  await jobs.start({ cardId: 'c' });
  expect(sent[0]!.name).toBe(VOICE_QUEUE);
  expect(sent[0]!.options).toMatchObject({ retryBackoff: true });
  expect(Number(sent[0]!.options.retryLimit)).toBeGreaterThanOrEqual(4);
  expect(Number(sent[0]!.options.retryDelay)).toBeGreaterThan(0);
  await expect(handler!([{ data: { cardId: 'c' } }])).rejects.toThrow();
  await expect(handler!([{ data: { deckId: 'd' } }])).rejects.toThrow();

  const fine = await createQueuedVoiceJobs(boss, { voices, speech: { say: async () => Buffer.from('mp3') } });
  void fine;
  await expect(handler!([{ data: { cardId: 'c' } }])).resolves.toBeUndefined();
});
