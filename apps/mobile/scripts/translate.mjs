// Translates the app's texts (src/i18n/en.json) into the other app languages.
//
//   npm run i18n:translate            every language: only keys that are missing or whose English text changed
//   npm run i18n:translate -- fa ar   only these languages
//   npm run i18n:translate -- --redo review.tutorial fa   make these keys again (a key or the start of one)
//   npm run i18n:translate -- --redo-all fa   make every text of these languages again (and Kai's lines, if approved)
//   npm run i18n:translate -- --dry fa        print the requests of an approved language; no model call, nothing written
//   npm run i18n:check                no model call: fails when a language file breaks a rule
//
// Two ways (b20-language-guess, Hamid 2026-12-12):
// - An APPROVED language (`"approved": true` in src/i18n/languages.json; Persian first) gets the reviewed pipeline:
//   requests screen by screen, with the whole English file, every note of the key and its screen's paragraph as context,
//   in a casual, friendly tone. WRITER (OpenAI gpt-6.2-astra) writes, CHECKER (Claude Fable, another company) reads every
//   line and fixes the bad ones. A fix must pass the rules of scripts/i18n/check.ts, else the writer's line stays and is
//   reported. Every fix goes to scripts/i18n/review-<code>.md. Kai's fixed lines (apps/server/src/kai/script-texts/en.json)
//   are made the same way into script-texts/<code>.json. Hamid's own lines (notes.json `pinned`) are never changed.
//   Before any model call it checks that the OpenAI key has credit (scripts/i18n/credit.ts); with none it stops and
//   writes nothing (tell Hamid; never fall back to another model).
// - Every other language runs the old way, unchanged: Claude Fable alone, 150 keys per request.
// At the end it writes docs/app-texts.csv (scripts/i18n/table.ts).
//
// Keys: ANTHROPIC_API_KEY and OPENAI_API_KEY, or on Hamid's Mac ~/.config/ai-keys/keys.env and
// ~/.config/lockwords/secrets.env (read here when the variable is not set; never printed).
// The rules of a language file are in scripts/i18n/check.ts; where each text is shown is in scripts/i18n/notes.json.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { approvedCodes, checkTable, hasNoWords, kaiLineProblem, lineProblem, mark, missingNotes, neededKeys, notesFor, pinnedProblems, pluralBase, screenOf, sourceOf } from './i18n/check.ts';
import { creditCheck, WRITER } from './i18n/credit.ts';
import { appTextsFromRepo } from './i18n/table.ts';

const MODEL = 'claude-fable-5-2'; // the strongest Claude model (docs/v2/README.md, "Models"): the old way, and the CHECKER
const CHECKER = MODEL;
// WRITER (gpt-6.2-astra) is named in scripts/i18n/credit.ts, so the credit check asks the same model.
const PRICE = { input: 8, output: 40 }; // dollars per million tokens, the same for both models
const MAX_KEYS = 150; // per request
const AT_ONCE = 4; // languages at the same time

const here = dirname(fileURLToPath(import.meta.url));
const i18n = join(here, '../src/i18n');
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const write = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

const en = read(join(i18n, 'en.json'));
const languages = read(join(i18n, 'languages.json'));
const { keep, notes, screens, pinned } = read(join(here, 'i18n/notes.json'));
const kaiDir = join(here, '../../server/src/kai/script-texts');
const kaiFile = (code) => join(kaiDir, `${code}.json`);
const kaiEn = read(kaiFile('en'));
const approved = approvedCodes(languages);
const madeFromFile = join(here, 'i18n/made-from.json');
const madeFrom = read(madeFromFile);
const localeFile = (code) => join(i18n, 'locales', `${code}.json`);
const tableOf = (code) => (existsSync(localeFile(code)) ? read(localeFile(code)) : {});

// ---- what to send -------------------------------------------------------------------------------------------------

// The note of the longest key prefix that has one.
function noteFor(key) {
  const parts = key.split('.');
  for (let n = parts.length; n > 0; n--) {
    const note = notes[parts.slice(0, n).join('.')];
    if (note) return note;
  }
  return '';
}
const copied = (key) => keep.includes(key) || (key in en && hasNoWords(en[key]));

