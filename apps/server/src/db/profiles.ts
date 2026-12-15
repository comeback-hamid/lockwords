import type { ProfilesStore } from '../app.js';
import { DEFAULT_WORDS_PER_DAY, readInterests, type Profile } from '../onboarding/profile.js';
import type { createDb } from './client.js';
import { eq } from 'drizzle-orm';

import { profiles } from './schema.js';

export function createProfilesStore(db: ReturnType<typeof createDb>['db']): ProfilesStore {
  return {
    async upsert(userId, p) {
      // A new save replaces the old answers. The chat's answers (name, occupation, …) are other columns and stay.
      // b20: the minutes change only when sent, so an older app that saves the answers again keeps them.
      // The two questions about apps and paying: the same.
      const { dailyMinutes, languageApps, wouldPay, ...rest } = p;
      const values = { ...rest, ...(dailyMinutes ? { dailyMinutes } : {}), ...(languageApps ? { languageApps } : {}), ...(wouldPay ? { wouldPay } : {}), exam: p.goal === 'exam' ? (p.exam ?? null) : null, wordsPerDay: p.wordsPerDay ?? DEFAULT_WORDS_PER_DAY, appLanguage: p.appLanguage ?? null, updatedAt: new Date() };
      const [row] = await db
        .insert(profiles)
        .values({ userId, ...values })
        .onConflictDoUpdate({ target: profiles.userId, set: values })
        .returning();
      return toProfile(row!);
    },
    async get(userId) {
      const [row] = await db.select().from(profiles).where(eq(profiles.userId, userId));
      return row ? toProfile(row) : null;
    },
    async setChat(userId, answers) {
      // Only what was sent is changed: a field left out keeps its value.
      const rows = await db.update(profiles).set({ ...answers, updatedAt: new Date() }).where(eq(profiles.userId, userId)).returning({ id: profiles.userId });
      return rows.length > 0;
    },
  };
}

const toProfile = (r: typeof profiles.$inferSelect) =>
  ({
    learningLanguage: r.learningLanguage,
    nativeLanguage: r.nativeLanguage,
    level: r.level,
    knownWords: r.knownWords,
    cefr: r.cefr,
    goal: r.goal,
    goalOther: r.goalOther,
    interests: readInterests(r.interests),
    exam: r.exam,
    wordsPerDay: r.wordsPerDay,
    appLanguage: r.appLanguage,
    ...(r.languageApps ? { languageApps: r.languageApps } : {}),
    ...(r.wouldPay ? { wouldPay: r.wouldPay } : {}),
  }) as Profile;
