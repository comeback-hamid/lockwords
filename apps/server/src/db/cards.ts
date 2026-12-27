import { and, asc, desc, eq, isNotNull, isNull, min, sql } from 'drizzle-orm';

import type { CardsStore } from '../app.js';
import { cardRows, createReviewStore, kept, toCard, type ReviewStore } from '../review/store.js';
import { countedDays, goalSeconds, keptSeconds, minutesOf } from '../review/practice-time.js';
import { isPlanted } from '../review/srs.js';
import type { TodayEvent } from '../review/summary.js';
import type { createDb } from './client.js';
import { plantedSql, unseenSql } from './growth.js';
import { picturePath } from './pictures.js';
import { cardExamples, cards, decks, profiles, reviewDays, reviewEvents } from './schema.js';

// The hard words list is the whole list, so it matches the count on the Progress tab. The limit only guards the answer's size.
const HARD_WORDS_MAX = 500;
const WIDGET_FILL_MAX = 60; // 48 hours have 64 day slots of 5 looks a word: far more words than the widget can show
const forWidget = (r: { card: typeof cards.$inferSelect }) => ({ id: r.card.id, word: r.card.word, translation: r.card.translation, createdAt: r.card.createdAt, example: r.card.example, stage: r.card.stage, ...(r.card.pictureId ? { imageUrl: picturePath(r.card.pictureId) } : {}) });

