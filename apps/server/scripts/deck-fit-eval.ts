// The deck-fit eval (b20-level-fit, tasks.md 2.6): does the judge keep decks that fit and change only those that do
// not? Real models, no database. Needs ANTHROPIC_API_KEY (the judge is Claude Fable); OPENAI_API_KEY is used by the
// one full run's writer when set.
//
//   npx tsx scripts/deck-fit-eval.ts            15 cases: judge only, plus one full check (judge and writer)
//
// The cases and the bar (design.md "Risks"):
// - lucky (5): a B1 learner on the B1 plan whose first deck happened to be easy (its easiest words swiped Too easy).
//   The next decks fit. Bar: every deck kept for 4 of the 5.
// - low (5): a learner whose plan is truly one level low (B2 learner, B1 plan; 8 of 10 swiped Too easy).
//   Bar: at least one deck harder for 4 of the 5.
// - notice (5): 20 swipes with a clear easy sign; of the next 6 decks, 2 come from the A1-A2 plan (too easy for B1)
//   and 4 from the learner's own B1 plan. Bar: only A1-A2 decks change (5 of 5), and at least one of them does.
// The report is written to tmp/deck-fit-eval.md.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { ChangeDeck } from '../src/llm/change-plan.js';
import { claudeDeckFit, readVerdicts, type FitSignal, type FitVerdict } from '../src/llm/deck-fit.js';
import type { Learner } from '../src/plan/learner.js';
import { fitChange } from '../src/plan/fit.js';
import type { Template as TemplateFile } from '../src/templates/shape.js';

const key = process.env.ANTHROPIC_API_KEY;
if (!key) throw new Error('ANTHROPIC_API_KEY is not set');
const HERE = dirname(fileURLToPath(import.meta.url));
const read = (id: string) => JSON.parse(readFileSync(join(HERE, '..', 'templates', `${id}.json`), 'utf8')) as TemplateFile;

// Tokens and dollars. US dollars per 1,000,000 tokens (input, output), as in src/templates/models.ts.
const PRICE: Record<string, [number, number]> = { 'claude-fable-5-2': [8, 40], 'gpt-6.2-astra': [8, 40] };
const used = { input: 0, output: 0, dollars: 0, calls: 0 };
const counting: typeof fetch = async (url, init) => {
  const res = await fetch(url, init);
  void res
    .clone()
    .json()
    .then((b: { model?: string; usage?: { input_tokens?: number; output_tokens?: number } }) => {
      const [i, o] = PRICE[b.model ?? ''] ?? [8, 40];
      used.calls++;
      used.input += b.usage?.input_tokens ?? 0;
      used.output += b.usage?.output_tokens ?? 0;
      used.dollars += ((b.usage?.input_tokens ?? 0) * i + (b.usage?.output_tokens ?? 0) * o) / 1e6;
    })
    .catch(() => {});
  return res;
};
const maker = claudeDeckFit(key, counting, process.env.OPENAI_API_KEY);

