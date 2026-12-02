import type { PgBoss } from 'pg-boss';

import { ensureDeckVoices, ensureVoice, type VoiceDeps } from './voices.js';

// The sounds are made in the background: `start` only hands the work over and never waits for a sound.
// One card (a word kept from the chat) or a whole deck (its words were just made).
// `idle` (the inline runner only): resolves when the work started so far is done. Tests wait on it.
export type VoiceTarget = { cardId: string } | { deckId: string };
export type VoiceJobs = { start(target: VoiceTarget): Promise<void>; idle?(): Promise<void> };

const run = (deps: VoiceDeps, target: VoiceTarget) => ('cardId' in target ? ensureVoice(deps, target.cardId) : ensureDeckVoices(deps, target.deckId));

// No queue (tests, and any setup without one): the sound is made in this process, after `start` returns.
export function inlineVoiceJobs(deps: VoiceDeps): VoiceJobs {
  let working: Promise<unknown> = Promise.resolve();
  return {
    async start(target) {
      working = working.then(() => run(deps, target));
    },
    idle: () => working.then(() => {}),
  };
}

export const VOICE_QUEUE = 'word-voice';
// If the server stops mid-job, pg-boss runs the job again when it is back: cards that have their sound are skipped.
const SEND = { retryLimit: 2, expireInSeconds: 300 } as const;
export const sendVoiceJob = (boss: PgBoss, target: VoiceTarget) => boss.send(VOICE_QUEUE, target, SEND);

// The real queue (pg-boss, in our Postgres). Starts the worker and returns the way to add jobs.
export async function createQueuedVoiceJobs(boss: PgBoss, deps: VoiceDeps): Promise<VoiceJobs> {
  await boss.createQueue(VOICE_QUEUE);
  await boss.work<VoiceTarget>(VOICE_QUEUE, { pollingIntervalSeconds: 0.5, batchSize: 2 }, async (jobs) => {
    await Promise.all(jobs.map((job) => run(deps, job.data)));
  });
  return { start: async (target) => void (await sendVoiceJob(boss, target)) };
}
