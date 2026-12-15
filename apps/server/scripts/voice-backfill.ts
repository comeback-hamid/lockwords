import { PgBoss } from 'pg-boss';

import { createDb } from '../src/db/client.js';
import { sendVoiceJob } from '../src/voice/jobs.js';
import { readCredits, tooMuch } from '../src/voice/credits.js';
import { forgetVoices, makeCost, missingVoices, voicesByLanguage } from '../src/voice/store.js';

// Sounds for older cards: cards made before word sounds (2026-12-02), or whose sound failed. This script only counts,
// or hands jobs to the running server; the server makes them (one audio call per new word, about $0.0016 each).
//
//   DATABASE_URL=… npx tsx scripts/voice-backfill.ts                  count only, changes nothing
//   DATABASE_URL=… npx tsx scripts/voice-backfill.ts --run --limit 20 queue the 20 oldest decks
//
//   DATABASE_URL=… npx tsx scripts/voice-backfill.ts --languages          the kept sounds per language
//   DATABASE_URL=… npx tsx scripts/voice-backfill.ts --redo ar --dry-run  count the kept Arabic sounds to make again
//   DATABASE_URL=… npx tsx scripts/voice-backfill.ts --redo ar --run      forget them, then queue like --run
//   … --redo all                                                          every language at once
// --redo is for a language that moved to another voice (ElevenLabs, 2026-12-07; every language, 2026-12-14). Until a
// card's new sound is made, the app asks the server for it when its speaker is tapped (never the phone's voice).
// Run it only after the server has the new voice's key, or the old voice makes them again. Without --run nothing
// changes (--dry-run says so out loud). See docs/elevenlabs.md.
//
// Safe to run again: a card that has its sound is skipped, and a word that has one is never made twice.
// The cloud database: its CA file goes in NODE_EXTRA_CA_CERTS (see .do/with-db-ca.sh).
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const run = process.argv.includes('--run');
if (run && process.argv.includes('--dry-run')) throw new Error('--run and --dry-run together: pick one');
const limitArg = process.argv.indexOf('--limit');
const limit = limitArg > 0 ? Number(process.argv[limitArg + 1]) : 20;
if (!Number.isInteger(limit) || limit < 1) throw new Error('--limit must be a whole number above 0');

const redoArg = process.argv.indexOf('--redo');
const redo = redoArg > 0 ? process.argv[redoArg + 1] : undefined;
if (redoArg > 0 && (!redo || redo.startsWith('--'))) throw new Error('--redo needs a language, like --redo ar');

const { db, pool } = createDb(url);
if (process.argv.includes('--languages')) {
  for (const l of await voicesByLanguage(db)) console.log(`${l.language}\t${l.sounds} sound${l.sounds === 1 ? '' : 's'}`);
}
// With ElevenLabs, --run starts only when the credits cover everything it would make.
const cost = await makeCost(db, redo);
console.log(`To make in all: ${cost.sounds} sounds, about ${cost.characters.toLocaleString('en')} ElevenLabs credits.`);
const no = process.env.ELEVENLABS_API_KEY ? tooMuch(cost.characters, await readCredits(process.env.ELEVENLABS_API_KEY)) : null;
if (run && no) {
  await pool.end();
  throw new Error(no);
}
if (redo) {
  const r = await forgetVoices(db, redo, { dryRun: !run });
  console.log(`${run ? 'Forgot' : 'Would forget'} ${r.sounds} kept "${redo}" sound${r.sounds === 1 ? '' : 's'}, used by ${r.cards} card${r.cards === 1 ? '' : 's'}.`);
}
const missing = await missingVoices(db);
const words = missing.reduce((n, d) => n + d.words, 0);
console.log(`${words} word${words === 1 ? '' : 's'} with no sound, in ${missing.length} deck${missing.length === 1 ? '' : 's'}.`);
if (run && missing.length) {
  const batch = missing.slice(0, limit);
  // Only adds jobs: the queue's tables are the server's, so nothing is made or cleaned from here.
  const boss = new PgBoss({ connectionString: url, migrate: false, supervise: false, schedule: false });
  boss.on('error', (e) => console.error('pg-boss', e.message));
  await boss.start();
  for (const deck of batch) await sendVoiceJob(boss, { deckId: deck.deckId });
  await boss.stop();
  console.log(`Queued ${batch.length} deck${batch.length === 1 ? '' : 's'} (${batch.reduce((n, d) => n + d.words, 0)} words). ${missing.length - batch.length} left for the next run. Run with no flags in a few minutes to see what is left.`);
} else if (!run) console.log('Counted only. Add --run to make them (--limit N decks, 20 if left out).');
await pool.end();
