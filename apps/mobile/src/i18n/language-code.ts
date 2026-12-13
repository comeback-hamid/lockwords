import languages from './languages.json';

// A language's code from any name of it. Its own file so `guess.ts` can use it without a require cycle with
// `app-language.ts` (the dev build warned "Require cycle: guess.ts -> app-language.ts -> guess.ts", b20 check).

export const tidy = (text: string) => text.trim().toLowerCase().replace(/_/g, '-');
const NAMES = new Map<string, string>([['en', 'en'], ['english', 'en']]);
for (const { code, name, native } of languages) for (const known of [code, name, name.replace(/ \(.*\)$/, ''), native]) NAMES.set(tidy(known), code);
// Other names people and phones use. "iw" is the old code for Hebrew that some Android phones still report.
const ALSO: [string, string][] = [['iw', 'he'], ['bahasa malaysia', 'ms'], ['mandarin', 'zh'], ['中文', 'zh'], ['simplified chinese', 'zh'], ['chinese (traditional)', 'zh-Hant'], ['繁体中文', 'zh-Hant'], ['正體中文', 'zh-Hant']];
for (const [known, code] of ALSO) NAMES.set(known, code);

// A Chinese code with more parts says the writing: by its script ("zh-Hant-HK", "zh-Hans-CN") or, with no script,
// by its place (Taiwan, Hong Kong and Macau write Traditional Chinese).
function chineseCode(tag: string): string | null {
  const [language, ...parts] = tag.split('-');
  if (language !== 'zh' || parts.length === 0) return null;
  if (parts.includes('hans')) return 'zh';
  return parts.some((part) => ['hant', 'tw', 'hk', 'mo'].includes(part)) ? 'zh-Hant' : 'zh';
}

// "fa" for "fa", "Persian", "فارسی" or "fa-IR". The profile holds a code for a listed language and the typed name for any other.
export function languageCode(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = tidy(value);
  return NAMES.get(text) ?? chineseCode(text) ?? NAMES.get(text.split('-')[0]) ?? null;
}
