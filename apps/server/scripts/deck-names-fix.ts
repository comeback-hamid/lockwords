import { and, gte, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';

import { createDb } from '../src/db/client.js';
import { decks } from '../src/db/schema.js';

// Deck names in the learner's own language that sit under the wrong deck (Hamid, 2026-12-14: "deck pictures look
// shifted by one deck"; "Hello and Goodbye" was called "About me"). From 2026-12-13 (low-level plans follow a syllabus)
// until the fix in src/llm/tailor-plan.ts, an A0–B1 plan tailored with a theme first deck could get its names one deck
// off. Which plans are off cannot be told from the data, so this takes the names off every plan deck of the plans made
// since that day. The server then names them again by itself the next time the learner's plan is read
// (src/plan/texts.ts: one cheap call per plan; until then a deck shows its title in the learned language).
//
//   DATABASE_URL=… npx tsx scripts/deck-names-fix.ts                     count only, changes nothing
//   DATABASE_URL=… npx tsx scripts/deck-names-fix.ts --run               take the names off
//   DATABASE_URL=… npx tsx scripts/deck-names-fix.ts --since 2026-12-13  plans made from this day on (the default)
//
// Safe to run again: a second run finds only the plans made since, with the names the fixed server gave them, and
// those are named once more. Run it once, after the fixed server is live.
// The cloud database: its CA file goes in NODE_EXTRA_CA_CERTS (see .do/with-db-ca.sh).
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const run = process.argv.includes('--run');
const sinceArg = process.argv.indexOf('--since');
const since = new Date(`${sinceArg > 0 ? process.argv[sinceArg + 1] : '2026-12-13'}T00:00:00Z`);
if (Number.isNaN(since.getTime())) throw new Error('--since must be a day like 2026-12-13');

const { db, pool } = createDb(url);
// A plan's decks are made together: the plan was made on the day its first plan deck was.
const made = await db
  .select({ userId: decks.userId })
  .from(decks)
  .where(and(isNotNull(decks.planState), isNull(decks.removedAt)))
  .groupBy(decks.userId)
  .having(gte(sql`min(${decks.createdAt})`, since));
const users = made.map((r) => r.userId);
const named = and(inArray(decks.userId, users), isNotNull(decks.planState), ne(decks.kind, 'random'), isNull(decks.removedAt), isNotNull(decks.titleTranslation));
const count = users.length ? (await db.select({ n: sql<number>`count(*)::int` }).from(decks).where(named))[0]!.n : 0;
console.log(`${users.length} plan${users.length === 1 ? '' : 's'} made since ${since.toISOString().slice(0, 10)}, ${count} deck name${count === 1 ? '' : 's'} in the learner's language.`);
if (run && count) {
  const cleared = await db.update(decks).set({ titleTranslation: null }).where(named).returning({ id: decks.id });
  console.log(`Took ${cleared.length} name${cleared.length === 1 ? '' : 's'} off. Each plan is named again the next time it is read.`);
} else if (!run) console.log('Counted only. Add --run to take the names off.');
await pool.end();