const toDeck = (t: TemplateFile, n: number, tag: string): ChangeDeck => {
  const d = t.decks[n]!;
  return { id: `${tag}-${n}`, title: d.title, titleTranslation: null, situation: d.situation ?? null, items: d.items.map((i) => ({ text: i.text, kind: i.kind, band: i.band })), spares: (d.spares ?? []).map((s) => ({ text: s.text, kind: s.kind })) } as ChangeDeck;
};
// Swipes on a deck's words: its easiest words Too easy first, then Got it.
function swipesOn(deck: ChangeDeck, size: number, tooEasy: number, hard = 0): FitSignal['swipes'] {
  const order = [...deck.items].sort((a, b) => (a.band === 'easy' ? 0 : a.band === 'at_level' ? 1 : 2) - (b.band === 'easy' ? 0 : b.band === 'at_level' ? 1 : 2));
  return order.slice(0, size).map((i, n) => ({ word: i.text, band: i.band, swipe: n < tooEasy ? 'too_easy' : n < tooEasy + hard ? 'hard' : 'got_it' }));
}
const learner = (o: Partial<Learner>): Learner => ({ learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate', knownWords: 2400, cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, name: 'Test', occupation: null, targetDate: null, targetNote: null, firstWords: null, ...o });

type Case = { group: 'lucky' | 'low' | 'notice'; name: string; learner: Learner; from: 'b1'; to: 'b2'; signal: FitSignal; decks: ChangeDeck[]; fixed: string[]; outsiders?: string[] };
const cases: Case[] = [];
const goals = ['work', 'travel', 'brain', 'exam', 'other'] as const;
const b1Plans = ['en-b1-b2', 'en-b1-b2-work', 'en-b1-b2-ielts', 'en-b1-b2', 'en-b1-b2-work'];
for (let k = 0; k < 5; k++) {
  const t = read(b1Plans[k]!);
  const start = (k * 3) % Math.max(1, t.decks.length - 7);
  const first = toDeck(t, start, 'first');
  const next = Array.from({ length: 6 }, (_, i) => toDeck(t, start + 1 + i, `d${k}`));
  cases.push({ group: 'lucky', name: `${t.id} from deck ${start + 1}, goal ${goals[k]}`, learner: learner({ goal: goals[k]!, goalOther: goals[k] === 'other' ? 'talk with my partner’s family' : null, exam: goals[k] === 'exam' ? 'IELTS' : null }), from: 'b1', to: 'b2', signal: { source: 'first_round', sign: 'easy', swipes: swipesOn(first, 10, 5) }, decks: next, fixed: [first.title] });
  cases.push({ group: 'low', name: `${t.id} from deck ${start + 1}, a B2 learner`, learner: learner({ level: 'advanced', cefr: 'B2', knownWords: 3900, goal: goals[k]! }), from: 'b1', to: 'b2', signal: { source: 'first_round', sign: 'easy', swipes: swipesOn(first, 10, 8) }, decks: next, fixed: [first.title] });
}
const a1 = read('en-a1-a2');
for (let k = 0; k < 5; k++) {
  const t = read(b1Plans[k]!);
  const start = 2 + k;
  const window = [...swipesOn(toDeck(t, start, 'w'), 10, 4), ...swipesOn(toDeck(t, start + 1, 'w'), 10, 4, 1)];
  const own = Array.from({ length: 4 }, (_, i) => toDeck(t, start + 2 + i, `own${k}`));
  const easy = [toDeck(a1, 3 + k, `a1-${k}`), toDeck(a1, 10 + k, `a1-${k}`)];
  const decks = [own[0]!, easy[0]!, own[1]!, own[2]!, easy[1]!, own[3]!];
  cases.push({ group: 'notice', name: `${t.id}, A1-A2 decks at 2 and 5`, learner: learner({ goal: goals[k]! }), from: 'b1', to: 'b2', signal: { source: 'notice', sign: 'easy', swipes: window }, decks, fixed: [t.decks[start]!.title, t.decks[start + 1]!.title], outsiders: easy.map((d) => d.id) });
}

type Result = { c: Case; verdicts: FitVerdict[]; ms: number; error?: string };
const results: Result[] = [];
for (const c of cases) {
  const t0 = Date.now();
  try {
    const verdicts = readVerdicts(await maker.judge({ learner: c.learner, from: c.from, to: c.to, signal: c.signal, decks: c.decks, fixed: c.fixed }), c.decks);
    results.push({ c, verdicts, ms: Date.now() - t0 });
  } catch (e) {
    results.push({ c, verdicts: [], ms: Date.now() - t0, error: e instanceof Error ? e.message : String(e) });
  }
  const r = results.at(-1)!;
  console.log(`${c.group.padEnd(6)} ${c.name}: ${r.error ? `ERROR ${r.error}` : r.verdicts.map((v) => `${v.deck} ${v.verdict} (${v.out.length})`).join(', ') || 'all keep'} · ${(r.ms / 1000).toFixed(1)} s`);
}

const by = (g: Case['group']) => results.filter((r) => r.c.group === g && !r.error);
const lucky = by('lucky').filter((r) => r.verdicts.length === 0).length;
const low = by('low').filter((r) => r.verdicts.some((v) => v.verdict === 'harder')).length;
const noticeOnly = by('notice').filter((r) => r.verdicts.every((v) => r.c.outsiders!.includes(r.c.decks[v.deck - 1]!.id)) && r.verdicts.length > 0).length;
const pass = { lucky: lucky >= 4, low: low >= 4, notice: noticeOnly === 5 };

// One full check (judge and writer) on the first low case, to show the writer's words and the cost of a whole check.
const full = cases.find((c) => c.group === 'low')!;
const before = used.dollars;
const t1 = Date.now();
let fullLine: string;
try {
  const r = await fitChange(maker, { learner: full.learner, from: full.from, to: full.to, signal: full.signal, decks: full.decks, fixed: full.fixed, taken: [], english: true });
  const edits = r.decks.flatMap((s) => (s.kind === 'edit' ? [s] : []));
  const old = new Map(full.decks.map((d) => [d.id, new Set(d.items.map((i) => i.text))]));
  fullLine = `summary ${JSON.stringify(r.summary)}; ${edits.map((e) => `${e.deck.title}: +${e.deck.items.filter((i) => !old.get(e.id)!.has(i.text)).map((i) => i.text).join(', ')}`).join(' · ')}`;
} catch (e) {
  fullLine = `ERROR ${e instanceof Error ? e.message : String(e)}`;
}
const fullCost = used.dollars - before;
console.log(`full check: ${fullLine} · ${((Date.now() - t1) / 1000).toFixed(1)} s · $${fullCost.toFixed(3)}`);

await new Promise((r) => setTimeout(r, 500)); // the last usage counts arrive
const lines = [
  '# Deck-fit eval (b20-level-fit)',
  '',
  `Lucky (all keep, bar 4 of 5): **${lucky} of 5** ${pass.lucky ? 'PASS' : 'FAIL'}`,
  `Low (at least one deck harder, bar 4 of 5): **${low} of 5** ${pass.low ? 'PASS' : 'FAIL'}`,
  `Notice (only A1-A2 decks change, and at least one, bar 5 of 5): **${noticeOnly} of 5** ${pass.notice ? 'PASS' : 'FAIL'}`,
  '',
  ...results.map((r) => `- ${r.c.group} · ${r.c.name}: ${r.error ? `ERROR ${r.error}` : r.verdicts.map((v) => `deck ${v.deck} (${r.c.decks[v.deck - 1]!.title}) ${v.verdict}: ${v.reason} [${v.out.join('; ')}]`).join(' / ') || 'all keep'}`),
  '',
  `Full check (judge + writer) on "${full.name}": ${fullLine}`,
  '',
  `Calls: ${used.calls}. Tokens: ${used.input} in, ${used.output} out. Cost: $${used.dollars.toFixed(2)} in all; one judge call about $${((used.dollars - fullCost) / Math.max(1, results.length)).toFixed(3)}; one full check $${fullCost.toFixed(3)}.`,
];
mkdirSync(join(HERE, '..', 'tmp'), { recursive: true });
writeFileSync(join(HERE, '..', 'tmp', 'deck-fit-eval.md'), lines.join('\n') + '\n');
console.log(lines.slice(0, 6).join('\n'));
console.log(lines.at(-1));
