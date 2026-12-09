import { and, asc, eq, inArray, sql } from 'drizzle-orm';

import type { HardCard, NextCard } from '../notifications/words.js';
import { cardRows, kept } from '../review/store.js';
import type { createDb } from './client.js';
import { unseenSql } from './growth.js';
import { cards, decks } from './schema.js';

// The cards the daily notification picks from (src/notifications/words.ts). Reads only.
export type NotificationStore = {
  hard(userId: string): Promise<HardCard[]>; // the same hard words as the widget plan
  unseen(userId: string, deckIds: string[]): Promise<NextCard[]>; // unseen words of these decks that have their meaning, in plan order
};

const MAX = 100; // far more than 7 days need; only guards the size of the read

export function createNotificationStore(db: ReturnType<typeof createDb>['db']): NotificationStore {
  return {
    async hard(userId) {
      // The widget's rule (src/db/cards.ts widgetWords): hard, not "Too easy", in a finished deck. Newest miss first.
      const rows = await cardRows(db)
        .where(and(kept(userId), eq(decks.status, 'ready'), eq(cards.hard, true), eq(cards.known, false)))
        .orderBy(sql`coalesce(${cards.lastMissAt}, ${cards.lastReviewedAt}) desc nulls last`, asc(cards.createdAt))
        .limit(MAX);
      return rows.map((r) => ({ id: r.card.id, word: r.card.word, translation: r.card.translation, missedAt: r.card.lastMissAt ?? r.card.lastReviewedAt }));
    },
    async unseen(userId, deckIds) {
      if (deckIds.length === 0) return [];
      // A skeleton card and a spare word still being made have no translation yet: never shown.
      const rows = await cardRows(db)
        .where(and(kept(userId), inArray(cards.deckId, deckIds), eq(decks.status, 'ready'), unseenSql, eq(cards.known, false), sql`${cards.translation} <> ''`))
        .orderBy(asc(decks.position), asc(cards.position))
        .limit(MAX);
      return rows.map((r) => ({ id: r.card.id, word: r.card.word, translation: r.card.translation, band: r.card.band }));
    },
  };
}
