import { createDb } from '../src/db/client.js';
import { evenBackground } from '../src/decks/cut-sheet.js';

// Word pictures saved before 2026-12-08 have the image model's own background, a few shades off the app's
// PICTURE_BACKGROUND, and showed a faint strip at their edge. This gives each one exactly that background, in place
// (same id, same address). No model call. New pictures get it when they are cut (src/decks/cut-sheet.ts).
//
//   DATABASE_URL=… npx tsx scripts/picture-background-fix.ts         count only, changes nothing
//   DATABASE_URL=… npx tsx scripts/picture-background-fix.ts --run   fix them
//
// Safe to run again: a picture whose background is already the paper colour is skipped. Phones that already keep a
// picture show the old one until their cache lets it go (a day for the server's header).
// The cloud database: its CA file goes in NODE_EXTRA_CA_CERTS (see .do/with-db-ca.sh).
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const run = process.argv.includes('--run');

const { pool } = createDb(url);
let after = '00000000-0000-0000-0000-000000000000';
let seen = 0, todo = 0, done = 0;
for (;;) {
  // Word pictures only: the pictures cards point to.
  const { rows } = await pool.query<{ id: string; data: Buffer }>(
    `select p.id, p.data from card_pictures p where p.id > $1 and exists (select 1 from cards c where c.picture_id = p.id) order by p.id limit 50`,
    [after],
  );
  if (!rows.length) break;
  for (const row of rows) {
    seen++;
    const even = await evenBackground(row.data);
    if (!even) continue;
    todo++;
    if (run) {
      await pool.query('update card_pictures set data = $2 where id = $1', [row.id, even]);
      done++;
    }
  }
  after = rows.at(-1)!.id;
}
console.log(`${seen} word pictures, ${todo} with a background off the app's colour.${run ? ` Fixed ${done}.` : ' Counted only. Add --run to fix them.'}`);
await pool.end();
