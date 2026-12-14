import { createDb } from '../src/db/client.js';
import { createWordInfoStore } from '../src/db/word-info.js';
import { claudeWordInfoMaker, fixtureWordInfoMaker, INFO_BATCH, makeInfo } from '../src/llm/word-info.js';

// The word info line on the back of a card (Hamid, 2026-12-14): "noun · everyday · B1". New plan words get it from the
// card writer. This script fills it for the words made before, for every learner at once. (The server also fills a
// learner's own cards, 40 at a time, whenever they open a round: src/review/word-info.ts. So this script is only the
// fast way.)
//
//   DATABASE_URL=… npx tsx scripts/word-info-backfill.ts                     count only, changes nothing
//   DATABASE_URL=… npx tsx scripts/word-info-backfill.ts --run --limit 2000  fill 2,000 words (400 if left out)
//
// --run needs ANTHROPIC_API_KEY (and OPENAI_API_KEY for the writer model): one small call per 40 words of a language,
// about 2,500 tokens in and 1,500 out. `--stand-in` uses the stand-in maker (local tests only).
// Safe to run again: a card that has its info is skipped, and a word the model gave no good info for stays without
// (it is counted as "left" and tried again by the next run).
// The cloud database: its CA file goes in NODE_EXTRA_CA_CERTS (see .do/with-db-ca.sh).
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const run = process.argv.includes('--run');
const standIn = process.argv.includes('--stand-in');
const limitArg = process.argv.indexOf('--limit');
const limit = limitArg > 0 ? Number(process.argv[limitArg + 1]) : 400;
if (!Number.isInteger(limit) || limit < 1) throw new Error('--limit must be a whole number above 0');

const { db, pool } = createDb(url);
const store = createWordInfoStore(db);
const { count, todo } = await store.missing(limit);
console.log(`${count} word${count === 1 ? '' : 's'} with no info line (one model call per ${INFO_BATCH} words of a language).`);

if (!run) console.log('Counted only. Add --run to fill them (--limit N words, 400 if left out).');
else if (!standIn && !process.env.ANTHROPIC_API_KEY) throw new Error('--run needs ANTHROPIC_API_KEY');
else if (todo.length) {
  const maker = standIn ? fixtureWordInfoMaker : claudeWordInfoMaker(process.env.ANTHROPIC_API_KEY!, fetch, process.env.OPENAI_API_KEY);
  let filled = 0;
  // Saved after every call, so a run that is stopped keeps what it made.
  for (let from = 0; from < todo.length; from += INFO_BATCH) {
    const made = await makeInfo(maker, todo.slice(from, from + INFO_BATCH));
    await store.save(made);
    filled += made.length;
    console.log(`  ${Math.min(from + INFO_BATCH, todo.length)} of ${todo.length} read, ${filled} filled`);
  }
  console.log(`Filled: ${filled}. No good info: ${todo.length - filled}. ${Math.max(0, count - todo.length)} word${count - todo.length === 1 ? '' : 's'} left for the next run.`);
}
await pool.end();
