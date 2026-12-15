import { PgBoss } from 'pg-boss';

import { createDb } from '../src/db/client.js';
import { sendVoiceJob } from '../src/voice/jobs.js';
import { readCredits, tooMuch } from '../src/voice/credits.js';
import { forgetVoices, makeCost, missingVoices, remakeCost } from '../src/voice/store.js';

// Every word sound of the prepared decks made again at once. Not needed for a new voice: since 2026-12-15 the server
// replaces an old sound by itself when its learner reaches the word (`refreshVoices`). Only for a change of every sound.
// Dry run by default: it counts everything it would make and the ElevenLabs credits that costs. It refuses to run when
// the credits left do not cover all of it, or cannot be read.
//
//   npm run voices:remake -w @lockwords/server                     count only, changes nothing
//   npm run voices:remake -w @lockwords/server -- --run            forget every kept sound, queue every deck
//   npm run voices:remake -w @lockwords/server -- --run --limit 50 the same, 50 decks now (run again for the rest)
//
// --run asks first (Hamid decides): it forgets the sounds (their cards lose the link, so a speaker tapped meanwhile
// asks for its sound and gets the new one now) and hands the decks to the running server, which says each word once
// (ElevenLabs, at most 3 calls at a time). A new sound has a new address, so no phone plays its old copy.
// Run it only after the new server is deployed, or the old voice makes them again.
// The cloud database only takes the app: run it in the server's console (apps/server/CLAUDE.md, lockwords-cloud-console).
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const run = process.argv.includes('--run');
const limitArg = process.argv.indexOf('--limit');
const limit = limitArg > 0 ? Number(process.argv[limitArg + 1]) : Infinity;
if (limitArg > 0 && (!Number.isInteger(limit) || limit < 1)) throw new Error('--limit must be a whole number above 0');

const { db, pool } = createDb(url);
const kept = await remakeCost(db);
const cost = await makeCost(db, 'all');
const credits = process.env.ELEVENLABS_API_KEY ? await readCredits(process.env.ELEVENLABS_API_KEY) : null;
const no = tooMuch(cost.characters, credits);
console.log(`Kept word sounds: ${kept.sounds}. Used by a live card: ${kept.used} (${kept.cards} cards).`);
console.log(`--run makes ${cost.sounds} sounds in all, silent cards included: about ${cost.characters.toLocaleString('en')} ElevenLabs credits. Decks nobody opened are left out.`);
console.log(credits ? `ElevenLabs plan ${credits.tier}: ${credits.used.toLocaleString('en')} of ${credits.limit.toLocaleString('en')} credits used, ${credits.left.toLocaleString('en')} left this month.` : 'ElevenLabs credits: not known.');
if (no) console.log(no);

if (run && no) process.exitCode = 1;
else if (run) {
  const r = await forgetVoices(db, 'all');
  const missing = await missingVoices(db);
  const batch = missing.slice(0, limit);
  const boss = new PgBoss({ connectionString: url, migrate: false, supervise: false, schedule: false });
  boss.on('error', (e) => console.error('pg-boss', e.message));
  await boss.start();
  for (const deck of batch) await sendVoiceJob(boss, { deckId: deck.deckId });
  await boss.stop();
  console.log(`Forgot ${r.sounds} sounds (${r.cards} cards). Queued ${batch.length} deck${batch.length === 1 ? '' : 's'}, ${missing.length - batch.length} left: queue them with scripts/voice-backfill.ts --run.`);
} else console.log('Dry run: nothing changed. Add --run to make them again (ask Hamid first).');
await pool.end();
