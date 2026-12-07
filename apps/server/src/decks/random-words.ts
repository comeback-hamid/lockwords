import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';

import type { createDb } from '../db/client.js';
import { cards, decks, kaiMessages, profiles } from '../db/schema.js';
import { cardExample } from '../kai/abilities/words.js';
import { randomTitles, type PlanRow } from '../plan/order.js';

// "Random Words N": decks for single words the learner keeps from the chat. The server makes them; the learner never picks one.
// A word goes to the newest Random Words deck with room. When there is none, a new one starts with the next number.

// A word is the learner's ("In My words") only in a deck they can study now: not a later deck of the plan that is still
// a skeleton or being prepared. Those decks list words the learner has not met (found on Android, 2026-12-06).
export const studiedDeck = or(isNull(decks.planState), eq(decks.planState, 'ready'));
// A later plan deck, not started: its card of a word the learner adds now leaves it (the word moves to Random words).
const laterPlanDeck = inArray(decks.planState, ['skeleton', 'preparing']);

export const RANDOM_DECK_SIZE = 30;
export const randomDeckTitle = (n: number) => `Random Words ${n}`;

// `existing`: every Random Words deck the user ever had, newest first. `id: null` = make deck number `number`.
// A removed deck never takes a word, but it keeps its number: a title is never used twice.
export function pickRandomDeck(existing: readonly { id: string; count: number; removed?: boolean }[]): { id: string | null; number: number } {
  const at = existing.findIndex((d) => !d.removed && d.count < RANDOM_DECK_SIZE);
  return at < 0 ? { id: null, number: existing.length + 1 } : { id: existing[at]!.id, number: existing.length - at };
}

// deckTitle: the deck's saved title ("Random Words 1"; older app versions show it). deckLabel: the name the V2 app shows.
export type AddWordResult = { deckId: string; deckTitle: string; deckLabel?: string; count: number; already: boolean };
export type RandomWordsStore = {
  // Adds the word of one Kai message. Safe to repeat: the second call gives the first result.
  // `cardId`: the card this call made (none when nothing was added). The route starts its picture (decks/word-pictures.ts).
  add(userId: string, messageId: string): Promise<{ ok: true; result: AddWordResult; cardId?: string } | { ok: false; error: 'not_found' | 'no_word' }>;
};

type Db = ReturnType<typeof createDb>['db'];
type Reader = Pick<Db, 'select'>; // the database or a transaction

const randomDecksOf = (db: Reader, userId: string) =>
  db
    .select({
      id: decks.id,
      count: sql<number>`(select count(*)::int from cards where cards.deck_id = decks.id and cards.removed_at is null)` /* plain names: Drizzle drops the table name inside a one-table select */,
      removed: sql<boolean>`decks.removed_at is not null`,
    })
    .from(decks)
    .where(and(eq(decks.userId, userId), eq(decks.kind, 'random')))
    .orderBy(desc(decks.createdAt), desc(decks.title));

// The name the learner sees (V2): by the month the deck was started in, "Random words · December", then
// "Random words · December 2", as on the Decks tab (`randomTitles` in src/plan/order.ts). The saved title stays
// "Random Words N". `deckId: null` = the deck that would be started now.
export async function randomDeckLabel(db: Reader, userId: string, deckId: string | null, now: Date = new Date()): Promise<string> {
  const live = await db.select({ id: decks.id, createdAt: decks.createdAt }).from(decks).where(and(eq(decks.userId, userId), eq(decks.kind, 'random'), isNull(decks.removedAt)));
  const rows = [...live, ...(deckId ? [] : [{ id: 'new', createdAt: now }])].map((d) => ({ ...d, kind: 'random' as const }));
  return randomTitles(rows as PlanRow[]).get(deckId ?? 'new') ?? randomDeckTitle(1);
}

// The deck that would take a word right now: its saved title and the name the V2 chat shows on the Add button.
export async function nextRandomDeckTitle(db: Reader, userId: string): Promise<{ title: string; label: string }> {
  const next = pickRandomDeck(await randomDecksOf(db, userId));
  return { title: randomDeckTitle(next.number), label: await randomDeckLabel(db, userId, next.id) };
}

