// Blind eval: a plan from a template + tailoring (arm A, the app's way for English today) against a plan made live by the
// model with no template (arm B, the app's way for other languages). Same learners, same writer (gpt-6.2-astra), same
// content rules, same level check, same card writer. Report: docs/v2/template-vs-live-2026-12-08.md.
// Runs apart from the app: no database, no server. It calls the app's own code (src/llm/tailor-plan.ts, src/plan/*).
//
//   set -a; . ~/.config/ai-keys/keys.env; set +a          # ANTHROPIC_, OPENAI_ (GEMINI_) API_KEY; never print them
//   npx tsx scripts/template-vs-live.ts make [profile ...]   both plans per learner + the cards of their first 3 decks
//   npx tsx scripts/template-vs-live.ts judge [profile ...] [--judges fable,astra]  two blind judges score and pick
//   npx tsx scripts/template-vs-live.ts report               tmp/template-vs-live/report.md and results.json (no AI)
//
// Every answer is saved under tmp/template-vs-live/ (plans by learner, judge calls by the hash of their input), so a
// stopped run goes on where it stopped and `report` costs nothing. Prices are list prices, so cost is close, not exact.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { applyTailoring, claudePlanTailor, SkeletonAnswerSchema } from '../src/llm/tailor-plan.js';
import { languageName } from '../src/llm/make-deck.js';
import { checkContent, claudeContentMaker, meaningFor, type CardContent } from '../src/plan/card-content.js';
import { checkSkeleton } from '../src/plan/check.js';
import { MIX } from '../src/plan/content-rules.js';
import type { Learner } from '../src/plan/learner.js';
import { checkLevel, claudeLevelJudge } from '../src/plan/level.js';
import { journey, levelCode, readTemplates, templateIds, type SkeletonDeck } from '../src/plan/template.js';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'tmp', 'template-vs-live');
const CACHE = join(OUT, 'cache');
mkdirSync(CACHE, { recursive: true });
const args = process.argv.slice(2);
const mode = args[0] ?? 'report';
const only = args.slice(1);

