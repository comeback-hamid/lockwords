import { sql } from 'drizzle-orm';

import { createDb } from '../src/db/client.js';
import { createLearnerPlanStore } from '../src/db/plan.js';
import { createPlanChangeStore } from '../src/db/plan-changes.js';
import { loadEnv } from '../src/env.js';
import { canChange } from '../src/kai/plan-change.js';
import { applyChange, claudePlanChanger } from '../src/llm/change-plan.js';
import { journey, levelCode } from '../src/plan/template.js';

// One real plan change against the real models, timed and with token counts. It reads a learner's plan from the dev
// database and prints what would change. Nothing is saved.
//   DATABASE_URL=… ANTHROPIC_API_KEY=… npx tsx scripts/plan-change-try.ts "too easy, make it harder" [user id]
// With no user id: the learner whose plan was made last.
const request = process.argv[2] ?? 'These are too easy. Make it harder.';
const env = loadEnv();
const { db, pool } = createDb(env.DATABASE_URL);
const userId = process.argv[3] ?? ((await db.execute(sql`select user_id from plans where state = 'ready' order by created_at desc limit 1`)).rows[0]?.user_id as string | undefined);
if (!userId) throw new Error('no learner with a ready plan in this database');

const calls: { model: string; seconds: number; input: number; output: number; stop: string }[] = [];
const counted: typeof fetch = async (url, init) => {
  const started = Date.now();
  const res = await fetch(url, init);
  const body = (await res.clone().json().catch(() => ({}))) as { usage?: Record<string, number>; stop_reason?: string };
  const sent = JSON.parse(String(init?.body ?? '{}')) as { model?: string };
  calls.push({ model: sent.model ?? '?', seconds: (Date.now() - started) / 1000, input: body.usage?.input_tokens ?? 0, output: body.usage?.output_tokens ?? 0, stop: body.stop_reason ?? `http ${res.status}` });
  return res;
};

const plan = createLearnerPlanStore(db);
const changes = createPlanChangeStore(db);
const learner = await plan.learner(userId);
if (!learner) throw new Error('no profile');
const rows = await plan.decks(userId);
const ids = canChange(rows).map((d) => d.id);
const [decks, taken] = await Promise.all([changes.skeletons(userId, ids), changes.taken(userId, ids)]);
const { from, to } = journey(levelCode(learner));
console.log(`Learner ${userId}: ${from.toUpperCase()} → ${to.toUpperCase()}, ${rows.length} decks, ${decks.length} can change.\nRequest: "${request}"\n`);

const started = Date.now();
const raw = await claudePlanChanger(process.env.ANTHROPIC_API_KEY!, counted).change({ learner, from, to, request, decks, fixed: rows.filter((d) => !ids.includes(d.id)).map((d) => d.title) });
const seconds = (Date.now() - started) / 1000;
for (const c of calls) console.log(`  ${c.model.padEnd(20)} ${c.seconds.toFixed(1).padStart(6)} s  in ${String(c.input).padStart(6)}  out ${String(c.output).padStart(6)}  ${c.stop}`);
console.log(`  all together: ${seconds.toFixed(1)} s\n`);

try {
  const result = applyChange({ decks, from, taken }, raw);
  console.log('What changed:', JSON.stringify(result.summary, null, 2));
  for (const step of result.decks.filter((s) => s.kind === 'edit').slice(0, 3)) {
    if (step.kind !== 'edit') continue;
    const before = decks.find((d) => d.id === step.id)!;
    const was = new Set(before.items.map((i) => i.text.toLowerCase()));
    const now = new Set(step.deck.items.map((i) => i.text.toLowerCase()));
    console.log(`\n${step.deck.title} (${before.items.length} → ${step.deck.items.length} words)\n  out: ${before.items.filter((i) => !now.has(i.text.toLowerCase())).map((i) => i.text).join('; ')}\n  in:  ${step.deck.items.filter((i) => !was.has(i.text.toLowerCase())).map((i) => i.text).join('; ')}`);
  }
  for (const add of result.adds) console.log(`\nNew deck "${add.deck.title}" (${add.deck.items.length} words): ${add.deck.items.map((i) => i.text).join('; ')}`);
} catch (error) {
  console.log('The answer cannot be used:', error instanceof Error ? error.message : error);
}
await pool.end();
