import { createAccessStore } from '../src/access/store.js';
import { createDb } from '../src/db/client.js';

// free-limits: flag testers as free or Pro (docs/product.md 9). With FREE_LIMITS=test only learners flagged `free` see
// the limits. The flag wins over the store; `clear` lets the store decide again.
//
//   DATABASE_URL=… npm run access:set -- free <user id> [<user id> …]
//   DATABASE_URL=… npm run access:set -- pro  <user id> …
//   DATABASE_URL=… npm run access:set -- clear <user id> …
//
// A user id is the Supabase user id (Supabase → Authentication → Users, find the email). The cloud database: its CA
// file goes in NODE_EXTRA_CA_CERTS (see .do/with-db-ca.sh).
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const [what, ...ids] = process.argv.slice(2);
if (!['free', 'pro', 'clear'].includes(what ?? '') || ids.length === 0) throw new Error('use: access:set -- free|pro|clear <user id> …');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bad = ids.filter((id) => !uuid.test(id));
if (bad.length) throw new Error(`not a user id: ${bad.join(', ')}`);

const { db, pool } = createDb(url);
const access = createAccessStore(db);
for (const id of ids) {
  try {
    await access.setTestPlan(id, what === 'clear' ? null : (what as 'free' | 'pro'));
    console.log(`${id}: ${what}`);
  } catch (e) {
    console.log(`${id}: failed (${(e as Error).message.split('\n')[0]}): is this learner on this server?`);
  }
}
await pool.end();