export function createCardsStore(db: ReturnType<typeof createDb>['db']): CardsStore & ReviewStore {
  const mine = () => cardRows(db);
  return {
    // The round, the history of swipes and answers, undo, spare words and the review day: src/review/store.ts (V2).
    ...createReviewStore(db),
    async examples(cardId) {
      const rows = await db.select({ example: cardExamples.example }).from(cardExamples).where(eq(cardExamples.cardId, cardId)).orderBy(asc(cardExamples.createdAt), asc(cardExamples.id));
      return rows.map((r) => r.example);
    },
    async addExamples(cardId, examples) {
      if (examples.length) await db.insert(cardExamples).values(examples.map((example) => ({ cardId, example })));
    },
    async restore(userId, id, now) {
      const [row] = await mine().where(and(kept(userId), eq(cards.id, id)));
      if (!row) return 'not_found';
      if (!row.card.known) return 'not_known';
      // Back in the word list. A planted word is due today; an unseen one waits its turn as a new word.
      await db.update(cards).set({ known: false, dueAt: isPlanted(row.card) ? now : null }).where(eq(cards.id, id));
      return { id, stage: row.card.stage, planted: isPlanted(row.card) };
    },
    async history(userId, day) {
      const live = and(eq(reviewEvents.userId, userId), isNull(reviewEvents.undoneAt));
      const [marks] = await db.select({ practiced: reviewDays.practiced }).from(reviewDays).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
      const [[profile], dayRows, rows, timed] = await Promise.all([
        db.select({ name: profiles.name, dailyMinutes: profiles.dailyMinutes }).from(profiles).where(eq(profiles.userId, userId)),
        db.selectDistinct({ day: reviewEvents.reviewDay }).from(reviewEvents).where(live).orderBy(desc(reviewEvents.reviewDay)).limit(1000),
        db
          .select({ cardId: reviewEvents.cardId, kind: reviewEvents.kind, at: reviewEvents.createdAt, before: reviewEvents.before, after: reviewEvents.after })
          .from(reviewEvents)
          .where(and(live, eq(reviewEvents.reviewDay, day)))
          .orderBy(asc(reviewEvents.createdAt)),
        // b20: the days the new app sent practice time, and whether their goal was reached.
        db.select({ day: reviewDays.reviewDay, seconds: reviewDays.activeSeconds, metAt: reviewDays.goalMetAt }).from(reviewDays).where(and(eq(reviewDays.userId, userId), isNotNull(reviewDays.activeSeconds))),
      ]);
      const todayRow = timed.find((r) => r.day === day);
      return {
        name: profile?.name ?? null,
        days: countedDays(
          dayRows.map((r) => r.day),
          timed.map((r) => ({ day: r.day, met: r.metAt !== null })),
        ).sort((a, b) => (a < b ? 1 : -1)),
        practice: { seconds: todayRow?.seconds ?? 0, goalMinutes: minutesOf(profile?.dailyMinutes), goalReached: !!todayRow?.metAt },
        events: rows.map((r) => ({ cardId: r.cardId, kind: r.kind as TodayEvent['kind'], at: r.at, stage: r.after.stage, fresh: !isPlanted(r.before), from: r.before.stage })),
        // Item 107 follow-up: a word card shown again today and swiped Got it (an early review, or a word that came back).
        early: Object.entries(marks?.practiced ?? {}).filter(([, had]) => (had as { card?: string }).card === 'right').map(([cardId]) => cardId),
      };
    },
    async practiceTime(userId, day, sent, now) {
      // One send per learner at a time, so two quick sends are judged one after the other on what is saved.
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'practice:' + userId}))`);
        const [[profile], [row], [first]] = await Promise.all([
          tx.select({ dailyMinutes: profiles.dailyMinutes }).from(profiles).where(eq(profiles.userId, userId)),
          tx.select().from(reviewDays).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day))),
          tx.select({ at: min(reviewEvents.createdAt) }).from(reviewEvents).where(and(eq(reviewEvents.userId, userId), eq(reviewEvents.reviewDay, day), isNull(reviewEvents.undoneAt))),
        ]);
        const goalMinutes = minutesOf(profile?.dailyMinutes);
        const seconds = keptSeconds({ kept: row?.activeSeconds ?? null, keptAt: row?.practiceAt ?? null, firstAt: first?.at ?? null, sent, now });
        const goalMetAt = row?.goalMetAt ?? (seconds >= goalSeconds(goalMinutes) ? now : null);
        const values = { activeSeconds: seconds, practiceAt: now, goalMetAt };
        await tx.insert(reviewDays).values({ userId, reviewDay: day, ...values }).onConflictDoUpdate({ target: [reviewDays.userId, reviewDays.reviewDay], set: values });
        return { seconds, goalMinutes, goalReached: goalMetAt !== null };
      });
    },
    async get(userId, id) {
      const [row] = await mine().where(and(kept(userId), eq(cards.id, id)));
      return row ? toCard(row) : null;
    },
    async save(id, patch) {
      // Every save is a swipe or a good Use it sentence, so it also counts as practice.
      await db.update(cards).set({ ...patch, lastReviewedAt: new Date() }).where(eq(cards.id, id));
    },
    async hardWords(userId) {
      const rows = await mine()
        .where(and(kept(userId), eq(cards.hard, true), eq(cards.known, false)))
        .orderBy(desc(cards.createdAt), desc(cards.position))
        .limit(HARD_WORDS_MAX);
      return rows.map((r) => ({ word: r.card.word, translation: r.card.translation }));
    },
    async widgetWords(userId) {
      // The same hard words as the list above, with what the widget plan needs. Only words of a finished deck.
      const rows = await mine()
        .where(and(kept(userId), eq(decks.status, 'ready'), eq(cards.hard, true), eq(cards.known, false)))
        .orderBy(asc(cards.createdAt), asc(cards.position))
        .limit(HARD_WORDS_MAX);
      return rows.map(forWidget);
    },
    async widgetFill(userId, dayEnd) {
      const live = and(kept(userId), eq(decks.status, 'ready'), eq(cards.known, false), sql`${cards.translation} <> ''`);
      const [seen, coming] = await Promise.all([
        mine().where(and(live, plantedSql)).orderBy(asc(cards.dueAt), asc(cards.position), asc(cards.id)).limit(WIDGET_FILL_MAX),
        mine().where(and(live, unseenSql)).orderBy(asc(decks.position), asc(decks.createdAt), asc(cards.position), asc(cards.id)).limit(WIDGET_FILL_MAX),
      ]);
      const isDue = (r: (typeof seen)[number]) => r.card.dueAt != null && r.card.dueAt < dayEnd;
      return [
        ...seen.filter(isDue).map((r) => ({ ...forWidget(r), kind: 'review' as const })),
        ...coming.map((r) => ({ ...forWidget(r), kind: 'new' as const })),
        ...seen.filter((r) => !isDue(r)).map((r) => ({ ...forWidget(r), kind: 'review' as const })), // nothing new either: the next ones to come back
      ];
    },
    async remove(userId, id) {
      return db.transaction(async (tx) => {
        const [found] = await tx
          .select({ deckId: cards.deckId, kind: decks.kind })
          .from(cards)
          .innerJoin(decks, eq(cards.deckId, decks.id))
          .where(and(kept(userId), eq(cards.id, id)));
        if (!found) return false;
        const gone = await tx.update(cards).set({ removedAt: new Date() }).where(and(eq(cards.id, id), isNull(cards.removedAt))).returning({ id: cards.id });
        if (gone.length === 0) return false; // two removals at once: the second finds nothing
        // The deck's size follows, so every place that shows it (the deck, its card in the chat) is right. A Random Words deck counts its cards itself.
        if (found.kind !== 'random') await tx.update(decks).set({ wordCount: sql`(select count(*)::int from cards c where c.deck_id = ${found.deckId} and c.removed_at is null)` }).where(eq(decks.id, found.deckId));
        return true;
      });
    },
    async languages(userId) {
      const [p] = await db.select({ learningLanguage: profiles.learningLanguage, nativeLanguage: profiles.nativeLanguage, chatLanguage: profiles.chatLanguage, level: profiles.level, cefr: profiles.cefr }).from(profiles).where(eq(profiles.userId, userId));
      return p ?? { learningLanguage: '', nativeLanguage: '' };
    },
  };
}
