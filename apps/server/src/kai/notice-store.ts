import { and, asc, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';

import type { createDb } from '../db/client.js';
import { wasUnseenSql } from '../db/growth.js';
import { cards, kaiNotices, planChanges, reviewDays, reviewEvents } from '../db/schema.js';
import { STALE_MS } from '../db/plan-changes.js';
import type { NoticeRow, NoticeStore } from './notice.js';

// The database part of Kai's notice (src/kai/notice.ts): the table `kai_notices`, and the swipes on new words read
// from the review history.
type Db = ReturnType<typeof createDb>['db'];
const SWIPES = ['got_it', 'hard', 'too_easy', 'easy', 'known']; // no quick-check answers, no sentences

export function createNoticeStore(db: Db): NoticeStore {
  const toRow = (r: typeof kaiNotices.$inferSelect): NoticeRow => ({ id: r.id, userId: r.userId, kind: r.kind as NoticeRow['kind'], step: r.step as 1 | 2, state: r.state as NoticeRow['state'], countFrom: r.countFrom, quietUntil: r.quietUntil, planChangeId: r.planChangeId, flow: r.flow === 2 ? 2 : 1, shows: r.shows, about: r.about === 'first_round' ? 'first_round' : 'swipes' });
  return {
    async latest(userId) {
      const [row] = await db.select().from(kaiNotices).where(eq(kaiNotices.userId, userId)).orderBy(desc(kaiNotices.createdAt), desc(kaiNotices.step)).limit(1);
      return row ? toRow(row) : null;
    },
    async get(userId, id) {
      const [row] = await db.select().from(kaiNotices).where(and(eq(kaiNotices.id, id), eq(kaiNotices.userId, userId)));
      return row ? toRow(row) : null;
    },
    async swipes(userId, after) {
      const rows = await db
        .select({ kind: reviewEvents.kind, at: reviewEvents.createdAt, word: cards.word, band: cards.band })
        .from(reviewEvents)
        .innerJoin(cards, eq(cards.id, reviewEvents.cardId))
        .where(and(eq(reviewEvents.userId, userId), isNull(reviewEvents.undoneAt), inArray(reviewEvents.kind, SWIPES), wasUnseenSql, after ? gt(reviewEvents.createdAt, after) : undefined))
        .orderBy(asc(reviewEvents.createdAt), asc(reviewEvents.id));
      return rows;
    },
    async hasFirstRound(userId) {
      const [row] = await db.select({ id: kaiNotices.id }).from(kaiNotices).where(and(eq(kaiNotices.userId, userId), eq(kaiNotices.about, 'first_round'))).limit(1);
      return !!row;
    },
    async checks(userId) {
      // A quick check answered (or skipped) in a round is kept in the day's `checked` list; the first round's checks
      // move no word, so they save no history row (src/review/routes.ts).
      const [row] = await db.select({ n: sql<number>`coalesce(sum(jsonb_array_length(${reviewDays.checked})), 0)::int` }).from(reviewDays).where(eq(reviewDays.userId, userId));
      return row?.n ?? 0;
    },
    async openWith(row, change, now) {
      // b20-level-fit: the row and, when the deck-fit check starts at once, its plan change, together. The index
      // kai_notices_one_live keeps one live row per learner; a plan change of the learner's own that runs now means
      // the row only tells (no check).
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${row.userId}))`);
        const [made] = await tx
          .insert(kaiNotices)
          .values({ userId: row.userId, kind: row.kind, about: row.about, step: 1, state: 'open', countFrom: row.countFrom, flow: row.flow ?? 1, createdAt: now, updatedAt: now })
          .onConflictDoNothing()
          .returning({ id: kaiNotices.id });
        if (!made) return { opened: false, changeId: null };
        if (!change) return { opened: true, changeId: null };
        const running = await tx.select({ createdAt: planChanges.createdAt }).from(planChanges).where(and(eq(planChanges.userId, row.userId), eq(planChanges.state, 'working')));
        if (running.some((r) => now.getTime() - r.createdAt.getTime() <= STALE_MS)) return { opened: true, changeId: null };
        const [planned] = await tx.insert(planChanges).values({ userId: row.userId, request: change.request, source: change.source, createdAt: now, updatedAt: now }).returning({ id: planChanges.id });
        await tx.update(kaiNotices).set({ planChangeId: planned!.id }).where(eq(kaiNotices.id, made.id));
        return { opened: true, changeId: planned!.id };
      });
    },
    async open(row, now) {
      // The index kai_notices_one_live keeps one live row per learner: a second call at the same moment adds nothing.
      await db.insert(kaiNotices).values({ userId: row.userId, kind: row.kind, step: 1, state: 'open', countFrom: row.countFrom, createdAt: now, updatedAt: now }).onConflictDoNothing();
    },
    async move(id, from, to, patch, now) {
      const moved = await db.update(kaiNotices).set({ state: to, ...patch, updatedAt: now }).where(and(eq(kaiNotices.id, id), eq(kaiNotices.state, from))).returning({ id: kaiNotices.id });
      return moved.length > 0;
    },
    async startChange(watching, request, now, from = 'watching', source = 'kai') {
      const { userId } = watching;
      return db.transaction(async (tx) => {
        // The same lock as a chat turn: one plan change per learner at a time.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
        const running = await tx.select({ createdAt: planChanges.createdAt }).from(planChanges).where(and(eq(planChanges.userId, userId), eq(planChanges.state, 'working')));
        if (running.some((r) => now.getTime() - r.createdAt.getTime() <= STALE_MS)) return null;
        const closed = await tx.update(kaiNotices).set({ state: 'closed', updatedAt: now }).where(and(eq(kaiNotices.id, watching.id), eq(kaiNotices.state, from))).returning({ id: kaiNotices.id });
        if (closed.length === 0) return null;
        const [change] = await tx.insert(planChanges).values({ userId, request, source, createdAt: now, updatedAt: now }).returning({ id: planChanges.id });
        await tx.insert(kaiNotices).values({ userId, kind: watching.kind, about: watching.about ?? 'swipes', step: 2, state: 'changing', countFrom: now, planChangeId: change!.id, flow: watching.flow ?? 1, createdAt: now, updatedAt: now });
        return change!.id;
      });
    },
    async askChange(watching, now) {
      // Round 4, flow 2: the watching row closes and the question of step 2 opens, together.
      return db.transaction(async (tx) => {
        const closed = await tx.update(kaiNotices).set({ state: 'closed', updatedAt: now }).where(and(eq(kaiNotices.id, watching.id), eq(kaiNotices.state, 'watching'))).returning({ id: kaiNotices.id });
        if (closed.length === 0) return false;
        await tx.insert(kaiNotices).values({ userId: watching.userId, kind: watching.kind, step: 2, state: 'open', flow: 2, countFrom: now, createdAt: now, updatedAt: now });
        return true;
      });
    },
    async shown(id, now) {
      await db.update(kaiNotices).set({ shows: sql`${kaiNotices.shows} + 1`, updatedAt: now }).where(and(eq(kaiNotices.id, id), eq(kaiNotices.state, 'open')));
    },
  };
}
