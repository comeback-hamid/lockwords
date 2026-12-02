import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm';

import type { ReviewCard } from '../app.js';
import type { createDb } from '../db/client.js';
import { picturePath } from '../db/pictures.js';
import { cards, decks, profiles, quickChecks, reviewDays, reviewEvents, users, type ReviewEventState } from '../db/schema.js';
import { listed, randomTitles, type PlanRow } from '../plan/order.js';
import { voicePath } from '../voice/store.js';
import type { ReviewDay } from './day.js';
import { checkType, pickNew, WORDS_PER_DAY, type Check } from './round.js';
import type { CardState, Today } from './srs.js';
import type { EventKind } from './summary.js';

// The review rules' part of the database (V2, docs/v2/contract.md 5): today's round, the history of swipes and
// quick-check answers, the spare word of a "Too easy" word, and what belongs to one review day.
type Db = ReturnType<typeof createDb>['db'];

export type RoundCard = ReviewCard & CardState & { lastKind?: string | null }; // lastKind: the kind of the word's newest history row
export type DayRound = {
  due: RoundCard[]; // due today, oldest due first
  fresh: RoundCard[]; // today's new words that are still to do, in plan order
  more: boolean; // a prepared new word is left out by today's number
  fromDeckTitle?: string; // the deck today's first new word comes from
  fromDeckTitleTranslation?: string; // its name in the learner's own language, when the deck has one
  checks: Map<string, Check[]>; // the quick checks of the round's words
  checked: string[]; // words whose check was answered or skipped today
  first: RoundCard[] | null; // the learner's very first round: today's new words already swiped, in order. Else null.
};
export type SwipeEvent = { kind: EventKind; day: string; at: Date; before: CardState; after: CardState };
export type Replacement = { id: string; deckId: string; word: string };
export type SpareWork = { deckId: string; word: string; kind: string | null; others: string[] };

export type ReviewStore = {
  day(userId: string, now: Date, today?: ReviewDay, deckId?: string): Promise<DayRound>;
  round(userId: string, now: Date, today?: ReviewDay, deckId?: string): Promise<RoundCard[]>;
  today(userId: string, cardId: string, day: string): Promise<Today>;
  saveSwipe(userId: string, cardId: string, event: SwipeEvent): Promise<void>;
  // Takes back the newest swipe or answer of the day. `check`: the undone row was a quick-check answer; this is its check.
  undoLast(userId: string, day: string): Promise<(RoundCard & { check?: Check }) | null>;
  reviewedBefore(userId: string, day: string): Promise<boolean>;
  // The deck's first spare word becomes a new card at the end of the deck. null = no spare (or not a plan deck).
  takeSpare(userId: string, cardId: string): Promise<Replacement | null>;
  spare(userId: string, cardId: string): Promise<SpareWork | null>; // a spare card that still needs its content; null = nothing to do
  staleSpares(userId: string, before: Date): Promise<string[]>; // spare cards made before then that still have no content
  check(userId: string, checkId: string): Promise<{ check: Check; card: RoundCard } | null>;
  markChecked(userId: string, day: string, cardId: string): Promise<void>;
  addNew(userId: string, day: string, count: number): Promise<void>;
  widgetCardOpen(userId: string): Promise<boolean>;
  closeWidgetCard(userId: string): Promise<void>;
};

// Cards joined to their deck. Every query also filters decks.user_id, so a user only reaches their own cards.
export const cardRows = (db: Pick<Db, 'select'>) =>
  db
    .select({ card: cards, deckTopic: decks.topic, deckCreatedAt: decks.createdAt })
    .from(cards)
    .innerJoin(decks, eq(cards.deckId, decks.id));
