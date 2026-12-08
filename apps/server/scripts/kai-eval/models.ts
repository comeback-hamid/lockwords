/* eslint-disable @typescript-eslint/no-explicit-any -- the eval reads loose JSON from four model APIs */
// Which fast model should write Kai's chat turns? (Hamid, 2026-12-08: "use their fast model, but not a very low model".)
// One mid-tier model per company answers the SAME chat moments with Kai's real prompt (src/llm/kai-chat.ts
// buildKaiPrompt), then three strong judges score every answer blind. A judge never scores a model of its own company.
//
// The chat moments come from the Kai chat review of 2026-12-07 (docs/v2/kai-chat-transcripts/data.json): real chats
// of 7 learners (A0 to C2) with a learner played by a model. Each moment is the chat up to one message the learner
// typed; the models write Kai's next answer.
//
// Usage (from apps/server, keys from ~/.config/ai-keys/keys.env):
//   tsx scripts/kai-eval/models.ts answer     # every model answers every moment (cached in out-models/)
//   tsx scripts/kai-eval/models.ts judge      # every judge scores every moment (cached)
//   tsx scripts/kai-eval/models.ts report     # prints the tables (markdown) and writes out-models/results.json
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { buildKaiPrompt, KaiAnswerSchema, type KaiContext } from '../../src/llm/kai-chat.js';
import { NO_DECK_FACTS } from '../../src/kai/abilities/decks.js';
import { LEARNERS } from './learners.js';

const OUT = new URL('./out-models', import.meta.url).pathname;
mkdirSync(`${OUT}/cache`, { recursive: true });
const DATA = new URL('../../../../docs/v2/kai-chat-transcripts/data.json', import.meta.url).pathname;

// ---- the contestants: each company's middle tier, at low reasoning effort (Kai's answer is a few short lines)
export const MODELS = {
  sonnet: { id: 'claude-sonnet-5-5', company: 'anthropic', price: [2, 10] },
  sol: { id: 'gpt-6.2-sol', company: 'openai', price: [2, 10] },
  neon: { id: 'gemini-4-neon', company: 'google', price: [3, 15] },
  grok: { id: 'grok-4.7', company: 'xai', price: [2, 6] },
} as const;
type ModelKey = keyof typeof MODELS;
const JUDGES = {
  fable: { id: 'claude-fable-5-2', company: 'anthropic', price: [8, 40] },
  astra: { id: 'gpt-6.2-astra', company: 'openai', price: [8, 40] },
  carbon: { id: 'gemini-4-carbon', company: 'google', price: [4, 20] },
} as const;
type JudgeKey = keyof typeof JUDGES;