// ---------- The learners ----------
// What the app knows comes from onboarding (the Learner fields). The app has no "interests" field: where a learner's
// interests would come up in the onboarding chat, they are in their own words in `firstWords` or `targetNote`.
// The judges get the whole profile, interests included, so they can judge personalization.
type Profile = { id: string; label: string; interests: string; learner: Learner };
const base = { learningLanguage: 'en', goalOther: null, exam: null, wordsPerDay: 10, targetDate: null, targetNote: null } as const;
export const PROFILES: Profile[] = [
  { id: 'a0-travel', label: 'A0 travel', interests: 'gardening, cooking Persian food, her grandchildren',
    learner: { ...base, name: 'Laleh', nativeLanguage: 'fa', level: 'brand_new', knownWords: null, cefr: null, goal: 'travel', occupation: 'retired school teacher', targetDate: '2027-04-10', targetNote: 'visit my daughter and grandchildren in Toronto', firstWords: 'words for the airport, the plane and the hotel' } },
  { id: 'a1-shopping', label: 'A1 shopping', interests: 'football (Al Ahly), cooking, his two kids',
    learner: { ...base, name: 'Omar', nativeLanguage: 'ar', level: 'beginner', knownWords: 700, cefr: 'A1', goal: 'move_abroad', occupation: 'runs a small grocery shop', targetNote: 'living in Birmingham with my family', firstWords: 'shopping at the supermarket and the market, prices and paying' } },
  { id: 'a2-daily', label: 'A2 daily life', interests: 'running, indie music, cooking with friends',
    learner: { ...base, name: 'Lucía', nativeLanguage: 'es', level: 'some_basics', knownWords: 1900, cefr: 'A2', goal: 'family_friends', occupation: 'biology student', targetNote: 'a semester in Dublin with a host family', firstWords: 'talking about my day and my plans with my host family' } },
  { id: 'b1-nurse', label: 'B1 nurse at work', interests: 'yoga, baking, Turkish TV series',
    learner: { ...base, name: 'Elif', nativeLanguage: 'tr', level: 'intermediate', knownWords: 2800, cefr: 'B1', goal: 'work', occupation: 'nurse', targetDate: '2027-03-01', targetNote: 'start my new job on a hospital ward in Manchester', firstWords: 'talking to patients about pain, medicine and how they feel' } },
  { id: 'b1-ielts', label: 'B1 IELTS', interests: 'hiking, chess, tech news',
    learner: { ...base, name: 'Arash', nativeLanguage: 'fa', level: 'intermediate', knownWords: 3000, cefr: 'B1', goal: 'exam', exam: 'ielts', occupation: 'civil engineering student', targetDate: '2027-02-15', targetNote: 'IELTS band 6.5 for a master’s in Canada', firstWords: 'Writing Task 2 topics like the environment and technology' } },
  { id: 'b2-engineer', label: 'B2 software engineer', interests: 'video games, cycling, open source',
    learner: { ...base, name: 'Thiago', nativeLanguage: 'pt', level: 'advanced', knownWords: 3600, cefr: 'B2', goal: 'work', occupation: 'software engineer', targetNote: 'lead meetings in my new remote job at a US company', firstWords: 'code reviews, stand-ups and explaining technical decisions' } },
  { id: 'b2-general', label: 'B2 general', interests: 'cooking shows, true-crime podcasts, travel',
    learner: { ...base, name: 'Nour', nativeLanguage: 'ar', level: 'advanced', knownWords: 3500, cefr: 'B2', goal: 'brain', occupation: 'pharmacist', firstWords: 'understanding TV series and podcasts without subtitles' } },
  { id: 'c1-lawyer', label: 'C1 lawyer', interests: 'sailing, history books',
    learner: { ...base, name: 'Ayşe', nativeLanguage: 'tr', level: 'advanced', knownWords: 4300, cefr: 'C1', goal: 'work', occupation: 'commercial lawyer', targetNote: 'negotiate contracts with English-speaking clients on my own', firstWords: 'contract negotiations and emails to clients' } },
  { id: 'c1-general', label: 'C1 general', interests: 'architecture, novels, politics',
    learner: { ...base, name: 'Carmen', nativeLanguage: 'es', level: 'advanced', knownWords: 4400, cefr: 'C1', goal: 'brain', occupation: 'architect', firstWords: 'discussing books and the news with friends' } },
  { id: 'c2-general', label: 'C2 general', interests: 'stand-up comedy, basketball, cooking',
    learner: { ...base, name: 'Darius', nativeLanguage: 'fa', level: 'advanced', knownWords: 4950, cefr: 'C2', goal: 'move_abroad', occupation: 'product manager', targetNote: 'feel at home in London, at work and with friends', firstWords: 'small talk, jokes and sounding natural' } },
];

// ---------- Cost and time ----------
const PRICE: Record<string, [number, number]> = { 'gpt-6.2-astra': [8, 40], 'claude-fable-5-2': [8, 40], 'claude-sonnet-5-5': [2, 10], 'claude-opus-5-5': [4, 20], 'gemini-4-carbon': [4, 20] };
type Meter = { calls: number; dollars: number; byModel: Record<string, number>; failed: number };
const meter = (): Meter => ({ calls: 0, dollars: 0, byModel: {}, failed: 0 });
const metered = (m: Meter): typeof fetch => async (url, init) => {
  const res = await fetch(url, init);
  if (!res.ok) m.failed++;
  const body = (await res.clone().json().catch(() => ({}))) as { model?: string; usage?: { input_tokens?: number; output_tokens?: number } };
  const sent = JSON.parse(String(init?.body ?? '{}')) as { model?: string };
  const model = sent.model ?? body.model ?? '?';
  const [pi, po] = PRICE[model] ?? [8, 40];
  const dollars = ((body.usage?.input_tokens ?? 0) * pi + (body.usage?.output_tokens ?? 0) * po) / 1e6;
  m.calls++;
  m.dollars += dollars;
  m.byModel[model] = (m.byModel[model] ?? 0) + dollars;
  return res;
};
const seconds = (t0: number) => Math.round((Date.now() - t0) / 100) / 10;

