import { and, asc, eq, gte, inArray, isNotNull, isNull, notInArray, or, sql } from 'drizzle-orm';

import type { ChangeDeck, ChangeResult, ChangeSummary } from '../llm/change-plan.js';
import type { SkeletonDeck, SkeletonItem } from '../plan/template.js';
import type { createDb } from './client.js';
import { plantedSql } from './growth.js';
import { cards, decks, planChanges } from './schema.js';

// A plan change the learner asked Kai for (stream H, src/kai/plan-change.ts). The row is made with Kai's line that
// starts it (src/db/kai.ts); this store reads what the job needs and saves its result in one go.
// source (b20-level-fit): 'kai' = the learner asked in Kai's chat; 'first_round' / 'notice' = the deck-fit check.
export type PlanChange = { id: string; userId: string; request: string; state: 'working' | 'done' | 'failed'; summary: ChangeSummary | null; source?: 'kai' | 'first_round' | 'notice' };
export type PlanChangeStore = {
  byId(id: string): Promise<PlanChange | null>;
  get(userId: string, id: string): Promise<PlanChange | null>; // null also for another learner's change
  working(userId: string): Promise<boolean>;
  inLastDay(userId: string): Promise<number>; // changes asked for in the last 24 hours, whatever their end
  skeletons(userId: string, deckIds: string[]): Promise<ChangeDeck[]>; // in the order asked for
  taken(userId: string, exceptDeckIds: string[]): Promise<string[]>; // every word and spare of the learner's other decks
  // Everything or nothing. false = a deck it touches was started or is being prepared since the job read it: nothing is saved.
  save(change: Pick<PlanChange, 'id' | 'userId'>, result: ChangeResult): Promise<boolean>;
  fail(id: string): Promise<void>;
};

// A job that died (the server stopped for good mid-call) must not block the learner for ever.
export const STALE_MS = 10 * 60 * 1000;
type Db = ReturnType<typeof createDb>['db'];