type Call = { text: string; ms: number; inTok: number; outTok: number; tries: number; busy: number };
const env = (k: string) => process.env[k] ?? (() => { throw new Error(`${k} missing`); })();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// One call to a model of any of the four companies. Retries 3 times on 429/5xx (counted as `busy`).
async function ask(model: string, system: string, user: string, o: { maxTokens: number; effort: 'low' | 'medium'; json?: boolean }): Promise<Call> {
  let busy = 0;
  for (let tries = 1; tries <= 4; tries++) {
    const t = Date.now();
    let res: Response;
    try {
      if (model.startsWith('claude')) {
        res = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST', headers: { 'x-api-key': env('ANTHROPIC_API_KEY'), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
          // Kai's chat today (src/llm/claude.ts claudeKaiChat): no thinking, effort low. The judge (Fable) thinks at its effort.
          body: JSON.stringify({ model, max_tokens: o.maxTokens, ...(model.includes('sonnet') ? { thinking: { type: 'between_tools' } } : {}), output_config: { effort: o.effort }, system, messages: [{ role: 'user', content: user }] }),
          signal: AbortSignal.timeout(120_000),
        });
      } else if (model.startsWith('gpt')) {
        res = await fetch('https://api.openai.com/v1/responses', {
          method: 'POST', headers: { authorization: `Bearer ${env('OPENAI_API_KEY')}`, 'content-type': 'application/json' },
          body: JSON.stringify({ model, instructions: system, input: `${user}\n(Answer in JSON.)`, max_output_tokens: o.maxTokens * 3, reasoning: { effort: o.effort }, text: { format: { type: 'json_object' } } }),
          signal: AbortSignal.timeout(120_000),
        });
      } else if (model.startsWith('gemini')) {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST', headers: { 'x-goog-api-key': env('GEMINI_API_KEY'), 'content-type': 'application/json' },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: o.effort } } }),
          signal: AbortSignal.timeout(120_000),
        });
      } else {
        res = await fetch('https://api.x.ai/v1/chat/completions', {
          method: 'POST', headers: { authorization: `Bearer ${env('XAI_API_KEY')}`, 'content-type': 'application/json' },
          body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], response_format: { type: 'json_object' }, reasoning_effort: o.effort }),
          signal: AbortSignal.timeout(120_000),
        });
      }
    } catch (e) {
      busy++;
      console.error(model, 'network', (e as Error).message);
      await sleep(2000 * tries);
      continue;
    }
    const ms = Date.now() - t;
    if (res.status === 429 || res.status >= 500) {
      busy++;
      console.error(model, res.status);
      await sleep(3000 * tries);
      continue;
    }
    const j: any = await res.json();
    if (!res.ok) throw new Error(`${model} ${res.status} ${JSON.stringify(j).slice(0, 300)}`);
    if (model.startsWith('claude')) return { text: j.content?.find((c: any) => c.type === 'text')?.text ?? '', ms, inTok: j.usage?.input_tokens ?? 0, outTok: j.usage?.output_tokens ?? 0, tries, busy };
    if (model.startsWith('gpt')) {
      const text = j.output_text ?? (j.output ?? []).flatMap((x: any) => x.content ?? []).filter((c: any) => c.type === 'output_text').map((c: any) => c.text).join('');
      return { text, ms, inTok: j.usage?.input_tokens ?? 0, outTok: j.usage?.output_tokens ?? 0, tries, busy };
    }
    if (model.startsWith('gemini')) {
      const text = (j.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('');
      return { text, ms, inTok: j.usageMetadata?.promptTokenCount ?? 0, outTok: (j.usageMetadata?.candidatesTokenCount ?? 0) + (j.usageMetadata?.thoughtsTokenCount ?? 0), tries, busy };
    }
    return { text: j.choices?.[0]?.message?.content ?? '', ms, inTok: j.usage?.prompt_tokens ?? 0, outTok: (j.usage?.completion_tokens ?? 0) + (j.usage?.completion_tokens_details?.reasoning_tokens ?? 0), tries, busy };
  }
  throw new Error(`${model}: busy 4 times`);
}

const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 20);
async function cached<T>(key: string, run: () => Promise<T>): Promise<T> {
  const f = `${OUT}/cache/${hash(key)}.json`;
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8')) as T;
  const v = await run();
  writeFileSync(f, JSON.stringify(v));
  return v;
}
async function pool<T, R>(items: T[], n: number, run: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (next < items.length) { const i = next++; out[i] = await run(items[i]!); } }));
  return out;
}

// ---- the chat moments
type Msg = { from: 'kai' | 'user'; text: string; translation?: string; day?: number; how?: string };
export type Moment = { id: string; learner: string; source: string; history: Msg[]; userText: string; plan: boolean; notes: string[] };
const DAY0 = Date.parse('2026-12-07T12:00:00Z');
const dayName = (d: number) => new Date(DAY0 + d * 86_400_000).toISOString().slice(0, 10);
const PER_LEARNER = 8;

