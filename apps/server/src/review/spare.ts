import type { PgBoss } from 'pg-boss';

import type { LearnerPlanStore } from '../db/plan.js';
import type { WordPictureJobs } from '../decks/word-pictures.js';
import { buildChecks, shortRights, type QuickCheckMaker } from '../llm/quick-checks.js';
import { checkContent, meaningFor, type CardContentMaker } from '../plan/card-content.js';
import { optionsIn } from '../plan/learner.js';
import { levelCode } from '../plan/template.js';
import type { VoiceJobs } from '../voice/jobs.js';
import type { ReviewStore } from './store.js';
import { logFailure } from '../log.js';

// The spare word that took the place of a "Too easy" word gets its card, like the other words of its deck: the
// content from the one place that makes it (plan/card-content.ts), two quick checks, then its own small picture and
// its sound. Slow AI work, so it is a job; the swipe never waits. Until the content is saved the card is in no round.
export type SpareDeps = {
  plan: Pick<LearnerPlanStore, 'learner' | 'words' | 'saveWords'>;
  cards: Pick<ReviewStore, 'spare' | 'staleSpares'>;
  contentMaker: CardContentMaker;
  checkMaker: QuickCheckMaker;
  wordPictures?: Pick<WordPictureJobs, 'start'>;
  voices?: Pick<VoiceJobs, 'start'>;
};
// `start`: hand one spare card over. `retry`: start again what a failed try left behind (called when a round is read).
// `idle` (the inline runner only): resolves when the work started so far is done. Tests wait on it.
export type SpareJobs = { start(userId: string, cardId: string): Promise<void>; retry(userId: string): Promise<void>; idle?(): Promise<void> };

const twice = async <T>(run: () => Promise<T>): Promise<T> => run().catch(() => run());
const STALE_MS = 5 * 60_000; // a spare card this old with no content: its job failed or was lost

// false = nothing was saved (the next `retry` tries again). Never throws.
export async function prepareSpare(deps: SpareDeps, userId: string, cardId: string): Promise<boolean> {
  try {
    const todo = await deps.cards.spare(userId, cardId);
    if (!todo) return true; // removed (the Too easy swipe was undone) or already made
    const [learner, deck] = await Promise.all([deps.plan.learner(userId), deps.plan.words(userId, todo.deckId)]);
    if (!learner || !deck) return false;
    const word = [{ text: todo.word, kind: todo.kind }];
    const lang = optionsIn(levelCode(learner));
    const [[content], raw] = await Promise.all([
      twice(async () => checkContent(word, await deps.contentMaker.content(learner, deck, word), meaningFor(learner))),
      // The checks are extra, as for a whole deck: a card whose checks failed just has none.
      twice(() => deps.checkMaker.checks(learner, [{ word: todo.word }], lang)).catch(() => []),
    ]);
    const others = todo.others.sort(() => Math.random() - 0.5);
    const [short] = await shortRights(deps.checkMaker, learner, [{ word: todo.word, translation: content!.translation, meaning: content!.meaning }], lang); // item 112
    const checks = buildChecks({ word: todo.word, translation: content!.translation, meaning: content!.meaning, short }, raw[0], lang, others).map((c) => ({ ...c, cardId }));
    await deps.plan.saveWords(todo.deckId, [{ ...content!, cardId }], checks, false);
    // Handed over, never waited for: a card with no picture or sound yet is still a card.
    await deps.wordPictures?.start(todo.deckId, cardId).catch(() => {});
    await deps.voices?.start({ cardId }).catch(() => {});
    return true;
  } catch (error) {
    logFailure('prepare-spare', cardId, error);
    return false;
  }
}

const stale = (deps: SpareDeps, userId: string) => deps.cards.staleSpares(userId, new Date(Date.now() - STALE_MS));

// No queue (tests): the card is made in this process, after `start` returns.
export function inlineSpareJobs(deps: SpareDeps): SpareJobs {
  let working: Promise<unknown> = Promise.resolve();
  const start = async (userId: string, cardId: string) => {
    working = working.then(() => prepareSpare(deps, userId, cardId));
  };
  return {
    start,
    // The look for stale cards joins `working` at once: the routes start `retry` without waiting for it, so `idle`
    // must cover that look too, or a test can read the card before its retry has even begun (CI, 2026-12-09).
    retry(userId) {
      const run = working.then(async () => {
        for (const cardId of await stale(deps, userId)) await prepareSpare(deps, userId, cardId);
      });
      working = run.catch(() => {});
      return run;
    },
    idle: () => working.then(() => {}),
  };
}

export const SPARE_QUEUE = 'prepare-spare';

// The real queue (pg-boss, in our Postgres). A failed try is run again by the queue, then by `retry`.
export async function createQueuedSpareJobs(boss: PgBoss, deps: SpareDeps): Promise<SpareJobs> {
  await boss.createQueue(SPARE_QUEUE);
  await boss.work<{ userId: string; cardId: string }>(SPARE_QUEUE, { pollingIntervalSeconds: 0.5, batchSize: 4 }, async (jobs) => {
    const done = await Promise.all(jobs.map((job) => prepareSpare(deps, job.data.userId, job.data.cardId)));
    if (done.includes(false)) throw new Error('a spare word was not prepared');
  });
  const start = async (userId: string, cardId: string) => void (await boss.send(SPARE_QUEUE, { userId, cardId }, { retryLimit: 2, expireInSeconds: 300 }));
  return {
    start,
    async retry(userId) {
      for (const cardId of await stale(deps, userId)) await start(userId, cardId);
    },
  };
}
