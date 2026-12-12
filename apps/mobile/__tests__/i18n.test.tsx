import { act, render, screen } from '@testing-library/react-native';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { Text } from 'react-native';

import { addLanguage, getLanguage, isRightToLeft, setLanguage, t, useT } from '@/i18n';
import en from '@/i18n/en.json';

afterEach(() => setLanguage('en'));

describe('t()', () => {
  it('reads an English text by its key', () => {
    expect(getLanguage()).toBe('en');
    expect(t('common.continue')).toBe('Continue');
  });

  it('fills {name} slots', () => {
    expect(t('onboarding.level.title', { language: 'Spanish' })).toBe('Your Spanish level');
    expect(t('deck.card.wordsMade', { n: 3, total: 10 })).toBe('3 / 10 WORDS');
  });

  it('leaves a slot with no value as it is, so the mistake is seen', () => {
    expect(t('onboarding.level.title')).toBe('Your {language} level');
  });

  it('picks the plural form by count', () => {
    // b20: the end cards' streak line took the place of the round card's (the key the test reads changed).
    expect(t('review.end.streak', { count: 1 })).toBe('1 day in a row');
    expect(t('review.end.streak', { count: 4 })).toBe('4 days in a row');
    expect(t('review.end.streak', { count: 0 })).toBe('0 days in a row');
  });

  it('uses another language when it is set, and English key by key where that language has no text', () => {
    addLanguage('es', { 'common.continue': 'Continuar', 'review.end.streak_one': '{count} día seguido', 'review.end.streak_other': '{count} días seguidos' });
    setLanguage('es');
    expect(t('common.continue')).toBe('Continuar');
    expect(t('review.end.streak', { count: 2 })).toBe('2 días seguidos');
    expect(t('common.back')).toBe('Back');
    expect(t('common.words', { count: 1 })).toBe('1 word');
  });

  it("uses the language's own plural rule", () => {
    addLanguage('ru', { 'common.words_one': '{count} слово', 'common.words_few': '{count} слова', 'common.words_many': '{count} слов', 'common.words_other': '{count} слова' });
    setLanguage('ru');
    expect(t('common.words', { count: 1 })).toBe('1 слово');
    expect(t('common.words', { count: 3 })).toBe('3 слова');
    expect(t('common.words', { count: 5 })).toBe('5 слов');
  });

  it('knows which languages are written right to left', () => {
    expect(isRightToLeft()).toBe(false);
    expect(isRightToLeft('fa')).toBe(true);
    expect(isRightToLeft('ar')).toBe(true);
    expect(isRightToLeft('es')).toBe(false);
    expect(isRightToLeft('he')).toBe(true);
    expect(isRightToLeft('he-IL')).toBe(true);
    for (const code of ['nl', 'ms', 'zh', 'zh-Hant']) expect(isRightToLeft(code)).toBe(false);
  });
});

describe('useT()', () => {
  it('draws the component again when the language changes', async () => {
    const Button = () => <Text>{useT()('common.continue')}</Text>;
    addLanguage('es', { 'common.continue': 'Continuar' });
    await render(<Button />);
    expect(screen.getByText('Continue')).toBeOnTheScreen();
    await act(async () => setLanguage('es'));
    expect(screen.getByText('Continuar')).toBeOnTheScreen();
  });
});

describe('en.json', () => {
  const keys = Object.keys(en);
  const source = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? source(join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [readFileSync(join(dir, f.name), 'utf8')] : []));
  const code = source(join(__dirname, '../src')).join('\n');

  it('has grouped keys and no empty text', () => {
    for (const key of keys) {
      expect(key).toMatch(/^[a-z][A-Za-z]*(\.[a-z][A-Za-z]*)+(_(one|other))?$/);
      expect((en as Record<string, string>)[key]).not.toBe('');
    }
  });

  it('has both forms of every plural', () => {
    for (const key of keys.filter((k) => k.endsWith('_one'))) expect(keys).toContain(key.replace(/_one$/, '_other'));
  });

  it('has no key that the app does not use', () => {
    const unused = keys.map((k) => k.replace(/_(one|other)$/, '')).filter((k) => !code.includes(`'${k}'`));
    expect(unused).toEqual([]);
  });
});