// One thing to translate: a plain key, or a count with all the plural forms of the language.
function itemsFor(language, keys) {
  const items = [];
  const seen = new Set();
  for (const key of keys) {
    const base = pluralBase(key, en);
    const id = base ?? key;
    if (seen.has(id)) continue;
    seen.add(id);
    if (base === null) items.push({ key, english: en[key], shown: noteFor(key) });
    else items.push({ count: true, english_one: en[`${base}_one`], english_other: en[`${base}_other`], answer_keys: language.plural.map((form) => `${base}_${form}`), shown: noteFor(base) });
  }
  return items;
}

const SYSTEM = `You translate the texts of Lockwords, a phone app for learning the words of a new language with flashcards.
Kai is the app's friendly character. The reader is a beginner who cannot read the language they learn yet, so they read the app in their own language.

How to translate:
- Use simple, everyday words: the words a beginner's family would use at home. Warm and plain. No formal or bookish style, no slang.
- Speak to one learner, in the informal, friendly form where the language has one, the way popular phone apps do in that language.
- A button, tab, label or stamp must be SHORT: there is very little room. Aim for the length of the English text. Never explain.
- Keep every {slot} exactly as it is (same name, same braces). A slot is replaced by a number, a name or a word. Put it where it reads naturally.
- Keep the names "Lockwords" and "Kai" in Latin letters, unchanged.
- Keep line breaks (\\n), emoji, and signs such as ·, ↓, ~, “ ”, … where the English text has them. Use the language's own quote marks and punctuation.
- Where the English text is in CAPITAL LETTERS and the language has capital letters, use capitals too.
- Use the same word for the same thing everywhere: "word", "deck", "Review", "plan", "lock screen", "Got it", "Hard", "Too easy". For phone terms (lock screen, widget, Settings, Done) use the words iOS itself uses in that language.
- A text with "count": give one text for each key in "answer_keys". The key ends in the plural form it is for (zero, one, two, few, many, other), by the Unicode plural rules of the language. Use {count} for the number in every form; only the forms "zero", "one" and "two" may spell the number as a word.
- "shown" says where the text is shown. Read it: it tells you what a short text means.
- Numbers: always write Western digits (0-9), also in Persian, Arabic, Urdu, Hindi, Bengali and Thai. The app fills the {slots} with Western digits, and one screen must not mix two kinds.
- When a text names a button of the app (for example "Tap Undo"), use the exact translation of that button.

Answer with one text for every key you were given, and nothing else.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['texts'],
  properties: { texts: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['key', 'text'], properties: { key: { type: 'string' }, text: { type: 'string' } } } } },
};

function prompt(language, items, known, problems) {
  const parts = [`Translate these texts of the app into ${language.name} (${language.native}).`];
  if (language.style) parts.push(`For ${language.name}: ${language.style}`); // e.g. the informal "you" in Persian (src/i18n/languages.json)
  if (Object.keys(known).length) parts.push(`These texts are already translated. Use the same words for the same things:\n${JSON.stringify(known, null, 1)}`);
  if (problems?.length) parts.push(`Your last answer had these problems. Fix them:\n${problems.map((p) => `- ${p.key} ${p.problem}`).join('\n')}`);
  parts.push(`The texts:\n${JSON.stringify(items, null, 1)}`);
  return parts.join('\n\n');
}

// ---- the model call -----------------------------------------------------------------------------------------------

// A key from the environment, else from Hamid's key files. Never printed.
function keyOf(name) {
  if (process.env[name]) return process.env[name];
  for (const file of [join(homedir(), '.config/ai-keys/keys.env'), join(homedir(), '.config/lockwords/secrets.env')]) {
    const line = existsSync(file) ? readFileSync(file, 'utf8').split('\n').find((l) => new RegExp(`^(export\\s+)?${name}=`).test(l)) : undefined;
    const value = line?.slice(line.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '');
    if (value) return value;
  }
  return undefined;
}
function apiKey() {
  const value = keyOf('ANTHROPIC_API_KEY');
  if (!value) throw new Error('ANTHROPIC_API_KEY is not set (and not in ~/.config/ai-keys/keys.env or ~/.config/lockwords/secrets.env).');
  return value;
}

const spent = { input: 0, output: 0, calls: 0 };
const openaiSpent = { input: 0, output: 0, calls: 0 }; // the WRITER of approved languages; `spent` is Claude's
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// One streamed call. Streaming, because a long answer would run past the time a plain request may take.
async function ask(user, attempt = 1, system = SYSTEM, schema = SCHEMA) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey(), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, max_tokens: 64000, stream: true, system, messages: [{ role: 'user', content: user }], output_config: { effort: 'high', format: { type: 'json_schema', schema } } }),
  });
  if (!res.ok) {
    const retry = res.status === 429 || res.status >= 500;
    if (retry && attempt <= 5) {
      await sleep(Number(res.headers.get('retry-after') ?? 0) * 1000 || attempt * 15000);
      return ask(user, attempt + 1, system, schema);
    }
    throw new Error(`the model answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  let text = '';
  let stop = null;
  let rest = '';
  const decoder = new TextDecoder();
  for await (const chunk of res.body) {
    rest += decoder.decode(chunk, { stream: true });
    const lines = rest.split('\n');
    rest = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const event = JSON.parse(line.slice(6));
      if (event.type === 'message_start') spent.input += event.message.usage.input_tokens ?? 0;
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') text += event.delta.text;
      if (event.type === 'message_delta') {
        spent.output += event.usage?.output_tokens ?? 0;
        stop = event.delta.stop_reason ?? stop;
      }
      if (event.type === 'error') {
        if (attempt <= 5) {
          await sleep(attempt * 15000);
          return ask(user, attempt + 1, system, schema);
        }
        throw new Error(`the model stopped: ${JSON.stringify(event.error)}`);
      }
    }
  }
  spent.calls += 1;
  if (stop !== 'end_turn') throw new Error(`the model stopped early (${stop})`);
  const answer = JSON.parse(text);
  return schema === SCHEMA ? answer.texts : answer;
}

