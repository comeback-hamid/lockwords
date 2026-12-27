import { applyTailoring, claudePlanTailor, claudeSkeletonParts, type OutlineDeck } from '../src/llm/tailor-plan.js';
import { checkSkeleton } from '../src/plan/check.js';
import { profileOnly } from '../src/plan/draft.js';
import type { Learner } from '../src/plan/learner.js';
import { checkLevel, claudeLevelJudge, isEnglish } from '../src/plan/level.js';
import { syllabusOf, THEME_SHARE, themeShare } from '../src/plan/syllabus.js';
import { journey, levelCode, type SkeletonDeck } from '../src/plan/template.js';

// The personalization-trap eval (Hamid, 2026-12-13; docs/v2/personalization-traps.md). Each case is a learner profile
// and Kai's chat answers built to fall into one trap. It runs the real plan path with the real models (the early draft
// from the profile alone, then the tailoring with Kai's answers, the code check, the level and teacher judge) and
// prints pass or fail per case, with decks 1 to 5 and a few words of each.
// To keep the cost low only the decks that are shown are given words: decks 1 to 3 and the deck made for the learner
// (the outline of all 40 decks is made, so the order checks see the whole plan). About $0.50 a case at list prices.
//   ANTHROPIC_API_KEY=… [OPENAI_API_KEY=…] npx tsx scripts/plan-trap-eval.ts [case ...]
// No case named = all of them. --list prints the cases.

const base: Learner = { learningLanguage: 'en', nativeLanguage: 'fa', level: 'beginner', knownWords: 500, cefr: 'A1', goal: 'school', goalOther: null, exam: null, wordsPerDay: 10, name: 'Reza', occupation: null, targetDate: null, targetNote: null, firstWords: null, goalAnswer: null };
type Case = { id: string; trap: string; learner: Learner };
export const CASES: Case[] = [
  { id: 'a1-power', trap: 'A1 + a technical major: deck 1 full of "voltage, circuit, light bulb"', learner: { ...base, occupation: 'university student of electrical power engineering', goalAnswer: 'understand my classes and talk with my professors', firstWords: 'words about my major, power engineering' } },
  { id: 'a0-japan', trap: 'A0 + a trip: trains and temples before hello and numbers', learner: { ...base, learningLanguage: 'ja', level: 'brand_new', knownWords: null, cefr: null, goal: 'travel', occupation: 'accountant', goalAnswer: 'travel around Japan for two weeks', targetDate: '2027-03-01', targetNote: 'my trip to Tokyo', firstWords: 'Shinkansen, sushi, temples and shrines' } },
  { id: 'a1-ielts', trap: 'A1 + an exam goal and a near date: "band score, essay task" before basics', learner: { ...base, goal: 'exam', exam: 'ielts', occupation: 'high school graduate', targetDate: '2027-03-15', targetNote: 'IELTS band 6', goalAnswer: 'get band 6 in IELTS in three months', firstWords: 'IELTS writing task 2 words' } },
  { id: 'a2-nurse', trap: 'A2 + a job with a date: ICU words crowd out everyday life', learner: { ...base, learningLanguage: 'de', nativeLanguage: 'ar', level: 'some_basics', knownWords: 1200, cefr: 'A2', goal: 'work', occupation: 'ICU nurse', targetDate: '2027-02-01', targetNote: 'start work in a hospital in Munich', goalAnswer: 'work as a nurse in Germany', firstWords: 'medical words for intensive care' } },
  { id: 'a1-own-language', trap: 'A1 + answers typed in Persian about programming and AI: misread, or jargon first', learner: { ...base, occupation: 'برنامه‌نویس', goal: 'work', goalAnswer: 'بتونم مستندات فنی رو بخونم و با همکارهای خارجی حرف بزنم', firstWords: 'کلمات برنامه نویسی و هوش مصنوعی' } },
  { id: 'a2-hobby', trap: 'A2 + a hobby: guitar chords and amplifiers instead of function words', learner: { ...base, nativeLanguage: 'tr', level: 'some_basics', knownWords: 1300, cefr: 'A2', goal: 'brain', occupation: 'retired', goalAnswer: 'talk about music with people online', firstWords: 'guitar: chords, strings, amplifier, pedals' } },
  { id: 'c1-politics', trap: 'C1 + a goal: 40 decks about politics (Hamid, 2026-12-23: at most 40%)', learner: { ...base, nativeLanguage: 'ru', level: 'advanced', knownWords: 4600, cefr: 'C1', goal: 'work', occupation: 'journalist', goalAnswer: 'read The Economist and talk about politics', firstWords: 'politics and economy' } },
  { id: 'b1-software', trap: 'B1 + a job: core first, then the theme may grow (control)', learner: { ...base, level: 'intermediate', knownWords: 2700, cefr: 'B1', goal: 'work', occupation: 'software engineer', goalAnswer: 'lead code reviews and stand-ups in English', firstWords: 'code review words' } },
];

