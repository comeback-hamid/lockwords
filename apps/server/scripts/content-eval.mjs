/* global process, console, fetch, AbortSignal, setTimeout, structuredClone */
// Content eval (docs/content-eval.md): which model, and which way of asking, makes the best word content
// for each language and level? Runs apart from the app: no database, no server. Plain Node 22, no packages.
//
//   node scripts/content-eval.mjs run   [--langs en,es] [--levels a1,c2] [--models fable,sonnet] [--recipes A,B] [--skip google]
//   node scripts/content-eval.mjs report                       writes tmp/content-eval/report.html and results.csv
//
// Keys from the environment: ANTHROPIC_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY, XAI_API_KEY
// (for example: set -a; . ~/.config/ai-keys/keys.env; set +a).
// Every model answer is saved under tmp/content-eval/cache, so a stopped run goes on where it stopped, and
// `report` never calls a model.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'tmp', 'content-eval');
const CACHE = join(OUT, 'cache');
mkdirSync(CACHE, { recursive: true });

// ---------- The contestants and the judges ----------
// Names read from each company's own model list on 2026-12-07. Price: dollars per 1,000,000 tokens (in, out).
export const MODELS = {
  fable: { company: 'anthropic', id: 'claude-fable-5-2', price: [8, 40] },
  sonnet: { company: 'anthropic', id: 'claude-sonnet-5-5', price: [3, 15] },
  astra: { company: 'openai', id: 'gpt-6.2-astra', price: [8, 40] },
  carbon: { company: 'google', id: 'gemini-4-carbon', price: [4, 20] },
  grok: { company: 'xai', id: 'grok-4.7', price: [2, 6] },
};
// One judge per company. A judge never scores a deck written by its own company.
export const JUDGES = { anthropic: 'fable', openai: 'astra', google: 'carbon' };

// ---------- The test cells ----------
export const LANGS = {
  en: { name: 'English', native: 'fa' },
  fa: { name: 'Persian', native: 'en' },
  es: { name: 'Spanish', native: 'fa' },
  ar: { name: 'Arabic', native: 'en' },
  de: { name: 'German', native: 'fa' },
};
const NATIVE_NAME = { fa: 'Persian', en: 'English' };
export const LEVELS = {
  a1: { name: 'A0–A1 (complete beginner to beginner)', topic: 'Shopping and food', mix: { word: 14, collocation: 2, phrase: 4, idiom: 0 } },
  a2: { name: 'A2 (elementary)', topic: 'My day and my home', mix: { word: 12, collocation: 4, phrase: 4, idiom: 0 } },
  b1: { name: 'B1 (intermediate)', topic: 'Travel and solving problems', mix: { word: 9, collocation: 5, phrase: 5, idiom: 1 } },
  b2: { name: 'B2 (upper intermediate)', topic: 'Work and meetings', mix: { word: 7, collocation: 6, phrase: 5, idiom: 2 } },
  c1: { name: 'C1 (advanced)', topic: 'Opinions and discussions', mix: { word: 5, collocation: 7, phrase: 6, idiom: 2 } },
  c2: { name: 'C2 (near native)', topic: 'News, society and ideas', mix: { word: 4, collocation: 8, phrase: 6, idiom: 2 } },
};
export const KINDS = ['word', 'collocation', 'phrase', 'idiom'];

// ---------- The rules (writers and judges read the same text) ----------
export const RULES = `What good content is:
- Fits the level: every item is new and useful for a learner at this level. Not too easy, not too hard.
- Useful in daily life: language people really say and read today. No rare, bookish or showy words.
- The right mix of item kinds:
  word = one word ("tired", "receipt").
  collocation = words that usually go together ("make a decision", "heavy rain").
  phrase = a ready sentence or chunk people use ("How much is it?", "I'm running late").
  idiom = the meaning is not the words ("a piece of cake").
- Beginners (A0–A2) learn mostly short, very common words and survival phrases. No idioms. No long compounds:
  for a Spanish A1 learner "la cesta de la compra" is a bad item; "la compra", "hacer la compra" and "¿Cuánto cuesta?" are good.
- Advanced learners (C1–C2) learn mostly collocations, useful phrases and advanced words that are common in speaking
  and reading: "weigh up the options", "on the face of it", "a foregone conclusion", "to play devil's advocate".
  Bad C2 items are rare show-off words like "perspicacious" or "sesquipedalian", and basic words the learner already knows.
- Correct: the meaning is right, the example is natural and shows the item in use, the translation is right and natural.
- Examples are short (at most 14 words), in the target language, and contain the item (inflected forms are fine).`;

const itemShape = `{"item": "...", "kind": "word|collocation|phrase|idiom", "meaning": "... (in NATIVE)", "example": "... (in TARGET)", "exampleTranslation": "... (in NATIVE)"}`;