// The user's cards that are not removed (alone or with their deck). Every read starts from this.
export const kept = (userId: string) => and(eq(decks.userId, userId), isNull(decks.removedAt), isNull(cards.removedAt));
export const toCard = (r: { card: typeof cards.$inferSelect; deckTopic: string; lastKind?: string | null }): RoundCard => ({
  id: r.card.id,
  deckId: r.card.deckId,
  deckTopic: r.deckTopic,
  word: r.card.word,
  translation: r.card.translation,
  example: r.card.example,
  exampleTranslation: r.card.exampleTranslation,
  ...(r.card.meaning ? { meaning: r.card.meaning } : {}),
  stage: r.card.stage,
  ...(r.card.pictureId ? { imageUrl: picturePath(r.card.pictureId) } : {}),
  ...(r.card.voiceId ? { voiceUrl: voicePath(r.card.voiceId) } : {}),
  known: r.card.known,
  hard: r.card.hard,
  dueAt: r.card.dueAt,
  ...(r.lastKind !== undefined ? { lastKind: r.lastKind } : {}),
});
const toState = (c: CardState): ReviewEventState => ({ stage: c.stage, known: c.known, hard: c.hard, dueAt: c.dueAt ? c.dueAt.toISOString() : null });
const toCheck = (q: typeof quickChecks.$inferSelect): Check => ({ id: q.id, cardId: q.cardId, type: q.type as Check['type'], prompt: q.prompt, options: q.options, answer: q.answer, optionsIn: q.optionsIn as Check['optionsIn'] });
export const SPARE_RETRY_MS = 30 * 60_000; // a spare card whose content failed is tried again at most this often
const TOO_EASY = ['too_easy', 'known'];

