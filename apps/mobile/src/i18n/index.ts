import { useSyncExternalStore } from 'react';

import en from './en.json';

// Every text the app itself shows (buttons, labels, questions) lives in en.json under a key.
// Screens read it with t('key') or, in a component, with the t from useT().
// Texts from the server (Kai's lines, words, meanings) are not here.

type English = typeof en;
type RawKey = keyof English;
type PluralForm = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';
// A text with a plural has the keys "name_one" and "name_other"; code asks for "name" with { count }.
type PluralKey = RawKey extends infer K ? (K extends `${infer Base}_other` ? Base : never) : never;
type PluralPart = `${PluralKey}_${PluralForm}`;

export type TextKey = Exclude<RawKey, PluralPart> | PluralKey;
export type TextVars = Record<string, string | number>;
// Another language's file: any of the English keys (a missing key falls back to English), plus its own plural forms.
export type TextTable = Partial<Record<RawKey | PluralPart, string>>;
export type Translate = (key: TextKey, vars?: TextVars) => string;

const tables: Record<string, TextTable> = { en };
const RIGHT_TO_LEFT = ['ar', 'fa', 'he', 'ur'];

// "one", "other" and so on for a number, by the language's own rule. English's rule when the phone has no Intl.PluralRules.
function pluralForm(language: string, count: number): PluralForm {
  try {
    return new Intl.PluralRules(language).select(count) as PluralForm;
  } catch {
    return count === 1 ? 'one' : 'other';
  }
}

function find(language: string, key: string, vars?: TextVars): string {
  const count = vars?.count;
  for (const code of language === 'en' ? ['en'] : [language, 'en']) {
    const table = tables[code] as Record<string, string | undefined> | undefined;
    if (!table) continue;
    if (typeof count === 'number') {
      const text = table[`${key}_${pluralForm(code, count)}`] ?? table[`${key}_other`];
      if (text !== undefined) return text;
    }
    const text = table[key];
    if (text !== undefined) return text;
  }
  return key;
}

// "{name}" in a text is replaced by vars.name. A slot with no value stays as it is, so the mistake is seen.
const fill = (text: string, vars?: TextVars) => (vars ? text.replace(/\{(\w+)\}/g, (slot, name: string) => (name in vars ? String(vars[name]) : slot)) : text);

const translator =
  (language: string): Translate =>
  (key, vars) =>
    fill(find(language, key, vars), vars);

// The one place that knows the app's language. English until the translation stream turns others on.
let language = 'en';
let current = translator(language);
const listeners = new Set<() => void>();

export const getLanguage = () => language;

// Adds or replaces a language's texts (for example the content of es.json). Missing keys fall back to English.
export function addLanguage(code: string, table: TextTable) {
  tables[code] = table;
  if (code === language) setLanguage(code);
}

// Switches the app's language while it runs. Every component that uses useT() draws again.
export function setLanguage(code: string) {
  language = code;
  current = translator(code);
  listeners.forEach((listener) => listener());
}

// Right-to-left languages only get right-aligned text in this version (docs/product.md 7.6). Layouts are not mirrored.
export const isRightToLeft = (code = language) => RIGHT_TO_LEFT.includes(code.split('-')[0]);

// For code outside components (helpers, pop-ups). It reads the language at the time of the call.
export const t: Translate = (key, vars) => current(key, vars);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const snapshot = () => current;

// For components: const t = useT(). The t it gives is a new function after a language change, so the component draws again.
export const useT = (): Translate => useSyncExternalStore(subscribe, snapshot, snapshot);
