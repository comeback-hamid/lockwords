import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

import { claudeSkeletonParts, type OutlineDeck } from '../src/llm/tailor-plan.js';
import { checkSkeleton } from '../src/plan/check.js';
import type { Learner } from '../src/plan/learner.js';
import { checkLevel, claudeLevelJudge, isEnglish, rankOf } from '../src/plan/level.js';
import { askJson, JUDGE_MODEL, list, obj, str } from '../src/plan/model.js';
import { syllabusOf } from '../src/plan/syllabus.js';
import { journey, LEVEL_CODES, levelCode, type SkeletonDeck } from '../src/plan/template.js';

// The word-mix eval (Hamid, 2026-12-15: 35 % at the level, 65 % a bit above, nothing easy; docs/vocab-engine.md 2.2).
// It makes the words of 3 decks for the same test learners (A0 to C1; English and Spanish) with the real models,
// as a live plan does (the outline, the words, the code check, the level and teacher judge), and keeps them in
// tmp/word-mix/<label>/. The outline of each learner is made once and kept, so two runs write the SAME decks and can be
// compared: run it before a change to how words are made and after it, then print both.
//   ANTHROPIC_API_KEY=… [OPENAI_API_KEY=…] npx tsx scripts/word-mix-eval.ts make <label> [learner ...]
//   ANTHROPIC_API_KEY=… npx tsx scripts/word-mix-eval.ts grade <label>   (a blind grade: the judge model gives every
//     item its CEFR level without seeing the learner, the bands or the label; kept in the same files)
//   npx tsx scripts/word-mix-eval.ts report <label> [<label> ...]      (no key, no model call)
// About $2 for a run of the 12 learners at list prices, and $0.70 for its blind grade. Name the learners to run fewer.

const base: Learner = { learningLanguage: 'en', nativeLanguage: 'fa', level: 'beginner', knownWords: 400, cefr: 'A1', goal: 'move_abroad', goalOther: null, exam: null, wordsPerDay: 10, name: null, occupation: null, targetDate: null, targetNote: null, firstWords: null, goalAnswer: null };
const es = { learningLanguage: 'es', nativeLanguage: 'en' };
export const LEARNERS: { id: string; learner: Learner }[] = [
  { id: 'en-a0', learner: { ...base, level: 'brand_new', knownWords: null, cefr: '' } }, // A0 has no shares: it must not change
  { id: 'en-a1', learner: base },
  { id: 'en-a2', learner: { ...base, level: 'some_basics', knownWords: 1200, cefr: 'A2' } },
  { id: 'en-b1', learner: { ...base, level: 'intermediate', knownWords: 2700, cefr: 'B1' } },
  { id: 'en-b2', learner: { ...base, level: 'advanced', knownWords: 4200, cefr: 'B2' } },
  { id: 'en-c1', learner: { ...base, level: 'advanced', knownWords: 5000, cefr: 'C1' } },
  { id: 'es-a0', learner: { ...base, ...es, level: 'brand_new', knownWords: null, cefr: '' } },
  { id: 'es-a1', learner: { ...base, ...es } },
  { id: 'es-a2', learner: { ...base, ...es, level: 'some_basics', knownWords: 1200, cefr: 'A2' } },
  { id: 'es-b1', learner: { ...base, ...es, level: 'intermediate', knownWords: 2700, cefr: 'B1' } },
  { id: 'es-b2', learner: { ...base, ...es, level: 'advanced', knownWords: 4200, cefr: 'B2' } },
  { id: 'es-c1', learner: { ...base, ...es, level: 'advanced', knownWords: 5000, cefr: 'C1' } },
];

const DIR = new URL('../tmp/word-mix/', import.meta.url).pathname;
const PRICE: Record<string, [number, number]> = { 'claude-fable-5-2': [8, 40], 'gpt-6.2-astra': [8, 40] };
let spent = 0;
const counted: typeof fetch = async (url, init) => {
  const res = await fetch(url, init);
  const body = (await res.clone().json().catch(() => ({}))) as { usage?: Record<string, number> };
  const sent = JSON.parse(String(init?.body ?? '{}')) as { model?: string };
  const [pi, po] = PRICE[sent.model ?? ''] ?? [8, 40];
  spent += ((body.usage?.input_tokens ?? 0) * pi + (body.usage?.output_tokens ?? 0) * po) / 1e6;
  return res;
};

type Kept = { grades?: Record<string, string>; id: string; from: string; language: string; written: SkeletonDeck[]; decks: SkeletonDeck[]; swapped: { deck: string; from: string; to: string | null }[]; traps: { deck: string; from: string; to: string | null }[]; teacher: { deck: string; fit: boolean; note: string }[] };

// Which decks of the outline get words: deck 1, deck 4, and the first deck after the core block (deck 11 with no core
// block): two core decks and one everyday deck at A1 to B1.
function picked(outline: OutlineDeck[], coreFirst: number | null): OutlineDeck[] {
  const after = coreFirst == null ? 10 : outline.findIndex((d, i) => i >= coreFirst && !d.theme);
  return [0, 3, after >= 0 ? after : outline.length - 1].map((i) => outline[Math.min(i, outline.length - 1)]!);
}

