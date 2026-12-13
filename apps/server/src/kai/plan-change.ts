import type { PgBoss } from 'pg-boss';

import type { LearnerPlanStore } from '../db/plan.js';
import type { PlanChange, PlanChangeStore } from '../db/plan-changes.js';
import { applyChange, type ChangeResult, type PlanChanger } from '../llm/change-plan.js';
import type { DeckFitMaker } from '../llm/deck-fit.js';
import { fitChange, readFitRequest } from '../plan/fit.js';
import type { PlanJobs } from '../plan/jobs.js';
import { goalWords, isStarted, listed, placed, type PlanRow } from '../plan/order.js';
import { checkLevel, type LevelJudge } from '../plan/level.js';
import { journey, learnsEnglish, levelCode, type SkeletonDeck } from '../plan/template.js';
import { MAX_PLAN_CHANGES_PER_DAY, type PlanFacts } from './abilities/plan.js';
import { logFailure } from '../log.js';

// Kai changes the learner's plan (stream H, docs/product.md 7.2). The chat turn makes the `plan_changes` row and
// starts this job; the job makes one strong model call, applies and checks the answer, and saves it. The row's
// own state tells the app how the job is doing (GET /v1/kai/plan-changes/{id}). Slow AI work is never a web request.
// `level`: the judge of the level check (round 3, src/plan/level.ts). None = the frequency step only.
// `fit` (b20-level-fit): the judge and writer of the deck-fit check, for changes whose source is not the chat.
export type PlanChangeDeps = { changes: PlanChangeStore; plan: LearnerPlanStore; changer: PlanChanger; planJobs?: Pick<PlanJobs, 'keepPrepared'>; level?: LevelJudge; fit?: DeckFitMaker };

// The decks a change wrote go to the level judge (round 3): the first few in plan order, at the same time. More would
// make Kai's answer slow; the frequency step already ran on every deck (applyChange).
const JUDGED = 6;
async function judgeLevel(result: ChangeResult, o: { judge: LevelJudge; language: string; from: Parameters<typeof checkLevel>[1]['from']; knownWords: number | null; taken: readonly string[] }): Promise<ChangeResult> {
  const written: { deck: SkeletonDeck; put: (d: SkeletonDeck) => void }[] = [];
  result.decks.forEach((step, i) => {
    if (step.kind === 'edit') written.push({ deck: step.deck, put: (deck) => (result.decks[i] = { ...step, deck }) });
  });
  result.adds.forEach((add, i) => written.push({ deck: add.deck, put: (deck) => (result.adds[i] = { ...add, deck }) }));
  const some = written.slice(0, JUDGED);
  const { decks } = await checkLevel(some.map((w) => w.deck), { language: o.language, from: o.from, knownWords: o.knownWords, judge: o.judge, teacher: true, taken: [...o.taken, ...written.slice(JUDGED).flatMap((w) => w.deck.items.map((i) => i.text))] });
  // A deck the judge emptied too much keeps its words: a thin deck is worse than a few easy words.
  decks.forEach((deck, i) => (deck.items.length >= Math.ceil(some[i]!.deck.items.length * 0.7) ? some[i]!.put(deck) : null));
  return result;
}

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
    // b20-level-fit: the deck-fit check (src/plan/fit.ts) judges the next decks one by one and may keep them all.
    const fit = !!change.source && change.source !== 'kai';
    const signal = fit ? readFitRequest(change.request) : null;
    let result: ChangeResult | null = null;
    if (fit) {
      if (!signal || !deps.fit) throw new Error('no deck-fit check');
      result = await fitChange(deps.fit, { learner, from, to, signal, decks, fixed, taken, english: learnsEnglish(learner.learningLanguage) });
    }
    // One strong call, one more try. A wrong or failed answer saves nothing.
    let lastError: unknown;
    for (let attempt = 0; attempt < 2 && !result; attempt++) {
      try {
        result = applyChange({ decks, from, taken, english: learnsEnglish(learner.learningLanguage) }, await deps.changer.change({ learner, from, to, request: change.request, decks, fixed }));
      } catch (error) {
        result = null;
        lastError = error;
      }
    }
    if (!result) throw lastError ?? new Error('no change');
    if (deps.level) result = await judgeLevel(result, { judge: deps.level, language: learner.learningLanguage, from, knownWords: learner.knownWords, taken });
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
