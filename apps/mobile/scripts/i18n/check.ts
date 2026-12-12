// The rules one language file must pass. Used by the Jest check (__tests__/i18n-languages.test.ts) and by the
// translation script (scripts/translate.mjs), so this file imports nothing and has plain types only.

export type Table = Record<string, string>;
export type Problem = { key: string; problem: string };

const PLURAL_KEY = /^(.+)_(zero|one|two|few|many|other)$/;
const BRANDS = ['Lockwords', 'Kai'];
// A text this short is a button, a tab or a label: there is little room for it.
const SHORT = 24;

export const slotsOf = (text: string): string[] => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();

// "review.round.left" for "review.round.left_one"; null for a key with no plural form.
export function pluralBase(key: string, en: Table): string | null {
  const base = PLURAL_KEY.exec(key)?.[1];
  return base !== undefined && `${base}_other` in en ? base : null;
}

// The English text a translated key was made from. For a plural form: both English forms.
export function sourceOf(key: string, en: Table): string | undefined {
  const base = pluralBase(key, en) ?? (PLURAL_KEY.test(key) ? PLURAL_KEY.exec(key)![1] : null);
  if (base !== null && `${base}_other` in en) return `${en[`${base}_one`] ?? ''}\n${en[`${base}_other`]}`;
  return en[key];
}

