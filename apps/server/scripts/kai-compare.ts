import { sql } from 'drizzle-orm';

import { createDb } from '../src/db/client.js';

// Kai chat step 1 (openspec/changes/kai-daily-note, design D9c): the five numbers Hamid named, per day, read from
// the database only. Old days, old builds and new builds are counted the same way, so the days before a deploy can
// be compared with the days after it. Reads only.
//
//   DATABASE_URL=… npx tsx scripts/kai-compare.ts                       the last 14 days
//   DATABASE_URL=… npx tsx scripts/kai-compare.ts --from 2026-12-01 --to 2026-12-14
//
// A day is a UTC day. The columns:
//   opened     learners who opened the Kai tab (kai_events tab_opened)
//   messages   daily messages made that day (kai_openers), and how many were word notes
//   answered   learners who tapped or wrote an answer to that day's message (kai_openers.answered_at)
//   turns      learner lines in the Kai chat, per learner who wrote at least one
//   sentences  Make a sentence that counted as a review (review_events use_it), plus judged tries in the Kai tab
//              (kai_events sentence_judged, counted from part B on)
//   own        learner lines that are not one of the options of the Kai line before them, and not an answer to a
//              sentence ask ("own questions")
// The cloud database: its CA file goes in NODE_EXTRA_CA_CERTS (see .do/with-db-ca.sh).
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const arg = (name: string) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const day = (d: Date) => d.toISOString().slice(0, 10);
const to = arg('--to') ?? day(new Date());
const from = arg('--from') ?? day(new Date(Date.parse(`${to}T00:00:00Z`) - 13 * 86_400_000));
if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) throw new Error('--from and --to are days like 2026-12-01, from first');

const { db, pool } = createDb(url);
const start = `${from}T00:00:00Z`;
const end = new Date(Date.parse(`${to}T00:00:00Z`) + 86_400_000).toISOString();
const utc = (col: string) => sql.raw(`to_char(${col} at time zone 'UTC', 'YYYY-MM-DD')`);
const within = (col: string) => sql`${sql.raw(col)} >= ${start} and ${sql.raw(col)} < ${end}`;
type Row = Record<string, string | number | null>;
const read = async (q: ReturnType<typeof sql>) => (await db.execute(q)).rows as Row[];

const [opened, made, answered, turns, useIt, judged, own] = await Promise.all([
  read(sql`select ${utc('created_at')} as day, count(distinct user_id)::int as n from kai_events where name = 'tab_opened' and ${within('created_at')} group by 1`),
  read(sql`select ${utc('created_at')} as day, count(*)::int as n, count(*) filter (where kind = 'note')::int as notes from kai_openers where ${within('created_at')} group by 1`),
  read(sql`select ${utc('answered_at')} as day, count(distinct user_id)::int as n from kai_openers where ${within('answered_at')} group by 1`),
  read(sql`select ${utc('created_at')} as day, count(*)::int as n, count(distinct user_id)::int as learners from kai_messages where role = 'user' and ${within('created_at')} group by 1`),
  read(sql`select ${utc('created_at')} as day, count(*)::int as n from review_events where kind = 'use_it' and undone_at is null and ${within('created_at')} group by 1`),
  read(sql`select ${utc('created_at')} as day, count(*)::int as n from kai_events where name = 'sentence_judged' and ${within('created_at')} group by 1`),
  // A learner line and the Kai line just before it in that learner's chat (time, then seq: the order the chat is read in).
  read(sql`
    with lines as (
      select user_id, role, text, created_at,
        lag(role) over w as before_role, lag(options) over w as before_options, lag(sentence_card_id) over w as before_ask
      from kai_messages window w as (partition by user_id order by created_at, seq)
    )
    select ${utc('created_at')} as day, count(*)::int as n from lines
    where role = 'user' and ${within('created_at')} and before_ask is null
      and not (before_role = 'kai' and lower(btrim(text)) in (select lower(btrim(o)) from unnest(coalesce(before_options, '{}')) as o))
    group by 1`),
]);
const of = (rows: Row[], d: string, key = 'n') => Number(rows.find((r) => r.day === d)?.[key] ?? 0);
console.log(`Kai tab, ${from} to ${to} (UTC days):`);
console.log('day         opened  messages (notes)  answered  turns/learner  sentences  own');
const total = { opened: 0, made: 0, notes: 0, answered: 0, lines: 0, writers: 0, sentences: 0, own: 0 };
for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) {
  const d = day(new Date(t));
  const lines = of(turns, d);
  const writers = of(turns, d, 'learners');
  const sentences = of(useIt, d) + of(judged, d);
  total.opened += of(opened, d); total.made += of(made, d); total.notes += of(made, d, 'notes'); total.answered += of(answered, d); total.lines += lines; total.writers += writers; total.sentences += sentences; total.own += of(own, d);
  console.log(`${d}  ${String(of(opened, d)).padStart(6)}  ${String(of(made, d)).padStart(8)} ${`(${of(made, d, 'notes')})`.padEnd(7)}  ${String(of(answered, d)).padStart(8)}  ${(writers ? (lines / writers).toFixed(1) : '-').padStart(13)}  ${String(sentences).padStart(9)}  ${String(of(own, d)).padStart(3)}`);
}
console.log(`all days    ${String(total.opened).padStart(6)}  ${String(total.made).padStart(8)} ${`(${total.notes})`.padEnd(7)}  ${String(total.answered).padStart(8)}  ${(total.writers ? (total.lines / total.writers).toFixed(1) : '-').padStart(13)}  ${String(total.sentences).padStart(9)}  ${String(total.own).padStart(3)}`);
console.log('opened and answered in "all days" are sums of the days: a learner on 3 days counts 3 times.');
await pool.end();
