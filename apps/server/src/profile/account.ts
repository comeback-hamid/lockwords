import { sql } from 'drizzle-orm';

import type { createDb } from '../db/client.js';

// "Delete account" (docs/product.md 8). The one place where rows are really deleted.
export type AccountStore = {
  // Removes everything of one learner in one transaction. A learner with nothing saved is fine.
  // Word sounds stay (they are shared). A picture goes only when no other learner's card shows it.
  remove(userId: string): Promise<void>;
};

export function createAccountStore(db: ReturnType<typeof createDb>['db']): AccountStore {
  return {
    async remove(userId) {
      await db.transaction(async (tx) => {
        const theirCards = sql`(select c.id from cards c join decks d on d.id = c.deck_id where d.user_id = ${userId})`;
        const pictures = (await tx.execute(sql`select distinct c.picture_id as id from cards c join decks d on d.id = c.deck_id where d.user_id = ${userId} and c.picture_id is not null union select picture_id from decks where user_id = ${userId} and picture_id is not null`)).rows.map((r) => String(r.id));
        // Rows that point at cards go first, then the cards, the decks, and the learner last.
        await tx.execute(sql`delete from quick_checks where card_id in ${theirCards}`);
        await tx.execute(sql`delete from review_events where user_id = ${userId} or card_id in ${theirCards}`);
        for (const table of ['review_days', 'kai_notices', 'kai_openers', 'kai_events', 'kai_messages', 'kai_notes', 'plan_changes', 'plans', 'widget_plans', 'deck_plans', 'word_test_results', 'learner_access', 'message_reports'])
          await tx.execute(sql`delete from ${sql.identifier(table)} where user_id = ${userId}`);
        await tx.execute(sql`delete from cards where deck_id in (select id from decks where user_id = ${userId})`);
        await tx.execute(sql`delete from decks where user_id = ${userId}`);
        await tx.execute(sql`delete from profiles where user_id = ${userId}`);
        await tx.execute(sql`delete from users where id = ${userId}`);
        for (const id of pictures) await tx.execute(sql`delete from card_pictures where id = ${id} and not exists (select 1 from cards where picture_id = ${id})`);
      });
    },
  };
}