// ---------- Making one plan the app's way ----------
type Card = CardContent & { word: string };
export type Plan = {
  profile: string; arm: 'template' | 'live'; templateId: string | null; personal: boolean; decks: SkeletonDeck[]; cards: Card[][];
  levelSwaps: number; judgeFailed: number; secondsSkeleton: number; secondsFirstDeck: number; secondsFirstReady: number; secondsAll: number;
  cost: Meter; error?: string;
};

const twice = async <T>(run: () => Promise<T>) => run().catch(() => run());

async function makePlan(p: Profile, arm: Plan['arm']): Promise<Plan> {
  const m = meter();
  const f = metered(m);
  const anthropic = process.env.ANTHROPIC_API_KEY!, openai = process.env.OPENAI_API_KEY!;
  const tailor = claudePlanTailor(anthropic, f, openai);
  const judge = claudeLevelJudge(anthropic, f, 12_000); // the server's own timeout (src/index.ts)
  const contents = claudeContentMaker(anthropic, f, openai);
  const learner = p.learner;
  const { from, to } = journey(levelCode(learner));
  const t0 = Date.now();
  // The skeleton: the same steps as makePlan in src/plan/make.ts.
  let decks: SkeletonDeck[] | null = null;
  let personal = false;
  let templateId: string | null = null;
  if (arm === 'template') {
    const template = readTemplates()(templateIds(learner));
    if (!template) throw new Error(`no template for ${p.id}`);
    templateId = template.id;
    for (let attempt = 0; attempt < 2 && !decks; attempt++) {
      try {
        const tailored = applyTailoring(template, await tailor.tailor({ learner, from, to, template }));
        decks = checkSkeleton(tailored.decks, from, { strictFirst: tailored.personal, english: true });
        personal = tailored.personal;
      } catch (e) {
        console.warn(`${p.id} tailoring failed: ${(e as Error).message}`);
        decks = null;
      }
    }
    decks ??= checkSkeleton(template.decks, from, { english: true });
  } else {
    const run = async () => checkSkeleton(SkeletonAnswerSchema.parse(await tailor.skeleton({ learner, from, to })).decks, from, { english: true });
    decks = await run().catch(run);
  }
  const judged = (_d: SkeletonDeck, at: number) => (arm === 'template' ? personal && at === 0 : at < 3);
  let levelSwaps = 0, judgeFailed = 0;
  if (arm === 'live' || personal) {
    const checked = await checkLevel(decks, { language: 'en', from, knownWords: learner.knownWords, judge, judged });
    decks = checkSkeleton(checked.decks, from, { english: true });
    levelSwaps = checked.report.swapped.length;
    judgeFailed = checked.report.judgeFailed;
  }
  const secondsSkeleton = seconds(t0);
  // The cards of the first three decks: the first while "Making your plan" waits, the next two after it.
  const cardsOf = async (deck: SkeletonDeck): Promise<Card[]> => {
    const words = deck.items.map((i) => ({ text: i.text, kind: i.kind }));
    const content = await twice(async () => checkContent(words, await contents.content(learner, { title: deck.title, situation: deck.situation ?? null }, words), meaningFor(learner)));
    return content.map((c, i) => ({ word: words[i]!.text, ...c }));
  };
  const t1 = Date.now();
  const first = await cardsOf(decks[0]!);
  const secondsFirstDeck = seconds(t1);
  const secondsFirstReady = seconds(t0);
  const rest = await Promise.all(decks.slice(1, 3).map(cardsOf));
  return { profile: p.id, arm, templateId, personal, decks, cards: [first, ...rest], levelSwaps, judgeFailed, secondsSkeleton, secondsFirstDeck, secondsFirstReady, secondsAll: seconds(t0), cost: m };
}

const planFile = (id: string, arm: string) => join(OUT, 'plans', `${id}.${arm}.json`);
const readPlan = (id: string, arm: string): Plan | null => (existsSync(planFile(id, arm)) ? (JSON.parse(readFileSync(planFile(id, arm), 'utf8')) as Plan) : null);

