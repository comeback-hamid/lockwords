// Translates the app's texts (src/i18n/en.json) into another language with the strongest Claude model.
//
//   npm run i18n:translate            every language: only keys that are missing or whose English text changed
//   npm run i18n:translate -- fa ar   only these languages
//   npm run i18n:translate -- --redo review.tutorial fa   make these keys again (a key or the start of one)
//   npm run i18n:check                no model call: fails when a language file breaks a rule
//
// It needs ANTHROPIC_API_KEY (on Hamid's Mac: ~/.config/lockwords/secrets.env, read here when the variable is not set).
// The rules of a language file are in scripts/i18n/check.ts; where each text is shown is in scripts/i18n/notes.json.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkTable, hasNoWords, mark, neededKeys, pluralBase, sourceOf } from './i18n/check.ts';

const MODEL = 'claude-fable-5-2'; // the strongest Claude model (docs/v2/README.md, "Models")
const PRICE = { input: 8, output: 40 }; // dollars per million tokens
const MAX_KEYS = 150; // per request
const AT_ONCE = 4; // languages at the same time

const here = dirname(fileURLToPath(import.meta.url));
const i18n = join(here, '../src/i18n');
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const write = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

const en = read(join(i18n, 'en.json'));
const languages = read(join(i18n, 'languages.json'));
const { keep, notes } = read(join(here, 'i18n/notes.json'));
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

function apiKey() {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;
  const file = join(homedir(), '.config/lockwords/secrets.env');
  const line = existsSync(file) ? readFileSync(file, 'utf8').split('\n').find((l) => /^(export\s+)?ANTHROPIC_API_KEY=/.test(l)) : undefined;
  const value = line?.slice(line.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '');
  if (!value) throw new Error('ANTHROPIC_API_KEY is not set (and not in ~/.config/lockwords/secrets.env).');
  return value;
}

const spent = { input: 0, output: 0, calls: 0 };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// One streamed call. Streaming, because a long answer would run past the time a plain request may take.
async function ask(user, attempt = 1) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey(), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, max_tokens: 64000, stream: true, system: SYSTEM, messages: [{ role: 'user', content: user }], output_config: { effort: 'high', format: { type: 'json_schema', schema: SCHEMA } } }),
  });
  if (!res.ok) {
    const retry = res.status === 429 || res.status >= 500;
    if (retry && attempt <= 5) {
      await sleep(Number(res.headers.get('retry-after') ?? 0) * 1000 || attempt * 15000);
      return ask(user, attempt + 1);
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
          return ask(user, attempt + 1);
        }
        throw new Error(`the model stopped: ${JSON.stringify(event.error)}`);
      }
    }
  }
  spent.calls += 1;
  if (stop !== 'end_turn') throw new Error(`the model stopped early (${stop})`);
  return JSON.parse(text).texts;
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

// ---- start --------------------------------------------------------------------------------------------------------

const args = process.argv.slice(2);
const redo = [];
const codes = [];
let checkOnly = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--check') checkOnly = true;
  else if (args[i] === '--redo') redo.push(args[++i]);
  else if (args[i] !== '--all') codes.push(args[i]);
}
const chosen = codes.length ? codes.map((code) => languages.find((l) => l.code === code) ?? (console.error(`No language "${code}" in src/i18n/languages.json.`), process.exit(1))) : languages;

let failed = 0;
const report = (code, problems) => {
  failed += problems.length;
  for (const p of problems) console.log(`${code}: ${p.key} ${p.problem}`);
};

if (checkOnly) {
  for (const { code, plural } of chosen) report(code, checkTable(en, tableOf(code), plural, madeFrom[code] ?? {}, code));
  console.log(failed ? `\n${failed} problems. Run: npm run i18n:translate` : `All ${chosen.length} language files are complete.`);
} else {
  const queue = [...chosen];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let language = queue.shift(); language; language = queue.shift()) {
        try {
          const before = spent.calls;
          report(language.code, await translate(language, redo));
          console.log(`${language.code}: done${spent.calls === before ? ' (nothing to translate)' : ''}`);
        } catch (error) {
          failed += 1;
          console.log(`${language.code}: failed, ${error.message}`);
        }
        write(madeFromFile, madeFrom);
      }
    }),
  );
  const cost = (spent.input * PRICE.input + spent.output * PRICE.output) / 1e6;
  console.log(`\n${spent.calls} model calls, ${spent.input} tokens in, ${spent.output} tokens out: about $${cost.toFixed(2)} (${MODEL}).`);
  if (failed) console.log(`${failed} problems are left. Run the script again, or fix the text by hand and run: npm run i18n:check`);
}
process.exit(failed ? 1 : 0);
