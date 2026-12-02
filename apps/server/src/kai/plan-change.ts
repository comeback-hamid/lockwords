import type { PgBoss } from 'pg-boss';

import type { LearnerPlanStore } from '../db/plan.js';
import type { PlanChange, PlanChangeStore } from '../db/plan-changes.js';
import { applyChange, type ChangeResult, type PlanChanger } from '../llm/change-plan.js';
import type { PlanJobs } from '../plan/jobs.js';
import { goalWords, isStarted, listed, placed, type PlanRow } from '../plan/order.js';
import { journey, levelCode } from '../plan/template.js';
import { MAX_PLAN_CHANGES_PER_DAY, type PlanFacts } from './abilities/plan.js';
import { logFailure } from '../log.js';

// Kai changes the learner's plan (stream H, docs/product.md 7.2). The chat turn makes the `plan_changes` row and
// starts this job; the job makes one strong model call, applies and checks the answer, and saves it. The row's
// own state tells the app how the job is doing (GET /v1/kai/plan-changes/{id}). Slow AI work is never a web request.
export type PlanChangeDeps = { changes: PlanChangeStore; plan: LearnerPlanStore; changer: PlanChanger; planJobs?: Pick<PlanJobs, 'keepPrepared'> };

// The decks a change may touch: the plan's own decks that are not started and are not being prepared right now.
// (A deck the learner made, single words, and every started deck stay as they are.)
export const canChange = (rows: PlanRow[]) => placed(rows).filter((d) => d.kind === 'plan' && !isStarted(d) && d.state !== 'preparing');

export async function runPlanChange(deps: PlanChangeDeps, changeId: string): Promise<boolean> {
  const change = await deps.changes.byId(changeId);
  if (!change || change.state !== 'working') return false;
  try {
    const { userId } = change;
    const learner = await deps.plan.learner(userId);
    const rows = await deps.plan.decks(userId);
    const open = canChange(rows);
    if (!learner || open.length === 0) throw new Error('nothing can change');
    const ids = open.map((d) => d.id);
    const [decks, taken] = await Promise.all([deps.changes.skeletons(userId, ids), deps.changes.taken(userId, ids)]);
    const { from, to } = journey(levelCode(learner));
    const fixed = rows.filter((d) => !ids.includes(d.id)).map((d) => d.title);
    // One strong call, one more try. A wrong or failed answer saves nothing.
    let result: ChangeResult | null = null;
    let lastError: unknown;
    for (let attempt = 0; attempt < 2 && !result; attempt++) {
      try {
        result = applyChange({ decks, from, taken }, await deps.changer.change({ learner, from, to, request: change.request, decks, fixed }));
      } catch (error) {
        result = null;
        lastError = error;
      }
    }
    if (!result) throw lastError ?? new Error('no change');
    if (!(await deps.changes.save(change, result))) throw new Error('a deck it changes was started meanwhile');
    // What is now among the deck in use and the next two is prepared (again).
    await deps.planJobs?.keepPrepared(userId).catch(() => {});
    return true;
  } catch (error) {
    logFailure('change-plan', changeId, error);
    await deps.changes.fail(changeId).catch(() => {});
    return false;
  }
}

export type PlanChangeJobs = { start(changeId: string): Promise<void> };
// No queue (tests): the change is done when the call returns.
export const inlinePlanChangeJobs = (deps: PlanChangeDeps): PlanChangeJobs => ({ start: async (id) => void (await runPlanChange(deps, id)) });

const QUEUE = 'change-plan';
export async function createQueuedPlanChangeJobs(boss: PgBoss, deps: PlanChangeDeps): Promise<PlanChangeJobs> {
  await boss.createQueue(QUEUE);
  for (let i = 0; i < 2; i++) {
    await boss.work<{ changeId: string }>(QUEUE, { pollingIntervalSeconds: 0.5 }, async ([job]) => {
      if (job) await runPlanChange(deps, job.data.changeId);
    });
  }
  return {
    async start(changeId) {
      // A job that cannot be queued must not leave the change "working".
      await boss.send(QUEUE, { changeId }, { retryLimit: 0, expireInSeconds: 600 }).catch(() => deps.changes.fail(changeId));
    },
  };
}

// What the chat needs: the facts Kai is told, a change's state, and the start of a change.
export type PlanChanges = {
  facts(userId: string): Promise<PlanFacts | null>; // null = the learner has no ready plan
  get(userId: string, id: string): Promise<PlanChange | null>;
  start(changeId: string): Promise<void>;
};
export const FACT_TITLES = 15;
export function createPlanChanges(deps: Pick<PlanChangeDeps, 'changes' | 'plan'>, jobs: PlanChangeJobs): PlanChanges {
  return {
    async facts(userId) {
      const status = await deps.plan.status(userId);
      if (status?.state !== 'ready') return null;
      const [rows, working, learned, today] = await Promise.all([deps.plan.decks(userId), deps.changes.working(userId), deps.plan.learnedWords(userId), deps.changes.inLastDay(userId)]);
      const open = canChange(rows);
      // The same number as the band of the Decks tab (src/plan/routes.ts): every listed deck's words, no "Too easy" words.
      const planWords = listed(rows).reduce((n, d) => n + d.cards.filter((card) => !card.known).length, 0);
      return { goalWords: goalWords(planWords, learned), decks: placed(rows).length, canChange: open.length, titles: open.slice(0, FACT_TITLES).map((d) => d.title), working, ...(today >= MAX_PLAN_CHANGES_PER_DAY ? { limitReached: true } : {}) };
    },
    get: (userId, id) => deps.changes.get(userId, id),
    start: (id) => jobs.start(id),
  };
}