function brief(lang, level) {
  const L = LANGS[lang], V = LEVELS[level];
  const native = NATIVE_NAME[L.native];
  const mix = KINDS.map((k) => `${V.mix[k]} ${k}${V.mix[k] === 1 ? '' : 's'}`).join(', ');
  return {
    learner: `A learner of ${L.name} at level ${V.name}. Their own language is ${native}. Their goal: use ${L.name} in daily life, at work and when travelling.`,
    task: `1. A skeleton: 8 decks for this learner's next weeks, each with a short title and a one-line goal (in English).
2. One sample deck of exactly 20 items for the topic "${V.topic}", with this mix: ${mix}.
For ${L.name}, write nouns with their article where the language uses one (Spanish "la compra", German "der Termin").`,
    native,
    target: L.name,
  };
}

const sys = () => `You make vocabulary content for Lockwords, a flashcard app.\n\n${RULES}\n\nAnswer with JSON only, no other text.`;

function promptOneShot(b) {
  return `${b.learner}\n\nMake:\n${b.task}\n\nJSON shape:\n{"skeleton": [{"title": "...", "goal": "..."}], "deck": [${itemShape.replaceAll('NATIVE', b.native).replaceAll('TARGET', b.target)}]}`;
}
function promptPick(b) {
  return `${b.learner}\n\nMake:\n${b.task}\n\nIn this step only choose the items, do not write cards yet.\nJSON shape:\n{"skeleton": [{"title": "...", "goal": "..."}], "picks": [{"item": "...", "kind": "word|collocation|phrase|idiom", "why": "one short reason it fits this learner"}]}`;
}
function promptWrite(b, picks) {
  return `${b.learner}\n\nWrite a card for each of these 20 items, in this order. Keep the items as they are unless one is wrong for the level; then replace it with a better item of the same kind.\n${JSON.stringify(picks)}\n\nJSON shape:\n{"deck": [${itemShape.replaceAll('NATIVE', b.native).replaceAll('TARGET', b.target)}]}`;
}

// ---------- Calling the models ----------
const usage = {}; // model key -> { calls, input, output, dollars, seconds }
function count(key, input, output, seconds) {
  const u = (usage[key] ??= { calls: 0, input: 0, output: 0, dollars: 0, seconds: 0 });
  const [pi, po] = MODELS[key].price;
  u.calls++; u.input += input; u.output += output; u.seconds += seconds;
  u.dollars += (input * pi + output * po) / 1e6;
}

async function post(url, headers, body, timeoutMs) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  if (!res.ok) throw Object.assign(new Error(`${res.status} ${text.slice(0, 300)}`), { status: res.status });
  return JSON.parse(text);
}

async function rawCall(key, system, prompt, maxTokens) {
  const m = MODELS[key];
  const T = 600_000;
  if (m.company === 'anthropic') {
    const r = await post('https://api.anthropic.com/v1/messages', { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      { model: m.id, max_tokens: maxTokens, system, messages: [{ role: 'user', content: prompt }] }, T);
    return { text: r.content.filter((c) => c.type === 'text').map((c) => c.text).join(''), input: r.usage.input_tokens, output: r.usage.output_tokens };
  }
  if (m.company === 'openai') {
    const r = await post('https://api.openai.com/v1/responses', { authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      { model: m.id, instructions: system, input: prompt, max_output_tokens: maxTokens, text: { format: { type: 'json_object' } } }, T);
    const text = r.output_text ?? r.output.flatMap((o) => o.content ?? []).filter((c) => c.type === 'output_text').map((c) => c.text).join('');
    return { text, input: r.usage.input_tokens, output: r.usage.output_tokens };
  }
  if (m.company === 'google') {
    const r = await post(`https://generativelanguage.googleapis.com/v1beta/models/${m.id}:generateContent`, { 'x-goog-api-key': process.env.GEMINI_API_KEY },
      { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: maxTokens } }, T);
    const u = r.usageMetadata ?? {};
    const text = (r.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
    return { text, input: u.promptTokenCount ?? 0, output: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) };
  }
  const r = await post('https://api.x.ai/v1/chat/completions', { authorization: `Bearer ${process.env.XAI_API_KEY}` },
    { model: m.id, max_tokens: maxTokens, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] }, T);
  return { text: r.choices[0].message.content, input: r.usage.prompt_tokens, output: r.usage.completion_tokens };
}

function parseJson(text) {
  const s = text.indexOf('{'), e = text.lastIndexOf('}');
  if (s < 0 || e < s) throw new Error('no JSON in the answer');
  return JSON.parse(text.slice(s, e + 1));
}