// ---------- The judges ----------
const CRITERIA = ['structure', 'personalization', 'levelFit', 'usefulness', 'correctness'] as const;
type Criterion = (typeof CRITERIA)[number];
const CRITERIA_TEXT = `1. structure (lesson structure): the decks follow a clear path (easy to hard, basics before what builds on them), each deck is one clear situation, no repeats across decks, nothing important for the goal is missing.
2. personalization: the plan fits this learner's goal, job, interests and first wish; the first deck is clearly about them; the examples talk about their life.
3. levelFit (level fit): the items are new and right for the level, and the mix of words / collocations / phrases / idioms matches the level table below.
4. usefulness: real daily-life language people say and read today; no rare, bookish or showy items.
5. correctness: the meanings, examples and translations are right and natural.`;
// The brief asked for Claude Fable and a judge from a third company. On 2026-12-08 both third companies' accounts had no
// credits (Gemini: 402, xAI: permission-denied). So the second judge is OpenAI astra. The templates were written by
// Claude and the live plans by OpenAI, so each judge's possible home bias pulls the other way; the report shows both.
// Gemini stays here for a later rerun (`--judges fable,carbon`). `opus` (Claude Opus 5.5) was added as a check after
// OpenAI's credit also ran out in the middle of the run: it is from the company that wrote the templates.
const JUDGES = { fable: { company: 'anthropic', id: 'claude-fable-5-2' }, astra: { company: 'openai', id: 'gpt-6.2-astra' }, opus: { company: 'anthropic', id: 'claude-opus-5-5' }, carbon: { company: 'google', id: 'gemini-4-carbon' } } as const;
type JudgeKey = keyof typeof JUDGES;
type Scored = Record<Criterion, { score: number; reason: string }>;
type Verdict = { plan1: Scored; plan2: Scored; prefer: '1' | '2' | 'tie'; why: string };

function profileText(p: Profile): string {
  const l = p.learner;
  const { from, to } = journey(levelCode(l));
  const goal = l.goal === 'exam' ? `exam (${l.exam?.toUpperCase()})` : l.goal.replace('_', ' ');
  return [
    `Name: ${l.name}. Own language: ${languageName(l.nativeLanguage)}. Learning English.`,
    `Level now: ${from.toUpperCase()}${l.knownWords != null ? ` (knows about ${l.knownWords} of the 5,000 most common words)` : ' (starting from zero)'}; the plan takes them to ${to.toUpperCase()}.`,
    `Goal: ${goal}. Job: ${l.occupation}. Interests: ${p.interests}.`,
    l.targetNote ? `What they want to reach${l.targetDate ? ` by ${l.targetDate}` : ''}: "${l.targetNote}".` : '',
    `What they asked to learn first: "${l.firstWords}".`,
  ].filter(Boolean).join('\n');
}

function planText(plan: Plan): string {
  const decks = plan.decks.map((d, i) => `${i + 1}. ${d.title}${d.situation ? ` (${d.situation})` : ''}: ${d.items.map((x) => `${x.text} [${x.kind === 'phrasal_verb' ? 'collocation' : x.kind}]`).join('; ')}`).join('\n');
  const cards = plan.cards.map((deck, i) => `Deck ${i + 1}, "${plan.decks[i]!.title}":\n${deck.map((c) => `- ${c.word} | ${c.translation} | ${c.example.replace(/\*/g, '')} | ${c.exampleTranslation}${c.meaning ? ` | meaning: ${c.meaning}` : ''}`).join('\n')}`).join('\n\n');
  return `All ${plan.decks.length} decks in order (title (situation): items [kind]):\n${decks}\n\nThe cards of the first 3 decks (item | translation | example | example translation${plan.cards[0]?.[0]?.meaning ? ' | meaning' : ''}):\n${cards}`;
}

