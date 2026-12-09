import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';

import type { CardsStore } from '../app.js';
import { cardRows, createReviewStore, kept, toCard, type ReviewStore } from '../review/store.js';
import { isPlanted } from '../review/srs.js';
import type { TodayEvent } from '../review/summary.js';
import type { createDb } from './client.js';
import { picturePath } from './pictures.js';
import { cardExamples, cards, decks, profiles, reviewDays, reviewEvents } from './schema.js';

// The hard words list is the whole list, so it matches the count on the Progress tab. The limit only guards the answer's size.
const HARD_WORDS_MAX = 500;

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
      const [[profile], dayRows, rows] = await Promise.all([
        db.select({ name: profiles.name }).from(profiles).where(eq(profiles.userId, userId)),
        db.selectDistinct({ day: reviewEvents.reviewDay }).from(reviewEvents).where(live).orderBy(desc(reviewEvents.reviewDay)).limit(1000),
        db
          .select({ cardId: reviewEvents.cardId, kind: reviewEvents.kind, at: reviewEvents.createdAt, before: reviewEvents.before, after: reviewEvents.after })
          .from(reviewEvents)
          .where(and(live, eq(reviewEvents.reviewDay, day)))
          .orderBy(asc(reviewEvents.createdAt)),
      ]);
      return {
        name: profile?.name ?? null,
        days: dayRows.map((r) => r.day),
        events: rows.map((r) => ({ cardId: r.cardId, kind: r.kind as TodayEvent['kind'], at: r.at, stage: r.after.stage, fresh: !isPlanted(r.before), from: r.before.stage })),
        // Item 107 follow-up: a word card shown again today and swiped Got it (an early review, or a word that came back).
        early: Object.entries(marks?.practiced ?? {}).filter(([, had]) => (had as { card?: string }).card === 'right').map(([cardId]) => cardId),
      };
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
      return rows.map((r) => ({ id: r.card.id, word: r.card.word, translation: r.card.translation, createdAt: r.card.createdAt, example: r.card.example, stage: r.card.stage, ...(r.card.pictureId ? { imageUrl: picturePath(r.card.pictureId) } : {}) }));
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
