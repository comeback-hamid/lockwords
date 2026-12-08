import { createDb } from '../src/db/client.js';
import { clearAllPictures, countPictures } from '../src/db/pictures.js';

// The V3 fresh start (Hamid, 2026-12-08): delete every stored word and deck picture, so every card gets a new one in
// the new style (docs/design/ILLUSTRATION-STYLE.md). Users, decks, words and progress stay. BACK UP THE DATABASE FIRST.
//
//   DATABASE_URL=… npx tsx scripts/pictures-fresh-start.ts         count only, changes nothing
//   DATABASE_URL=… npx tsx scripts/pictures-fresh-start.ts --run   delete them
//
// After --run: topic and plan decks are drawn again by themselves on the learner's next look at the plan
// (src/plan/pictures.ts). "Random Words" decks: run scripts/word-pictures-backfill.ts --run.
// The cloud database: its CA file goes in NODE_EXTRA_CA_CERTS (see .do/with-db-ca.sh).
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const { db, pool } = createDb(url);
const before = await countPictures(db);
console.log(`Stored: ${before.pictures} pictures; ${before.cards} cards and ${before.decks} decks point at one.`);
if (process.argv.includes('--run')) {
  const done = await clearAllPictures(db);
  console.log(`Deleted ${done.pictures} pictures; cleared ${done.cards} cards and ${done.decks} decks; ${done.redraw} decks will be drawn again.`);
  console.log('Left:', await countPictures(db));
} else console.log('Counted only. Add --run to delete them (back up the database first).');
await pool.end();
