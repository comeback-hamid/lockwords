import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

import { getLanguage, setLanguage, t } from '@/i18n';
import en from '@/i18n/en.json';
import languages from '@/i18n/languages.json';
import { pluralForm } from '@/i18n/plural';

import { checkTable, mark, neededKeys, sourceOf, tooLong } from '../scripts/i18n/check';

const english: Record<string, string> = en;
const sample = { 'a.title': 'Your {language} level', 'a.go': 'Go', 'a.brand': 'Kai is here', 'a.left_one': '{count} word left', 'a.left_other': '{count} words left' };
const good = { 'a.title': 'Tu nivel de {language}', 'a.go': 'Ir', 'a.brand': 'Kai está aquí', 'a.left_one': 'Queda {count} palabra', 'a.left_other': 'Quedan {count} palabras' };
const problems = (table: Record<string, string>, plural = ['one', 'other']) => checkTable(sample, table, plural).map((p) => `${p.key} ${p.problem}`);

describe('the check of a language file', () => {
  it('passes a full file', () => {
    expect(problems(good)).toEqual([]);
  });

  it('names a missing key and a key English does not have', () => {
    const { 'a.go': _, ...rest } = good;
    expect(problems({ ...rest, 'a.old': 'x' })).toEqual(['a.go is missing', expect.stringContaining('a.old is not a key')]);
  });

  it('fails on a lost, a new or a renamed slot', () => {
    expect(problems({ ...good, 'a.title': 'Tu nivel' })[0]).toContain('lost {language}');
    expect(problems({ ...good, 'a.title': 'Tu nivel de {idioma}' })[0]).toContain('new {idioma}');
  });

  it("asks for the language's own plural forms", () => {
    expect(neededKeys(sample, ['one', 'few', 'many', 'other'])).toEqual(['a.title', 'a.go', 'a.brand', 'a.left_one', 'a.left_few', 'a.left_many', 'a.left_other']);
    expect(problems(good, ['one', 'few', 'many', 'other'])).toEqual(['a.left_few is missing', 'a.left_many is missing']);
    // A language with one form only has no "_one" key.
    expect(problems(good, ['other'])[0]).toContain('a.left_one is not a key');
  });

  it('lets the form for one spell the number as a word, and no other form', () => {
    expect(problems({ ...good, 'a.left_one': 'Queda una palabra' })).toEqual([]);
    expect(problems({ ...good, 'a.left_other': 'Quedan palabras' })[0]).toContain('lost {count}');
  });

  it('keeps the names Lockwords and Kai', () => {
    expect(problems({ ...good, 'a.brand': 'کای اینجاست' })[0]).toContain('lost the name "Kai"');
  });

  it('fails on a short label that got much longer, and not on a sentence', () => {
    expect(tooLong('Go', 'Ir')).toBe(false);
    expect(tooLong('Undo', 'Rückgängig machen')).toBe(true);
    expect(tooLong('This is a long sentence that explains something.', 'x'.repeat(200))).toBe(false);
  });

  it('fails on a text made from an older English text', () => {
    const madeFrom = Object.fromEntries(Object.keys(good).map((key) => [key, mark(sourceOf(key, sample) ?? '')]));
    expect(checkTable(sample, good, ['one', 'other'], madeFrom)).toEqual([]);
    expect(checkTable({ ...sample, 'a.go': 'Start' }, good, ['one', 'other'], madeFrom)).toEqual([{ key: 'a.go', problem: 'was made from an older English text' }]);
  });
});

describe('plural rules', () => {
  it.each([
    ['en', { 0: 'other', 1: 'one', 2: 'other' }],
    ['fr', { 0: 'one', 1: 'one', 2: 'other' }],
    ['fa', { 0: 'one', 1: 'one', 5: 'other' }],
    ['ru', { 1: 'one', 3: 'few', 5: 'many', 11: 'many', 21: 'one', 22: 'few', 112: 'many' }],
    ['pl', { 1: 'one', 3: 'few', 5: 'many', 21: 'many', 22: 'few' }],
    ['ar', { 0: 'zero', 1: 'one', 2: 'two', 3: 'few', 10: 'few', 11: 'many', 99: 'many', 100: 'other', 103: 'few' }],
    ['ja', { 1: 'other', 2: 'other' }],
    ['nl', { 0: 'other', 1: 'one', 2: 'other', 21: 'other' }],
    // Hebrew: one, a form for two (יומיים), and one form for every other number (Unicode rules since CLDR 42).
    ['he', { 0: 'other', 1: 'one', 2: 'two', 3: 'other', 10: 'other', 11: 'other', 20: 'other', 100: 'other' }],
    ['ms', { 0: 'other', 1: 'other', 2: 'other' }],
    ['zh-Hant', { 0: 'other', 1: 'other', 2: 'other' }],
  ])('%s', (language, forms) => {
    for (const [count, form] of Object.entries(forms)) expect(`${count} ${pluralForm(language, Number(count))}`).toBe(`${count} ${form}`);
  });

  it('gives only forms the language file has', () => {
    for (const { code, plural } of languages) for (let n = 0; n <= 200; n++) expect(plural).toContain(pluralForm(code, n));
  });
});

describe('the 24 language files', () => {
  const dir = join(__dirname, '../src/i18n/locales');
  const madeFrom: Record<string, Record<string, string>> = JSON.parse(readFileSync(join(__dirname, '../scripts/i18n/made-from.json'), 'utf8'));
  afterEach(() => setLanguage('en'));

  it('are the 24 of docs/product.md 7.6', () => {
    expect(languages.map((l) => l.code)).toEqual(['fa', 'ar', 'tr', 'es', 'pt', 'fr', 'de', 'it', 'ru', 'uk', 'pl', 'hi', 'ur', 'bn', 'id', 'vi', 'th', 'zh', 'ja', 'ko', 'nl', 'he', 'ms', 'zh-Hant']);
  });

  // A failure here after you added or changed a text: run `npm run i18n:translate` (apps/mobile/CLAUDE.md, "How to add a text").
  it.each(languages.map((l) => [l.code, l] as const))('%s has every text, with the right slots', (code, language) => {
    const file = join(dir, `${code}.json`);
    expect(existsSync(file)).toBe(true);
    const table: Record<string, string> = JSON.parse(readFileSync(file, 'utf8'));
    expect(checkTable(english, table, language.plural, madeFrom[code] ?? {}).map((p) => `${p.key} ${p.problem}`)).toEqual([]);
  });

  it('are in the app: a text is shown in each language', () => {
    for (const { code } of languages) {
      setLanguage(code);
      expect(getLanguage()).toBe(code);
      expect(t('common.continue')).not.toBe('Continue');
      expect(t('review.end.streak', { count: 3 })).toContain('3'); // b20: the round card's key is gone
    }
  });
});
