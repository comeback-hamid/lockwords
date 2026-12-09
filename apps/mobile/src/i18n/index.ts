import { createContext, useContext, useSyncExternalStore } from 'react';

import en from './en.json';
import { locales } from './locales';
import { pluralForm, type PluralForm } from './plural';

// Every text the app itself shows (buttons, labels, questions) lives in en.json under a key.
// Screens read it with t('key') or, in a component, with the t from useT().
// Texts from the server (Kai's lines, words, meanings) are not here.

type English = typeof en;
type RawKey = keyof English;
// A text with a plural has the keys "name_one" and "name_other"; code asks for "name" with { count }.
type PluralKey = RawKey extends infer K ? (K extends `${infer Base}_other` ? Base : never) : never;
type PluralPart = `${PluralKey}_${PluralForm}`;

export type TextKey = Exclude<RawKey, PluralPart> | PluralKey;
export type TextVars = Record<string, string | number>;
// Another language's file: any of the English keys (a missing key falls back to English), plus its own plural forms.
export type TextTable = Partial<Record<RawKey | PluralPart, string>>;
export type Translate = (key: TextKey, vars?: TextVars) => string;

// English, and the 24 languages made ahead of time by scripts/translate.mjs (src/i18n/locales/).
const tables: Record<string, TextTable> = { en, ...locales };
const RIGHT_TO_LEFT = ['ar', 'fa', 'he', 'ur'];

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

// The t of one language, whatever the app's language is. The same function every time for the same language.
const made = new Map<string, Translate>();
export function translatorFor(code: string): Translate {
  if (!made.has(code)) made.set(code, translator(code));
  return made.get(code)!;
}
// A part of a screen in another language than the app: <TextLanguage value="fa">…</TextLanguage>. Inside it useT()
// and useLanguage() give that language. Used by the onboarding chat, where the translation switch picks the language
// of buttons, options and status steps (docs/v2/round-2.md part 1).
const Override = createContext<string | null>(null);
export const TextLanguage = Override.Provider;

// The one place that knows the app's language. Which language it is for a learner: ./app-language.ts.
let language = 'en';
let current = translator(language);
const listeners = new Set<() => void>();

export const getLanguage = () => language;
// True when we have this language's texts.
export const hasLanguage = (code: string) => code in tables;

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
const languageNow = () => language;

// For components: const t = useT(). The t it gives is a new function after a language change, so the component draws again.
export const useT = (): Translate => {
  const code = useContext(Override);
  const app = useSyncExternalStore(subscribe, snapshot, snapshot);
  return code ? translatorFor(code) : app;
};

// For components that need the language itself (the text component, for right-aligned text).
export const useLanguage = (): string => {
  const code = useContext(Override);
  const app = useSyncExternalStore(subscribe, languageNow, languageNow);
  return code ?? app;
};