export function createPlanChangeStore(db: Db, now: () => Date = () => new Date()): PlanChangeStore {
  type Row = typeof planChanges.$inferSelect;
  const toChange = (r: Row): PlanChange => ({
    id: r.id, userId: r.userId, request: r.request, summary: r.summary, source: r.source as PlanChange['source'],
    state: r.state === 'working' && now().getTime() - r.createdAt.getTime() > STALE_MS ? 'failed' : (r.state as PlanChange['state']),
  });
  const live = (userId: string) => and(eq(decks.userId, userId), isNull(decks.removedAt));

  return {
    async byId(id) {
      const [row] = await db.select().from(planChanges).where(eq(planChanges.id, id));
      return row ? toChange(row) : null;
    },
    async get(userId, id) {
      const [row] = await db.select().from(planChanges).where(and(eq(planChanges.id, id), eq(planChanges.userId, userId)));
      return row ? toChange(row) : null;
    },
    async working(userId) {
      const rows = await db.select().from(planChanges).where(and(eq(planChanges.userId, userId), eq(planChanges.state, 'working')));
      return rows.some((r) => toChange(r).state === 'working');
    },
    async inLastDay(userId) {
      const since = new Date(now().getTime() - 24 * 60 * 60 * 1000);
      const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(planChanges).where(and(eq(planChanges.userId, userId), gte(planChanges.createdAt, since)));
      return row?.n ?? 0;
    },
    async skeletons(userId, deckIds) {
      if (deckIds.length === 0) return [];
      const [deckRows, cardRows] = await Promise.all([
        db.select().from(decks).where(and(live(userId), inArray(decks.id, deckIds))),
        db.select({ deckId: cards.deckId, word: cards.word, kind: cards.kind, band: cards.band }).from(cards).where(and(inArray(cards.deckId, deckIds), isNull(cards.removedAt))).orderBy(asc(cards.position)),
      ]);
      return deckIds.flatMap((id) => {
        const d = deckRows.find((r) => r.id === id);
        if (!d) return [];
        const items = cardRows.filter((c) => c.deckId === id).map((c) => ({ text: c.word, kind: (c.kind ?? 'word') as SkeletonItem['kind'], band: (c.band ?? 'at_level') as SkeletonItem['band'] }));
        return [{ id, title: d.title, titleTranslation: d.titleTranslation, situation: d.situation, items, spares: (d.spares ?? []) as ChangeDeck['spares'] }];
      });
    },
    async taken(userId, exceptDeckIds) {
      const others = exceptDeckIds.length ? and(live(userId), notInArray(decks.id, exceptDeckIds)) : live(userId);
      const [words, spares] = await Promise.all([
        // A deck idea Kai only showed has no cards, so it adds nothing here.
        db.select({ word: cards.word }).from(cards).innerJoin(decks, eq(cards.deckId, decks.id)).where(and(others, isNull(cards.removedAt))),
        db.select({ spares: decks.spares }).from(decks).where(and(others, isNotNull(decks.spares))),
      ]);
      return [...words.map((w) => w.word), ...spares.flatMap((d) => (d.spares ?? []).map((s) => s.text))];
    },
    async save(change, result) {
      const { userId } = change;
      return db.transaction(async (tx) => {
        // The same lock as a chat turn and adding a word: one writer per learner.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
        const touched = result.decks.filter((s) => s.kind !== 'keep').map((s) => s.id);
        if (touched.length) {
          const still = await tx.select({ id: decks.id }).from(decks).where(and(live(userId), inArray(decks.id, touched), inArray(decks.planState, ['skeleton', 'ready'])));
          const [met] = await tx
            .select({ n: sql<number>`count(*)::int` })
            .from(cards)
            .where(and(inArray(cards.deckId, touched), or(isNotNull(cards.lastReviewedAt), plantedSql, eq(cards.known, true))));
          if (still.length !== touched.length || (met?.n ?? 0) > 0) return false;
        }
        // The plan's order now (decks that have a place), and the level its decks were made for.
        const order = await tx.select({ id: decks.id, cefr: decks.cefr, planState: decks.planState }).from(decks).where(and(live(userId), isNotNull(decks.position))).orderBy(asc(decks.position), asc(decks.createdAt), asc(decks.id));
        const cefr = order.find((d) => d.planState)?.cefr ?? 'A1';
        const insert = async (d: SkeletonDeck) => {
          const [row] = await tx
            .insert(decks)
            .values({ userId, topic: d.title, title: d.title, titleTranslation: d.titleTranslation ?? null, reason: d.situation ?? '', cefr, status: 'proposed', wordCount: d.items.length, planState: 'skeleton', situation: d.situation ?? null, spares: d.spares ?? [] })
            .returning({ id: decks.id });
          await tx.insert(cards).values(d.items.map((item, at) => ({ deckId: row!.id, position: at, word: item.text, translation: '', example: '', exampleTranslation: '', kind: item.kind, band: item.band })));
          return row!.id;
        };
        // A changed deck is a new skeleton deck in the old one's place; the old one is removed like any deck (nothing is deleted).
        const replaced = new Map<string, string | null>();
        for (const step of result.decks) if (step.kind !== 'keep') replaced.set(step.id, step.kind === 'edit' ? await insert(step.deck) : null);
        const after = new Map<string | null, string[]>();
        for (const add of result.adds) after.set(add.after, [...(after.get(add.after) ?? []), await insert(add.deck)]);
        if (touched.length) await tx.update(decks).set({ removedAt: now() }).where(inArray(decks.id, touched));

        const first = result.decks[0]?.id;
        const next: string[] = [];
        for (const d of order) {
          if (d.id === first) next.push(...(after.get(null) ?? []));
          const mine = replaced.has(d.id) ? replaced.get(d.id) : d.id;
          if (mine) next.push(mine);
          next.push(...(after.get(d.id) ?? []));
        }
        for (const [position, id] of next.entries()) await tx.update(decks).set({ position }).where(eq(decks.id, id));
        await tx.update(planChanges).set({ state: 'done', summary: result.summary, updatedAt: now() }).where(eq(planChanges.id, change.id));
        return true;
      });
    },
    async fail(id) {
      await db.update(planChanges).set({ state: 'failed', updatedAt: now() }).where(and(eq(planChanges.id, id), eq(planChanges.state, 'working')));
    },
  };
}