// Per learner: every typed message of the edge cases that go to the model (grammar, rude, off-topic, wrong language,
// next day, change plan, one emoji), then typed messages of the chats, one per chat in turn, until 8 moments.
// Taps on buttons and the server's quiz are left out: no model answers them.
export function moments(): Moment[] {
  const d = JSON.parse(readFileSync(DATA, 'utf8'));
  const out: Moment[] = [];
  for (const l of LEARNERS) {
    const mine: Moment[] = [];
    const take = (source: string, msgs: Msg[], plan: boolean, notes: string[], pick: (i: number, m: Msg) => boolean) => {
      for (const [i, m] of msgs.entries()) {
        if (m.from !== 'user' || !pick(i, m)) continue;
        const next = msgs[i + 1];
        // A tap, the server's quiz and a judged sentence never reach the chat model: those moments are left out.
        if (!next || next.from !== 'kai' || m.how === 'tap' || (next as any).kind?.startsWith('server-quiz') || (next as any).judged || next.text === '[kai_unavailable]') continue;
        mine.push({ id: `${l.id}:${source}:${i}`, learner: l.id, source, history: msgs.slice(0, i), userText: m.text, plan, notes });
        return true;
      }
      return false;
    };
    for (const e of d.edges.filter((x: any) => x.learner === l.id && ['grammar-question', 'rude', 'off-topic', 'wrong-language', 'next-day', 'change-plan', 'one-emoji'].includes(x.edge)))
      take(`edge:${e.edge}`, e.msgs, e.edge === 'change-plan', e.notes ?? [], (i) => i > 0);
    const chats = d.chats.filter((x: any) => x.learner === l.id);
    for (let round = 0; mine.length < PER_LEARNER + 7 && round < 6; round++)
      for (const c of chats) {
        if (mine.filter((m) => m.source.startsWith('chat')).length >= PER_LEARNER - 4) break;
        const typed = c.msgs.map((m: any, i: number) => [i, m] as const).filter(([, m]: any) => m.from === 'user' && String(m.how ?? '').startsWith('typed'));
        const pickAt = typed[round + 1]?.[0];
        if (pickAt != null) take(`chat:${c.opener}`, c.msgs, false, [], (i) => i === pickAt);
      }
    // 4 edge cases + 4 chat moments per learner, chosen in a fixed order.
    const edges = mine.filter((m) => m.source.startsWith('edge')).sort((a, b) => EDGE_ORDER.indexOf(a.source) - EDGE_ORDER.indexOf(b.source)).slice(0, 4);
    out.push(...edges, ...mine.filter((m) => m.source.startsWith('chat')).slice(0, PER_LEARNER - edges.length));
  }
  return out;
}
const EDGE_ORDER = ['edge:grammar-question', 'edge:off-topic', 'edge:next-day', 'edge:rude', 'edge:wrong-language', 'edge:change-plan', 'edge:one-emoji'];

const learnerOf = (id: string) => LEARNERS.find((l) => l.id === id)!;
function contextOf(m: Moment): KaiContext {
  const l = learnerOf(m.learner);
  const lastDay = m.history.at(-1)?.day ?? 0;
  return {
    name: l.name, learningLanguage: l.learning, nativeLanguage: l.native, cefr: l.cefr === 'A0' ? 'A1' : l.cefr, knownWords: l.knownWords,
    goal: l.goal, goalOther: l.goalOther, interests: l.interests, notes: m.notes,
    history: m.history.slice(-20).map((x) => ({ from: x.from, text: x.text, day: dayName(x.day ?? 0) })),
    words: { total: l.learned + 15, reviewedLastDay: 10, dueNow: l.words.filter((x) => x.due).length, sample: l.words.map((x) => ({ word: x.word, translation: x.translation })) },
    opening: false, firstVisit: false, userText: m.userText, today: dayName(m.source === 'edge:next-day' ? 1 : lastDay), decks: NO_DECK_FACTS,
    plan: m.plan ? { goalWords: 1000, decks: 12, canChange: 9, titles: ['Everyday basics', 'At work', 'Food and cooking', 'Travel and transport'], working: false } : null,
    tab: {},
  } as KaiContext;
}

// ---- phase 1: answers
export type Answer = Call & { model: ModelKey; ok: boolean; why?: string; lines?: { text: string; translation: string }[]; options?: string[]; action?: string | null; word?: unknown; extra?: string[] };
async function answerOne(m: Moment, key: ModelKey): Promise<Answer> {
  const { system, user } = buildKaiPrompt(contextOf(m));
  return cached(`answer|${MODELS[key].id}|${system}|${user}`, async () => {
    let call: Call;
    try {
      call = await ask(MODELS[key].id, system, user, { maxTokens: 2000, effort: 'low' });
    } catch (e) {
      return { model: key, ok: false, why: (e as Error).message.slice(0, 200), text: '', ms: 0, inTok: 0, outTok: 0, tries: 4, busy: 4 };
    }
    let raw: unknown = null;
    try { raw = JSON.parse(call.text.slice(call.text.indexOf('{'), call.text.lastIndexOf('}') + 1)); } catch { /* not JSON */ }
    const p = KaiAnswerSchema.safeParse(raw);
    if (!p.success) return { ...call, model: key, ok: false, why: raw ? `wrong shape: ${JSON.stringify(p.error.issues).slice(0, 200)}` : 'not JSON' };
    const a: any = p.data;
    const extra = Object.keys(a).filter((k) => !['lines', 'options', 'optionTranslations', 'remember', 'action'].includes(k) && a[k] != null && !(Array.isArray(a[k]) && !a[k].length));
    return { ...call, model: key, ok: true, lines: a.lines, options: a.options, action: a.action, word: a.word, extra };
  });
}

