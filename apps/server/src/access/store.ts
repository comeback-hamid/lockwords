import { and, eq, sql } from 'drizzle-orm';

import type { createDb } from '../db/client.js';
import { learnerAccess, reviewDays, users } from '../db/schema.js';
import { sessionCheck, type AccessRow, type TestPlan } from './rule.js';

// free-limits: the learner's plan row and the day's session minutes (review_days.session_minutes).
export type AccessStore = {
  row(userId: string): Promise<AccessRow | null>;
  isLearner(userId: string): Promise<boolean>; // false = no such user here (a deleted account)
  usedMinutes(userId: string, day: string): Promise<number>;
  // A session start, checked and counted in one transaction (two taps at once cannot both fit).
  startSession(userId: string, day: string, p: { limited: boolean; freeMinutes: number; minutes: number; first: boolean }): Promise<{ allowed: boolean; used: number; left: number | null }>;
  // For testers (`npm run access:set`): 'free' | 'pro' wins over the store; null = the store decides again.
  setTestPlan(userId: string, plan: TestPlan | null): Promise<void>;
  // For the paywall change (RevenueCat webhook): the `pro` entitlement. A trial also marks the trial as used,
  // and so does `hadTrial` (any subscription before). Once used it stays used.
  setStoreAccess(userId: string, p: { proUntil: Date | null; trial: boolean; hadTrial?: boolean }): Promise<void>;
};

export function createAccessStore(db: ReturnType<typeof createDb>['db']): AccessStore {
  return {
    async row(userId) {
      const [r] = await db.select().from(learnerAccess).where(eq(learnerAccess.userId, userId));
      return r ? { testPlan: r.testPlan ?? null, proUntil: r.proUntil, trial: r.trial, hadTrial: r.hadTrial, updatedAt: r.updatedAt } : null;
    },
    async isLearner(userId) {
      return (await db.select({ id: users.id }).from(users).where(eq(users.id, userId))).length > 0;
    },
    async usedMinutes(userId, day) {
      const [r] = await db.select({ m: reviewDays.sessionMinutes }).from(reviewDays).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
      return r?.m ?? 0;
    },
    async startSession(userId, day, p) {
      return db.transaction(async (tx) => {
        await tx.insert(reviewDays).values({ userId, reviewDay: day }).onConflictDoNothing();
        const [r] = await tx
          .select({ m: reviewDays.sessionMinutes })
          .from(reviewDays)
          .where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)))
          .for('update');
        const out = sessionCheck({ ...p, used: r?.m ?? 0 });
        if (out.allowed) await tx.update(reviewDays).set({ sessionMinutes: out.used }).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
        return out;
      });
    },
    async setTestPlan(userId, plan) {
      await db
        .insert(learnerAccess)
        .values({ userId, testPlan: plan, source: 'test' })
        .onConflictDoUpdate({ target: learnerAccess.userId, set: { testPlan: plan, updatedAt: sql`now()` } });
    },
    async setStoreAccess(userId, p) {
      const used = p.trial || p.hadTrial === true;
      const set = { proUntil: p.proUntil, trial: p.trial, source: 'revenuecat', updatedAt: sql`now()`, ...(used ? { hadTrial: true } : {}) };
      await db
        .insert(learnerAccess)
        .values({ userId, proUntil: p.proUntil, trial: p.trial, hadTrial: used, source: 'revenuecat' })
        .onConflictDoUpdate({ target: learnerAccess.userId, set });
    },
  };
}
