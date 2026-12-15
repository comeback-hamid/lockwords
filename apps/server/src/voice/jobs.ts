import type { PgBoss } from 'pg-boss';

import { ensureDeckVoices, ensureVoice, ensureWords, refreshVoices, type VoiceDeps } from './voices.js';

// The sounds are made in the background: `start` only hands the work over and never waits for a sound.
// One card (a word kept from the chat), a whole deck (its words were just made), or a list of words in a language (a
// deck being prepared: the sounds are made while the cards' content is written, 2026-12-14).
// `idle` (the inline runner only): resolves when the work started so far is done. Tests wait on it.
// A learner (`refresh`): the words they are at whose sound is by another voice than their language's (2026-12-15).
export type VoiceTarget = { cardId: string } | { deckId: string } | { language: string; words: string[] } | { refresh: string };
export type VoiceJobs = { start(target: VoiceTarget): Promise<void>; idle?(): Promise<void> };

const run = (deps: VoiceDeps, target: VoiceTarget) => ('cardId' in target ? ensureVoice(deps, target.cardId) : 'deckId' in target ? ensureDeckVoices(deps, target.deckId) : 'refresh' in target ? refreshVoices(deps, target.refresh) : ensureWords(deps, target.language, target.words));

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
// A sound that could not be made fails the job, so it is tried again later, waiting longer each time (30 s, 1 min,
// 2 min, 4 min, 8 min): a card never stays silent because of one bad minute (2026-12-08).
const SEND = { retryLimit: 5, retryDelay: 30, retryBackoff: true, expireInSeconds: 300 } as const;
// A learner's refresh: at most one job in 5 minutes, however often they open a round.
export const sendVoiceJob = (boss: PgBoss, target: VoiceTarget) => boss.send(VOICE_QUEUE, target, 'refresh' in target ? { ...SEND, singletonKey: `refresh-${target.refresh}`, singletonSeconds: 300 } : SEND);

// The real queue (pg-boss, in our Postgres). Starts the worker and returns the way to add jobs.
export async function createQueuedVoiceJobs(boss: PgBoss, deps: VoiceDeps): Promise<VoiceJobs> {
  await boss.createQueue(VOICE_QUEUE);
  await boss.work<VoiceTarget>(VOICE_QUEUE, { pollingIntervalSeconds: 0.5, batchSize: 2 }, async (jobs) => {
    const made = await Promise.all(jobs.map((job) => run(deps, job.data)));
    if (made.includes(false)) throw new Error('a word sound is missing'); // the queue tries the job again
  });
  return { start: async (target) => void (await sendVoiceJob(boss, target)) };
}
