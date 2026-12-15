import { and, count, desc, eq, gte } from 'drizzle-orm';

import type { createDb } from '../db/client.js';
import { messageReports } from '../db/schema.js';

export const CHATS = ['onboarding', 'kai_tab', 'make_sentence'] as const;
export const REASONS = ['offensive', 'sexual', 'wrong', 'other'] as const;
export type Report = { chat: (typeof CHATS)[number]; text: string; translation?: string | null; reason: (typeof REASONS)[number] };

// The messages of Kai that learners reported. The text is kept here only: never in a log line, an event or Sentry.
export type ReportStore = {
  countSince(userId: string, from: Date): Promise<number>;
  save(userId: string, report: Report, now: Date): Promise<void>;
  since(from: Date): Promise<(typeof messageReports.$inferSelect)[]>; // of every learner, newest first (scripts/reports.ts)
};

export function createReportStore(db: ReturnType<typeof createDb>['db']): ReportStore {
  return {
    async countSince(userId, from) {
      const [r] = await db.select({ n: count() }).from(messageReports).where(and(eq(messageReports.userId, userId), gte(messageReports.createdAt, from)));
      return r?.n ?? 0;
    },
    async save(userId, report, now) {
      await db.insert(messageReports).values({ userId, ...report, createdAt: now });
    },
    async since(from) {
      return db.select().from(messageReports).where(gte(messageReports.createdAt, from)).orderBy(desc(messageReports.createdAt));
    },
  };
}
