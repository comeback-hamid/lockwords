import { and, eq, isNull, sql } from 'drizzle-orm';

import type { createDb } from '../db/client.js';
import { cards, decks, profiles } from '../db/schema.js';
import { plantedSql } from '../db/growth.js';
import { minutesOf } from '../review/practice-time.js';

// What the Profile tab reads. Rules are not here: memory.ts counts.
export type ProfileView = {
  learningLanguage: string;
  nativeLanguage: string;
  level: string;
  cefr: string | null;
  goal: string;
  goalOther: string | null;
  exam: string | null;
  wordsPerDay: number;
  dailyMinutes?: number; // b20: the daily minimum; 4 when none was saved
  appLanguage: string | null;
  languageApps?: string; // the two onboarding questions of 2026-12-14; left out when never asked
  wouldPay?: string;
  name: string | null;
  occupation: string | null;
  targetDate: string | null;
  targetNote: string | null;
};
export type ProfileViewStore = {
  view(userId: string): Promise<ProfileView | null>; // null = no profile yet
  // One setting changed on the Profile tab. Every other answer stays. null = no profile yet.
  change(userId: string, values: { wordsPerDay?: number; dailyMinutes?: number; appLanguage?: string }): Promise<ProfileView | null>;
  // Every word of the learner's prepared decks, without removed and "Too easy" words: its stage, and whether it is
  // planted (item 107: an unseen word and a seed both have stage 0).
  words(userId: string): Promise<{ stage: number; planted: boolean }[]>;
};

export function createProfileViewStore(db: ReturnType<typeof createDb>['db']): ProfileViewStore {
  return {
    async view(userId) {
      const [r] = await db.select().from(profiles).where(eq(profiles.userId, userId));
      return r ? toView(r) : null;
    },
    async change(userId, values) {
      const [r] = await db.update(profiles).set({ ...values, updatedAt: new Date() }).where(eq(profiles.userId, userId)).returning();
      return r ? toView(r) : null;
    },
    async words(userId) {
      // A deck that is not prepared yet (a skeleton of the plan) keeps `status = 'proposed'`: its words are not met yet.
      const rows = await db
        .select({ stage: cards.stage, planted: sql<boolean>`${plantedSql}` })
        .from(cards)
        .innerJoin(decks, eq(cards.deckId, decks.id))
        .where(and(eq(decks.userId, userId), eq(decks.status, 'ready'), isNull(decks.removedAt), isNull(cards.removedAt), eq(cards.known, false)));
      return rows;
    },
  };
}

const toView = (r: typeof profiles.$inferSelect): ProfileView => ({ learningLanguage: r.learningLanguage, nativeLanguage: r.nativeLanguage, level: r.level, cefr: r.cefr, goal: r.goal, goalOther: r.goalOther, exam: r.exam, wordsPerDay: r.wordsPerDay, dailyMinutes: minutesOf(r.dailyMinutes), appLanguage: r.appLanguage, name: r.name, occupation: r.occupation, targetDate: r.targetDate, targetNote: r.targetNote, ...(r.languageApps ? { languageApps: r.languageApps } : {}), ...(r.wouldPay ? { wouldPay: r.wouldPay } : {}) });