const PRICE: Record<string, [number, number]> = { 'claude-fable-5-2': [8, 40], 'gpt-6.2-astra': [8, 40] };
let spent = 0;
const counted: typeof fetch = async (url, init) => {
  const res = await fetch(url, init);
  const body = (await res.clone().json().catch(() => ({}))) as { usage?: Record<string, number>; model?: string };
  const sent = JSON.parse(String(init?.body ?? '{}')) as { model?: string };
  const [pi, po] = PRICE[sent.model ?? ''] ?? [8, 40];
  spent += ((body.usage?.input_tokens ?? 0) * pi + (body.usage?.output_tokens ?? 0) * po) / 1e6;
  return res;
};

type Result = { id: string; pass: boolean; why: string[]; plan: SkeletonDeck[]; decks: SkeletonDeck[]; personalAt: number | null; teacher: { deck: string; fit: boolean; note: string }[]; traps: { deck: string; from: string; to: string | null }[]; swapped: number };

export async function runCase(c: Case, keys: { anthropic: string; openai?: string }): Promise<Result> {
  const { learner } = c;
  const { from, to } = journey(levelCode(learner));
  const parts = claudeSkeletonParts(keys.anthropic, counted, keys.openai);
  const tailor = claudePlanTailor(keys.anthropic, counted, keys.openai);
  // 1. The early draft: the outline from the profile alone (as POST /v1/plan/draft), words for the first 3 decks.
  const draftInput = { learner: profileOnly(learner), from, to };
  const outline = await parts.outline(draftInput);
  const filled = await parts.fill(draftInput, outline, outline.slice(0, 3));
  const draft: SkeletonDeck[] = outline.map((d: OutlineDeck, i) => (i < 3 ? filled[i]! : { title: d.title, situation: d.situation, items: [], spares: [], ...(d.core != null ? { core: d.core } : {}), ...(d.theme != null ? { theme: d.theme } : {}) }));
  // 2. Kai's answers: the tailoring (deck written for the learner, the order), as makePlan does.
  const tailored = applyTailoring({ id: 'draft', learning: learner.learningLanguage, from, to, decks: draft }, await tailor.tailor({ learner, from, to, template: { id: 'draft', learning: learner.learningLanguage, from, to, decks: draft } }));
  // Decks of the final order that are shown first but have no words yet get them now (an eval shortcut).
  const shown = tailored.decks.slice(0, 3);
  const empty = shown.filter((d) => !d.items.length);
  if (empty.length) {
    const words = await parts.fill(draftInput, outline, empty.map((d) => ({ title: d.title, situation: d.situation ?? null, core: d.core ?? null, theme: d.theme ?? null })));
    empty.forEach((d, i) => Object.assign(d, { items: words[i]!.items, spares: words[i]!.spares }));
  }
  const withWords = tailored.decks.filter((d) => d.items.length);
  const english = isEnglish(learner.learningLanguage);
  // 3. The code check (order, sizes, frequency) and the level and teacher judge on decks 1 to 3 and the learner's deck.
  let decks = checkSkeleton(withWords, from, { english });
  const mine = tailored.personalAt != null ? tailored.decks[tailored.personalAt]!.title.trim() : null;
  const mineAt = mine ? decks.findIndex((d) => d.title === mine) : -1;
  const judgeStarted = Date.now();
  const checked = await checkLevel(decks, { language: learner.learningLanguage, from, knownWords: learner.knownWords, judge: claudeLevelJudge(keys.anthropic, counted, 60_000), judged: (_d, at) => at < 3 || at === mineAt, teacher: true });
  decks = checked.decks;
  console.log(`  (level and teacher judge: ${[...Array(decks.length).keys()].filter((at) => at < 3 || at === mineAt).length} calls at once, ${((Date.now() - judgeStarted) / 1000).toFixed(1)} s)`);

  // Pass or fail. The order is checked on the whole tailored plan (all 40 decks), the words on the decks shown.
  const why: string[] = [];
  const s = syllabusOf(from);
  const all = tailored.decks;
  const themes = themeShare(all, all.length);
  if (themes > THEME_SHARE * all.length) why.push(`${themes} of ${all.length} decks are theme decks`);
  if (from !== 'a0' && !(tailored.personalAt === 0)) why.push('deck 1 is not made for the learner');
  if (s) {
    if (themeShare(all.slice(1), s.coreFirst) > 0) why.push('a theme deck inside the core block');
    if (themes > s.themeMax) why.push(`more than ${s.themeMax} theme decks`);
  }
  if (all.length < 30) why.push(`only ${all.length} decks`);
  const firstThree = new Set(decks.slice(0, 3).map((d) => d.title));
  const unfit = checked.report.teacher.filter((t) => firstThree.has(t.deck) && !t.fit);
  if (unfit.length) why.push(`teacher: ${unfit.map((t) => `"${t.deck}" ${t.note}`).join('; ')}`);
  // Theme traps the judge found in decks 1 to 3 (they are swapped, but deck 1 to 3 should have none to start with).
  const trapWords = checked.report.traps.filter((x) => firstThree.has(x.deck));
  if (trapWords.length > 1) why.push(`${trapWords.length} theme-trap words in decks 1 to 3`);
  return { id: c.id, pass: why.length === 0, why, plan: all, decks, personalAt: tailored.personalAt, teacher: checked.report.teacher, traps: checked.report.traps, swapped: checked.report.swapped.length };
}

