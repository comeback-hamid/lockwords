import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { sql } from 'drizzle-orm';

import { createDb } from '../src/db/client.js';
import { createPicturesStore } from '../src/db/pictures.js';
import { createLearnerPlanStore } from '../src/db/plan.js';
import { loadEnv } from '../src/env.js';
import { openaiSheetMaker } from '../src/llm/deck-pictures.js';
import { claudeQuickCheckMaker } from '../src/llm/quick-checks.js';
import { claudePlanTailor } from '../src/llm/tailor-plan.js';
import { claudeContentMaker } from '../src/plan/card-content.js';
import { checkSkeleton } from '../src/plan/check.js';
import { inlinePlanJobs } from '../src/plan/jobs.js';
import { listed } from '../src/plan/order.js';
import { readTemplates } from '../src/plan/template.js';

// One real run of a learner's plan against the real models, on the dev database, timed and with token counts:
// the plan (pick, tailor, check), the first deck, and the next two decks. Prints what one learner costs in AI calls.
//   DATABASE_URL=… ANTHROPIC_API_KEY=… OPENAI_API_KEY=… npx tsx scripts/plan-try.ts [template | other] [out folder]
// "template": a learner of English (B1, work, a nurse with an interview). With no template file for that journey yet,
//   the script first makes a stand-in template with the model (not counted in the learner's cost).
// "other": a learner of Spanish, so the model makes the skeleton (no template for that language).
const mode = process.argv[2] ?? 'template';
const out = process.argv[3] ?? 'tmp/plan-try';
const env = loadEnv();
const { db, pool } = createDb(env.DATABASE_URL);

// Every model call is counted: which model, how long, how many tokens.
const calls: { model: string; seconds: number; input: number; output: number }[] = [];
const counted: typeof fetch = async (url, init) => {
  const started = Date.now();
  const res = await fetch(url, init);
  const body = (await res.clone().json().catch(() => ({}))) as { usage?: Record<string, number> };
  const sent = JSON.parse(String(init?.body ?? '{}')) as { model?: string };
  calls.push({ model: sent.model ?? '?', seconds: (Date.now() - started) / 1000, input: body.usage?.input_tokens ?? 0, output: body.usage?.output_tokens ?? 0 });
  return res;
};
const report = (title: string, from: number) => {
  console.log(`\n${title}`);
  for (const c of calls.slice(from)) console.log(`  ${c.model.padEnd(24)} ${c.seconds.toFixed(1).padStart(6)} s  in ${String(c.input).padStart(6)}  out ${String(c.output).padStart(6)}`);
};

