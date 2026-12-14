import { sql } from 'drizzle-orm';

import { createDb } from '../src/db/client.js';

// Kai chat step 1 (openspec/changes/kai-daily-note, design D9d): how the fact check did on the real notes, and notes
// to read. Reads only.
//
//   DATABASE_URL=… npx tsx scripts/kai-notes-report.ts              the last 7 days, 20 notes to read
//   DATABASE_URL=… npx tsx scripts/kai-notes-report.ts --days 30 --read 40 --native fa
//
// Part 1: per level and kind of note, how many passed the check, were written again, or fell back to the safe note
// (kai_openers.check). Above 15% fallbacks: look at the writer's prompt.
// Part 2: notes of those days with their lines and translations (a note never read has no lines left). --native shows
// only learners with that own language (Hamid reads the Persian ones).
// The cloud database: its CA file goes in NODE_EXTRA_CA_CERTS (see .do/with-db-ca.sh).
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const arg = (name: string) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const days = Number(arg('--days') ?? 7);
const toRead = Number(arg('--read') ?? 20);
const native = arg('--native') ?? null;
if (!Number.isInteger(days) || days < 1 || !Number.isInteger(toRead) || toRead < 0) throw new Error('--days and --read are whole numbers');

const { db, pool } = createDb(url);
const since = new Date(Date.now() - days * 86_400_000).toISOString();
type Row = Record<string, string | number | null>;
const read = async (q: ReturnType<typeof sql>) => (await db.execute(q)).rows as Row[];

const counts = await read(sql`
  select coalesce(p.cefr, '?') as level, o.note_kind as kind, o."check"->>'verdict' as verdict, count(*)::int as n,
    count(*) filter (where o.read_at is not null or o.answered_at is not null)::int as read, count(o.answered_at)::int as answered
  from kai_openers o left join profiles p on p.user_id = o.user_id
  where o.kind = 'note' and o.created_at >= ${since}
  group by 1, 2, 3 order by 1, 2, 3`);
const all = counts.reduce((n, r) => n + Number(r.n), 0);
const by = (verdict: string) => counts.filter((r) => r.verdict === verdict).reduce((n, r) => n + Number(r.n), 0);
console.log(`Kai's notes, the last ${days} day${days === 1 ? '' : 's'}: ${all} notes.`);
if (all) {
  const pct = (n: number) => `${Math.round((100 * n) / all)}%`;
  console.log(`  passed ${by('pass')} (${pct(by('pass'))}) · written again ${by('rewritten')} (${pct(by('rewritten'))}) · safe note ${by('fallback')} (${pct(by('fallback'))})`);
  console.log(`  read ${counts.reduce((n, r) => n + Number(r.read), 0)} · answered ${counts.reduce((n, r) => n + Number(r.answered), 0)}`);
  console.log('\nlevel  kind             verdict     notes  read  answered');
  for (const r of counts) console.log(`${String(r.level).padEnd(5)}  ${String(r.kind ?? '?').padEnd(15)}  ${String(r.verdict ?? '?').padEnd(10)}  ${String(r.n).padStart(5)}  ${String(r.read).padStart(4)}  ${String(r.answered).padStart(8)}`);
}
if (toRead > 0) {
  const notes = await read(sql`
    select o.id, o.day, o.note_kind, o.word, o.second_word, o."check"->>'verdict' as verdict, coalesce(p.cefr, '?') as level, p.native_language as native, p.learning_language as learning,
      (select string_agg(m.text || coalesce('  [' || nullif(m.translation, '') || ']', ''), E'\n      ' order by m.seq) from kai_messages m where m.id = any(o.message_ids)) as lines
    from kai_openers o left join profiles p on p.user_id = o.user_id
    where o.kind = 'note' and o.created_at >= ${since} and cardinality(o.message_ids) > 0 ${native ? sql`and p.native_language = ${native}` : sql``}
    order by random() limit ${toRead}`);
  console.log(`\n${notes.length} note${notes.length === 1 ? '' : 's'} to read${native ? ` (own language ${native})` : ''}:`);
  for (const n of notes) console.log(`\n  ${n.day} · ${n.level} · ${n.learning} for ${n.native} · ${n.note_kind} · ${n.verdict} · word: ${n.word}${n.second_word ? ` · new: ${n.second_word}` : ''}\n      ${n.lines}`);
}
await pool.end();
