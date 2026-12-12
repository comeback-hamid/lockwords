import { createHash } from 'node:crypto';

import type { Draft, LearnerPlanStore } from '../db/plan.js';
import { SkeletonAnswerSchema, type PlanTailor } from '../llm/tailor-plan.js';
import { logFailure } from '../log.js';
import { checkSkeleton } from './check.js';
import type { Learner } from './learner.js';
import { journey, learnsEnglish, levelCode, type SkeletonDeck } from './template.js';

export type { Draft };

// faster-plan part 2 (Hamid, 2026-12-12): "Making your plan" took about 2 minutes, most of it one big skeleton call.
// That call now starts as soon as the profile is saved (POST /v1/plan/draft), from the profile alone, while the learner
// still answers Kai. makePlan then tailors the draft with Kai's answers (deck 1 and the order), like a template.
// The draft never creates decks: it is kept on the learner's `plans` row until the plan is made.

// The profile fields the skeleton is made from (`learnerLines` in src/llm/tailor-plan.ts, without the chat answers).
// A profile that changed in one of them makes the draft stale.
export function draftKey(l: Learner): string {
  const fields = [l.learningLanguage, l.nativeLanguage, l.level, l.knownWords ?? null, l.cefr ?? null, l.goal, l.goalOther ?? null, l.exam ?? null];
  return createHash('sha256').update(JSON.stringify(fields)).digest('hex').slice(0, 24);
}

// The learner as the draft sees them: Kai's answers are not known yet (and a draft must not depend on them).
export const profileOnly = (l: Learner): Learner => ({ ...l, name: null, occupation: null, targetDate: null, targetNote: null, firstWords: null, goalAnswer: null });

export type DraftDeps = { plan: LearnerPlanStore; tailor: PlanTailor };

// The job: the same skeleton call and code check as makePlan, one more try, saved with the key it was made from.
// Never throws. A failed draft only means makePlan makes the skeleton itself, as before.
export async function makeDraft(deps: DraftDeps, userId: string): Promise<boolean> {
  let key: string | null = null;
  try {
    const learner = await deps.plan.learner(userId);
    if (!learner) return false;
    key = draftKey(learner);
    const { from, to } = journey(levelCode(learner));
    const english = learnsEnglish(learner.learningLanguage);
    const run = async () => checkSkeleton(SkeletonAnswerSchema.parse(await deps.tailor.skeleton({ learner: profileOnly(learner), from, to })).decks, from, { english });
    const decks = await run().catch(run);
    await deps.plan.saveDraft?.(userId, key, decks);
    return true;
  } catch (error) {
    logFailure('plan-draft', userId, error);
    if (key) await deps.plan.saveDraft?.(userId, key, null).catch(() => {});
    return false;
  }
}

// How makePlan waits for a draft still being made: it reads the row about every second, for up to 90 s (the skeleton
// call takes about 50 to 85 s). Then it makes the skeleton itself.
export type DraftWait = { everyMs: number; maxMs: number };
export const DRAFT_WAIT: DraftWait = { everyMs: 1000, maxMs: 90_000 };

// The draft's decks when a fresh one is ready (waiting while one of this key is being made), else null.
export async function waitForDraft(plan: LearnerPlanStore, userId: string, key: string, wait: DraftWait = DRAFT_WAIT): Promise<SkeletonDeck[] | null> {
  if (!plan.draft) return null;
  const until = Date.now() + wait.maxMs;
  let draft = await plan.draft(userId);
  while (draft?.key === key && draft.state === 'making' && Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, Math.min(wait.everyMs, Math.max(0, until - Date.now()))));
    draft = await plan.draft(userId);
  }
  return draft?.key === key && draft.state === 'ready' && draft.decks?.length ? draft.decks : null;
}