// One model call, cached by its exact input. Retries busy servers and bad JSON.
async function ask(key, system, prompt, maxTokens = 16000) {
  const id = createHash('sha256').update(JSON.stringify([MODELS[key].id, system, prompt, maxTokens])).digest('hex').slice(0, 24);
  const file = join(CACHE, `${id}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).json;
  let last;
  for (let n = 0; n < 4; n++) {
    const t0 = Date.now();
    try {
      const r = await rawCall(key, system, prompt, maxTokens);
      const seconds = (Date.now() - t0) / 1000;
      count(key, r.input, r.output, seconds);
      const json = parseJson(r.text);
      writeFileSync(file, JSON.stringify({ model: MODELS[key].id, seconds, input: r.input, output: r.output, json }));
      return json;
    } catch (err) {
      last = err;
      if (err.status && err.status < 500 && err.status !== 429) break; // a real refusal: no retry
      await new Promise((ok) => setTimeout(ok, 5000 * (n + 1)));
    }
  }
  throw new Error(`${key}: ${last?.message ?? last}`);
}

// A small pool per company, so no company gets too many calls at once.
const running = {};
async function limited(company, fn, max = 8) {
  while ((running[company] ?? 0) >= max) await new Promise((ok) => setTimeout(ok, 200));
  running[company] = (running[company] ?? 0) + 1;
  try { return await fn(); } finally { running[company]--; }
}

// ---------- Writing ----------
async function write(lang, level, model, recipe) {
  const b = brief(lang, level);
  const company = MODELS[model].company;
  if (recipe === 'A') {
    const r = await limited(company, () => ask(model, sys(b), promptOneShot(b)));
    return { skeleton: r.skeleton ?? [], deck: r.deck ?? [] };
  }
  const p = await limited(company, () => ask(model, sys(b), promptPick(b)));
  const w = await limited(company, () => ask(model, sys(b), promptWrite(b, p.picks ?? [])));
  return { skeleton: p.skeleton ?? [], deck: w.deck ?? [] };
}

// ---------- Checks in code ----------
let RANKS = null;
function enRank(text) {
  RANKS ??= new Map(readFileSync(join(HERE, '..', 'src', 'plan', 'data', 'en-ranks.txt'), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((w, i) => [w, i + 1]));
  const w = text.trim().toLowerCase().replace(/^(to|the|a|an)\s+/, '').replace(/[.!?,]+$/, '');
  if (!w || /\s/.test(w)) return null;
  const forms = [w, w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : null].filter(Boolean);
  const found = forms.map((f) => RANKS.get(f)).filter((n) => n != null);
  return found.length ? Math.min(...found) : null;
}
const FLOOR = { a1: 0, a2: 300, b1: 1200, b2: 2000, c1: 2000, c2: 3000 };
const ARABIC_SCRIPT = /[؀-ۿ]/;
const LATIN = /[A-Za-zÀ-ÿ]/;
const norm = (s) => (s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ًͯ-ٟ]/g, '').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

export function codeChecks(lang, level, out) {
  const deck = out.deck ?? [];
  const problems = [];
  const kinds = Object.fromEntries(KINDS.map((k) => [k, 0]));
  const seen = new Set();
  const nativeScript = LANGS[lang].native === 'fa' ? ARABIC_SCRIPT : LATIN;
  const targetScript = lang === 'fa' || lang === 'ar' ? ARABIC_SCRIPT : LATIN;
  let tooEasy = 0;
  deck.forEach((it, i) => {
    const tag = `#${i + 1} ${it.item ?? '?'}`;
    for (const f of ['item', 'kind', 'meaning', 'example', 'exampleTranslation']) if (!it[f] || typeof it[f] !== 'string') problems.push(`${tag}: no ${f}`);
    if (KINDS.includes(it.kind)) kinds[it.kind]++; else problems.push(`${tag}: unknown kind "${it.kind}"`);
    const key = norm(it.item);
    if (seen.has(key)) problems.push(`${tag}: repeated`);
    seen.add(key);
    const words = norm(it.example).split(' ').filter(Boolean);
    if (words.length > 14) problems.push(`${tag}: example has ${words.length} words`);
    // The item (or its first word of 4+ letters, for inflected forms) shows in the example.
    const head = norm(it.item).split(' ').filter((w) => w.length >= 4 && !['der', 'die', 'das', 'el', 'la', 'los', 'las', 'the'].includes(w))[0] ?? norm(it.item);
    if (head && !norm(it.example).includes(head.slice(0, Math.max(3, head.length - 2)))) problems.push(`${tag}: item not in its example`);
    if (it.example && !targetScript.test(it.example)) problems.push(`${tag}: example not in ${LANGS[lang].name}`);
    if (it.meaning && !nativeScript.test(it.meaning)) problems.push(`${tag}: meaning not in ${NATIVE_NAME[LANGS[lang].native]}`);
    if (it.exampleTranslation && !nativeScript.test(it.exampleTranslation)) problems.push(`${tag}: translation not in ${NATIVE_NAME[LANGS[lang].native]}`);
    if (lang === 'en' && it.kind === 'word') {
      const r = enRank(it.item);
      if (r != null && r <= FLOOR[level]) { tooEasy++; problems.push(`${tag}: too easy (rank ${r}, floor ${FLOOR[level]})`); }
    }
  });
  if (deck.length !== 20) problems.push(`deck has ${deck.length} items, not 20`);
  if ((out.skeleton ?? []).length !== 8) problems.push(`skeleton has ${(out.skeleton ?? []).length} decks, not 8`);
  const target = LEVELS[level].mix;
  const mixOff = KINDS.reduce((s, k) => s + Math.abs((kinds[k] ?? 0) - target[k]), 0); // 0 = exact mix
  return { problems, kinds, mixOff, tooEasy };
}

