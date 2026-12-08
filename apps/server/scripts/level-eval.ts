// The level eval (docs/v2/round-3.md part A): do the words of a plan fit the learner's level?
// Run it before each release and after every change to how words are made. Needs ANTHROPIC_API_KEY; no database.
//
//   npx tsx scripts/level-eval.ts learners [--tailor] [--decks N]   plans for test learners A1 to C2, with and without a goal
//   npx tsx scripts/level-eval.ts templates [id ...] [--decks N]     the English templates as they are
//   npx tsx scripts/level-eval.ts fix [id ...]                       swaps too-easy items in the template files, then scores them
//
// A judge model scores each deck 1 to 5 for level fit (5 = every item is new to this learner and right for the level).
// The bar: average fit 4 or more, and no single word of a B2+ plan among the 2,000 most common words unless the
// deck's topic needs it (the judge says which). Every run writes a short report to tmp/level-eval/<mode>.md.
// --tailor: the learner's plan is tailored by the real model first (one strong call per learner, about 5 cents).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { applyTailoring, claudePlanTailor } from '../src/llm/tailor-plan.js';
import { checkSkeleton } from '../src/plan/check.js';
import type { Learner } from '../src/plan/learner.js';
import { checkLevel, claudeLevelJudge, LEVEL_FLOOR, rankOf } from '../src/plan/level.js';
import { list, obj, str } from '../src/plan/model.js';

const FAST_MODEL = 'claude-sonnet-5-5'; // the judge this eval used (2026); the app no longer uses Sonnet for content
import { journey, levelCode, readTemplates, templateIds, type LevelCode, type SkeletonDeck, type Template } from '../src/plan/template.js';
import { checkTemplate, normalize } from '../src/templates/checks.js';
import { KINDS, type Template as TemplateFile } from '../src/templates/shape.js';

const key = process.env.ANTHROPIC_API_KEY;
if (!key) throw new Error('ANTHROPIC_API_KEY is not set');
const args = process.argv.slice(2);
const mode = args[0] ?? 'learners';
const flag = (name: string) => args.includes(name);
const num = (name: string, d: number) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) : d);
const ids = args.slice(1).filter((a, i, all) => !a.startsWith('--') && !(all[i - 1] ?? '').startsWith('--decks'));
const TEMPLATES = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates');
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'tmp', 'level-eval');

// Tokens and dollars of every call. Sonnet price per 1,000,000 tokens (in, out); the strong model's from src/templates/models.ts.
const STRONG = 'claude-fable-5-2'; // the fixer: the strongest model writes words (docs/v2/README.md, "Models")
const PRICE: Record<string, [number, number]> = { [FAST_MODEL]: [3, 15], [STRONG]: [8, 40] };
const used = { input: 0, output: 0, dollars: 0, calls: 0 };
const counting: typeof fetch = async (url, init) => {
  const res = await fetch(url, init);
  const copy = res.clone();
  copy
    .json()
    .then((b: { model?: string; usage?: { input_tokens?: number; output_tokens?: number } }) => {
      const [i, o] = PRICE[b.model ?? FAST_MODEL] ?? PRICE[FAST_MODEL]!;
      used.calls++;
      used.input += b.usage?.input_tokens ?? 0;
      used.output += b.usage?.output_tokens ?? 0;
      used.dollars += ((b.usage?.input_tokens ?? 0) * i + (b.usage?.output_tokens ?? 0) * o) / 1e6;
    })
    .catch(() => {});
  return res;
};