async function make(label: string, ids: string[], keys: { anthropic: string; openai?: string }) {
  mkdirSync(`${DIR}${label}`, { recursive: true });
  mkdirSync(`${DIR}outlines`, { recursive: true });
  const parts = claudeSkeletonParts(keys.anthropic, counted, keys.openai);
  for (const { id, learner } of LEARNERS.filter((l) => !ids.length || ids.includes(l.id))) {
    const file = `${DIR}${label}/${id}.json`;
    if (existsSync(file)) continue;
    try {
      const { from, to } = journey(levelCode(learner));
      const input = { learner, from, to };
      const outlineFile = `${DIR}outlines/${id}.json`;
      const outline: OutlineDeck[] = existsSync(outlineFile) ? JSON.parse(readFileSync(outlineFile, 'utf8')) : await parts.outline(input);
      writeFileSync(outlineFile, JSON.stringify(outline, null, 1));
      const which = picked(outline, syllabusOf(from)?.coreFirst ?? null);
      const written = await parts.fill(input, outline, which);
      const english = isEnglish(learner.learningLanguage);
      const checked = await checkLevel(checkSkeleton(written, from, { english }), { language: learner.learningLanguage, from, knownWords: learner.knownWords, judge: claudeLevelJudge(keys.anthropic, counted, 60_000), teacher: true });
      const kept: Kept = { id, from, language: learner.learningLanguage, written, decks: checked.decks, swapped: checked.report.swapped, traps: checked.report.traps, teacher: checked.report.teacher };
      writeFileSync(file, JSON.stringify(kept, null, 1));
      console.log(`${id}: ${checked.decks.map((d) => `${d.title} (${d.items.length})`).join(' · ')}  ($${spent.toFixed(2)} so far)`);
    } catch (error) {
      console.log(`${id}: ERROR ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  console.log(`Spent about $${spent.toFixed(2)} at list prices.`);
}

// The blind grade: one call per learner. The judge sees only the language and the items in a mixed order: not the
// learner's level, not the writer's bands, not which run it is. So "a bit above" is measured, not taken from the label.
const GRADE_SYSTEM = 'You are an experienced language teacher and examiner. You know at which CEFR level learners normally learn a word or phrase (as course books and learner dictionaries place it). You grade each item on its own.';
async function grade(label: string, anthropic: string) {
  for (const f of readdirSync(`${DIR}${label}`).filter((x) => x.endsWith('.json'))) {
    const file = `${DIR}${label}/${f}`;
    const k = JSON.parse(readFileSync(file, 'utf8')) as Kept;
    if (k.grades) continue;
    const items = [...new Set(k.decks.flatMap((d) => d.items.map((i) => i.text)))].sort((a, b) => a.localeCompare(b));
    const prompt = `These are vocabulary items of ${k.language === 'en' ? 'English' : 'Spanish'}. For each one, give the CEFR level at which a learner normally learns it (A1, A2, B1, B2, C1 or C2). Send every item back exactly as written, with its "level".\n${items.map((t) => `- ${t}`).join('\n')}`;
    const schema = obj({ items: list(obj({ text: str, level: { type: 'string', enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] } })) });
    const answer = (await askJson({ apiKey: anthropic, fetchFn: counted, model: JUDGE_MODEL, system: GRADE_SYSTEM, schema, maxTokens: 6000, timeoutMs: 120_000, prompt })) as { items: { text: string; level: string }[] };
    k.grades = Object.fromEntries(answer.items.map((i) => [i.text, i.level]));
    writeFileSync(file, JSON.stringify(k, null, 1));
    console.log(`${label}/${k.id}: ${Object.keys(k.grades).length} of ${items.length} items graded ($${spent.toFixed(2)} so far)`);
  }
}

// Where the graded items sit against the learner's level: under it, at it, one level above, two or more above.
export function graded(k: Kept) {
  const at = LEVEL_CODES.indexOf(k.from as (typeof LEVEL_CODES)[number]);
  const out = { under: 0, at: 0, one: 0, more: [] as string[], all: 0 };
  for (const i of k.decks.flatMap((d) => d.items)) {
    const g = k.grades?.[i.text];
    if (!g) continue;
    const d = LEVEL_CODES.indexOf(g.toLowerCase() as (typeof LEVEL_CODES)[number]) - at;
    out.all++;
    if (d < 0) out.under++;
    else if (d === 0) out.at++;
    else if (d === 1) out.one++;
    else out.more.push(`${i.text} (${g})`);
  }
  return out;
}

const pct = (n: number, of: number) => (of ? `${Math.round((100 * n) / of)} %` : '-');
const median = (ns: number[]) => (ns.length ? [...ns].sort((a, b) => a - b)[Math.floor(ns.length / 2)]! : 0);
const NOT_LISTED = 9000; // a single English word that is not among the 8,000 most common forms

// One line of numbers per learner: the bands as the writer marked them, the length of an item, and for English the
// frequency ranks of the single words (a word that is not in the list counts as rarer than every listed word).
export function numbers(k: Kept) {
  const items = k.decks.flatMap((d) => d.items);
  const band = (b: string) => items.filter((i) => i.band === b).length;
  const words = items.map((i) => i.text.trim().split(/\s+/u).length);
  const single = isEnglish(k.language) ? items.filter((i) => !/\s/.test(i.text.trim().replace(/^(to|the|a|an)\s+/i, ''))) : [];
  const ranks = single.map((i) => ({ text: i.text, rank: rankOf(i.text) ?? NOT_LISTED })).sort((a, b) => a.rank - b.rank);
  return {
    items: items.length,
    easy: band('easy'),
    atLevel: band('at_level'),
    stretch: band('stretch'),
    letters: items.reduce((s, i) => s + i.text.length, 0) / (items.length || 1),
    words: words.reduce((s, n) => s + n, 0) / (words.length || 1),
    long: items.filter((i) => i.text.trim().split(/\s+/u).length > 4).map((i) => i.text),
    ranks,
    medianRank: median(ranks.map((r) => r.rank)),
    notListed: ranks.filter((r) => r.rank === NOT_LISTED).length,
    past2000: ranks.filter((r) => r.rank > 2000).length,
  };
}

function report(labels: string[]) {
  for (const label of labels) {
    console.log(`\n# ${label}`);
    console.log('learner | items | easy / at level / a bit above | letters | words | median rank | single words past rank 2,000 | not in the 8,000 | items of more than 4 words | judge swaps (traps)');
    const files = readdirSync(`${DIR}${label}`).filter((f) => f.endsWith('.json')).sort();
    const all = files.map((f) => JSON.parse(readFileSync(`${DIR}${label}/${f}`, 'utf8')) as Kept);
    for (const k of all) {
      const n = numbers(k);
      console.log(`${k.id} | ${n.items} | ${pct(n.easy, n.items)} / ${pct(n.atLevel, n.items)} / ${pct(n.stretch, n.items)} | ${n.letters.toFixed(1)} | ${n.words.toFixed(2)} | ${n.ranks.length ? (n.medianRank === NOT_LISTED ? '8,000+' : n.medianRank) : '-'} | ${n.ranks.length ? pct(n.past2000, n.ranks.length) : '-'} | ${n.ranks.length ? `${n.notListed} of ${n.ranks.length}` : '-'} | ${n.long.length} | ${k.swapped.length} (${k.traps.length})`);
    }
    if (all.some((k) => k.grades)) {
      console.log('\nBlind grade (a judge model gave every item a CEFR level without seeing the learner or the bands):');
      console.log('learner | under the level / at the level / one level above / two or more above');
      for (const k of all.filter((x) => x.grades)) {
        const g = graded(k);
        console.log(`${k.id} | ${pct(g.under, g.all)} / ${pct(g.at, g.all)} / ${pct(g.one, g.all)} / ${pct(g.more.length, g.all)}${g.more.length ? `   two or more above: ${g.more.join(', ')}` : ''}`);
      }
    }
    for (const k of all) {
      const n = numbers(k);
      console.log(`\n## ${k.id}`);
      for (const d of k.decks) console.log(`- ${d.title}: ${d.items.map((i) => `${i.text}${i.band === 'easy' ? '°' : i.band === 'stretch' ? '⁺' : ''}`).join(', ')}\n  spares: ${(d.spares ?? []).map((s) => s.text).join(', ')}`);
      if (n.ranks.length) console.log(`  hardest single words (rank): ${n.ranks.slice(-8).map((r) => `${r.text} ${r.rank === NOT_LISTED ? '8,000+' : r.rank}`).join(', ')}`);
      if (n.long.length) console.log(`  items of more than 4 words: ${n.long.join(' | ')}`);
      if (k.swapped.length) console.log(`  judge swaps: ${k.swapped.map((s) => `${s.from} → ${s.to ?? '(left out)'}`).join(', ')}`);
      for (const t of k.teacher.filter((x) => !x.fit)) console.log(`  teacher: NOT fit "${t.deck}" ${t.note}`);
    }
  }
}

if (process.argv[1]?.endsWith('word-mix-eval.ts')) {
  const [command, ...rest] = process.argv.slice(2);
  if (command === 'report' && rest.length) report(rest);
  else if (command === 'grade' && rest[0]) {
    if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY is needed');
    await grade(rest[0], process.env.ANTHROPIC_API_KEY);
    console.log(`Spent about $${spent.toFixed(2)} at list prices.`);
  } else if (command === 'make' && rest[0]) {
    const anthropic = process.env.ANTHROPIC_API_KEY;
    if (!anthropic) throw new Error('ANTHROPIC_API_KEY is needed');
    await make(rest[0], rest.slice(1), { anthropic, openai: process.env.OPENAI_API_KEY || undefined });
  } else console.log('make <label> [learner ...] | grade <label> | report <label> [<label> ...]');
}