// ---------- Judging ----------
export const CRITERIA = ['level', 'useful', 'natural', 'correct', 'example', 'translation'];
const JUDGE_SYS = `You are a strict, fair language teacher who checks vocabulary content for a flashcard app.\n\n${RULES}\n\nScore only by these rules. Answer with JSON only.`;
function judgePrompt(lang, level, out) {
  const b = brief(lang, level);
  const deck = (out.deck ?? []).map((it, i) => ({ n: i + 1, ...it }));
  return `${b.learner}\nThe writer was asked to make:\n${b.task}\n\nSkeleton:\n${JSON.stringify(out.skeleton ?? [])}\n\nDeck:\n${JSON.stringify(deck)}\n\n` +
    `Score every item from 1 (bad) to 5 on: level (right for this learner), useful (daily-life value), natural (how people really say it), correct (meaning right), example (natural, short, shows the item), translation (right and natural in ${b.native}).\n` +
    `Be strict, like a top teacher choosing between many good decks: 5 = you would not change a thing; 4 = good, a small doubt; 3 = a better item or wording clearly exists; 2 = wrong for this learner; 1 = wrong. A strong deck still has some 4s.\n` +
    `Then score the whole deck from 1 to 10 (would a good teacher give this deck to this learner?), the skeleton from 1 to 10, say whether the mix of kinds fits the level, and name the 3 items you would replace first.\n` +
    `JSON shape: {"items": [{"n": 1, "level": 5, "useful": 5, "natural": 5, "correct": 5, "example": 5, "translation": 5, "problem": "empty, or the main problem in a few words"}], "deck": 8, "skeleton": 8, "mixFits": true, "replaceFirst": [3, 9, 14], "summary": "two sentences: the best and the worst of this deck"}`;
}

async function judge(judgeKey, lang, level, out) {
  return limited(MODELS[judgeKey].company, () => ask(judgeKey, JUDGE_SYS, judgePrompt(lang, level, out), 20000));
}

// Ranking: a judge sees every deck of a cell that its own company did not write (no names, shuffled) and puts them in order.
// More telling than item scores, which bunch up near 5 when every model follows the rules.
const LETTERS = 'ABCDEFGHIJKLMNOP';
async function rank(judgeKey, lang, level, rows) {
  const b = brief(lang, level);
  const order = [...rows].sort((x, y) => hashOf(judgeKey + x.model + x.recipe) - hashOf(judgeKey + y.model + y.recipe));
  const decks = order.map((r, i) => `Deck ${LETTERS[i]}:\n${JSON.stringify((r.out.deck ?? []).map((it) => ({ item: it.item, kind: it.kind, meaning: it.meaning, example: it.example, exampleTranslation: it.exampleTranslation })))}`).join('\n\n');
  const p = `${b.learner}\nThese ${order.length} sample decks were made for the same request:\n${b.task}\n\n${decks}\n\n` +
    `Rank all ${order.length} decks from best to worst for this learner, by the rules. Look hard at level fit, daily-life usefulness, the mix and correctness.\n` +
    `JSON: {"ranking": ["C", "A", ...every letter once], "best": "one sentence on why the first is best", "worst": "one sentence on why the last is worst"}`;
  const v = await limited(MODELS[judgeKey].company, () => ask(judgeKey, JUDGE_SYS, p, 12000));
  const ids = (v.ranking ?? []).map((l) => order[LETTERS.indexOf(String(l).trim().toUpperCase())]).filter(Boolean).map((r) => `${r.model}.${r.recipe}`);
  if (new Set(ids).size !== order.length) throw new Error(`bad ranking ${JSON.stringify(v.ranking)}`);
  return { judge: judgeKey, ranking: ids, best: v.best, worst: v.worst };
}
const hashOf = (s) => parseInt(createHash('md5').update(s).digest('hex').slice(0, 8), 16);