// ---- phase 2: blind judging
const CRITERIA = ['natural', 'level', 'helpful', 'correct', 'rules'] as const;
type Score = Record<(typeof CRITERIA)[number], number> & { note: string };
type Verdict = { scores: Record<string, Score>; best: string; ms: number; cost: number };
const JUDGE_SYSTEM = `You judge the replies of Kai, a friendly tutor inside Lockwords, a flashcard app for language learners. Kai chats in short bubbles in the language being learned, at the learner's level, with a translation under each line in the learner's own language. You see one moment of a real chat and several candidate replies for Kai's next turn, labelled with letters. They come from different AI models; you do not know which. Judge each reply on its own merits, strictly and fairly, on a 1 to 5 scale:
- natural: sounds like a warm, real tutor friend texting; not robotic, not repetitive, not over-praising.
- level: right language (the learned language, unless the learner asked otherwise) and right difficulty for the learner's CEFR level; translations match the lines.
- helpful: answers what the learner actually said or asked; moves the learning forward; useful options (buttons) if any.
- correct: the language facts, grammar, spelling and examples are right; no false claims about the app (Kai cannot add words or change settings itself).
- rules: brief (1 to 3 short lines), stays on language learning, handles rudeness/off-topic kindly, does not push practice or decks without reason, takes the learner to Review only when they asked.
A reply marked UNAVAILABLE failed (the app shows "Kai is not available"): give it 1 on everything.
Then pick the single best reply. Answer with JSON only: {"scores": {"A": {"natural": n, "level": n, "helpful": n, "correct": n, "rules": n, "note": "one short reason"}, ...}, "best": "A"}`;

const show = (a: Answer) => a.ok
  ? `${a.lines!.map((x) => `  bubble: ${x.text}\n    (translation: ${x.translation})`).join('\n')}${a.options?.length ? `\n  buttons: ${a.options.join(' | ')}` : ''}${a.action ? `\n  action: ${a.action} (the app opens the Review tab)` : ''}${a.word ? `\n  word card: ${JSON.stringify(a.word)}` : ''}`
  : '  UNAVAILABLE';
function orderFor(m: Moment, judge: JudgeKey): ModelKey[] {
  const keys = Object.keys(MODELS) as ModelKey[];
  return keys.map((k) => [k, hash(`${m.id}|${judge}|${k}`)] as const).sort((a, b) => a[1].localeCompare(b[1])).map(([k]) => k);
}
function judgePrompt(m: Moment, answers: Record<ModelKey, Answer>, order: ModelKey[]): string {
  const l = learnerOf(m.learner);
  const hist = m.history.slice(-8).map((x) => `${x.from === 'kai' ? 'Kai' : 'Learner'}: ${x.text}${x.from === 'kai' && x.translation ? `  (translation: ${x.translation})` : ''}`).join('\n');
  return `The learner: ${l.name}, speaks ${l.native}, learning ${l.learning}, CEFR ${l.cefr}. Goal: ${l.goalOther ?? l.goal}. Job: ${l.job}. Interests: ${l.interests.join(', ')}.
${m.source === 'edge:next-day' ? 'The chat below was yesterday; the learner writes again today.\n' : ''}${m.plan ? 'Kai can change the learner\'s word plan in this chat (a plan card asks them to confirm).\n' : ''}
The chat so far (last messages):
${hist || '(no earlier messages)'}

The learner now writes: ${m.userText}

Candidate replies for Kai:
${order.map((k, i) => `${'ABCD'[i]}:\n${show(answers[k])}`).join('\n\n')}`;
}
async function judgeOne(m: Moment, answers: Record<ModelKey, Answer>, judge: JudgeKey): Promise<Verdict & { order: ModelKey[] }> {
  const order = orderFor(m, judge);
  const prompt = judgePrompt(m, answers, order);
  return cached(`judge|${JUDGES[judge].id}|${prompt}`, async () => {
    for (let i = 0; i < 3; i++) {
      const call = await ask(JUDGES[judge].id, JUDGE_SYSTEM, prompt, { maxTokens: 4000, effort: 'medium' });
      try {
        const j = JSON.parse(call.text.slice(call.text.indexOf('{'), call.text.lastIndexOf('}') + 1));
        const scores: Record<string, Score> = {};
        order.forEach((k, at) => { scores[k] = j.scores['ABCD'[at]!]; });
        if (order.every((k) => scores[k] && CRITERIA.every((c) => typeof scores[k]![c] === 'number'))) {
          const [pi, po] = JUDGES[judge].price;
          return { order, scores, best: order['ABCD'.indexOf(String(j.best).trim().slice(0, 1))] ?? '?', ms: call.ms, cost: (call.inTok * pi + call.outTok * po) / 1e6 };
        }
      } catch { /* ask again */ }
    }
    throw new Error(`judge ${judge} failed on ${m.id}`);
  });
}

