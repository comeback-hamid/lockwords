import { sql } from 'drizzle-orm';
import { Hono } from 'hono';

import type { createDb } from '../db/client.js';

type Db = ReturnType<typeof createDb>['db'];

// Local test runs only, mounted next to `/dev/clock` (never in production, never with a real image key). Not part of
// the app's API, so it is not in `openapi.json`.
//
// Why: a Maestro flow checks the V3 "Make a sentence" practice card (docs/product.md 7.2, "V3 batch 3"). It is for B1
// and up, from stage 4, so a fresh learner would need days of reviews to see it. This makes the learner B1, puts every
// word they have seen at stage 4, and forgets the day's waiting "Continue" round, so the next one is built again with
// Make a sentence checks.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const READY_STAGE = 4;

export async function makePracticeReady(db: Db, userId: string): Promise<{ words: number }> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`update profiles set level = 'intermediate', cefr = 'b1' where user_id = ${userId}`);
    const words = await tx.execute(sql`update cards set stage = ${READY_STAGE} where deck_id in (select id from decks where user_id = ${userId}) and (planted_at is not null or stage > 0) and removed_at is null returning id`);
    await tx.execute(sql`update review_days set next = null where user_id = ${userId}`);
    return { words: words.rows.length };
  });
}

export function devPracticeReadyRoutes(db: Db) {
  const app = new Hono();
  app.post('/dev/practice-ready', async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const userId = body && typeof body === 'object' ? (body as { userId?: unknown }).userId : undefined;
    if (typeof userId !== 'string' || !UUID.test(userId)) return c.json({ error: 'userId must be a user id' }, 400);
    return c.json(await makePracticeReady(db, userId));
  });
  return app;
}