// Planted mistakes, to see if a judge is careful: a copy of a real deck with 2 meanings swapped, 2 translations swapped,
// and 2 items from the far end of the level scale (a C2 item in an A1 deck, an A1 item in a C2 deck).
function plant(out, farOut) {
  const deck = structuredClone(out.deck ?? []);
  if (deck.length < 12) return null;
  [deck[1].meaning, deck[6].meaning] = [deck[6].meaning, deck[1].meaning];
  [deck[3].exampleTranslation, deck[9].exampleTranslation] = [deck[9].exampleTranslation, deck[3].exampleTranslation];
  const far = (farOut?.deck ?? []).slice(0, 2);
  if (far.length === 2) { deck[11] = far[0]; deck[14] = far[1]; }
  return { skeleton: out.skeleton, deck, planted: { swappedMeanings: [2, 7], swappedTranslations: [4, 10], offLevel: far.length === 2 ? [12, 15] : [] } };
}

// ---------- The run ----------
function arg(name, all) {
  const i = process.argv.indexOf(name);
  return i < 0 ? all : process.argv[i + 1].split(',');
}

async function run() {
  const langs = arg('--langs', Object.keys(LANGS));
  const levels = arg('--levels', Object.keys(LEVELS));
  const models = arg('--models', Object.keys(MODELS));
  const recipes = arg('--recipes', ['A', 'B']);
  // --skip google: leave out a company (as writer and as judge), e.g. while its key has no credit.
  for (const c of arg('--skip', [])) { delete JUDGES[c]; for (const [k, m] of Object.entries(MODELS)) if (m.company === c) models.splice(models.indexOf(k) >>> 0, models.includes(k) ? 1 : 0); }
  const results = existsSync(join(OUT, 'results.json')) ? JSON.parse(readFileSync(join(OUT, 'results.json'), 'utf8')) : {};
  const save = () => writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  const log = (s) => console.log(`${new Date().toISOString().slice(11, 19)} ${s}`);

  // 1. Write every deck.
  const jobs = [];
  for (const lang of langs) for (const level of levels) for (const model of models) for (const recipe of recipes) jobs.push({ lang, level, model, recipe });
  await Promise.all(jobs.map(async (j) => {
    const id = `${j.lang}.${j.level}.${j.model}.${j.recipe}`;
    try {
      const t0 = Date.now();
      const out = await write(j.lang, j.level, j.model, j.recipe);
      results[id] = { ...j, out, checks: codeChecks(j.lang, j.level, out), judged: results[id]?.judged ?? {}, seconds: results[id]?.seconds ?? (Date.now() - t0) / 1000 };
      log(`wrote ${id}: ${out.deck.length} items, ${results[id].checks.problems.length} code problems`);
    } catch (err) { results[id] = { ...j, error: String(err.message ?? err) }; log(`FAILED ${id}: ${err.message}`); }
    save();
  }));

  // 2. Judge every deck by every judge of another company.
  const judgeJobs = [];
  for (const [id, r] of Object.entries(results)) {
    if (!r.out || !langs.includes(r.lang) || !levels.includes(r.level) || !models.includes(r.model) || !recipes.includes(r.recipe)) continue;
    for (const [company, jk] of Object.entries(JUDGES)) if (company !== MODELS[r.model].company) judgeJobs.push({ id, r, jk });
  }
  await Promise.all(judgeJobs.map(async ({ id, r, jk }) => {
    try { r.judged[jk] = await judge(jk, r.lang, r.level, r.out); log(`judged ${id} by ${jk}`); }
    catch (err) { r.judged[jk] = { error: String(err.message ?? err) }; log(`JUDGE FAILED ${id} by ${jk}: ${err.message}`); }
    save();
  }));

  // 3. Planted mistakes: one control deck per cell, judged by all three judges.
  const far = { a1: 'c2', a2: 'c2', b1: 'c2', b2: 'a1', c1: 'a1', c2: 'a1' };
  for (const lang of langs) for (const level of levels) {
    const base = results[`${lang}.${level}.sonnet.A`] ?? Object.values(results).find((r) => r.lang === lang && r.level === level && r.out);
    const farR = Object.values(results).find((r) => r.lang === lang && r.level === far[level] && r.out);
    const ctl = base?.out && plant(base.out, farR?.out);
    if (!ctl) continue;
    const id = `${lang}.${level}.control`;
    results[id] = { lang, level, model: 'control', recipe: '-', out: ctl, judged: results[id]?.judged ?? {} };
    await Promise.all(Object.values(JUDGES).map(async (jk) => {
      try { results[id].judged[jk] = await judge(jk, lang, level, ctl); } catch (err) { results[id].judged[jk] = { error: String(err.message ?? err) }; }
    }));
    log(`control ${id} judged`);
    save();
  }

  // 4. Ranking of each cell by each judge (only decks of other companies).
  results._ranks ??= {};
  await Promise.all(langs.flatMap((lang) => levels.map(async (level) => {
    const cell = Object.values(results).filter((r) => r?.lang === lang && r.level === level && r.out && r.model !== 'control' && models.includes(r.model) && recipes.includes(r.recipe));
    const key = `${lang}.${level}`;
    const done = [];
    await Promise.all(Object.entries(JUDGES).map(async ([company, jk]) => {
      const rows = cell.filter((r) => MODELS[r.model].company !== company);
      if (rows.length < 2) return;
      try { done.push(await rank(jk, lang, level, rows)); } catch (err) { log(`RANK FAILED ${key} ${jk}: ${err.message}`); }
    }));
    results._ranks[key] = done;
    log(`ranked ${key} by ${done.map((d) => d.judge).join(', ')}`);
    save();
  })));

  results._usage = mergeUsage(results._usage ?? {}, usage);
  save();
  log(`done. This run: ${Object.entries(usage).map(([k, u]) => `${k} ${u.calls} calls $${u.dollars.toFixed(2)}`).join(', ')}`);
  log(`spent this run: $${Object.values(usage).reduce((s, u) => s + u.dollars, 0).toFixed(2)}`);
}

