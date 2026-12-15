import { createDb } from '../src/db/client.js';
import { createReportStore } from '../src/reports/store.js';

// The messages of Kai that learners reported in the app, newest first. Reads only.
//
//   DATABASE_URL=… npx tsx scripts/reports.ts            the last 30 days
//   DATABASE_URL=… npx tsx scripts/reports.ts --days 7
//
// The live ones: run it in the server's console (`doctl apps console`), in /app/apps/server.
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const daysArg = process.argv.indexOf('--days');
const days = daysArg > 0 ? Number(process.argv[daysArg + 1]) : 30;
if (!Number.isInteger(days) || days < 1) throw new Error('--days must be a whole number above 0');

const { db, pool } = createDb(url);
const rows = await createReportStore(db).since(new Date(Date.now() - days * 86_400_000));
console.log(`Reported messages of Kai, the last ${days} days: ${rows.length}`);
for (const r of rows) console.log(`\n${r.createdAt.toISOString()}  ${r.reason}  (${r.chat})  learner ${r.userId}\n  ${r.text}${r.translation ? `\n  = ${r.translation}` : ''}`);
await pool.end();
