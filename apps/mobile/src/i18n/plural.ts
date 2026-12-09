export type PluralForm = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';

// The plural rule of each language we have a file for, for whole numbers (the app only counts things).
// Written out here, from the Unicode plural rules, because the phone's JavaScript engine may not have Intl.PluralRules.
const oneOnly = (n: number): PluralForm => (n === 1 ? 'one' : 'other');
const zeroOrOne = (n: number): PluralForm => (n === 0 || n === 1 ? 'one' : 'other');
const none = (): PluralForm => 'other';

function slavic(n: number): PluralForm {
  const ten = n % 10;
  const hundred = n % 100;
  if (ten === 1 && hundred !== 11) return 'one';
  if (ten >= 2 && ten <= 4 && !(hundred >= 12 && hundred <= 14)) return 'few';
  return 'many';
}
function polish(n: number): PluralForm {
  const ten = n % 10;
  const hundred = n % 100;
  if (n === 1) return 'one';
  if (ten >= 2 && ten <= 4 && !(hundred >= 12 && hundred <= 14)) return 'few';
  return 'many';
}
function arabic(n: number): PluralForm {
  const hundred = n % 100;
  if (n === 0) return 'zero';
  if (n === 1) return 'one';
  if (n === 2) return 'two';
  if (hundred >= 3 && hundred <= 10) return 'few';
  if (hundred >= 11) return 'many';
  return 'other';
}

// Hebrew: one, a form for two (יומיים, "two days"), and one form for every other number.
const hebrew = (n: number): PluralForm => (n === 1 ? 'one' : n === 2 ? 'two' : 'other');

const RULES: Record<string, (n: number) => PluralForm> = {
  en: oneOnly, de: oneOnly, it: oneOnly, es: oneOnly, tr: oneOnly, ur: oneOnly, nl: oneOnly,
  fa: zeroOrOne, hi: zeroOrOne, bn: zeroOrOne, fr: zeroOrOne, pt: zeroOrOne,
  ru: slavic, uk: slavic, pl: polish, ar: arabic, he: hebrew,
  id: none, ms: none, vi: none, th: none, zh: none, ja: none, ko: none, // "zh" is both Simplified and Traditional (zh-Hant)
};

// "one", "few", "other" and so on for a count, by the language's own rule. A language not listed here asks the
// phone (Intl.PluralRules), and gets English's rule when the phone cannot say.
export function pluralForm(language: string, count: number): PluralForm {
  const rule = RULES[language.split('-')[0]];
  const n = Math.abs(count);
  if (rule && Number.isInteger(n)) return rule(n);
  try {
    return new Intl.PluralRules(language).select(count) as PluralForm;
  } catch {
    return oneOnly(n);
  }
}