export function createReviewStore(db: Db): ReviewStore {
  // The learner's history rows of one review day that were not taken back, oldest first.
  const todaysEvents = (userId: string, day: string) =>
    db
      .select({ cardId: reviewEvents.cardId, kind: reviewEvents.kind, before: reviewEvents.before })
      .from(reviewEvents)
      .where(and(eq(reviewEvents.userId, userId), eq(reviewEvents.reviewDay, day), isNull(reviewEvents.undoneAt)))
      .orderBy(asc(reviewEvents.createdAt));
  // New words that started today. A Too easy word left the deck: it does not use up one of today's new words.
  const startedToday = (events: { cardId: string; kind: string; before: ReviewEventState }[]) => new Set(events.filter((e) => e.before.stage === 0 && !TOO_EASY.includes(e.kind)).map((e) => e.cardId)).size;
  async function dayRow(userId: string, day: string | undefined) {
    const [[profile], [row]] = await Promise.all([
      db.select({ wordsPerDay: profiles.wordsPerDay }).from(profiles).where(eq(profiles.userId, userId)),
      day ? db.select().from(reviewDays).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day))) : [],
    ]);
    return { wordsPerDay: profile?.wordsPerDay ?? WORDS_PER_DAY, extraNew: row?.extraNew ?? 0, checked: row?.checked ?? [] };
  }
  const checksOf = async (cardIds: string[]) => {
    const map = new Map<string, Check[]>();
    if (cardIds.length === 0) return map;
    for (const q of await db.select().from(quickChecks).where(inArray(quickChecks.cardId, cardIds)).orderBy(asc(quickChecks.createdAt), asc(quickChecks.id))) map.set(q.cardId, [...(map.get(q.cardId) ?? []), toCheck(q)]);
    return map;
  };
  const reviewedBefore = async (userId: string, day: string) => {
    const [row] = await db.select({ id: reviewEvents.id }).from(reviewEvents).where(and(eq(reviewEvents.userId, userId), lt(reviewEvents.reviewDay, day), isNull(reviewEvents.undoneAt))).limit(1);
    return row !== undefined;
  };
  const wordCount = (deckId: string) => sql`(select count(*)::int from cards c where c.deck_id = ${deckId} and c.removed_at is null)`;

  async function day(userId: string, now: Date, today?: ReviewDay, deckId?: string): Promise<DayRound> {
    // A card is due for its whole review day. Without `today` (callers with no history): due by the clock.
    const live = and(kept(userId), eq(decks.status, 'ready'), eq(cards.known, false), deckId ? eq(cards.deckId, deckId) : undefined);
    const lastKind = sql<string | null>`(select e.kind from review_events e where e.card_id = ${cards.id} and e.undone_at is null order by e.created_at desc limit 1)`;
    const [dueRows, freshRows, deckRows, waiting, kept_, events] = await Promise.all([
      db
        .select({ card: cards, deckTopic: decks.topic, lastKind })
        .from(cards)
        .innerJoin(decks, eq(cards.deckId, decks.id))
        .where(and(live, gt(cards.stage, 0), today ? lt(cards.dueAt, today.end) : lte(cards.dueAt, now)))
        .orderBy(asc(cards.dueAt), asc(cards.position)),
      // New words of prepared decks. A spare word whose card is not made yet (translation '') waits.
      cardRows(db).where(and(live, eq(cards.stage, 0), sql`${cards.translation} <> ''`)).orderBy(asc(cards.position), asc(cards.createdAt)),
      db.select({ id: decks.id, title: decks.title, titleTranslation: decks.titleTranslation, kind: decks.kind, status: decks.status, planState: decks.planState, position: decks.position, createdAt: decks.createdAt }).from(decks).where(and(eq(decks.userId, userId), isNull(decks.removedAt))),
      // Decks that are not prepared yet and still hold new words: they keep their turn (pickNew).
      db
        .select({ deckId: cards.deckId })
        .from(cards)
        .innerJoin(decks, eq(cards.deckId, decks.id))
        .where(and(kept(userId), sql`${decks.status} <> 'ready'`, eq(cards.stage, 0), eq(cards.known, false)))
        .groupBy(cards.deckId),
      dayRow(userId, today?.day),
      today ? todaysEvents(userId, today.day) : [],
    ]);
    // The plan's order: single-word decks first, then the decks by their place. A deck idea Kai only showed is not a deck.
    const rows: (PlanRow & { ready: boolean; plan: boolean })[] = deckRows
      .filter((d) => d.planState || d.status !== 'proposed')
      .map((d) => ({ id: d.id, title: d.title, titleTranslation: d.kind === 'random' ? null : d.titleTranslation, kind: d.kind === 'random' ? 'random' : d.planState ? 'plan' : 'own', state: 'ready', position: d.position, createdAt: d.createdAt, pictureId: null, cards: [], ready: d.status === 'ready', plan: !!d.planState }));
    const order = listed(rows) as typeof rows;
    const holdsNew = new Set(waiting.map((w) => w.deckId));
    const picked = pickNew(
      order.filter((d) => !deckId || d.id === deckId).map((d) => ({ ready: d.ready, plan: d.plan, cards: d.ready ? freshRows.filter((r) => r.card.deckId === d.id) : holdsNew.has(d.id) ? [null as never] : [] })),
      Math.max(0, kept_.wordsPerDay + kept_.extraNew - startedToday(events)),
    );
    const due = dueRows.map(toCard), fresh = picked.cards.map((r) => toCard(r));
    const from = fresh[0] && rows.find((d) => d.id === fresh[0]!.deckId);
    // The very first round: nothing reviewed before today, and no "5 more" yet (its 2 checks belong to today's own words).
    let first: RoundCard[] | null = null;
    if (today && !deckId && kept_.extraNew === 0 && !(await reviewedBefore(userId, today.day))) {
      const ids = [...new Set(events.filter((e) => e.before.stage === 0).map((e) => e.cardId))];
      const seen = ids.length ? (await cardRows(db).where(and(kept(userId), inArray(cards.id, ids)))).map(toCard) : [];
      first = ids.flatMap((id) => seen.filter((c) => c.id === id));
    }
    return {
      due,
      fresh,
      more: picked.more,
      ...(from ? { fromDeckTitle: randomTitles(rows).get(from.id) ?? from.title } : {}),
      ...(from?.titleTranslation ? { fromDeckTitleTranslation: from.titleTranslation } : {}),
      checks: await checksOf([...due, ...(first ? [...first, ...fresh] : [])].map((c) => c.id)),
      checked: kept_.checked,
      first,
    };
  }

  return {
    day,
    async round(userId, now, today, deckId) {
      const d = await day(userId, now, today, deckId);
      return [...d.due, ...d.fresh];
    },
    async today(userId, cardId, day) {
      const [events, row] = await Promise.all([todaysEvents(userId, day), dayRow(userId, day)]);
      return {
        swipesToday: events.filter((e) => e.cardId === cardId && e.kind !== 'use_it').map((e) => e.kind),
        newStartedToday: startedToday(events),
        usedItToday: events.some((e) => e.cardId === cardId && e.kind === 'use_it'),
        newLimit: row.wordsPerDay + row.extraNew,
      };
    },
    async saveSwipe(userId, cardId, event) {
      // The card and its history row land together or not at all.
      await db.transaction(async (tx) => {
        await tx.update(cards).set({ ...event.after, lastReviewedAt: event.at }).where(eq(cards.id, cardId));
        await tx.insert(reviewEvents).values({ userId, cardId, kind: event.kind, reviewDay: event.day, before: toState(event.before), after: toState(event.after), createdAt: event.at });
      });
    },
    async undoLast(userId, day) {
      return db.transaction(async (tx) => {
        // The newest row of the day, undone or not: right after an undo there is nothing more to take back.
        const [last] = await tx
          .select()
          .from(reviewEvents)
          .where(and(eq(reviewEvents.userId, userId), eq(reviewEvents.reviewDay, day)))
          .orderBy(desc(reviewEvents.createdAt))
          .limit(1);
        if (!last || last.undoneAt || last.kind === 'use_it') return null;
        const b = last.before;
        await tx.update(cards).set({ stage: b.stage, known: b.known, hard: b.hard, dueAt: b.dueAt ? new Date(b.dueAt) : null }).where(eq(cards.id, last.cardId));
        await tx.update(reviewEvents).set({ undoneAt: new Date() }).where(eq(reviewEvents.id, last.id));
        if (TOO_EASY.includes(last.kind)) {
          // The word is back in its deck: its spare word goes back to the deck's spares, unless the learner already met it.
          const [spare] = await tx.select().from(cards).where(and(eq(cards.replacesCardId, last.cardId), isNull(cards.removedAt), eq(cards.stage, 0), eq(cards.known, false), isNull(cards.lastReviewedAt)));
          if (spare) {
            await tx.update(cards).set({ removedAt: new Date() }).where(eq(cards.id, spare.id));
            await tx.update(decks).set({ spares: sql`${JSON.stringify([{ text: spare.word, kind: spare.kind ?? 'word' }])}::jsonb || coalesce(${decks.spares}, '[]'::jsonb)`, wordCount: wordCount(spare.deckId) }).where(eq(decks.id, spare.deckId));
          }
        }
        const answer = last.kind === 'check_right' || last.kind === 'check_wrong';
        // The answered check can be asked again today.
        if (answer) await tx.update(reviewDays).set({ checked: sql`${reviewDays.checked} - ${last.cardId}::text` }).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
        const [row] = await cardRows(tx).where(and(kept(userId), eq(cards.id, last.cardId)));
        if (!row) return null; // the card was removed after the swipe
        const checks = answer ? (await tx.select().from(quickChecks).where(eq(quickChecks.cardId, last.cardId)).orderBy(asc(quickChecks.createdAt), asc(quickChecks.id))).map(toCheck) : [];
        const check = checks.find((c) => c.type === checkType(b.stage)) ?? checks[0];
        return { ...toCard(row), ...(check ? { check } : {}) };
      });
    },
    reviewedBefore,
    async takeSpare(userId, cardId) {
      return db.transaction(async (tx) => {
        const [row] = await tx.select({ deckId: cards.deckId, spares: decks.spares }).from(cards).innerJoin(decks, eq(cards.deckId, decks.id)).where(and(kept(userId), eq(cards.id, cardId))).for('update', { of: decks });
        if (!row) return null;
        // Too easy, restored, Too easy again: the word already has its spare.
        const [had] = await tx.select({ id: cards.id, word: cards.word }).from(cards).where(and(eq(cards.replacesCardId, cardId), isNull(cards.removedAt)));
        if (had) return { id: had.id, deckId: row.deckId, word: had.word };
        // Too easy, undone, Too easy again: the same spare card comes back with the content it already has, so a
        // swipe-and-undo loop never makes (and pays for) a new card each time. Its word leaves the deck's spares again.
        const [undone] = await tx
          .select({ id: cards.id, word: cards.word })
          .from(cards)
          .where(and(eq(cards.replacesCardId, cardId), eq(cards.deckId, row.deckId), isNotNull(cards.removedAt), eq(cards.stage, 0), isNull(cards.lastReviewedAt)))
          .orderBy(desc(cards.createdAt))
          .limit(1);
        if (undone) {
          const spares = row.spares ?? [];
          const at = spares.findIndex((s) => s.text === undone.word);
          await tx.update(cards).set({ removedAt: null }).where(eq(cards.id, undone.id));
          await tx.update(decks).set({ spares: at < 0 ? spares : [...spares.slice(0, at), ...spares.slice(at + 1)], wordCount: wordCount(row.deckId) }).where(eq(decks.id, row.deckId));
          return { id: undone.id, deckId: row.deckId, word: undone.word };
        }
        const [next, ...rest] = row.spares ?? [];
        if (!next) return null;
        const [{ last } = { last: null }] = await tx.select({ last: sql<number | null>`max(${cards.position})` }).from(cards).where(eq(cards.deckId, row.deckId));
        // A skeleton card: only its word. Its content is made in the background (spare.ts); until then it is in no round.
        const [made] = await tx
          .insert(cards)
          .values({ deckId: row.deckId, position: (last ?? -1) + 1, word: next.text, translation: '', example: '', exampleTranslation: '', kind: next.kind, band: 'stretch', replacesCardId: cardId })
          .returning({ id: cards.id });
        await tx.update(decks).set({ spares: rest, wordCount: wordCount(row.deckId) }).where(eq(decks.id, row.deckId));
        return { id: made!.id, deckId: row.deckId, word: next.text };
      });
    },
    async spare(userId, cardId) {
      const [row] = await cardRows(db).where(and(kept(userId), eq(cards.id, cardId)));
      if (!row || row.card.translation !== '') return null;
      const others = await db.select({ translation: cards.translation }).from(cards).where(and(eq(cards.deckId, row.card.deckId), isNull(cards.removedAt), sql`${cards.translation} <> ''`));
      return { deckId: row.card.deckId, word: row.card.word, kind: row.card.kind, others: others.map((o) => o.translation) };
    },
    async staleSpares(userId, before) {
      const rows = await cardRows(db).where(and(kept(userId), isNotNull(cards.replacesCardId), eq(cards.translation, ''), lt(cards.createdAt, before)));
      if (rows.length === 0) return [];
      // Each card is tried again at most once per SPARE_RETRY_MS, and only by one caller: rounds read at the same time
      // (or a model that keeps failing) never queue the same card again and again.
      const tried = await db
        .update(cards)
        .set({ prepareTriedAt: new Date() })
        .where(and(inArray(cards.id, rows.map((r) => r.card.id)), or(isNull(cards.prepareTriedAt), lt(cards.prepareTriedAt, new Date(Date.now() - SPARE_RETRY_MS)))))
        .returning({ id: cards.id });
      return tried.map((r) => r.id);
    },
    async check(userId, checkId) {
      const [row] = await db
        .select({ check: quickChecks, card: cards, deckTopic: decks.topic })
        .from(quickChecks)
        .innerJoin(cards, eq(quickChecks.cardId, cards.id))
        .innerJoin(decks, eq(cards.deckId, decks.id))
        .where(and(kept(userId), eq(quickChecks.id, checkId)));
      return row ? { check: toCheck(row.check), card: toCard(row) } : null;
    },
    async markChecked(userId, day, cardId) {
      const one = sql`${JSON.stringify([cardId])}::jsonb`;
      await db
        .insert(reviewDays)
        .values({ userId, reviewDay: day, checked: [cardId] })
        .onConflictDoUpdate({ target: [reviewDays.userId, reviewDays.reviewDay], set: { checked: sql`(${reviewDays.checked} - ${cardId}::text) || ${one}` } });
    },
    async addNew(userId, day, count) {
      await db
        .insert(reviewDays)
        .values({ userId, reviewDay: day, extraNew: count })
        .onConflictDoUpdate({ target: [reviewDays.userId, reviewDays.reviewDay], set: { extraNew: sql`${reviewDays.extraNew} + ${count}` } });
    },
    async widgetCardOpen(userId) {
      const [row] = await db.select({ closedAt: users.widgetCardClosedAt }).from(users).where(eq(users.id, userId));
      return !row?.closedAt;
    },
    async closeWidgetCard(userId) {
      await db.update(users).set({ widgetCardClosedAt: new Date() }).where(and(eq(users.id, userId), isNull(users.widgetCardClosedAt)));
    },
  };
}
