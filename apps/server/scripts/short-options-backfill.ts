import { eq, sql } from 'drizzle-orm';

import { createDb } from '../src/db/client.js';
import { createLearnerPlanStore } from '../src/db/plan.js';
import { quickChecks } from '../src/db/schema.js';
import { buildChecks, checkFor, claudeQuickCheckMaker, fits, fixtureQuickCheckMaker, shortRights, type RawCheck } from '../src/llm/quick-checks.js';
import { optionsIn } from '../src/plan/learner.js';
import { levelCode } from '../src/plan/template.js';

// Build 18 (Hamid, 2026-12-09, item 112): every option of pick the meaning is 5 words at most. New checks follow the
// rule (src/llm/quick-checks.ts). This script is for the checks saved before: it finds every "pick the meaning" check
// with an option that is too long, and with --run makes its options again, in place (the check keeps its id, so a
// round that is open keeps working).
//
//   DATABASE_URL=… npx tsx scripts/short-options-backfill.ts                   count only, changes nothing
//   DATABASE_URL=… npx tsx scripts/short-options-backfill.ts --run --limit 20  fix the checks of 20 decks
//
// --run needs ANTHROPIC_API_KEY (and OPENAI_API_KEY for the writer model): per deck one call for the short right
// options, and one more only when a check has fewer than 2 short wrong options left. `--stand-in` uses the stand-in
// maker instead (local tests only). A check that cannot be made short is left as it is and counted.
// Safe to run again: a check whose options all fit is skipped.
// The cloud database: its CA file goes in NODE_EXTRA_CA_CERTS (see .do/with-db-ca.sh).
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const run = process.argv.includes('--run');
const standIn = process.argv.includes('--stand-in');
const limitArg = process.argv.indexOf('--limit');
const limit = limitArg > 0 ? Number(process.argv[limitArg + 1]) : 20;
if (!Number.isInteger(limit) || limit < 1) throw new Error('--limit must be a whole number above 0');

const { db, pool } = createDb(url);
type Row = { id: string; options: string[]; answer: number; options_in: string; word: string; translation: string; meaning: string | null; deck_id: string; user_id: string };
const all = await db.execute<Row>(sql`
  select q.id, q.options, q.answer, q.options_in, c.word, c.translation, c.meaning, c.deck_id, d.user_id
  from quick_checks q join cards c on c.id = q.card_id join decks d on d.id = c.deck_id
  where q.type = 'meaning' and c.removed_at is null and d.removed_at is null
  order by d.created_at, c.position`);
const long = all.rows.filter((r) => r.options.some((o) => !fits(o)));
const decks = new Map<string, Row[]>();
for (const r of long) decks.set(r.deck_id, [...(decks.get(r.deck_id) ?? []), r]);
const inTarget = long.filter((r) => r.options_in === 'target').length;
console.log(`${long.length} of ${all.rows.length} pick-the-meaning checks have an option longer than 5 words, in ${decks.size} deck${decks.size === 1 ? '' : 's'} (${inTarget} in the learned language, ${long.length - inTarget} in the learner's own).`);
for (const r of long.slice(0, 5)) console.log(`  ${r.word}: ${r.options.map((o, i) => (i === r.answer ? `[${o}]` : o)).join(' | ')}`);

if (!run) console.log('Counted only. Add --run to make them short (--limit N decks, 20 if left out).');
else if (!standIn && !process.env.ANTHROPIC_API_KEY) throw new Error('--run needs ANTHROPIC_API_KEY');
else {
  const maker = standIn ? fixtureQuickCheckMaker : claudeQuickCheckMaker(process.env.ANTHROPIC_API_KEY!, fetch, process.env.OPENAI_API_KEY);
  const plan = createLearnerPlanStore(db);
  let fixed = 0, left = 0;
  for (const [deckId, rows] of [...decks].slice(0, limit)) {
    const learner = await plan.learner(rows[0]!.user_id);
    if (!learner) {
      left += rows.length;
      continue;
    }
    const lang = optionsIn(levelCode(learner));
    // The wrong options a check already has are kept when they fit. New ones are written only for a check with fewer than 2.
    const kept = rows.map((r) => (r.options_in === (lang === 'target' && r.meaning ? 'target' : 'native') ? r.options.filter((o, i) => i !== r.answer && fits(o)) : []));
    const need = rows.filter((_, i) => kept[i]!.length < 2);
    const [shorts, raw] = await Promise.all([
      shortRights(maker, learner, rows, lang),
      need.length ? maker.checks(learner, need.map((r) => ({ word: r.word })), lang).catch((): RawCheck[] => []) : ([] as RawCheck[]),
    ]);
    const others = (await db.execute<{ translation: string }>(sql`select translation from cards where deck_id = ${deckId} and removed_at is null and translation <> ''`)).rows.map((o) => o.translation);
    for (const [i, r] of rows.entries()) {
      const written = need.includes(r) ? checkFor(raw, need, need.indexOf(r))?.meaning_wrong ?? [] : [];
      const made = buildChecks({ word: r.word, translation: r.translation, meaning: r.meaning, short: shorts[i] }, { word: r.word, meaning_wrong: [...kept[i]!, ...written] }, lang, others.filter((o) => o !== r.translation)).find((c) => c.type === 'meaning');
      if (!made) {
        left++;
        console.log(`  left as it is: ${r.word}`);
        continue;
      }
      await db.update(quickChecks).set({ options: made.options, answer: made.answer, optionsIn: made.optionsIn }).where(eq(quickChecks.id, r.id));
      fixed++;
    }
  }
  console.log(`Made short: ${fixed}. Left as they are: ${left}. ${Math.max(0, decks.size - limit)} deck${decks.size - limit === 1 ? '' : 's'} left for the next run.`);
}
await pool.end();