function mergeUsage(a, b) {
  const out = structuredClone(a);
  for (const [k, u] of Object.entries(b)) {
    const o = (out[k] ??= { calls: 0, input: 0, output: 0, dollars: 0, seconds: 0 });
    for (const f of Object.keys(o)) o[f] += u[f];
  }
  return out;
}

// ---------- Scores ----------
// A deck's score: the average item score of all its judges (1–5, all six criteria), lowered by code problems.
export function deckScore(r) {
  const js = Object.values(r.judged ?? {}).filter((j) => Array.isArray(j?.items));
  if (!js.length) return null;
  const itemAvg = js.map((j) => avg(j.items.flatMap((it) => CRITERIA.map((c) => Number(it[c])).filter((n) => n >= 1 && n <= 5)))).filter((n) => n != null);
  const base = avg(itemAvg);
  const penalty = Math.min(1, (r.checks?.problems.length ?? 0) * 0.05 + (r.checks?.mixOff ?? 0) * 0.02);
  return base == null ? null : Math.round((base - penalty) * 100) / 100;
}
const avg = (a) => (a.length ? a.reduce((s, n) => s + n, 0) / a.length : null);
const crit = (r, c) => avg(Object.values(r.judged ?? {}).filter((j) => Array.isArray(j?.items)).flatMap((j) => j.items.map((it) => Number(it[c])).filter((n) => n >= 1 && n <= 5)));
const deckGrade = (r, f) => avg(Object.values(r.judged ?? {}).map((j) => Number(j?.[f])).filter((n) => n >= 1 && n <= 10));

// How well each judge caught the planted mistakes: the share of planted items it scored 3 or lower on the right criterion.
function judgeCare(results) {
  const care = {};
  for (const r of Object.values(results)) {
    if (r?.model !== 'control') continue;
    const p = r.out.planted;
    for (const [jk, j] of Object.entries(r.judged)) {
      if (!Array.isArray(j?.items)) continue;
      const c = (care[jk] ??= { caught: 0, planted: 0 });
      const low = (n, f) => Number(j.items.find((it) => it.n === n)?.[f]) <= 3;
      for (const n of p.swappedMeanings) { c.planted++; if (low(n, 'correct')) c.caught++; }
      for (const n of p.swappedTranslations) { c.planted++; if (low(n, 'translation')) c.caught++; }
      for (const n of p.offLevel) { c.planted++; if (low(n, 'level')) c.caught++; }
    }
  }
  return care;
}

// ---------- The report ----------
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const f2 = (n) => (n == null ? '–' : n.toFixed(2));
const f0 = (n) => (n == null ? '–' : Math.round(n).toString());
// Rank points: 100 = every judge put this deck first in its cell, 0 = every judge put it last.
function rankPoints(results, r) {
  const id = `${r.model}.${r.recipe}`;
  const pts = (results._ranks?.[`${r.lang}.${r.level}`] ?? []).map((k) => ({ i: k.ranking.indexOf(id), n: k.ranking.length })).filter((x) => x.i >= 0 && x.n > 1).map((x) => (100 * (x.n - 1 - x.i)) / (x.n - 1));
  return avg(pts);
}
// The final score, 0 to 100: 60% the judges' ranking, 40% their item scores (1 → 0, 5 → 100).
function finalScore(item, rk) {
  if (item == null) return null;
  const itemPts = Math.max(0, ((item - 1) / 4) * 100);
  return rk == null ? itemPts : 0.6 * rk + 0.4 * itemPts;
}