const key = process.env.ANTHROPIC_API_KEY!;
const tailor = claudePlanTailor(key, counted);
const english = { learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate' as const, knownWords: 2800, cefr: 'B1', goal: 'work' as const, goalOther: null, exam: null, wordsPerDay: 10, name: 'Maya', occupation: 'nurse', targetDate: '2027-01-20', targetNote: 'ready for a job interview at a hospital in London', firstWords: 'words for my job interview' };
const spanish = { ...english, learningLanguage: 'es', nativeLanguage: 'en', level: 'some_basics' as const, knownWords: 900, cefr: 'A1', goal: 'travel' as const, occupation: 'student', targetDate: null, targetNote: null, firstWords: 'ordering food in Mexico' };
const learner = mode === 'other' ? spanish : english;

let templates = readTemplates();
let setup = 0;
if (mode !== 'other' && !templates(['en-b1-b2-work'])) {
  const dir = mkdtempSync(`${tmpdir()}/lw-plan-try-`);
  const made = (await tailor.skeleton({ learner: { ...english, name: null, occupation: null, targetDate: null, targetNote: null, firstWords: null }, from: 'b1', to: 'b2' })) as { decks: never[] };
  writeFileSync(`${dir}/en-b1-b2-work.json`, JSON.stringify({ id: 'en-b1-b2-work', learning: 'English', from: 'b1', to: 'b2', focus: 'work', decks: checkSkeleton(made.decks, 'b1') }));
  templates = readTemplates(dir);
  report('Stand-in template (not part of a learner\'s cost; stream A makes the real ones):', 0);
  setup = calls.length;
}

const userId = crypto.randomUUID();
await db.execute(sql`insert into users (id, is_guest) values (${userId}, true)`);
await db.execute(sql`insert into profiles (user_id, learning_language, native_language, level, known_words, cefr, goal, interests, name, occupation, target_date, target_note, first_words)
  values (${userId}, ${learner.learningLanguage}, ${learner.nativeLanguage}, ${learner.level}, ${learner.knownWords}, ${learner.cefr}, ${learner.goal}, '{}', ${learner.name}, ${learner.occupation}, ${learner.targetDate}, ${learner.targetNote}, ${learner.firstWords})`);

const plan = createLearnerPlanStore(db);
const pictures = createPicturesStore(db);
const jobs = inlinePlanJobs({ plan, pictures, templates, tailor, contentMaker: claudeContentMaker(key, counted), checkMaker: claudeQuickCheckMaker(key, counted), sheetMaker: process.env.OPENAI_API_KEY ? openaiSheetMaker(process.env.OPENAI_API_KEY, counted, env.OPENAI_IMAGE_MODEL) : undefined });

const started = Date.now();
await plan.begin(userId);
// Print each step as it lands, like the app's "Making your plan" box.
let seen = 0;
const watch = setInterval(async () => {
  const status = await plan.status(userId);
  if (!status || status.steps.length <= seen) return;
  console.log(`  step ${status.steps.slice(seen).join(', ')} at ${((Date.now() - started) / 1000).toFixed(1)} s`);
  seen = status.steps.length;
}, 500);
await jobs.start(userId);
clearInterval(watch);
const status = await plan.status(userId);
console.log(`\nplan ${status?.state} in ${((Date.now() - started) / 1000).toFixed(1)} s (with the next two decks). Template: ${status?.templateId ?? 'none (made by the model)'}. Sentence: ${status?.sentence}`);
report('Calls for this learner (plan + the deck in use + the next two):', setup);

const decks = listed(await plan.decks(userId));
console.log(`\n${decks.length} decks, ${decks.reduce((n, d) => n + d.cards.length, 0)} words:`);
for (const [i, d] of decks.entries()) console.log(`  ${String(i + 1).padStart(2)}. [${d.state.padEnd(8)}] ${d.title}${d.titleTranslation ? ` (${d.titleTranslation})` : ''}: ${d.cards.length} words`);
const first = decks[0]!;
const cards = (await db.execute(sql`select c.id, c.word, c.translation, c.example, c.example_translation, c.meaning, c.picture_id from cards c where c.deck_id = ${first.id} order by c.position`)).rows as Record<string, string | null>[];
const checks = (await db.execute(sql`select q.card_id, q.type, q.prompt, q.options, q.answer, q.options_in from quick_checks q join cards c on c.id = q.card_id where c.deck_id = ${first.id}`)).rows as { card_id: string; type: string; prompt: string; options: string[]; answer: number }[];
console.log(`\nFirst deck "${first.title}": ${cards.filter((c) => c.picture_id).length} of ${cards.length} pictures, ${checks.length} quick checks`);
for (const c of cards.slice(0, 6)) {
  console.log(`  ${c.word} | ${c.translation} | ${c.example} | ${c.example_translation}${c.meaning ? ` | ${c.meaning}` : ''}`);
  for (const q of checks.filter((x) => x.card_id === c.id)) console.log(`      ${q.type}: ${q.prompt} → ${q.options.map((o, i) => (i === q.answer ? `[${o}]` : o)).join(' / ')}`);
}
mkdirSync(out, { recursive: true });
for (const c of cards.slice(0, 4)) if (c.picture_id) writeFileSync(`${out}/${c.word!.replace(/\W+/g, '-')}.webp`, (await pictures.read(c.picture_id))!);
writeFileSync(`${out}/plan-${mode}.json`, JSON.stringify({ decks: decks.map((d) => d.title), firstDeck: cards, checks }, null, 2));
await pool.end();