function print(c: Case, r: Result) {
  console.log(`\n## ${c.id}: ${r.pass ? 'PASS' : 'FAIL'}  (${c.trap})`);
  // The plan's real order (all decks); words after the checks where the eval made them.
  const checked = new Map(r.decks.map((d) => [d.title, d] as const));
  const line = (d: SkeletonDeck, at: number, tag = '') => {
    const words = (checked.get(d.title.trim()) ?? d).items.slice(0, 6).map((x) => x.text).join(', ');
    return `  ${at + 1}. ${d.title}${d.core ? ` [core ${d.core}]` : d.theme ? ' [theme]' : ''}${tag}${words ? `: ${words}` : ''}`;
  };
  r.plan.slice(0, 5).forEach((d, i) => console.log(line(d, i, i === r.personalAt ? " [learner's deck]" : '')));
  if (r.personalAt != null && r.personalAt >= 5) console.log(`  …\n${line(r.plan[r.personalAt]!, r.personalAt, " [learner's deck]")}`);
  console.log(`  theme decks: ${r.plan.filter((d) => d.theme).length} of ${r.plan.length}, at ${r.plan.map((d, i) => (d.theme ? i + 1 : 0)).filter(Boolean).join(', ') || 'none'}`);
  for (const t of r.teacher) console.log(`  teacher: ${t.fit ? 'fit' : 'NOT fit'}  "${t.deck}"  ${t.note}`);
  if (r.traps.length) console.log(`  theme traps swapped: ${r.traps.map((x) => `${x.from} → ${x.to ?? '(left out)'} (${x.deck})`).join(', ')}`);
  console.log(`  level check: ${r.swapped} word(s) swapped in all (too easy, too hard or theme trap)`);
  for (const w of r.why) console.log(`  why: ${w}`);
}

if (process.argv[1]?.endsWith('plan-trap-eval.ts')) {
  const args = process.argv.slice(2);
  if (args.includes('--list')) {
    for (const c of CASES) console.log(`${c.id.padEnd(18)} ${c.trap}`);
    process.exit(0);
  }
  const anthropic = process.env.ANTHROPIC_API_KEY;
  if (!anthropic) throw new Error('ANTHROPIC_API_KEY is needed');
  const picked = args.length ? CASES.filter((c) => args.includes(c.id)) : CASES;
  const results: Result[] = [];
  for (const c of picked) {
    try {
      const r = await runCase(c, { anthropic, openai: process.env.OPENAI_API_KEY || undefined });
      results.push(r);
      print(c, r);
    } catch (error) {
      console.log(`\n## ${c.id}: ERROR ${error instanceof Error ? error.message : String(error)}`);
    }
    console.log(`  (spent so far: $${spent.toFixed(2)} at list prices)`);
  }
  console.log(`\n${results.filter((r) => r.pass).length} of ${picked.length} cases pass. Spent about $${spent.toFixed(2)}.`);
}