// ---- one language -------------------------------------------------------------------------------------------------

// A few fixed texts sent along with every request, so the same thing gets the same word in every run.
const GLOSSARY = ['tabs.decks', 'tabs.review', 'tabs.profile', 'review.action.gotIt', 'review.action.hard', 'review.action.tooEasy', 'common.words_other', 'common.continue', 'review.card.useIt', 'review.round.undo'];

async function translate(language, redo) {
  const { code, plural } = language;
  const table = tableOf(code);
  const made = madeFrom[code] ?? {};
  const needed = neededKeys(en, plural);
  for (const key of Object.keys(table)) if (!needed.includes(key)) delete table[key]; // a key English no longer has
  for (const key of Object.keys(made)) if (!needed.includes(key)) delete made[key];

  const current = (key) => mark(sourceOf(key, en) ?? '');
  const again = (key) => redo.some((start) => key === start || key.startsWith(start));
  let todo = [];
  for (const key of needed) {
    if (copied(key)) {
      table[key] = en[key];
      made[key] = current(key);
    } else if (table[key] === undefined || made[key] !== current(key) || again(key)) todo.push(key);
  }
  // A count is translated as a whole: one changed form asks for all of them.
  const bases = new Set(todo.map((key) => pluralBase(key, en)).filter(Boolean));
  todo = needed.filter((key) => !copied(key) && (todo.includes(key) || bases.has(pluralBase(key, en))));

  let problems = [];
  for (let round = 1; todo.length && round <= 3; round++) {
    const answers = {};
    for (let i = 0; i < todo.length; i += MAX_KEYS) {
      const part = todo.slice(i, i + MAX_KEYS);
      const known = Object.fromEntries(GLOSSARY.filter((key) => !part.includes(key) && (answers[key] ?? table[key])).map((key) => [en[key], answers[key] ?? table[key]]));
      for (const { key, text } of await ask(prompt(language, itemsFor(language, part), known, problems.filter((p) => part.includes(p.key))))) if (part.includes(key)) answers[key] = text;
    }
    // Keep what passes the rules; ask again for what does not.
    const draft = { ...table, ...answers };
    problems = checkTable(en, draft, plural, undefined, code).filter((p) => todo.includes(p.key));
    const bad = new Set(problems.map((p) => p.key));
    for (const key of todo) {
      if (bad.has(key) || answers[key] === undefined) continue;
      table[key] = answers[key];
      made[key] = current(key);
    }
    todo = todo.filter((key) => bad.has(key) || answers[key] === undefined);
    if (todo.length) console.log(`${code}: ${todo.length} texts to ask again (round ${round})`);
  }

  write(localeFile(code), Object.fromEntries(needed.filter((key) => table[key] !== undefined).map((key) => [key, table[key]])));
  madeFrom[code] = Object.fromEntries(needed.filter((key) => made[key] !== undefined).map((key) => [key, made[key]]));
  return problems.concat(todo.filter((key) => !problems.some((p) => p.key === key)).map((key) => ({ key, problem: 'is missing' })));
}


