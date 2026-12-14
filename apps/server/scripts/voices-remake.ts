import { PgBoss } from 'pg-boss';

import { createDb } from '../src/db/client.js';
import { sendVoiceJob } from '../src/voice/jobs.js';
import { forgetVoices, missingVoices, remakeCost } from '../src/voice/store.js';

// Every kept word sound made again with the new voice and speed (Hamid, 2026-12-14: Theo, slow and clear, 0.65).
// Dry run by default: it only counts the sounds and the ElevenLabs characters it would cost, and reads the plan's quota.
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

// The plan's characters this month (ElevenLabs answers with them; the key is never printed).
async function quota(): Promise<string> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return 'no ELEVENLABS_API_KEY here, so the quota was not read';
  const res = await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(15_000) }).catch(() => undefined);
  if (!res?.ok) return `the quota could not be read (${res?.status ?? 'no answer'})`;
  const s = (await res.json()) as { tier?: string; character_count?: number; character_limit?: number };
  const used = s.character_count ?? 0, all = s.character_limit ?? 0;
  return `plan ${s.tier ?? '?'}: ${used.toLocaleString('en')} of ${all.toLocaleString('en')} characters used, ${(all - used).toLocaleString('en')} left this month`;
}

const { db, pool } = createDb(url);
const cost = await remakeCost(db);
console.log(`Kept word sounds: ${cost.sounds}. Used by a live card: ${cost.used} (${cost.cards} cards).`);
console.log(`Making those ${cost.used} again costs about ${cost.characters.toLocaleString('en')} ElevenLabs characters (one call per sound).`);
console.log(`ElevenLabs ${await quota()}.`);
const before = await missingVoices(db);
const silent = before.reduce((n, d) => n + d.words, 0);
if (silent) console.log(`(Also ${silent} card${silent === 1 ? '' : 's'} with no sound yet: the server makes them anyway.)`);

if (run) {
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