// The judge that scores. Never sees the fixer's answers: one deck, one call.
type Score = { score: number; tooEasy: string[]; tooHard: string[]; topicNeeds: string[] };
const SCORE_SCHEMA = obj({ score: { type: 'integer', enum: [1, 2, 3, 4, 5] }, tooEasy: list(str), tooHard: list(str), topicNeeds: list(str) });
const LEVEL_WORDS: Record<LevelCode, string> = { a0: 'a complete beginner', a1: 'a beginner (A1)', a2: 'an elementary learner (A2)', b1: 'an intermediate learner (B1)', b2: 'an upper-intermediate learner (B2)', c1: 'an advanced learner (C1)', c2: 'a near-native learner (C2)' };
async function ask<T>(model: string, system: string, prompt: string, schema: object): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      const res = await counting('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': key!, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model, max_tokens: 8000, system, messages: [{ role: 'user', content: prompt }], output_config: { effort: 'low', format: { type: 'json_schema', schema } } }),
        signal: AbortSignal.timeout(180_000),
      });
      if (!res.ok) throw new Error(`model answered ${res.status}`);
      const body = (await res.json()) as { content?: { type: string; text?: string }[] };
      const text = body.content?.find((c) => c.type === 'text')?.text ?? '';
      return JSON.parse(text) as T;
    } catch (e) {
      if (n >= 2) throw e;
      await new Promise((r) => setTimeout(r, 5000 * (n + 1)));
    }
  }
}
async function score(deck: SkeletonDeck, from: LevelCode, goal: string): Promise<Score> {
  const prompt = `A language app gives ${LEVEL_WORDS[from]} of English (goal: ${goal}) this deck to learn.
Deck "${deck.title}"${deck.situation ? ` (${deck.situation})` : ''}:
${deck.items.map((i) => `- ${i.text}`).join('\n')}

Score how well the deck fits this learner's level, 1 to 5:
5 = every item is worth learning now: new or not yet active for this learner, and not too hard.
4 = one or two items are too easy (or too hard).
3 = several items are too easy or too hard.
2 = many items are too easy or too hard.
1 = most items are far too easy or far too hard.
"tooEasy": the items this learner surely knows and uses already. "tooHard": the items too rare or too hard for this learner now. "topicNeeds": of the too-easy ones, those the deck's topic truly needs (a fixed part of the situation), so keeping them is fine.`;
  return ask<Score>(FAST_MODEL, 'You are a strict, fair judge of vocabulary decks for language learners.', prompt, SCORE_SCHEMA);
}

// Runs at most `n` at a time.
async function pool<T, R>(items: T[], n: number, run: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < items.length) {
      const at = next++;
      out[at] = await run(items[at]!);
    }
  }));
  return out;
}

type Row = { name: string; from: LevelCode; decks: number; fit: number; low: number; common: string[]; pass: boolean };
// One plan: the frequency count over all its decks, the judge on the first `limit` decks.
async function evalPlan(name: string, decks: SkeletonDeck[], from: LevelCode, goal: string, limit: number): Promise<Row> {
  const floor = Math.max(LEVEL_FLOOR[from], ['b2', 'c1', 'c2'].includes(from) ? 2000 : 0);
  const shown = decks.slice(0, limit);
  const scores = await pool(shown, 6, (d) => score(d, from, goal));
  const needed = new Set(scores.flatMap((s) => s.topicNeeds.map((t) => t.toLowerCase().trim())));
  const common = floor ? decks.flatMap((d) => d.items.filter((i) => (rankOf(i.text) ?? Infinity) <= floor && !needed.has(i.text.toLowerCase().trim())).map((i) => i.text)) : [];
  const fit = scores.reduce((s, x) => s + x.score, 0) / Math.max(1, scores.length);
  return { name, from, decks: shown.length, fit, low: scores.filter((s) => s.score < 4).length, common, pass: fit >= 4 && common.length === 0 };
}

const read = (id: string) => JSON.parse(readFileSync(join(TEMPLATES, `${id}.json`), 'utf8')) as TemplateFile;
const english = ['en-a0-a1', 'en-a1-a2', 'en-a2-b1', 'en-b1-b2', 'en-b1-b2-ielts', 'en-b1-b2-work', 'en-b2-c1', 'en-b2-c1-work', 'en-c1-c2'];
const goalOf = (id: string) => (id.endsWith('-work') ? 'work' : id.endsWith('-ielts') ? 'IELTS' : 'everyday life');

function report(title: string, rows: Row[], notes: string[] = []) {
  const lines = [
    `# Level eval: ${title}`,
    '',
    `${new Date().toISOString().slice(0, 10)}. Judge: ${FAST_MODEL}. Bar: average fit 4 of 5 or more; no single word of a B2+ plan among the 2,000 most common words unless the topic needs it.`,
    '',
    '| Plan | From | Decks judged | Fit | Decks under 4 | Too common words | Bar |',
    '|---|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.name} | ${r.from.toUpperCase()} | ${r.decks} | ${r.fit.toFixed(2)} | ${r.low} | ${r.common.length ? `${r.common.length}: ${r.common.slice(0, 6).join(', ')}` : '0'} | ${r.pass ? 'pass' : 'FAIL'} |`),
    '',
    `Average fit: ${(rows.reduce((s, r) => s + r.fit, 0) / Math.max(1, rows.length)).toFixed(2)}. Passed: ${rows.filter((r) => r.pass).length} of ${rows.length}.`,
    `Cost: ${used.calls} calls, ${used.input.toLocaleString('en-US')} tokens in, ${used.output.toLocaleString('en-US')} out, about $${used.dollars.toFixed(2)}.`,
    ...notes,
  ];
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `${mode}.md`), `${lines.join('\n')}\n`);
  console.log(lines.join('\n'));
}