// ---- an approved language: the reviewed pipeline (b20-language-guess) ----------------------------------------------

const REVIEWED_SYSTEM = `You translate the texts of Lockwords, a phone app for learning the words of a new language with flashcards.
Kai is the app's friendly character, a little sprout in a pot, who chats with the learner. The learner reads the app in their own language.

How to write:
- Write as a native speaker of the language writes to a friend in a chat: natural, casual, warm and friendly. It must not sound translated. Never stiff, formal or bookish; no slang that would date fast.
- Say what the English says, in the words a native speaker would really use on that screen. Change the sentence shape freely; keep the meaning.
- Speak to one learner, with the informal "you" where the language has one, the way the best phone apps in that language do.
- Serious texts (deleting the account, privacy, errors) stay clear and calm, in the same friendly voice.
- A button, tab, label, chip or stamp must be SHORT: there is very little room. Aim for the length of the English text. Never explain.
- Keep every {slot} exactly as it is (same name, same braces). A slot is replaced by a number, a name or a word. Put it where it reads naturally.
- Keep the names "Lockwords" and "Kai" in Latin letters, unchanged.
- Keep line breaks (\\n), emoji, and **bold marks** where the English text has them (the same number of ** marks). Keep signs such as ·, ↓, ~ and … Use the language's own quote marks and punctuation.
- Use the same word for the same thing everywhere: "word", "deck", "Practice", "My plan", "plan", "lock screen", "Got it", "Hard", "Too easy". The texts already made are given: follow them. For phone terms (lock screen, home screen, widget, Settings, Done) use the words iOS itself uses in that language.
- A text with "count": give one text for each key in "answer_keys". The key ends in the plural form it is for (zero, one, two, few, many, other), by the Unicode plural rules of the language. Use {count} for the number in every form; only the forms "zero", "one" and "two" may spell the number as a word.
- "notes" say where the text is shown and what a short text means there; "screen" describes the whole screen. Read them first.
- Numbers: always write Western digits (0-9), also in Persian, Arabic and Urdu. The app fills the {slots} with Western digits, and one screen must not mix two kinds.
- When a text names a button of the app (for example "Tap Undo"), use the exact text of that button.
- Kai's chat lines (keys "kai.script.…") are Kai speaking in a chat bubble; a "chip" is a short answer the learner taps, written as the learner speaking.

Answer with one text for every key you were given, and nothing else.`;

const CHECK_SYSTEM = `You are a native speaker and a careful editor. You check the translation of the texts of Lockwords, a phone app for learning the words of a new language with flashcards. Kai is the app's friendly character who chats with the learner.
For each text you get the English, where it is shown (notes, screen) and the translation. Read it as a native reader of the app would.
Answer "ok" when it is right and sounds natural. Answer "fix" with a better text when it has a real problem: a wrong meaning, a word that does not fit that place on the screen, a stiff, formal or translated-sounding phrase, the formal "you", a wrong form for a plural, a text much longer than the room it has, or a word that differs from the same thing elsewhere in the app. Give the reason in one short English sentence. Do not fix taste alone: when two ways are both natural, answer "ok". Answer "unsure" only when you cannot tell what the English means.
A fixed text must keep every {slot}, line break (\\n), emoji and ** bold mark of the English, the names Lockwords and Kai, and Western digits (0-9).`;

const CHECK_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['checks'],
  properties: { checks: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['key', 'verdict', 'text', 'reason'], properties: { key: { type: 'string' }, verdict: { type: 'string', enum: ['ok', 'fix', 'unsure'] }, text: { type: 'string' }, reason: { type: 'string' } } } } },
};

