import { readFileSync } from 'fs';
import { join } from 'path';

import languages from '@/i18n/languages.json';

import { checkTable, formalYou } from '../scripts/i18n/check';

// Walkthrough 2026-12-08 (Sara): Persian must speak to the learner with the informal "you" (تو: می‌خواهی، بزن),
// never the formal one (شما: می‌خواهید، بزنید). The check catches a formal text, so new texts stay informal.
describe('the informal "you" in Persian', () => {
  it('flags the formal "you"', () => {
    expect(formalYou('fa', { a: 'چه می‌خواهید یاد بگیرید؟' })).toEqual([{ key: 'a', problem: expect.stringContaining('formal') }]);
    expect(formalYou('fa', { a: 'شما چند کلمه بلدید.' })).toHaveLength(1);
    expect(formalYou('fa', { a: 'کارت را بزنید.' })).toHaveLength(1);
  });

  it('lets the informal "you" and words that only end like it pass', () => {
    expect(formalYou('fa', { a: 'چه می‌خواهی یاد بگیری؟', b: 'کلمهٔ جدید', c: 'کلمهٔ سخت‌تری می‌آید', d: 'باید تمرین کنی', e: 'کارت را بزن.' })).toEqual([]);
  });

  it('only checks Persian', () => {
    expect(formalYou('es', { a: 'شما' })).toEqual([]);
  });

  it('is part of the file check when the language is given', () => {
    expect(checkTable({ a: 'What do you want?' }, { a: 'چه می‌خواهید؟' }, ['one', 'other'], undefined, 'fa')).toHaveLength(1);
  });

  it('the Persian file uses the informal "you" everywhere', () => {
    const table: Record<string, string> = JSON.parse(readFileSync(join(__dirname, '../src/i18n/locales/fa.json'), 'utf8'));
    expect(formalYou('fa', table)).toEqual([]);
  });

  it('the translation prompt asks for the informal "you" in Persian', () => {
    const fa = languages.find((l) => l.code === 'fa') as { style?: string };
    expect(fa.style).toMatch(/informal/);
    expect(readFileSync(join(__dirname, '../scripts/translate.mjs'), 'utf8')).toMatch(/language\.style/);
  });
});
