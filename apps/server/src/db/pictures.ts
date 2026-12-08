import { and, asc, eq, isNull, sql } from 'drizzle-orm';

import type { PicturesStore } from '../app.js';
import type { createDb } from './client.js';
import { cardPictures, cards, decks } from './schema.js';

// The path a card's picture is served at; the routes put the server's address in front.
export const picturePath = (pictureId: string | null) => (pictureId ? `/pictures/${pictureId}` : null);

export function createPicturesStore(db: ReturnType<typeof createDb>['db']): PicturesStore {
  return {
    async todo(deckId, cardId) {
      const rows = await db
        .select({ cardId: cards.id, word: cards.word, translation: cards.translation, pictureHint: cards.pictureHint })
        .from(cards)
        .where(and(eq(cards.deckId, deckId), isNull(cards.removedAt), isNull(cards.pictureId), cardId ? eq(cards.id, cardId) : undefined))
        .orderBy(asc(cards.position));
      return rows;
    },
    async save(_deckId, pictures) {
      if (!pictures.length) return;
      // A sheet's pictures land together or not at all.
      await db.transaction(async (tx) => {
        const rows = await tx.insert(cardPictures).values(pictures.map((p) => ({ data: p.data }))).returning({ id: cardPictures.id });
        for (const [i, p] of pictures.entries()) await tx.update(cards).set({ pictureId: rows[i]!.id }).where(eq(cards.id, p.cardId));
      });
    },
    async finish(deckId, status) {
      // Only a run that is still open is closed, so a late second run cannot turn "ready" into "failed".
      await db.update(decks).set({ picturesStatus: status }).where(and(eq(decks.id, deckId), eq(decks.picturesStatus, 'making')));
    },
    async read(id) {
      const [row] = await db.select({ data: cardPictures.data }).from(cardPictures).where(eq(cardPictures.id, id));
      return row?.data ?? null;
    },
  };
}

// "Random Words N" decks that have words with no picture (words kept before single words got pictures, or whose
// picture failed). Oldest deck first. Read by scripts/word-pictures-backfill.ts.
export async function missingWordPictures(db: ReturnType<typeof createDb>['db']): Promise<{ deckId: string; userId: string; words: number }[]> {
  return db
    .select({ deckId: decks.id, userId: decks.userId, words: sql<number>`count(*)::int` })
    .from(cards)
    .innerJoin(decks, eq(cards.deckId, decks.id))
    .where(and(eq(decks.kind, 'random'), isNull(decks.removedAt), isNull(cards.removedAt), isNull(cards.pictureId)))
    .groupBy(decks.id, decks.userId, decks.createdAt)
    .orderBy(asc(decks.createdAt), asc(decks.id));
}

// The V3 fresh start (Hamid, 2026-12-08: "remove old data, start fresh with the new pictures"; docs/design/ILLUSTRATION-STYLE.md).
// `countPictures`: what is stored. `clearAllPictures`: deletes every stored picture (cards' and decks' own), in one
// transaction, and sets every deck that had a drawing run to "failed" with all its tries back, so the next look at the
// plan draws it again in the new style (src/plan/pictures.ts, src/plan/own-pictures.ts). "Random Words" decks are drawn
// by scripts/word-pictures-backfill.ts. Users, decks, words and progress are not touched. Run by scripts/pictures-fresh-start.ts.
type Db = ReturnType<typeof createDb>['db'];
export async function countPictures(db: Db): Promise<{ pictures: number; cards: number; decks: number }> {
  const [[p], [c], [d]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(cardPictures),
    db.select({ n: sql<number>`count(*)::int` }).from(cards).where(sql`${cards.pictureId} is not null`),
    db.select({ n: sql<number>`count(*)::int` }).from(decks).where(sql`${decks.pictureId} is not null`),
  ]);
  return { pictures: p!.n, cards: c!.n, decks: d!.n };
}

export async function clearAllPictures(db: Db): Promise<{ pictures: number; cards: number; decks: number; redraw: number }> {
  return db.transaction(async (tx) => {
    const c = await tx.update(cards).set({ pictureId: null }).where(sql`${cards.pictureId} is not null`).returning({ id: cards.id });
    const d = await tx.update(decks).set({ pictureId: null }).where(sql`${decks.pictureId} is not null`).returning({ id: decks.id });
    const redraw = await tx
      .update(decks)
      .set({ picturesStatus: 'failed', picturesTries: 0, picturesTriedAt: null })
      .where(sql`${decks.picturesStatus} <> 'none'`)
      .returning({ id: decks.id });
    await tx.update(decks).set({ pictureTries: 0, pictureTriedAt: null }).where(sql`${decks.pictureTries} > 0 or ${decks.pictureTriedAt} is not null`);
    const p = await tx.delete(cardPictures).returning({ id: cardPictures.id });
    return { pictures: p.length, cards: c.length, decks: d.length, redraw: redraw.length };
  });
}
