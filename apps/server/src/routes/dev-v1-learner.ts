import { sql } from 'drizzle-orm';
import { Hono } from 'hono';

import type { createDb } from '../db/client.js';

type Db = ReturnType<typeof createDb>['db'];

// Local test runs only, mounted next to `/dev/clock` (never in production, never with a real image key). Not part of
// the app's API, so it is not in `openapi.json`.
//
// Why: a Maestro flow checks what a V1 learner sees when they open V2 (docs/v2/join-findings.md 1): no plan, "Make my
// plan", and their old decks kept. A fresh install can only become a V2 learner, so this turns one into a V1 learner:
// the plan is gone; a deck with a swiped word stays as a V1 deck (no plan place); the plan's other decks are removed.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function makeV1Learner(db: Db, userId: string): Promise<{ keptDecks: number }> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`delete from plan_changes where user_id = ${userId}`);
    await tx.execute(sql`delete from plans where user_id = ${userId}`);
    const kept = await tx.execute(sql`
      update decks set plan_state = null, position = null, situation = null, spares = null, status = 'ready'
      where user_id = ${userId} and plan_state is not null and removed_at is null
        and exists (select 1 from cards c where c.deck_id = decks.id and c.removed_at is null and (c.planted_at is not null or c.stage > 0 or c.known))
      returning id`);
    await tx.execute(sql`update decks set removed_at = now() where user_id = ${userId} and plan_state is not null and removed_at is null`);
    return { keptDecks: kept.rows.length };
  });
}

export function devV1LearnerRoutes(db: Db) {
  const app = new Hono();
  app.post('/dev/v1-learner', async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const userId = body && typeof body === 'object' ? (body as { userId?: unknown }).userId : undefined;
    if (typeof userId !== 'string' || !UUID.test(userId)) return c.json({ error: 'userId must be a user id' }, 400);
    return c.json(await makeV1Learner(db, userId));
  });
  return app;
}
