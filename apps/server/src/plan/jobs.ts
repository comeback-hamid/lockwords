import type { PgBoss } from 'pg-boss';

import { makePlan, type MakeDeps } from './make.js';
import { beingPrepared, toPrepare } from './order.js';
import { prepareDeck } from './prepare.js';
import { fillTexts } from './texts.js';

// The plan's background work. Slow AI work is never a web request (apps/server/CLAUDE.md):
// - `start`: make the learner's plan (the route has already set its status to "making").
// - `keepPrepared`: look at the plan and prepare what is missing of "the deck in use and the next two". Safe to call
//   often: a deck is claimed (skeleton → preparing) before any work, so two calls never prepare one deck twice.
//   It also fills in the plan's texts in the learner's own language when some are missing (src/plan/texts.ts).
export type PlanDeps = MakeDeps;
export type PlanJobs = { start(userId: string): Promise<void>; keepPrepared(userId: string): Promise<void> };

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
  };
  return {
    async start(userId) {
      if (await makePlan(deps, userId)) await keepPrepared(userId);
    },
    keepPrepared,
  };
}

const MAKE = 'make-plan';
const PREPARE = 'prepare-deck';
// Each worker takes one job at a time. A plan takes about a minute and a deck about as long, so a few learners can be served at once.
const WORKERS = 4;

// The real queue (pg-boss, in our Postgres).
export async function createQueuedPlanJobs(boss: PgBoss, deps: PlanDeps): Promise<PlanJobs> {
  const keepPrepared = async (userId: string) => {
    for (const deckId of await claimNext(deps, userId)) {
      // A job that cannot be queued must not leave the deck "preparing" for ever.
      await boss.send(PREPARE, { userId, deckId }, { retryLimit: 2, expireInSeconds: 600 }).catch(() => deps.plan.release(deckId));
    }
    // One short call, and nobody waits for it: it needs no job of its own. A try that is lost is made on the next look.
    void fillTexts(deps, userId).catch(() => false);
  };
  await boss.createQueue(MAKE);
  await boss.createQueue(PREPARE);
  for (let i = 0; i < WORKERS; i++) {
    await boss.work<{ userId: string }>(MAKE, { pollingIntervalSeconds: 0.5 }, async ([job]) => {
      if (job && (await makePlan(deps, job.data.userId))) await keepPrepared(job.data.userId);
    });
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
  };
}