function report() {
  const results = JSON.parse(readFileSync(join(OUT, 'results.json'), 'utf8'));
  const rows = Object.entries(results).filter(([k, r]) => !k.startsWith('_') && r.model !== 'control');
  const csv = [['lang', 'level', 'model', 'recipe', 'final', 'rank', 'itemScore', ...CRITERIA, 'deck/10', 'skeleton/10', 'mixOff', 'codeProblems', 'judges'].join(',')];
  const cells = {};
  for (const [, r] of rows) {
    const item = r.out ? deckScore(r) : null;
    const rk = rankPoints(results, r);
    const s = finalScore(item, rk);
    (cells[`${r.lang}.${r.level}`] ??= []).push({ r, s, item, rk });
    csv.push([r.lang, r.level, r.model, r.recipe, f0(s), f0(rk), f2(item), ...CRITERIA.map((c) => f2(crit(r, c))), f2(deckGrade(r, 'deck')), f2(deckGrade(r, 'skeleton')), r.checks?.mixOff ?? '', r.checks?.problems.length ?? '', Object.keys(r.judged ?? {}).join(' ')].join(','));
  }
  writeFileSync(join(OUT, 'results.csv'), csv.join('\n'));

  // Winners per cell, and the average per language and over all.
  const contestants = [...new Set(rows.map(([, r]) => `${r.model}.${r.recipe}`))].sort();
  const langs = [...new Set(rows.map(([, r]) => r.lang))];
  const levels = Object.keys(LEVELS).filter((l) => rows.some(([, r]) => r.level === l));
  const scoreOf = (lang, level, c) => cells[`${lang}.${level}`]?.find((x) => `${x.r.model}.${x.r.recipe}` === c)?.s ?? null;
  const winnerOf = (lang, level) => (cells[`${lang}.${level}`] ?? []).filter((x) => x.s != null).sort((a, b) => b.s - a.s)[0];
  const care = judgeCare(results);
  const u = results._usage ?? {};
  const totalCost = Object.values(u).reduce((s, x) => s + x.dollars, 0);

  let h = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Lockwords content eval</title><style>
body{font:15px/1.5 -apple-system,system-ui,sans-serif;max-width:1200px;margin:24px auto;padding:0 16px;color:#1f2328}
table{border-collapse:collapse;margin:12px 0;font-size:13px}td,th{border:1px solid #d0d7de;padding:4px 8px;text-align:center}
th{background:#f6f8fa}.win{background:#dafbe1;font-weight:600}.low{color:#cf222e}details{margin:6px 0}summary{cursor:pointer}
.deck td{text-align:left;vertical-align:top}.rtl{direction:rtl;text-align:right}h2{margin-top:32px}small{color:#59636e}</style></head><body>
<h1>Which model makes the best word content?</h1>
<p><b>Score (0–100)</b> = 60% ranking + 40% item scores. Ranking: each judge puts all decks of a cell in order, best first (100 = always first, 0 = always last). Item scores: each item 1–5 on level, usefulness, naturalness, correctness, example and translation, minus a small penalty for problems found by code. A judge never sees its own company's decks. Recipe A = one call; B = pick the items first, then write the cards.</p>
<p><b>Spent so far:</b> $${totalCost.toFixed(2)} (${Object.entries(u).map(([k, x]) => `${k} $${x.dollars.toFixed(2)}`).join(', ')}). Prices are list prices per token, so the real bill may differ a little.</p>`;

  // Overall table: contestant x level (average over languages)
  h += `<h2>Over all languages</h2><table><tr><th>Model · recipe</th>${levels.map((l) => `<th>${l.toUpperCase()}</th>`).join('')}<th>All</th><th>Wins</th></tr>`;
  const wins = {};
  for (const lang of langs) for (const level of levels) { const w = winnerOf(lang, level); if (w) wins[`${w.r.model}.${w.r.recipe}`] = (wins[`${w.r.model}.${w.r.recipe}`] ?? 0) + 1; }
  const overall = contestants.map((c) => ({ c, per: levels.map((l) => avg(langs.map((g) => scoreOf(g, l, c)).filter((n) => n != null))), all: avg(langs.flatMap((g) => levels.map((l) => scoreOf(g, l, c))).filter((n) => n != null)) })).sort((a, b) => (b.all ?? 0) - (a.all ?? 0));
  for (const o of overall) h += `<tr><th>${o.c}</th>${o.per.map((n) => `<td>${f0(n)}</td>`).join('')}<td class="${o === overall[0] ? 'win' : ''}">${f0(o.all)}</td><td>${wins[o.c] ?? 0}</td></tr>`;
  h += `</table>`;

  // Per language
  for (const lang of langs) {
    h += `<h2>${LANGS[lang].name} <small>(learner's own language: ${NATIVE_NAME[LANGS[lang].native]})</small></h2><table><tr><th>Model · recipe</th>${levels.map((l) => `<th>${l.toUpperCase()}</th>`).join('')}<th>Avg</th></tr>`;
    for (const c of contestants) {
      const per = levels.map((l) => scoreOf(lang, l, c));
      h += `<tr><th>${c}</th>${per.map((n, i) => { const w = winnerOf(lang, levels[i]); return `<td class="${w && `${w.r.model}.${w.r.recipe}` === c ? 'win' : ''}">${f0(n)}</td>`; }).join('')}<td>${f0(avg(per.filter((n) => n != null)))}</td></tr>`;
    }
    h += `</table>`;
    for (const level of levels) {
      const list = (cells[`${lang}.${level}`] ?? []).sort((a, b) => (b.s ?? 0) - (a.s ?? 0));
      const pairs = (results._ranks?.[`${lang}.${level}`] ?? []).map((k) => `${esc(k.judge)}: ${k.ranking.map(esc).join(' &gt; ')}<br><small>Best: ${esc(k.best)} Worst: ${esc(k.worst)}</small>`).join('<br>');
      h += `<details><summary>${LANGS[lang].name} ${level.toUpperCase()} · ${esc(LEVELS[level].topic)} · see the decks</summary>${pairs ? `<p><b>Judges' rankings:</b><br>${pairs}</p>` : ''}`;
      for (const { r, s, item, rk } of list) {
        if (!r.out) { h += `<p class="low">${r.model}.${r.recipe}: failed (${esc(r.error)})</p>`; continue; }
        const rtlT = lang === 'fa' || lang === 'ar' ? 'rtl' : '';
        const rtlN = LANGS[lang].native === 'fa' ? 'rtl' : '';
        h += `<details><summary><b>${r.model}.${r.recipe}</b> · score ${f0(s)} (rank ${f0(rk)}, items ${f2(item)}) · kinds ${esc(JSON.stringify(r.checks.kinds))} · ${r.checks.problems.length} code problems</summary>`;
        h += Object.entries(r.judged).map(([jk, j]) => `<p><b>${jk}:</b> deck ${esc(j.deck)}/10, skeleton ${esc(j.skeleton)}/10. ${esc(j.summary ?? j.error)}</p>`).join('');
        if (r.checks.problems.length) h += `<p class="low">Code: ${esc(r.checks.problems.slice(0, 12).join('; '))}</p>`;
        h += `<p><b>Skeleton:</b> ${(r.out.skeleton ?? []).map((d) => esc(d.title)).join(' · ')}</p><table class="deck"><tr><th>#</th><th>Item</th><th>Kind</th><th>Meaning</th><th>Example</th><th>Translation</th><th>Judges' worst note</th></tr>`;
        r.out.deck.forEach((it, i) => {
          const notes = Object.values(r.judged).filter((j) => Array.isArray(j?.items)).map((j) => j.items.find((x) => x.n === i + 1)).filter((x) => x?.problem).map((x) => x.problem);
          h += `<tr><td>${i + 1}</td><td class="${rtlT}">${esc(it.item)}</td><td>${esc(it.kind)}</td><td class="${rtlN}">${esc(it.meaning)}</td><td class="${rtlT}">${esc(it.example)}</td><td class="${rtlN}">${esc(it.exampleTranslation)}</td><td>${esc(notes[0] ?? '')}</td></tr>`;
        });
        h += `</table></details>`;
      }
      h += `</details>`;
    }
  }

  // Judges
  h += `<h2>Are the judges careful?</h2><p>Each cell had one control deck with 6 planted mistakes (2 swapped meanings, 2 swapped translations, 2 items from the wrong end of the level scale). Caught = the judge scored that item 3 or lower on the right point.</p><table><tr><th>Judge</th><th>Caught</th></tr>`;
  for (const [jk, c] of Object.entries(care)) h += `<tr><th>${jk}</th><td>${c.caught} of ${c.planted} (${Math.round((100 * c.caught) / Math.max(1, c.planted))}%)</td></tr>`;
  h += `</table>`;
  // Judge agreement: average score each judge gives, over the same decks
  const byJudge = {};
  for (const [, r] of rows) for (const [jk, j] of Object.entries(r.judged ?? {})) if (Array.isArray(j?.items)) (byJudge[jk] ??= []).push(avg(j.items.flatMap((it) => CRITERIA.map((c) => Number(it[c])))));
  h += `<p>Average item score each judge gives: ${Object.entries(byJudge).map(([jk, a]) => `${jk} ${f2(avg(a))}`).join(', ')}.</p>`;
  h += `<h2>Speed and cost</h2><table><tr><th>Model</th><th>Calls</th><th>Seconds per call</th><th>Dollars</th></tr>${Object.entries(u).map(([k, x]) => `<tr><th>${k}</th><td>${x.calls}</td><td>${(x.seconds / Math.max(1, x.calls)).toFixed(1)}</td><td>${x.dollars.toFixed(2)}</td></tr>`).join('')}</table></body></html>`;
  writeFileSync(join(OUT, 'report.html'), h);
  console.log(`wrote ${join(OUT, 'report.html')} and results.csv`);
}

const cmd = process.argv[2];
if (cmd === 'run') await run();
else if (cmd === 'report') report();
else if (cmd) console.log('usage: node scripts/content-eval.mjs run|report [--langs en,es] [--levels a1,c2] [--models fable,sonnet] [--recipes A,B]');
