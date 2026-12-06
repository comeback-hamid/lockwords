import { createDb } from '../src/db/client.js';
import { createKaiTabStore } from '../src/kai/tab-store.js';

// Round 5 (docs/v2/round-5.md A6): what learners did in the Kai tab, counted. Reads only.
//
//   DATABASE_URL=… npx tsx scripts/kai-events.ts            the last 7 days
//   DATABASE_URL=… npx tsx scripts/kai-events.ts --days 30
//
// One line per event and detail (for example opener_answered {"kind":"quiz","how":"tapped"}): how many times, by how many learners.
// The cloud database: its CA file goes in NODE_EXTRA_CA_CERTS (see .do/with-db-ca.sh).
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const daysArg = process.argv.indexOf('--days');
const days = daysArg > 0 ? Number(process.argv[daysArg + 1]) : 7;
if (!Number.isInteger(days) || days < 1) throw new Error('--days must be a whole number above 0');

const { db, pool } = createDb(url);
const to = new Date();
const from = new Date(to.getTime() - days * 86_400_000);
const rows = await createKaiTabStore(db).counts(from, to);
console.log(`Kai tab, ${from.toISOString().slice(0, 10)} to ${to.toISOString().slice(0, 10)}:`);
if (rows.length === 0) console.log('  nothing yet');
for (const r of rows) console.log(`  ${r.name.padEnd(16)} ${JSON.stringify(r.details).padEnd(36)} ${String(r.n).padStart(6)} times, ${r.learners} learner${r.learners === 1 ? '' : 's'}`);
await pool.end();