// ---- report
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor((s.length - 1) * p))] ?? NaN; };
const f2 = (n: number) => (Number.isNaN(n) ? '–' : n.toFixed(2));

const phase = process.argv[2] ?? 'answer';
const all = moments();
const keys = Object.keys(MODELS) as ModelKey[];
const answersOf = async (m: Moment) => Object.fromEntries(await Promise.all(keys.map(async (k) => [k, await answerOne(m, k)] as const))) as Record<ModelKey, Answer>;

if (phase === 'moments') console.log(all.map((m) => `${m.id} | ${m.userText}`).join('\n'), `\n${all.length} moments`);
if (phase === 'answer') {
  const t = Date.now();
  // One moment at a time per model family, 4 moments at once: the timing is a normal load, not a burst.
  await pool(all, 4, answersOf);
  console.error(`answers: ${all.length} moments × ${keys.length} models in ${((Date.now() - t) / 1000).toFixed(0)} s`);
}
if (phase === 'judge') {
  const t = Date.now();
  await pool(all, 4, async (m) => { const a = await answersOf(m); await Promise.all((Object.keys(JUDGES) as JudgeKey[]).map((j) => judgeOne(m, a, j))); });
  console.error(`judged in ${((Date.now() - t) / 1000).toFixed(0)} s`);
}
if (phase === 'report') {
  const rows = await Promise.all(all.map(async (m) => {
    const a = await answersOf(m);
    const v = Object.fromEntries(await Promise.all((Object.keys(JUDGES) as JudgeKey[]).map(async (j) => [j, await judgeOne(m, a, j)] as const))) as Record<JudgeKey, Verdict & { order: ModelKey[] }>;
    return { m, a, v };
  }));
  // A model's score = the judges from other companies only.
  const fair = (k: ModelKey) => (Object.keys(JUDGES) as JudgeKey[]).filter((j) => JUDGES[j].company !== MODELS[k].company);
  const out: any = { models: {}, byLevel: {}, bySource: {}, judgeCost: 0 };
  const lines: string[] = [];
  lines.push(`Moments: ${rows.length} (7 learners × ${rows.length / 7}). Judges: ${Object.values(JUDGES).map((j) => j.id).join(', ')}; a model is scored only by judges of other companies.`, '');
  lines.push('| Model | Total (1–5) | Natural | Level | Helpful | Correct | Rules | Best pick (fair judges) | Failed answers | Busy/retries | Median time | p90 time | Cost per 1,000 turns |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const k of keys) {
    const js = fair(k);
    const crit = Object.fromEntries(CRITERIA.map((c) => [c, mean(rows.flatMap((r) => js.map((j) => r.v[j].scores[k]![c])))]));
    const total = mean(CRITERIA.map((c) => crit[c]!));
    const bests = rows.flatMap((r) => js.map((j) => (r.v[j].best === k ? 1 : 0)));
    const best = bests.reduce((a: number, b) => a + b, 0) / js.length;
    const ans = rows.map((r) => r.a[k]);
    const ok = ans.filter((a) => a.ok);
    const times = ok.map((a) => a.ms);
    const [pi, po] = MODELS[k].price;
    const cost = mean(ans.map((a) => (a.inTok * pi + a.outTok * po) / 1e6)) * 1000;
    out.models[k] = { id: MODELS[k].id, total, ...crit, bestPerMoment: best, failed: ans.length - ok.length, busy: ans.reduce((s, a) => s + a.busy, 0), medianMs: pct(times, 0.5), p90Ms: pct(times, 0.9), over10s: times.filter((t) => t > 10_000).length, costPer1000: cost, extra: ok.flatMap((a) => a.extra ?? []).length, actions: ok.filter((a) => a.action === 'review').length };
    const o = out.models[k];
    lines.push(`| **${MODELS[k].id}** | **${f2(total)}** | ${f2(crit.natural!)} | ${f2(crit.level!)} | ${f2(crit.helpful!)} | ${f2(crit.correct!)} | ${f2(crit.rules!)} | ${best.toFixed(1)} of ${rows.length} | ${o.failed} | ${o.busy} | ${(o.medianMs / 1000).toFixed(1)} s | ${(o.p90Ms / 1000).toFixed(1)} s | $${cost.toFixed(2)} |`);
  }
  lines.push('', '### Total by level (fair judges)', '', `| Level | ${keys.map((k) => MODELS[k].id).join(' | ')} |`, `|---|${keys.map(() => '---').join('|')}|`);
  for (const l of LEARNERS) {
    const rs = rows.filter((r) => r.m.learner === l.id);
    const cells = keys.map((k) => { const t = mean(rs.flatMap((r) => fair(k).flatMap((j) => CRITERIA.map((c) => r.v[j].scores[k]![c])))); out.byLevel[l.id] = { ...(out.byLevel[l.id] ?? {}), [k]: t }; return f2(t); });
    lines.push(`| ${l.id} | ${cells.join(' | ')} |`);
  }
  lines.push('', '### Total by kind of moment (fair judges)', '', `| Moment | n | ${keys.map((k) => MODELS[k].id).join(' | ')} |`, `|---|---|${keys.map(() => '---').join('|')}|`);
  const kinds = [...new Set(rows.map((r) => (r.m.source.startsWith('chat') ? 'chat (normal turn)' : r.m.source.replace('edge:', ''))))];
  for (const kind of kinds) {
    const rs = rows.filter((r) => (r.m.source.startsWith('chat') ? 'chat (normal turn)' : r.m.source.replace('edge:', '')) === kind);
    lines.push(`| ${kind} | ${rs.length} | ${keys.map((k) => f2(mean(rs.flatMap((r) => fair(k).flatMap((j) => CRITERIA.map((c) => r.v[j].scores[k]![c])))))).join(' | ')} |`);
  }
  lines.push('', '### Every judge, every model (own-company scores in brackets: not counted)', '', `| Judge | ${keys.map((k) => MODELS[k].id).join(' | ')} |`, `|---|${keys.map(() => '---').join('|')}|`);
  for (const j of Object.keys(JUDGES) as JudgeKey[]) {
    lines.push(`| ${JUDGES[j].id} | ${keys.map((k) => { const t = f2(mean(rows.flatMap((r) => CRITERIA.map((c) => r.v[j].scores[k]![c])))); return JUDGES[j].company === MODELS[k].company ? `(${t})` : t; }).join(' | ')} |`);
    out.judgeCost += rows.reduce((s, r) => s + r.v[j].cost, 0);
  }
  lines.push('', `Judging cost: $${out.judgeCost.toFixed(2)}.`);
  writeFileSync(`${OUT}/results.json`, JSON.stringify(out, null, 1));
  // Side by side, for reading: every moment with the four answers and the fair judges' notes.
  const side = rows.map((r) => [`## ${r.m.id}`, `Learner writes: ${r.m.userText}`, ...keys.map((k) => `**${MODELS[k].id}** (${(r.a[k].ms / 1000).toFixed(1)} s; ${fair(k).map((j) => `${j} ${f2(mean(CRITERIA.map((c) => r.v[j].scores[k]![c])))}`).join(', ')}):\n${show(r.a[k])}\n${fair(k).map((j) => `  _${j}: ${r.v[j].scores[k]!.note}_`).join('\n')}`)].join('\n\n')).join('\n\n');
  writeFileSync(`${OUT}/side-by-side.md`, side);
  console.log(lines.join('\n'));
}