export function createRandomWordsStore(db: Db): RandomWordsStore {
  return {
    async add(userId, messageId) {
      return db.transaction(async (tx) => {
        // One at a time per user (the same lock as a chat turn): two fast taps cannot make two decks or a 31st card.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
        const [message] = await tx.select({ word: kaiMessages.word }).from(kaiMessages).where(and(eq(kaiMessages.id, messageId), eq(kaiMessages.userId, userId)));
        if (!message) return { ok: false as const, error: 'not_found' as const };
        const word = message.word;
        if (!word) return { ok: false as const, error: 'no_word' as const };
        if (word.result) return { ok: true as const, result: word.result };

        const save = async (result: AddWordResult, cardId?: string) => {
          await tx.update(kaiMessages).set({ word: { ...word, result } }).where(eq(kaiMessages.id, messageId));
          return { ok: true as const, result, cardId };
        };
        // Cards the learner still has in a deck, and the place for a new one (after every card, removed ones too, so the order holds).
        const countIn = async (deckId: string) => (await tx.select({ n: sql<number>`count(*)::int` }).from(cards).where(and(eq(cards.deckId, deckId), isNull(cards.removedAt))))[0]?.n ?? 0;
        const nextPosition = async (deckId: string) => (await tx.select({ n: sql<number>`coalesce(max(${cards.position}) + 1, 0)::int` }).from(cards).where(eq(cards.deckId, deckId)))[0]?.n ?? 0;

        // Already in the learner's words (any deck, capital letters ignored): nothing is added.
        const [have] = await tx
          .select({ deckId: decks.id, deckTitle: decks.title, kind: decks.kind })
          .from(cards)
          .innerJoin(decks, eq(cards.deckId, decks.id))
          .where(and(eq(decks.userId, userId), isNull(decks.removedAt), isNull(cards.removedAt), studiedDeck, sql`lower(${cards.word}) = lower(${word.word})`))
          .limit(1);
        if (have) return save({ deckId: have.deckId, deckTitle: have.deckTitle, deckLabel: have.kind === 'random' ? await randomDeckLabel(tx, userId, have.deckId) : have.deckTitle, count: await countIn(have.deckId), already: true });

        // The word moves: a later plan deck that lists it, not started, loses that card (one word shorter, no refill).
        // Only a card nobody reviewed: never stage 1 or more, never swiped.
        const later = await tx
          .select({ id: cards.id })
          .from(cards)
          .innerJoin(decks, eq(cards.deckId, decks.id))
          .where(and(eq(decks.userId, userId), isNull(decks.removedAt), laterPlanDeck, isNull(cards.removedAt), eq(cards.stage, 0), isNull(cards.lastReviewedAt), eq(cards.known, false), sql`lower(${cards.word}) = lower(${word.word})`));
        if (later.length) await tx.update(cards).set({ removedAt: new Date() }).where(inArray(cards.id, later.map((c) => c.id)));
        const target = pickRandomDeck(await randomDecksOf(tx, userId));
        const title = randomDeckTitle(target.number);
        let deckId = target.id;
        if (!deckId) {
          const [profile] = await tx.select({ cefr: profiles.cefr }).from(profiles).where(eq(profiles.userId, userId));
          const [made] = await tx
            .insert(decks)
            .values({ userId, topic: title, title, reason: 'Single words you saved.', cefr: profile?.cefr ?? 'A1', status: 'ready', kind: 'random' })
            .returning({ id: decks.id });
          deckId = made!.id;
        }
        const [card] = await tx
          .insert(cards)
          .values({ deckId, position: await nextPosition(deckId), word: word.word, translation: word.translation, example: cardExample(word.example), exampleTranslation: word.exampleTranslation })
          .returning({ id: cards.id });
        return save({ deckId, deckTitle: title, deckLabel: await randomDeckLabel(tx, userId, deckId), count: await countIn(deckId), already: false }, card!.id);
      });
    },
  };
}