// A short, steady mark of a text (not a secret). The script keeps one per key to see that the English text changed.
export function mark(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// Every key a language's file must have: the English keys, with the language's own plural forms.
export function neededKeys(en: Table, plural: string[]): string[] {
  const keys: string[] = [];
  for (const key of Object.keys(en)) {
    const base = pluralBase(key, en);
    if (base === null) keys.push(key);
    else if (key === `${base}_other`) keys.push(...plural.map((form) => `${base}_${form}`));
  }
  return keys;
}

// A text with no letters outside its slots ("{step}/{total}", "≈") is the same in every language.
export const hasNoWords = (text: string) => !/\p{L}/u.test(text.replace(/\{\w+\}/g, ''));

export function tooLong(english: string, text: string): boolean {
  if (english.length > SHORT) return false;
  return [...text].length > Math.max(english.length * 2, english.length + 10);
}

function checkText(key: string, english: string, text: string, form: string | null): string | null {
  if (text.trim() === '') return 'is empty';
  const want = slotsOf(english);
  const got = slotsOf(text);
  const extra = got.filter((slot) => !want.includes(slot));
  // "one", "zero" and "two" may spell the number as a word ("one word left"), so {count} may be left out there.
  const mayDrop = form === 'zero' || form === 'one' || form === 'two' ? ['{count}'] : [];
  const lost = want.filter((slot) => !got.includes(slot) && !mayDrop.includes(slot));
  if (extra.length || lost.length) return `has other slots than the English text (${[...lost.map((s) => `lost ${s}`), ...extra.map((s) => `new ${s}`)].join(', ')})`;
  if ((english.match(/\n/g) ?? []).length !== (text.match(/\n/g) ?? []).length) return 'has another number of line breaks than the English text';
  for (const brand of BRANDS) if (new RegExp(`\\b${brand}\\b`).test(english) && !text.includes(brand)) return `lost the name "${brand}"`;
  if (tooLong(english, text)) return `is much longer than the English text (${[...text].length} letters for ${english.length})`;
  return null;
}

// Persian speaks to the learner with the informal "you" (تو: می‌خواهی، بزن), never the formal one (شما: می‌خواهید،
// بزنید). Walkthrough 2026-12-08. Found: the word شما, a verb with می‌ and the ending ید (but not آید/اید, "it comes"),
// and the common formal verbs.
const END = '(?=$|[\\s.,،؛؟!?»):])';
const FORMAL_FA = new RegExp(
  `(?:^|[\\s«(])شما${END}|(?:^|[\\s«(])ن?می\u200c?\\S*?[^اآ\\s]ید${END}|(?:^|[\\s«(])(?:خواهید|هستید|دارید|بلدید|بزنید|بکنید|کنید|بروید|بخوانید|ببینید|بدهید|بگیرید|بگذارید|بکشید|بیایید|باشید|بگویید)${END}`,
  'u',
);
export function formalYou(code: string, table: Table): Problem[] {
  if (code !== 'fa') return [];
  return Object.entries(table)
    .filter(([, text]) => FORMAL_FA.test(text))
    .map(([key]) => ({ key, problem: 'uses the formal "you" (شما, -ید): use the informal "you" (تو)' }));
}

// The other languages' own style rules (their `style` in src/i18n/languages.json says the same to the model):
// - Dutch speaks with je and jij, never the formal u or uw;
// - Hebrew never speaks to "you all" (אתם), never writes both genders with a slash (הקש/י), and has no vowel points;
// - Malay says "anda", never awak, kamu or engkau;
// - Traditional Chinese has no Simplified letters (a text that was only half changed) and says 你, never 您.
const SIMPLIFIED = /[们这说词学习设锁画单组计复练简语级继续关闭删记忆进图为发现选择输请还没时间颗种浇连欢试错误确认个张开对难让会来过话读写听声页题测验应该帮码号邮录储档载链网络线击动态换点钟岁历标备觉实际总数变样经长门问车见气爱乐东买卖饭馆吗么给]/u;
const STYLE: Record<string, [RegExp, string][]> = {
  nl: [[/(?<![\p{L}{])(?:u|uw|uzelf)(?![\p{L}}])/iu, 'uses the formal "you" (u, uw): use je, jij, jouw']],
  he: [
    [/(?<!\p{L})(?:אתם|אתן)(?!\p{L})/u, 'uses the plural "you" (אתם): speak to one learner'],
    [/\p{L}\/[יהת](?!\p{L})/u, 'writes both genders with a slash (הקש/י): use a form that fits both, or the masculine'],
    [/[\u0591-\u05C7]/u, 'has vowel points (nikud)'],
  ],
  ms: [[/(?<!\p{L})(?:awak|kamu|engkau|kau)(?!\p{L})/iu, 'uses awak, kamu or engkau: say "anda"']],
  'zh-Hant': [
    [SIMPLIFIED, 'has Simplified Chinese letters: write Traditional Chinese as in Taiwan'],
    [/您/u, 'uses the formal 您: use 你'],
  ],
};
export function styleProblems(code: string, table: Table): Problem[] {
  const problems = formalYou(code, table);
  for (const [key, text] of Object.entries(table)) {
    const hit = STYLE[code]?.find(([rule]) => rule.test(text));
    if (hit) problems.push({ key, problem: hit[1] });
  }
  return problems;
}

// Everything wrong with one language's file. `madeFrom` (key → mark of the English text) is optional: with it,
// a text made from an older English text is a problem too. `code` (optional) adds the language's own rules (`styleProblems`).
export function checkTable(en: Table, table: Table, plural: string[], madeFrom?: Record<string, string>, code?: string): Problem[] {
  const problems: Problem[] = [];
  const needed = neededKeys(en, plural);
  for (const key of needed) {
    const text = table[key];
    if (text === undefined) {
      problems.push({ key, problem: 'is missing' });
      continue;
    }
    const match = PLURAL_KEY.exec(key);
    const base = pluralBase(key, en);
    const english = base !== null ? en[`${base}_other`] : en[key];
    const problem = checkText(key, english, text, base !== null && match ? match[2] : null);
    const formal = code ? styleProblems(code, { [key]: text })[0] : undefined;
    if (problem) problems.push({ key, problem });
    else if (formal) problems.push(formal);
    else if (madeFrom && madeFrom[key] !== mark(sourceOf(key, en) ?? '')) problems.push({ key, problem: 'was made from an older English text' });
  }
  for (const key of Object.keys(table)) if (!needed.includes(key)) problems.push({ key, problem: 'is not a key of en.json (or not a plural form of this language)' });
  return problems;
}

// ---- b20-language-guess (Hamid, 2026-12-12): notes, screens, pinned texts, approved languages, Kai's lines ---------

// The notes of a key, from the widest key prefix to the key itself ("review", "review.action", "review.action.hard").
export function notesFor(key: string, notes: Record<string, string>): string[] {
  const parts = key.split('.');
  return parts.map((_, i) => notes[parts.slice(0, i + 1).join('.')]).filter((note): note is string => !!note);
}

// Every key needs a "where it shows" note of its own (a plural key: one note for its base, "a.left" for "a.left_one").
export function missingNotes(en: Table, notes: Record<string, string>): Problem[] {
  const keys = [...new Set(Object.keys(en).map((key) => pluralBase(key, en) ?? key))];
  return keys.filter((key) => !notes[key]).map((key) => ({ key, problem: 'has no "where it shows" note in scripts/i18n/notes.json' }));
}

// The screen of a key: the longest key prefix with a paragraph in the notes' `screens` map.
export function screenOf(key: string, screens: Record<string, string>): string | null {
  const parts = key.split('.');
  for (let n = parts.length; n > 0; n--) if (screens[parts.slice(0, n).join('.')]) return parts.slice(0, n).join('.');
  return null;
}

// Texts Hamid wrote himself (notes.json `pinned`, by language): a run never changes them, and a change is a problem.
export function pinnedProblems(code: string, table: Table, pinned: Record<string, Record<string, string>>): Problem[] {
  return Object.entries(pinned[code] ?? {})
    .filter(([key, text]) => table[key] !== text)
    .map(([key]) => ({ key, problem: 'is one of Hamid’s own lines (pinned in scripts/i18n/notes.json) and was changed' }));
}

// Languages Hamid approved for the reviewed pipeline (`"approved": true` in src/i18n/languages.json).
export const approvedCodes = (languages: { code: string; approved?: boolean }[]) => languages.filter((l) => l.approved === true).map((l) => l.code);

// One of Kai's fixed lines (apps/server/src/kai/script-texts/<code>.json), by the server's own rule (`goodLine` in
// apps/server/src/kai/script.ts): not empty, at most 200 letters, the same {slots} and the same number of ** marks.
export function kaiLineProblem(english: string, text: string): string | null {
  if (typeof text !== 'string' || text.trim() === '') return 'is empty';
  if (text.length > 200) return `is too long (${text.length} letters, at most 200)`;
  const slots = (t: string) => (t.match(/\{[a-z]+\}/g) ?? []).sort().join(',');
  if (slots(text) !== slots(english)) return `has other slots than the English line (${slots(english) || 'none'})`;
  const bold = (t: string) => (t.match(/\*\*/g) ?? []).length;
  if (bold(text) !== bold(english)) return `has ${bold(text)} bold marks (**) where the English line has ${bold(english)}`;
  return null;
}

// The rule problem of one translated app text, or null (the same rules as checkTable, for one key at a time).
export function lineProblem(en: Table, key: string, text: string, code?: string): string | null {
  const base = pluralBase(key, en);
  const english = base !== null ? en[`${base}_other`] : en[key];
  if (english === undefined) return 'is not a key of en.json';
  const form = base !== null ? (PLURAL_KEY.exec(key)?.[2] ?? null) : null;
  return checkText(key, english, text, form) ?? (code ? (styleProblems(code, { [key]: text })[0]?.problem ?? null) : null);
}
