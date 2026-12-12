import type { PgBoss } from 'pg-boss';

import { makeDraft } from './draft.js';
import { makePlan, type MakeDeps } from './make.js';
import { beingPrepared, toPrepare } from './order.js';
import { drawOwnPictures } from './own-pictures.js';
import { prepareDeck } from './prepare.js';
import { retryDeckPictures, retryPictures, type PictureRetryDeps } from './pictures.js';
import { fillTexts } from './texts.js';

// The plan's background work. Slow AI work is never a web request (apps/server/CLAUDE.md):
// - `start`: make the learner's plan (the route has already set its status to "making").
// - `keepPrepared`: look at the plan and prepare what is missing of "the deck in use and the next two". Safe to call
//   often: a deck is claimed (skeleton → preparing) before any work, so two calls never prepare one deck twice.
//   It also fills in the plan's texts in the learner's own language when some are missing (src/plan/texts.ts).
// `wordPictures`: the job for one card's picture; with it a look also heals single cards left with none.
export type PlanDeps = MakeDeps & Pick<PictureRetryDeps, 'wordPictures'>;
//   It also draws again the pictures of a deck whose picture sheet failed, when its wait is over, and of single
//   cards left with no picture (src/plan/pictures.ts).
// - `openDeck`: the learner opens a deck or starts a round. The same picture retry, with the longer life of "open".
// - `draft` (faster-plan part 2): make the draft skeleton from the profile alone (src/plan/draft.ts); the route has
//   already set it to "making". Optional: older test doubles have none.
export type PlanJobs = { start(userId: string): Promise<void>; keepPrepared(userId: string): Promise<void>; openDeck(userId: string, deckId?: string): Promise<void>; draft?(userId: string): Promise<void> };

async function claimNext(deps: PlanDeps, userId: string): Promise<string[]> {
  const status = await deps.plan.status(userId);
  if (status?.state !== 'ready') return []; // no plan, or it is still being made (its own job prepares the first deck)
  const claimed: string[] = [];
  const rows = await deps.plan.decks(userId);
  for (const deck of [...toPrepare(rows), ...beingPrepared(rows)]) if (await deps.plan.claim(deck.id)) claimed.push(deck.id);
  return claimed;
}

// No queue (tests): everything runs inside the call.
export function inlinePlanJobs(deps: PlanDeps): PlanJobs {
  const keepPrepared = async (userId: string) => {
    for (const deckId of await claimNext(deps, userId)) await prepareDeck(deps, userId, deckId);
    await fillTexts(deps, userId).catch(() => false);
    await retryPictures(deps, userId, 'auto');
    await drawOwnPictures(deps, userId); // decks that are only this learner's get their own picture (own-pictures.ts)
  };
  return {
    async start(userId) {
      // The decks' own pictures start when the skeleton is saved, next to the first deck's words; here we wait for both.
      const drawing: Promise<void>[] = [];
      const made = await makePlan({ ...deps, onSkeleton: (id) => void drawing.push(drawOwnPictures(deps, id)) }, userId);
      await Promise.all(drawing);
      if (made) await keepPrepared(userId);
    },
    keepPrepared,
    openDeck: (userId, deckId) => retryPictures(deps, userId, 'open', deckId),
    draft: async (userId) => void (await makeDraft(deps, userId)),
  };
}

const MAKE = 'make-plan';
const PREPARE = 'prepare-deck';
const PICTURES = 'deck-pictures-again';
const OWN_PICTURES = 'deck-own-pictures';
const DRAFT = 'plan-draft';
// Each worker takes one job at a time. A plan takes about a minute and a deck about as long, so a few learners can be served at once.
const WORKERS = 4;
// Making a plan is nearly all waiting for the models, so more plans run at once (2026-12-08: the 5th of 5 learners
// waited 75 s in the queue before its plan started).
const PLAN_WORKERS = 10;

// The real queue (pg-boss, in our Postgres).
export async function createQueuedPlanJobs(boss: PgBoss, given: PlanDeps): Promise<PlanJobs> {
  // Pictures that failed: the next try is a delayed job, so it comes by itself even when the learner is away.
  // A job that is lost costs nothing: the next look at the plan does the same.
  const deps: PlanDeps = {
    ...given,
    picturesLater: (deckId, afterMs) => void boss.send(PICTURES, { deckId }, { startAfter: Math.ceil(afterMs / 1000), retryLimit: 0, expireInSeconds: 300 }).catch(() => {}),
    // The decks' own pictures, started while the plan is being made: a job of its own, so the plan's job never waits for it.
    onSkeleton: (userId) => void boss.send(OWN_PICTURES, { userId }, { retryLimit: 0, expireInSeconds: 300 }).catch(() => {}),
  };
  const keepPrepared = async (userId: string) => {
    for (const deckId of await claimNext(deps, userId)) {
      // A job that cannot be queued must not leave the deck "preparing" for ever.
      await boss.send(PREPARE, { userId, deckId }, { retryLimit: 2, expireInSeconds: 600 }).catch(() => deps.plan.release(deckId));
    }
    // One short call, and nobody waits for it: it needs no job of its own. A try that is lost is made on the next look.
    void fillTexts(deps, userId).catch(() => false);
    // Nobody waits for the pictures either. A deck is claimed before any drawing, so two looks draw one sheet.
    void retryPictures(deps, userId, 'auto');
    void drawOwnPictures(deps, userId);
  };
  await boss.createQueue(MAKE);
  await boss.createQueue(OWN_PICTURES);
  await boss.work<{ userId: string }>(OWN_PICTURES, { pollingIntervalSeconds: 0.5 }, async ([job]) => {
    if (job) await drawOwnPictures(deps, job.data.userId);
  });
  await boss.createQueue(PREPARE);
  await boss.createQueue(PICTURES);
  await boss.work<{ deckId: string }>(PICTURES, { pollingIntervalSeconds: 2 }, async ([job]) => {
    if (job) await retryDeckPictures(deps, job.data.deckId, 'auto').catch(() => false);
  });
  for (let i = 0; i < PLAN_WORKERS; i++) {
    await boss.work<{ userId: string }>(MAKE, { pollingIntervalSeconds: 0.5 }, async ([job]) => {
      if (job && (await makePlan(deps, job.data.userId))) await keepPrepared(job.data.userId);
    });
  }
  // The draft is one long skeleton call, made while the learner answers Kai: as many at once as plans.
  await boss.createQueue(DRAFT);
  for (let i = 0; i < PLAN_WORKERS; i++) {
    await boss.work<{ userId: string }>(DRAFT, { pollingIntervalSeconds: 0.5 }, async ([job]) => {
      if (job) await makeDraft(deps, job.data.userId);
    });
  }
  for (let i = 0; i < WORKERS; i++) {
    await boss.work<{ userId: string; deckId: string }>(PREPARE, { pollingIntervalSeconds: 0.5 }, async ([job]) => {
      // A failed try puts the deck back to skeleton (prepareDeck); the next look at the plan starts it again.
      // If the server stops mid-job, pg-boss runs the job again when it is back.
      if (job) await prepareDeck(deps, job.data.userId, job.data.deckId);
    });
  }
  return {
    async start(userId) {
      await boss.send(MAKE, { userId }, { retryLimit: 1, expireInSeconds: 900 });
    },
    keepPrepared,
    openDeck: async (userId, deckId) => void retryPictures(deps, userId, 'open', deckId),
    // No retry: a lost draft only means the plan makes its skeleton itself, as before.
    async draft(userId) {
      await boss.send(DRAFT, { userId }, { retryLimit: 0, expireInSeconds: 300 });
    },
  };
}
