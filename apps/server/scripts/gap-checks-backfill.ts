import { eq, sql } from 'drizzle-orm';

import { createDb } from '../src/db/client.js';
import { createLearnerPlanStore } from '../src/db/plan.js';
import { quickChecks } from '../src/db/schema.js';
import { checkFor, claudeQuickCheckMaker, fixtureQuickCheckMaker, GAP_WRONGS, moreGap, wantsGapTranslation, type RawMore } from '../src/llm/quick-checks.js';

// Hamid, 2026-12-14: a fill-the-gap card has 3 options (it had 2), and a learner at A0 or A1 sees the sentence in
// their own language under it. New checks follow both rules (src/llm/quick-checks.ts). This script is for the checks
// saved before: with --run each gets one more wrong option, and for a learner at A0 or A1 its translation, in place
// (the check keeps its id, its sentence and the options it has, so a round that is open keeps working).
//
//   DATABASE_URL=… npx tsx scripts/gap-checks-backfill.ts                   count only, changes nothing
//   DATABASE_URL=… npx tsx scripts/gap-checks-backfill.ts --run --limit 50  fix the checks of 50 decks (20 if left out)
//
// --run needs ANTHROPIC_API_KEY (and OPENAI_API_KEY for the writer model): one small call per deck. `--stand-in` uses
// the stand-in maker (local tests only). Safe to run again: a check with 3 options (and, at A0 or A1, a translation)
// is skipped; one the model gave nothing good for is left as it is and counted.
// The cloud database: its CA file goes in NODE_EXTRA_CA_CERTS (see .do/with-db-ca.sh).
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const run = process.argv.includes('--run');
const standIn = process.argv.includes('--stand-in');
const limitArg = process.argv.indexOf('--limit');
const limit = limitArg > 0 ? Number(process.argv[limitArg + 1]) : 20;
if (!Number.isInteger(limit) || limit < 1) throw new Error('--limit must be a whole number above 0');

const { db, pool } = createDb(url);
const plan = createLearnerPlanStore(db);
type Row = { id: string; prompt: string; options: string[]; answer: number; translation: string | null; translation_answer: string | null; word: string; deck_id: string; user_id: string };
const all = await db.execute<Row>(sql`
  select q.id, q.prompt, q.options, q.answer, q.translation, q.translation_answer, c.word, c.deck_id, d.user_id
  from quick_checks q join cards c on c.id = q.card_id join decks d on d.id = c.deck_id
  where q.type = 'gap' and c.removed_at is null and d.removed_at is null
  order by d.created_at, c.position`);
// Who is at A0 or A1 is read once per learner.
const low = new Map<string, boolean>();
const learners = new Map<string, Awaited<ReturnType<typeof plan.learner>>>();
for (const userId of new Set(all.rows.map((r) => r.user_id))) {
  const learner = await plan.learner(userId);
  learners.set(userId, learner);
  low.set(userId, !!learner && wantsGapTranslation(learner));
}
const short = (r: Row) => r.options.length < GAP_WRONGS + 1;
const bare = (r: Row) => low.get(r.user_id) === true && !r.translation;
const todo = all.rows.filter((r) => learners.get(r.user_id) && (short(r) || bare(r)));
const decks = new Map<string, Row[]>();
for (const r of todo) decks.set(r.deck_id, [...(decks.get(r.deck_id) ?? []), r]);
console.log(`${all.rows.length} fill-the-gap checks: ${todo.filter(short).length} with 2 options, ${todo.filter(bare).length} with no translation for a learner at A0 or A1, in ${decks.size} deck${decks.size === 1 ? '' : 's'}.`);

if (!run) console.log('Counted only. Add --run to fix them (--limit N decks, 20 if left out).');
else if (!standIn && !process.env.ANTHROPIC_API_KEY) throw new Error('--run needs ANTHROPIC_API_KEY');
else {
  const maker = standIn ? fixtureQuickCheckMaker : claudeQuickCheckMaker(process.env.ANTHROPIC_API_KEY!, fetch, process.env.OPENAI_API_KEY);
  let fixed = 0, left = 0;
  for (const rows of [...decks.values()].slice(0, limit)) {
    const learner = learners.get(rows[0]!.user_id)!;
    const raw = await maker.gapMore!(learner, rows.map((r) => ({ word: r.word, sentence: r.prompt, answer: r.options[r.answer] ?? r.word, wrong: r.options.filter((_, i) => i !== r.answer) }))).catch((error): RawMore[] => {
      console.warn(`  a deck failed: ${error instanceof Error ? error.message : String(error)}`);
      return [];
    });
    for (const [i, r] of rows.entries()) {
      const made = moreGap({ options: r.options, answer: r.answer, translation: r.translation, translationAnswer: r.translation_answer }, checkFor(raw as never, rows, i) as RawMore | undefined, low.get(r.user_id) === true);
      if (!made) {
        left++;
        continue;
      }
      await db.update(quickChecks).set(made).where(eq(quickChecks.id, r.id));
      fixed++;
    }
  }
  console.log(`Fixed: ${fixed}. Left as they are: ${left}. ${Math.max(0, decks.size - limit)} deck${decks.size - limit === 1 ? '' : 's'} left for the next run.`);
}
await pool.end();