// The test learners: every level of the word test, with no goal, with IELTS and with work.
const LEARNERS: { name: string; level: Learner['level']; cefr: string | null; knownWords: number | null; goal: Learner['goal']; exam: string | null }[] = [];
for (const [cefr, level, knownWords] of [['A1', 'beginner', 900], ['A2', 'some_basics', 2000], ['B1', 'intermediate', 2900], ['B2', 'advanced', 3500], ['C1', 'advanced', 4300], ['C2', 'advanced', 5000]] as const) {
  LEARNERS.push({ name: `${cefr}, everyday`, level, cefr, knownWords, goal: 'brain', exam: null });
  if (cefr !== 'A1') LEARNERS.push({ name: `${cefr}, IELTS`, level, cefr, knownWords, goal: 'exam', exam: 'ielts' });
  if (cefr !== 'A1') LEARNERS.push({ name: `${cefr}, work`, level, cefr, knownWords, goal: 'work', exam: null });
}
// The learner of 2026-12-05: "advanced", but page B of the word test left empty.
LEARNERS.push({ name: 'Advanced, test slipped to A1', level: 'advanced', cefr: 'A1', knownWords: 950, goal: 'brain', exam: null });

if (mode === 'learners') {
  const limit = num('--decks', 5);
  const tailor = claudePlanTailor(key, counting);
  const judge = claudeLevelJudge(key, counting, 60_000);
  const templates = readTemplates();
  const rows = await pool(LEARNERS, 3, async (l) => {
    const learner: Learner = { learningLanguage: 'en', nativeLanguage: 'es', level: l.level, knownWords: l.knownWords, cefr: l.cefr, goal: l.goal, goalOther: null, exam: l.exam, wordsPerDay: 10, name: null, occupation: l.goal === 'work' ? 'software engineer' : null, targetDate: null, targetNote: null, firstWords: l.goal === 'work' ? 'running meetings' : null };
    const { from, to } = journey(levelCode(learner));
    const template = templates(templateIds(learner)) as Template;
    let decks = checkSkeleton(template.decks, from, { english: true });
    if (flag('--tailor')) {
      try {
        const t = applyTailoring(template, await tailor.tailor({ learner, from, to, template }));
        decks = checkSkeleton(t.decks, from, { strictFirst: t.personal, english: true });
        if (t.personal) decks = checkSkeleton((await checkLevel(decks, { language: 'en', from, knownWords: l.knownWords, judge, judged: (_d, at) => at === 0 })).decks, from, { english: true });
      } catch (e) {
        console.error(l.name, 'tailoring failed, template as it is:', (e as Error).message);
      }
    }
    return evalPlan(`${l.name} → ${template.id}`, decks, from, l.goal === 'exam' ? 'IELTS' : l.goal === 'work' ? 'work' : 'everyday life', limit);
  });
  report(`plans for test learners${flag('--tailor') ? ' (tailored)' : ''}`, rows);
} else if (mode === 'templates') {
  const limit = num('--decks', 100);
  const rows = await pool(ids.length ? ids : english, 3, async (id) => {
    const t = read(id);
    return evalPlan(id, t.decks, t.from, goalOf(id), limit);
  });
  report('the English templates', rows);
} else if (mode === 'fix') {
  // A deck under the bar is made again where it fails: the judge's too-easy and too-hard items, and single words among
  // the most common ones for the level, are replaced by the strong model (the rest of the deck stays). Spares that are
  // too common are replaced too. A swap that breaks a template rule (duplicate, kind, mix) is undone for that deck.
  const FIX_SCHEMA = obj({ swaps: list(obj({ text: str, replacement: obj({ text: str, kind: { type: 'string', enum: [...KINDS] } }) })) });
  const notes: string[] = [];
  for (const id of ids.length ? ids : english) {
    const t = read(id);
    const floor = Math.max(LEVEL_FLOOR[t.from], ['b2', 'c1', 'c2'].includes(t.from) ? 2000 : 0);
    const all = new Set(t.decks.flatMap((d) => [...d.items, ...d.spares].map((i) => normalize(i.text))));
    let swapped = 0;
    let remade = 0;
    const fixed = await pool(t.decks, 6, async (deck) => {
      const s = await score(deck, t.from, goalOf(id));
      const needs = new Set(s.topicNeeds.map((x) => normalize(x)));
      const common = (text: string) => floor > 0 && (rankOf(text) ?? Infinity) <= floor && !needs.has(normalize(text));
      const inDeck = new Set(deck.items.map((i) => normalize(i.text)));
      // A deck that scores 4 or more keeps the judge's small notes; only its too-common single words are swapped.
      const judged = s.score < 4 ? [...s.tooEasy.filter((x) => !needs.has(normalize(x))), ...s.tooHard] : [];
      const flagged = [...new Set([...judged, ...deck.items.filter((i) => common(i.text)).map((i) => i.text)].map(normalize))].filter((x) => inDeck.has(x));
      const badSpares = deck.spares.filter((sp) => common(sp.text)).map((sp) => sp.text);
      if (flagged.length === 0 && badSpares.length === 0) return deck;
      remade++;
      const asked = [...deck.items.filter((i) => flagged.includes(normalize(i.text))).map((i) => i.text), ...badSpares];
      const prompt = `This deck is for ${LEVEL_WORDS[t.from]} of English (goal: ${goalOf(id)}). Deck "${deck.title}" (${deck.situation}).
Items: ${deck.items.map((i) => `${i.text} [${i.kind}]`).join('; ')}
Spares: ${deck.spares.map((i) => `${i.text} [${i.kind}]`).join('; ')}

A judge found these items too easy or too hard for this learner: ${asked.join('; ')}.
For each, give one "replacement": a real, useful item in English for the same situation, right for this level (new to this learner, not rare), as a dictionary shows it, at most 60 characters, not already in the deck. Keep the same kind where it fits (${KINDS.join(', ')}). ${['b2', 'c1', 'c2'].includes(t.from) ? 'No single word among the 2,000 most common English words.' : ''}${t.from === 'a0' ? ' No idioms, phrasal verbs or collocations.' : t.from === 'a1' ? ' No idioms.' : ''}`;
      const answer = await ask<{ swaps: { text: string; replacement: { text: string; kind: string } }[] }>(STRONG, 'You fix vocabulary decks of a language-learning app. Every item you write is real, common enough to be useful, and correctly spelled.', prompt, FIX_SCHEMA);
      const map = new Map(answer.swaps.map((x) => [normalize(x.text), x.replacement] as const));
      const take = (text: string) => {
        const r = map.get(normalize(text));
        if (!r || r.text.length > 60 || all.has(normalize(r.text)) || common(r.text)) return null;
        all.add(normalize(r.text));
        swapped++;
        return r;
      };
      const items = deck.items.map((i) => {
        if (!flagged.includes(normalize(i.text))) return i;
        const r = take(i.text);
        return r ? { text: r.text, kind: r.kind as (typeof KINDS)[number], band: i.band } : i;
      });
      const spares = deck.spares.map((sp) => {
        if (!badSpares.includes(sp.text)) return sp;
        const r = take(sp.text);
        return r ? { text: r.text, kind: r.kind as (typeof KINDS)[number] } : sp;
      });
      return { ...deck, items, spares };
    });
    const out: TemplateFile = { ...t, decks: fixed };
    // Undo, deck by deck, what breaks a code rule of templates (duplicates, kinds, the mix).
    let undone = 0;
    for (const problem of checkTemplate(out)) {
      if (problem.deck == null || out.decks[problem.deck] === t.decks[problem.deck]) continue;
      out.decks[problem.deck] = t.decks[problem.deck]!;
      undone++;
    }
    writeFileSync(join(TEMPLATES, `${id}.json`), `${JSON.stringify(out, null, 2)}\n`);
    notes.push(`- ${id}: ${remade} decks made again, ${swapped} items swapped${undone ? `, ${undone} decks put back (a template rule broke)` : ''}.`);
    console.log(notes.at(-1));
  }
  const rows = await pool(ids.length ? ids : english, 3, async (id) => {
    const t = read(id);
    return evalPlan(id, t.decks, t.from, goalOf(id), 100);
  });
  report('the English templates after the fix', rows, ['', ...notes]);
} else throw new Error(`unknown mode "${mode}": learners, templates or fix`);