function judgePrompt(p: Profile, one: Plan, two: Plan): string {
  const from = journey(levelCode(p.learner)).from;
  const mix = MIX[from];
  return `A language-learning app gives a learner of English a plan for their next 1,000 words: about 40 decks of 10 to 30 items, in the order they will learn them. Two plans were made for the same learner. Judge both.

THE LEARNER
${profileText(p)}

THE LEVEL TABLE (the target mix of item kinds per 20 items at this learner's level, ${from.toUpperCase()}; a phrasal verb counts as a collocation)
${mix.word} words, ${mix.collocation} collocations, ${mix.phrase} phrases, ${mix.idiom} idioms.

THE CRITERIA (score each 1 to 5; 5 = excellent, 3 = acceptable with clear problems, 1 = bad)
${CRITERIA_TEXT}

Score each plan on its own merits, then say which plan you would give this learner. Read every deck and every card. Be strict and specific: each reason is one short line naming concrete decks, items or cards. "tie" only when they are truly equal.

=== PLAN 1 ===
${planText(one)}

=== PLAN 2 ===
${planText(two)}

Answer with JSON only, in this shape:
{"plan1": {"structure": {"score": 1-5, "reason": "..."}, "personalization": {...}, "levelFit": {...}, "usefulness": {...}, "correctness": {...}}, "plan2": {same}, "prefer": "1" | "2" | "tie", "why": "one or two lines"}`;
}

const JUDGE_SYSTEM = 'You are an expert teacher of English as a foreign language and a careful reviewer of vocabulary courses. You judge fairly and strictly, and you never guess how a plan was made.';

async function post(url: string, headers: Record<string, string>, body: object, m: Meter) {
  const res = await metered(m)(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(900_000) });
  const text = await res.text();
  if (!res.ok) throw Object.assign(new Error(`${res.status} ${text.slice(0, 300)}`), { status: res.status });
  return JSON.parse(text);
}