// One call to the WRITER (OpenAI Responses API, strongest effort, a JSON schema).
async function askWriter(system, user, attempt = 1) {
  let res;
  try {
    res = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { authorization: `Bearer ${keyOf('OPENAI_API_KEY')}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: WRITER, instructions: system, input: user, max_output_tokens: 64000, reasoning: { effort: 'high' }, text: { format: { type: 'json_schema', name: 'texts', schema: SCHEMA, strict: true } } }),
      signal: AbortSignal.timeout(15 * 60 * 1000),
    });
  } catch (error) {
    if (attempt <= 3) return askWriter(system, user, attempt + 1);
    throw error;
  }
  if (!res.ok) {
    const retry = (res.status === 429 && !(await res.clone().text()).includes('insufficient_quota')) || res.status >= 500;
    if (retry && attempt <= 5) {
      await sleep(attempt * 15000);
      return askWriter(system, user, attempt + 1);
    }
    throw new Error(`${WRITER} answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const body = await res.json();
  openaiSpent.input += body.usage?.input_tokens ?? 0;
  openaiSpent.output += body.usage?.output_tokens ?? 0;
  openaiSpent.calls += 1;
  if (body.status !== 'completed') throw new Error(`${WRITER} stopped early (${body.status}, ${body.incomplete_details?.reason ?? ''})`);
  const text = body.output_text ?? (body.output ?? []).flatMap((o) => o.content ?? []).filter((c) => c.type === 'output_text').map((c) => c.text).join('');
  return JSON.parse(text).texts;
}

const kaiKey = (key) => `kai.script.${key}`;
const isKai = (id) => id.startsWith('kai.script.');

// The items of one screen. App texts as before (a count with every plural form); Kai's lines as "kai.script.<key>".
function reviewedItems(language, keys) {
  return keys.map((id) => {
    if (isKai(id)) return { key: id, english: kaiEn[id.slice(11)], notes: notesFor(id, notes) };
    const base = pluralBase(id, en);
    if (base === null) return { key: id, english: en[id], notes: notesFor(id, notes) };
    return { count: true, english_one: en[`${base}_one`], english_other: en[`${base}_other`], answer_keys: language.plural.map((form) => `${base}_${form}`), notes: notesFor(base, notes) };
  });
}
const answerKeysOf = (language, item) => item.answer_keys ?? [item.key];

function reviewedPrompt(language, screen, items, known, problems) {
  const parts = [`Translate these texts of the app into ${language.name} (${language.native}).`];
  if (language.style) parts.push(`For ${language.name}: ${language.style}`);
  parts.push(`The whole app in English, for context (do not translate this part):\n${JSON.stringify(en)}`);
  if (screen === 'kai.script') parts.push(`Kai's fixed chat lines in English, for context:\n${JSON.stringify(kaiEn)}`);
  if (Object.keys(known).length) parts.push(`The texts already made in ${language.name}. Use the same words for the same things:\n${JSON.stringify(known)}`);
  parts.push(`The screen of these texts (${screen}): ${screens[screen] ?? ''}`);
  if (problems?.length) parts.push(`Your last answer had these problems. Fix them:\n${problems.map((p) => `- ${p.key} ${p.problem}`).join('\n')}`);
  parts.push(`The texts:\n${JSON.stringify(items, null, 1)}`);
  return parts.join('\n\n');
}

function checkPrompt(language, screen, rows, known) {
  return [
    `The language: ${language.name} (${language.native}).${language.style ? ` Its style: ${language.style}` : ''}`,
    `Texts of the app already in ${language.name}, for the same words for the same things:\n${JSON.stringify(known)}`,
    `The screen (${screen}): ${screens[screen] ?? ''}`,
    `Check these translations:\n${JSON.stringify(rows, null, 1)}`,
  ].join('\n\n');
}

// The rule problem of one line, or null: app texts by the rules of check.ts, Kai's lines by the server's rule.
function ruleProblem(code, _plural, id, text) {
  if (isKai(id)) return kaiLineProblem(kaiEn[id.slice(11)], text);
  return lineProblem(en, id, text, code);
}

// One screen: the writer writes (rule problems asked again, up to 3 rounds), then the checker reads every line.
async function reviewedScreen(language, screen, ids, known, log) {
  const { code, plural } = language;
  const items = reviewedItems(language, ids);
  const wanted = items.flatMap((item) => answerKeysOf(language, item));
  const written = {};
  let todo = items;
  let problems = [];
  for (let round = 1; todo.length && round <= 3; round++) {
    for (const { key, text } of await askWriter(REVIEWED_SYSTEM, reviewedPrompt(language, screen, todo, known(), problems))) if (wanted.includes(key)) written[key] = text;
    problems = wanted.filter((id) => written[id] !== undefined).map((id) => ({ key: id, problem: ruleProblem(code, plural, id, written[id]) })).filter((p) => p.problem);
    const bad = new Set([...problems.map((p) => p.key), ...wanted.filter((id) => written[id] === undefined)]);
    for (const id of bad) delete written[id];
    todo = items.filter((item) => answerKeysOf(language, item).some((id) => bad.has(id)));
  }
  // The checker reads the whole screen.
  const rows = Object.keys(written).map((id) => {
    const base = isKai(id) ? null : pluralBase(id, en);
    return { key: id, english: isKai(id) ? kaiEn[id.slice(11)] : base === null ? en[id] : `${en[`${base}_one`]} / ${en[`${base}_other`]} (plural form: ${id.slice(base.length + 1)})`, notes: notesFor(base ?? id, notes), translation: written[id] };
  });
  const final = { ...written };
  if (rows.length) {
    const { checks } = await ask(checkPrompt(language, screen, rows, known()), 1, CHECK_SYSTEM, CHECK_SCHEMA);
    for (const check of checks) {
      if (!(check.key in written)) continue;
      if (check.verdict === 'fix' && check.text && check.text !== written[check.key]) {
        const problem = ruleProblem(code, plural, check.key, check.text);
        if (problem) log.push({ key: check.key, kind: 'fix refused', before: written[check.key], after: check.text, reason: `${check.reason} The fix broke a rule: ${problem}` });
        else {
          final[check.key] = check.text;
          log.push({ key: check.key, kind: 'fixed', before: written[check.key], after: check.text, reason: check.reason });
        }
      } else if (check.verdict === 'unsure') log.push({ key: check.key, kind: 'unsure', before: written[check.key], after: written[check.key], reason: check.reason });
    }
  }
  return { texts: final, missing: wanted.filter((id) => final[id] === undefined) };
}

// What an approved language needs: app keys (missing, changed, asked again) and Kai's lines (missing or changed).
function reviewedTodo(language, redo, redoAll) {
  const { code, plural } = language;
  const table = tableOf(code);
  const made = madeFrom[code] ?? {};
  const kaiMade = madeFrom[`kai.${code}`] ?? {};
  const kaiTable = existsSync(kaiFile(code)) ? read(kaiFile(code)) : {};
  const needed = neededKeys(en, plural);
  const current = (key) => mark(sourceOf(key, en) ?? '');
  const again = (key) => redoAll || redo.some((start) => key === start || key.startsWith(start));
  const hamid = pinned[code] ?? {};
  let app = needed.filter((key) => !copied(key) && !(key in hamid) && (table[key] === undefined || made[key] !== current(key) || again(key)));
  const bases = new Set(app.map((key) => pluralBase(key, en)).filter(Boolean));
  app = needed.filter((key) => !copied(key) && !(key in hamid) && (app.includes(key) || bases.has(pluralBase(key, en))));
  const kai = Object.keys(kaiEn).filter((key) => kaiTable[key] === undefined || kaiMade[key] !== mark(kaiEn[key]) || again(kaiKey(key))).map(kaiKey);
  // One request per plural base: keep the "_other" key as the item's id.
  const ids = [...new Set(app.map((key) => { const base = pluralBase(key, en); return base === null ? key : `${base}_other`; }))];
  return { app, ids, kai, table, made, kaiTable, kaiMade, needed, current, hamid };
}

function byScreen(ids) {
  const groups = new Map();
  for (const id of ids) {
    const screen = isKai(id) ? 'kai.script' : screenOf(pluralBase(id, en) ?? id, screens) ?? 'common';
    if (!groups.has(screen)) groups.set(screen, []);
    groups.get(screen).push(id);
  }
  // Shared words first (tabs, buttons, Practice), so later screens follow them.
  const first = ['tabs', 'common', 'review', 'decks'];
  return [...groups.entries()].sort(([a], [b]) => (first.indexOf(a) + 1 || 99) - (first.indexOf(b) + 1 || 99));
}

async function translateReviewed(language, redo, redoAll, dry) {
  const { code } = language;
  const work = reviewedTodo(language, redo, redoAll);
  const groups = byScreen([...work.ids, ...work.kai]);
  const answers = {};
  const known = () => {
    const done = { ...Object.fromEntries(Object.entries(work.table).filter(([key]) => !work.app.includes(key))), ...work.hamid, ...answers };
    return Object.fromEntries(Object.entries(done).filter(([key]) => !isKai(key)).map(([key, text]) => [en[key] ?? key, text]));
  };
  if (dry) {
    for (const [screen, ids] of groups) {
      const prompt = reviewedPrompt(language, screen, reviewedItems(language, ids), known(), []);
      console.log(`${code} · ${screen}: ${ids.length} texts, a prompt of ${prompt.length} letters (writer ${WRITER}, then checker ${CHECKER})`);
    }
    console.log(`${code}: ${groups.length} requests, ${work.app.length} app texts and ${work.kai.length} Kai lines. Dry run: no model call, nothing written.`);
    return [];
  }
  const log = [];
  const missing = [];
  // The shared screens one by one, then the rest four at a time; each sees what is made so far.
  const queue = [...groups];
  const runOne = async ([screen, ids]) => {
    const { texts, missing: lost } = await reviewedScreen(language, screen, ids, known, log);
    Object.assign(answers, texts);
    missing.push(...lost);
    console.log(`${code} · ${screen}: ${Object.keys(texts).length} texts${lost.length ? `, ${lost.length} missing` : ''}`);
  };
  while (queue.length && ['tabs', 'common', 'review'].includes(queue[0][0])) await runOne(queue.shift());
  await Promise.all(Array.from({ length: 4 }, async () => { for (let next = queue.shift(); next; next = queue.shift()) await runOne(next); }));

  // Write: app texts (Hamid's lines always as he wrote them), Kai's lines, the marks.
  const { table, made, kaiTable, kaiMade, needed, current } = work;
  for (const key of needed) {
    if (copied(key)) { table[key] = en[key]; made[key] = current(key); }
    else if (key in work.hamid) { table[key] = work.hamid[key]; made[key] = current(key); }
    else if (answers[key] !== undefined) { table[key] = answers[key]; made[key] = current(key); }
  }
  write(localeFile(code), Object.fromEntries(needed.filter((key) => table[key] !== undefined).map((key) => [key, table[key]])));
  madeFrom[code] = Object.fromEntries(needed.filter((key) => made[key] !== undefined).map((key) => [key, made[key]]));
  for (const key of Object.keys(kaiEn)) {
    const text = answers[kaiKey(key)];
    if (text !== undefined) { kaiTable[key] = text; kaiMade[key] = mark(kaiEn[key]); }
  }
  if (work.kai.length) write(kaiFile(code), Object.fromEntries(Object.keys(kaiEn).filter((key) => kaiTable[key] !== undefined).map((key) => [key, kaiTable[key]])));
  madeFrom[`kai.${code}`] = Object.fromEntries(Object.keys(kaiEn).filter((key) => kaiMade[key] !== undefined).map((key) => [key, kaiMade[key]]));
  writeReview(language, log, work);
  const problems = checkTable(en, table, language.plural, undefined, code).concat(pinnedProblems(code, table, pinned));
  return problems.concat(missing.filter((id) => !problems.some((p) => p.key === id)).map((id) => ({ key: id, problem: 'is missing (the writer gave no good text)' })));
}

// scripts/i18n/review-<code>.md: every line the checker changed, refused or was unsure about, for Hamid. One section per
// run, the newest first.
function writeReview(language, log, work) {
  const quote = (text) => (text ?? '').replace(/\n/g, ' ⏎ ').replace(/\|/g, '\\|');
  const english = (id) => (isKai(id) ? kaiEn[id.slice(11)] : sourceOf(id, en) ?? '');
  const lines = [
    `## Run of ${new Date().toISOString().slice(0, 10)}`,
    '',
    `Written by \`${WRITER}\`, checked by \`${CHECKER}\` (scripts/translate.mjs). ${work.app.length} app texts and ${work.kai.length} of Kai's lines were made in this run. Hamid's own lines (pinned) were not touched.`,
    '',
    `- Fixed by the checker: ${log.filter((l) => l.kind === 'fixed').length}`,
    `- Fixes refused (they broke a rule, the writer's line stays): ${log.filter((l) => l.kind === 'fix refused').length}`,
    `- The checker was unsure (the writer's line stays): ${log.filter((l) => l.kind === 'unsure').length}`,
    '',
    '| key | English | before | after | why |',
    '| --- | --- | --- | --- | --- |',
    ...log.sort((a, b) => a.key.localeCompare(b.key)).map((l) => `| ${l.kind === 'fixed' ? '' : `**${l.kind}** `}\`${l.key}\` | ${quote(english(l.key))} | ${quote(l.before)} | ${quote(l.after)} | ${quote(l.reason)} |`),
    '',
  ];
  // The newest run on top; the older runs stay under it.
  const file = join(here, `i18n/review-${language.code}.md`);
  const title = `# Review of the ${language.name} texts`;
  const older = existsSync(file) ? readFileSync(file, 'utf8').split('\n').slice(1).join('\n').trim() : '';
  writeFileSync(file, `${title}\n\n${lines.join('\n').trim()}\n${older ? `\n${older}\n` : ''}`);
}

// ---- start --------------------------------------------------------------------------------------------------------

const args = process.argv.slice(2);
const redo = [];
const codes = [];
let checkOnly = false;
let redoAll = false;
let dry = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--check') checkOnly = true;
  else if (args[i] === '--redo') redo.push(args[++i]);
  else if (args[i] === '--redo-all') redoAll = true;
  else if (args[i] === '--dry') dry = true;
  else if (args[i] !== '--all') codes.push(args[i]);
}
const chosen = codes.length ? codes.map((code) => languages.find((l) => l.code === code) ?? (console.error(`No language "${code}" in src/i18n/languages.json.`), process.exit(1))) : languages;

let failed = 0;
const report = (code, problems) => {
  failed += problems.length;
  for (const p of problems) console.log(`${code}: ${p.key} ${p.problem}`);
};

if (checkOnly) {
  report('en', missingNotes(en, notes));
  report('kai', missingNotes(Object.fromEntries(Object.keys(kaiEn).map((key) => [kaiKey(key), kaiEn[key]])), notes));
  for (const { code, plural } of chosen) {
    report(code, checkTable(en, tableOf(code), plural, madeFrom[code] ?? {}, code).concat(pinnedProblems(code, tableOf(code), pinned)));
    if (approved.includes(code)) {
      const lines = existsSync(kaiFile(code)) ? read(kaiFile(code)) : {};
      report(`kai ${code}`, Object.keys(kaiEn).flatMap((key) => { const problem = lines[key] === undefined ? 'is missing' : kaiLineProblem(kaiEn[key], lines[key]); return problem ? [{ key, problem }] : []; }));
    }
  }
  console.log(failed ? `\n${failed} problems. Run: npm run i18n:translate` : `All ${chosen.length} language files are complete.`);
} else if (dry) {
  for (const language of chosen) if (approved.includes(language.code)) await translateReviewed(language, redo, redoAll, true);
  else console.log(`${language.code}: not approved, the old way (${MODEL} alone); --dry prints only approved languages.`);
} else {
  // Credit first (approved languages with work): with no credit, stop before any model call and write nothing.
  const reviewed = chosen.filter((language) => approved.includes(language.code));
  const hasWork = reviewed.some((language) => { const w = reviewedTodo(language, redo, redoAll); return w.app.length + w.kai.length > 0; });
  if (hasWork) {
    const credit = await creditCheck(keyOf('OPENAI_API_KEY'));
    console.log(credit.message);
    if (!credit.ok) process.exit(2);
  }
  const queue = [...chosen];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let language = queue.shift(); language; language = queue.shift()) {
        try {
          const before = spent.calls;
          report(language.code, approved.includes(language.code) ? await translateReviewed(language, redo, redoAll, false) : await translate(language, redoAll ? [''] : redo));
          console.log(`${language.code}: done${spent.calls === before ? ' (nothing to translate)' : ''}`);
        } catch (error) {
          failed += 1;
          console.log(`${language.code}: failed, ${error.message}`);
        }
        write(madeFromFile, madeFrom);
      }
    }),
  );
  writeFileSync(join(here, '../../../docs/app-texts.csv'), appTextsFromRepo(join(here, '..')));
  console.log('docs/app-texts.csv written.');
  const cost = (spent.input * PRICE.input + spent.output * PRICE.output) / 1e6;
  const writerCost = (openaiSpent.input * PRICE.input + openaiSpent.output * PRICE.output) / 1e6;
  console.log(`\n${spent.calls} ${MODEL} calls, ${spent.input} tokens in, ${spent.output} tokens out: about $${cost.toFixed(2)}.`);
  if (openaiSpent.calls) console.log(`${openaiSpent.calls} ${WRITER} calls, ${openaiSpent.input} tokens in, ${openaiSpent.output} tokens out: about $${writerCost.toFixed(2)}. In all: about $${(cost + writerCost).toFixed(2)}.`);
  if (failed) console.log(`${failed} problems are left. Run the script again, or fix the text by hand and run: npm run i18n:check`);
}
process.exit(failed ? 1 : 0);
