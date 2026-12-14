import { eq, sql } from 'drizzle-orm';

import type { InfoTodo, WordInfo } from '../llm/word-info.js';
import type { createDb } from './client.js';
import { cards } from './schema.js';

// The cards that have no word info yet (src/llm/word-info.ts): words made before 2026-12-14, and the words of a writer
// that gives none (a deck made with Kai, a word added in the chat). No table of its own: `cards.info`, `cards.info_tried_at`.
type Db = ReturnType<typeof createDb>['db'];
export type WordInfoStore = {
  // The learner's next cards with no info, at most `limit`, each handed out once per `againMs` (one caller fills them).
  claim(userId: string, limit: number, now: Date, againMs: number): Promise<InfoTodo[]>;
  // Every learner's cards with no info, oldest deck first (the backfill script). `count` is all of them.
  missing(limit: number): Promise<{ count: number; todo: InfoTodo[] }>;
  save(rows: { id: string; info: WordInfo }[]): Promise<void>;
};

const READY = sql`c.info is null and c.translation <> '' and c.removed_at is null and d.removed_at is null`;

export function createWordInfoStore(db: Db): WordInfoStore {
  return {
    async claim(userId, limit, now, againMs) {
      const before = new Date(now.getTime() - againMs);
      const res = await db.execute<InfoTodo>(sql`
        update cards set info_tried_at = ${now.toISOString()}::timestamptz
        where id in (
          select c.id from cards c join decks d on d.id = c.deck_id
          where d.user_id = ${userId} and ${READY} and (c.info_tried_at is null or c.info_tried_at < ${before.toISOString()}::timestamptz)
          order by c.planted_at nulls last, d.position nulls last, c.position
          limit ${limit}
          for update of c skip locked)
        returning id, word, example, (select p.learning_language from profiles p where p.user_id = ${userId}) as language`);
      return res.rows.filter((r) => r.language);
    },
    async missing(limit) {
      const [{ n } = { n: 0 }] = (await db.execute<{ n: number }>(sql`select count(*)::int as n from cards c join decks d on d.id = c.deck_id where ${READY}`)).rows;
      const todo = await db.execute<InfoTodo>(sql`
        select c.id, c.word, c.example, p.learning_language as language
        from cards c join decks d on d.id = c.deck_id join profiles p on p.user_id = d.user_id
        where ${READY}
        order by d.created_at, c.position
        limit ${limit}`);
      return { count: n, todo: todo.rows };
    },
    async save(rows) {
      for (const r of rows) await db.update(cards).set({ info: r.info }).where(eq(cards.id, r.id));
    },
  };
}
