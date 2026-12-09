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

// Everything wrong with one language's file. `madeFrom` (key → mark of the English text) is optional: with it,
// a text made from an older English text is a problem too. `code` (optional) adds the language's own rules (`formalYou`).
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
    const formal = code ? formalYou(code, { [key]: text })[0] : undefined;
    if (problem) problems.push({ key, problem });
    else if (formal) problems.push(formal);
    else if (madeFrom && madeFrom[key] !== mark(sourceOf(key, en) ?? '')) problems.push({ key, problem: 'was made from an older English text' });
  }
  for (const key of Object.keys(table)) if (!needed.includes(key)) problems.push({ key, problem: 'is not a key of en.json (or not a plural form of this language)' });
  return problems;
}