async function callJudge(key: JudgeKey, prompt: string, m: Meter): Promise<{ text: string; input: number; output: number }> {
  if (JUDGES[key].company === 'anthropic') {
    const r = await post('https://api.anthropic.com/v1/messages', { 'x-api-key': process.env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01' }, { model: JUDGES[key].id, max_tokens: 16000, system: JUDGE_SYSTEM, messages: [{ role: 'user', content: prompt }] }, m);
    return { text: r.content.filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join(''), input: r.usage.input_tokens, output: r.usage.output_tokens };
  }
  if (JUDGES[key].company === 'openai') {
    const r = await post('https://api.openai.com/v1/responses', { authorization: `Bearer ${process.env.OPENAI_API_KEY!}` }, { model: JUDGES[key].id, instructions: JUDGE_SYSTEM, input: prompt, max_output_tokens: 32000, reasoning: { effort: 'medium' }, text: { format: { type: 'json_object' } } }, m);
    const text = r.output_text ?? r.output.flatMap((o: { content?: { type: string; text?: string }[] }) => o.content ?? []).filter((c: { type: string }) => c.type === 'output_text').map((c: { text?: string }) => c.text ?? '').join('');
    return { text, input: r.usage.input_tokens, output: r.usage.output_tokens };
  }
  const r = await post(`https://generativelanguage.googleapis.com/v1beta/models/${JUDGES[key].id}:generateContent`, { 'x-goog-api-key': process.env.GEMINI_API_KEY! },
    { systemInstruction: { parts: [{ text: JUDGE_SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 32000 } }, { ...meter() });
  const u = r.usageMetadata ?? {};
  const output = (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0);
  m.calls++;
  const dollars = ((u.promptTokenCount ?? 0) * 4 + output * 20) / 1e6;
  m.dollars += dollars;
  m.byModel[JUDGES[key].id] = (m.byModel[JUDGES[key].id] ?? 0) + dollars;
  return { text: (r.candidates?.[0]?.content?.parts ?? []).filter((x: { thought?: boolean }) => !x.thought).map((x: { text?: string }) => x.text ?? '').join(''), input: u.promptTokenCount ?? 0, output };
}

function checkVerdict(raw: unknown): Verdict {
  const v = raw as Verdict;
  for (const side of [v.plan1, v.plan2]) for (const c of CRITERIA) if (!side?.[c] || ![1, 2, 3, 4, 5].includes(Number(side[c].score))) throw new Error(`no score for ${c}`);
  if (!['1', '2', 'tie'].includes(String(v.prefer))) throw new Error('no preference');
  return { ...v, prefer: String(v.prefer) as Verdict['prefer'] };
}

// Which plan a judge sees first: random per learner and judge (from a hash, so a rerun is the same), and the two judges
// of one learner always see opposite orders, so neither arm is always first.
const hashOf = (s: string) => parseInt(createHash('md5').update(s).digest('hex').slice(0, 8), 16);
const templateFirst = (profile: string, judge: JudgeKey) => (hashOf(profile) % 2 === 0) === (judge === 'fable');

type Judged = { profile: string; judge: JudgeKey; templateFirst: boolean; template: Scored; live: Scored; prefer: 'template' | 'live' | 'tie'; why: string; dollars: number; seconds: number };
async function judgeOne(p: Profile, key: JudgeKey): Promise<Judged> {
  const a = readPlan(p.id, 'template'), b = readPlan(p.id, 'live');
  if (!a || !b) throw new Error(`make the plans of ${p.id} first`);
  const tFirst = templateFirst(p.id, key);
  const prompt = judgePrompt(p, tFirst ? a : b, tFirst ? b : a);
  const file = join(CACHE, `${createHash('sha256').update(JSON.stringify([JUDGES[key].id, JUDGE_SYSTEM, prompt])).digest('hex').slice(0, 24)}.json`);
  let saved = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { verdict: Verdict; dollars: number; seconds: number }) : null;
  for (let n = 0; !saved; n++) {
    const m = meter();
    const t0 = Date.now();
    try {
      const r = await callJudge(key, prompt, m);
      const verdict = checkVerdict(JSON.parse(r.text.slice(r.text.indexOf('{'), r.text.lastIndexOf('}') + 1)));
      saved = { verdict, dollars: m.dollars, seconds: seconds(t0) };
      writeFileSync(file, JSON.stringify({ judge: JUDGES[key].id, profile: p.id, templateFirst: tFirst, input: r.input, output: r.output, ...saved }, null, 1));
    } catch (e) {
      console.warn(`${key} on ${p.id}, try ${n + 1}: ${(e as Error).message}`);
      if (n >= 3 || ((e as { status?: number }).status ?? 500) < 429) throw e;
      await new Promise((ok) => setTimeout(ok, 10_000 * (n + 1)));
    }
  }
  const v = saved.verdict;
  const pick = v.prefer === 'tie' ? 'tie' : (v.prefer === '1') === tFirst ? 'template' : 'live';
  return { profile: p.id, judge: key, templateFirst: tFirst, template: tFirst ? v.plan1 : v.plan2, live: tFirst ? v.plan2 : v.plan1, prefer: pick, why: v.why, dollars: saved.dollars, seconds: saved.seconds };
}

// ---------- Run ----------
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
const flagAt = only.indexOf('--judges');
const USED = (flagAt >= 0 ? only.splice(flagAt, 2)[1]!.split(',') : ['fable', 'astra']) as JudgeKey[];
const chosen = PROFILES.filter((p) => only.length === 0 || only.includes(p.id));

if (mode === 'make') {
  if (!process.env.ANTHROPIC_API_KEY || !process.env.OPENAI_API_KEY) throw new Error('ANTHROPIC_API_KEY and OPENAI_API_KEY must be set');
  mkdirSync(join(OUT, 'plans'), { recursive: true });
  const jobs = chosen.flatMap((p) => (['template', 'live'] as const).map((arm) => ({ p, arm })));
  // Two plans at a time: the timings should look like one learner on a quiet server, not like a crowd.
  await pool(jobs, 2, async ({ p, arm }) => {
    if (readPlan(p.id, arm)) return;
    try {
      const plan = await makePlan(p, arm);
      writeFileSync(planFile(p.id, arm), JSON.stringify(plan, null, 1));
      console.log(`${p.id} ${arm}: ${plan.decks.length} decks, first deck ready in ${plan.secondsFirstReady} s, $${plan.cost.dollars.toFixed(2)}${plan.cost.failed ? `, ${plan.cost.failed} failed calls` : ''}`);
    } catch (e) {
      console.error(`${p.id} ${arm} FAILED: ${(e as Error).message}`);
    }
  });
} else if (mode === 'judge') {
  if (!process.env.ANTHROPIC_API_KEY || !process.env.OPENAI_API_KEY) throw new Error('ANTHROPIC_API_KEY and OPENAI_API_KEY must be set');
  const jobs = chosen.flatMap((p) => USED.map((judge) => ({ p, judge })));
  await pool(jobs, 4, async ({ p, judge }) => {
    try {
      const j = await judgeOne(p, judge);
      console.log(`${p.id} ${judge}: prefers ${j.prefer} ($${j.dollars.toFixed(2)}, ${j.seconds} s)`);
    } catch (e) {
      console.error(`${p.id} ${judge} FAILED: ${(e as Error).message.slice(0, 200)}`);
    }
  });
} else if (mode === 'report') {
  report();
} else throw new Error(`unknown mode "${mode}": make, judge or report`);

// ---------- Report ----------
function report() {
  const rows: Judged[] = [];
  const plans: Plan[] = [];
  for (const p of PROFILES) {
    const a = readPlan(p.id, 'template'), b = readPlan(p.id, 'live');
    if (a) plans.push(a);
    if (b) plans.push(b);
    if (!a || !b) continue;
    for (const judge of USED) {
      const tFirst = templateFirst(p.id, judge);
      const prompt = judgePrompt(p, tFirst ? a : b, tFirst ? b : a);
      const file = join(CACHE, `${createHash('sha256').update(JSON.stringify([JUDGES[judge].id, JUDGE_SYSTEM, prompt])).digest('hex').slice(0, 24)}.json`);
      if (!existsSync(file)) continue;
      const s = JSON.parse(readFileSync(file, 'utf8')) as { verdict: Verdict; dollars: number; seconds: number };
      const v = s.verdict;
      rows.push({ profile: p.id, judge, templateFirst: tFirst, template: tFirst ? v.plan1 : v.plan2, live: tFirst ? v.plan2 : v.plan1, prefer: v.prefer === 'tie' ? 'tie' : (v.prefer === '1') === tFirst ? 'template' : 'live', why: v.why, dollars: s.dollars, seconds: s.seconds });
    }
  }
  const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN);
  const f2 = (x: number) => (Number.isNaN(x) ? '–' : x.toFixed(2));
  const total = (s: Scored) => mean(CRITERIA.map((c) => Number(s[c].score)));
  const lines: string[] = [];
  const crit = (arm: 'template' | 'live', c: Criterion, judge?: JudgeKey) => mean(rows.filter((r) => !judge || r.judge === judge).map((r) => Number(r[arm][c].score)));
  const tot = (arm: 'template' | 'live', judge?: JudgeKey, profile?: string) => mean(rows.filter((r) => (!judge || r.judge === judge) && (!profile || r.profile === profile)).map((r) => total(r[arm])));
  const bar = (n: number) => `|${'---|'.repeat(n)}`;
  lines.push(`## Per criterion (mean of all judges: ${USED.join(', ')}; 1–5)`, '', `| Criterion | Template | Live | Live − template | ${USED.map((j) => `${j} T / L`).join(' | ')} |`, bar(4 + USED.length));
  for (const c of CRITERIA) lines.push(`| ${c} | ${f2(crit('template', c))} | ${f2(crit('live', c))} | ${f2(crit('live', c) - crit('template', c))} | ${USED.map((j) => `${f2(crit('template', c, j))} / ${f2(crit('live', c, j))}`).join(' | ')} |`);
  lines.push(`| **Total (mean of 5)** | **${f2(tot('template'))}** | **${f2(tot('live'))}** | **${f2(tot('live') - tot('template'))}** | ${USED.map((j) => `${f2(tot('template', j))} / ${f2(tot('live', j))}`).join(' | ')} |`, '');
  // Preference per learner: the two judges together. Both for one arm, or one for it and one tie = that arm. Else a split.
  const per = PROFILES.filter((p) => rows.some((r) => r.profile === p.id)).map((p) => {
    const mine = rows.filter((r) => r.profile === p.id);
    const votes = mine.map((r) => r.prefer);
    const t = votes.filter((v) => v === 'template').length, l = votes.filter((v) => v === 'live').length;
    const pick = l > t ? 'live' : t > l ? 'template' : 'split/tie';
    const plan = (arm: string) => plans.find((x) => x.profile === p.id && x.arm === arm);
    return { p, mine, pick, t: tot('template', undefined, p.id), l: tot('live', undefined, p.id), plan };
  });
  lines.push('## Per learner', '', `| Learner | Template (total) | Live (total) | ${USED.map((j) => `${j} prefers`).join(' | ')} | Together |`, bar(4 + USED.length));
  for (const x of per) lines.push(`| ${x.p.label} | ${f2(x.t)} | ${f2(x.l)} | ${USED.map((j) => x.mine.find((r) => r.judge === j)?.prefer ?? '–').join(' | ')} | ${x.pick} |`);
  const liveWins = per.filter((x) => x.pick === 'live').length, tWins = per.filter((x) => x.pick === 'template').length;
  lines.push('', `Live preferred in ${liveWins} of ${per.length} learners, template in ${tWins}, split or tie in ${per.length - liveWins - tWins}.`);
  for (const judge of USED) {
    const mine = rows.filter((r) => r.judge === judge);
    lines.push(`${judge}: live ${mine.filter((r) => r.prefer === 'live').length}, template ${mine.filter((r) => r.prefer === 'template').length}, tie ${mine.filter((r) => r.prefer === 'tie').length}. Chose the plan shown first ${mine.filter((r) => r.prefer !== 'tie' && (r.prefer === 'template') === r.templateFirst).length} of ${mine.filter((r) => r.prefer !== 'tie').length} times.`);
  }
  // Time and cost.
  const arm = (a: string) => plans.filter((x) => x.arm === a);
  const med = (xs: number[]) => { const s = [...xs].sort((p, q) => p - q); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2) : NaN; };
  lines.push('', '## Time and cost per plan', '', '| | Template | Live |', '|---|---|---|');
  for (const [name, get] of [
    ['Skeleton made (median s)', (x: Plan) => x.secondsSkeleton],
    ['First deck ready (median s)', (x: Plan) => x.secondsFirstReady],
    ['First deck ready (slowest s)', (x: Plan) => x.secondsFirstReady],
    ['AI cost per plan (mean $)', (x: Plan) => x.cost.dollars],
    ['Decks in the plan (mean)', (x: Plan) => x.decks.length],
    ['Level-check swaps (mean)', (x: Plan) => x.levelSwaps],
  ] as const) {
    const fn = name.includes('slowest') ? (xs: number[]) => Math.max(...xs) : name.includes('median') ? med : mean;
    lines.push(`| ${name} | ${f2(fn(arm('template').map(get)))} | ${f2(fn(arm('live').map(get)))} |`);
  }
  lines.push(`| Tailoring wrote a personal first deck | ${arm('template').filter((x) => x.personal).length} of ${arm('template').length} | n/a |`);
  const judging = rows.reduce((s, r) => s + r.dollars, 0), making = plans.reduce((s, x) => s + x.cost.dollars, 0);
  lines.push('', `Spent: making $${making.toFixed(2)}, judging $${judging.toFixed(2)}, total $${(making + judging).toFixed(2)} (list prices).`);
  // Every reason, for reading.
  lines.push('', '## Every judge reason', '');
  for (const x of per) {
    lines.push(`### ${x.p.label}`, '');
    for (const r of x.mine) {
      lines.push(`**${r.judge}** prefers **${r.prefer}**: ${r.why}`, '');
      for (const c of CRITERIA) lines.push(`- ${c}: template ${r.template[c].score} (${r.template[c].reason}) · live ${r.live[c].score} (${r.live[c].reason})`);
      lines.push('');
    }
    for (const a of ['template', 'live'] as const) {
      const pl = x.plan(a);
      if (pl) lines.push(`${a} first decks: ${pl.decks.slice(0, 5).map((d) => d.title).join(' · ')}`);
    }
    lines.push('');
  }
  writeFileSync(join(OUT, `report-${USED.join('-')}.md`), `${lines.join('\n')}\n`);
  writeFileSync(join(OUT, 'results.json'), JSON.stringify({ rows, plans: plans.map((x) => ({ ...x, cards: undefined, decks: x.decks.length, firstTitles: x.decks.slice(0, 5).map((d) => d.title) })) }, null, 1));
  console.log(lines.slice(0, lines.indexOf('## Every judge reason')).join('\n'));
}
