import { expect, test } from 'vitest';

import { checkGapLevel, gapLevelPrompt, type GapJudge } from '../../src/llm/gap-level.js';
import { buildChecks, checksPrompt, fixtureQuickCheckMaker, GAP, gapMorePrompt, moreGap, wantsGapTranslation, type RawCheck } from '../../src/llm/quick-checks.js';
import type { Learner } from '../../src/plan/learner.js';
import { checkOut } from '../../src/review/shapes.js';
import { toCheck } from '../../src/review/store.js';

// Hamid, 2026-12-14 (docs/product.md 7.2): on fill the gap, a learner at A0 or A1 sees the sentence in their own
// language under it, with the gap there too. After the answer the gap fills in both lines. And a fill-the-gap card
// has 3 options when the writer gave two good wrong ones (it had 2: "goodbye, please").
const a1: Learner = { learningLanguage: 'en', nativeLanguage: 'es', level: 'beginner', knownWords: 300, cefr: 'A1', goal: 'travel', goalOther: null, exam: null, wordsPerDay: 10, name: 'Ana', occupation: null, targetDate: null, targetNote: null, firstWords: null };
const a0: Learner = { ...a1, level: 'brand_new', knownWords: null, cefr: 'A1' };
const a2: Learner = { ...a1, level: 'some_basics', knownWords: 900, cefr: 'A2' };
const b1: Learner = { ...a1, level: 'intermediate', knownWords: 2800, cefr: 'B1' };
const card = { word: 'tip', translation: 'la propina' };
const raw: RawCheck = { word: 'tip', gap_sentence: `Leave a 10% ${GAP} for good service.`, gap_answer: 'tip', gap_wrongs: ['door', 'rain'], gap_translation: 'Deja un 10 % de *propina* por el buen servicio.', meaning_wrong: ['la puerta', 'la lluvia'] };
const first = () => 0;
const gapOf = (r: RawCheck | undefined) => buildChecks(card, r, 'native', [], first).find((c) => c.type === 'gap');

test('the translation is asked for only at A0 and A1', () => {
  expect([a0, a1, a2, b1].map(wantsGapTranslation)).toEqual([true, true, false, false]);
  for (const l of [a0, a1]) expect(checksPrompt(l, [{ word: 'tip' }], 'native')).toContain('- gap_translation:');
  for (const l of [a2, b1]) expect(checksPrompt(l, [{ word: 'tip' }], 'native')).not.toContain('gap_translation');
});

test('the translation has the gap too, and the words that fill it are kept apart', () => {
  const gap = gapOf(raw)!;
  expect(gap.translation).toBe(`Deja un 10 % de ${GAP} por el buen servicio.`);
  expect(gap.translationAnswer).toBe('propina');
  expect(gap.translation).not.toContain('propina');
});

test('a translation that is not whole is left out: the check shows as before', () => {
  for (const gap_translation of ['Deja un 10 % de propina.', '*Deja* un 10 % de *propina*.', 'Deja un 10 % de **.', '', null, 5 as never, `Deja un 10 % de ${GAP}.`, `*propina* ${'x'.repeat(300)}`]) {
    const gap = gapOf({ ...raw, gap_translation })!;
    expect(gap.type).toBe('gap');
    expect(gap).not.toHaveProperty('translation');
    expect(gap).not.toHaveProperty('translationAnswer');
  }
});

test('the app gets the translation only for a learner at A0 or A1', () => {
  const gap = gapOf(raw)!;
  const row = { id: 'k', cardId: 'c', createdAt: new Date(0), translation: null, translationAnswer: null, ...gap };
  expect(checkOut(toCheck(row, true), card)).toMatchObject({ translation: `Deja un 10 % de ${GAP} por el buen servicio.`, translationAnswer: 'propina' });
  for (const out of [checkOut(toCheck(row, false), card), checkOut(toCheck(row), card)]) {
    expect(out).not.toHaveProperty('translation');
    expect(out).not.toHaveProperty('translationAnswer');
  }
  // An old check has none: it shows as today.
  expect(checkOut(toCheck({ ...row, translation: null, translationAnswer: null }, true), card)).not.toHaveProperty('translation');
});

test('fill the gap has 3 options when the writer gave two good wrong ones', () => {
  const gap = gapOf(raw)!;
  expect([...gap.options].sort()).toEqual(['door', 'rain', 'tip']);
  expect(gap.options[gap.answer]).toBe('tip');
  expect(checksPrompt(b1, [{ word: 'tip' }], 'native')).toContain('- gap_wrongs: exactly 2 wrong options');
});

// Hamid, 2026-12-14: "Three answers is good. From now on, we have three answers. Always we have three answers."
// It was: with one good wrong option the check had 2 options.
test('a wrong option that is the answer, the word, a double or too long is not used; with one good one there is no gap check (always 3 options)', () => {
  expect([...gapOf({ ...raw, gap_wrongs: ['Tip', 'door', 'door', 'rain'] })!.options].sort()).toEqual(['door', 'rain', 'tip']);
  expect(gapOf({ ...raw, gap_wrongs: ['door', 'x'.repeat(200)] })).toBeUndefined();
  expect(gapOf({ ...raw, gap_wrongs: undefined, gap_wrong: 'door' })).toBeUndefined(); // an answer in the older shape, one wrong option
  expect([...gapOf({ ...raw, gap_wrongs: ['rain'], gap_wrong: 'door' })!.options].sort()).toEqual(['door', 'rain', 'tip']);
  expect(gapOf({ ...raw, gap_wrongs: ['tip'] })).toBeUndefined(); // no good wrong option: no gap check
  expect(gapOf({ ...raw, gap_wrongs: 'door' as never })).toBeUndefined();
});

test('the stand-in writes 3 options, and a translation with a gap for A0 and A1 only', async () => {
  const [low] = await fixtureQuickCheckMaker.checks(a1, [{ word: 'tip' }], 'native');
  const gap = gapOf(low)!;
  expect(gap.options).toHaveLength(3);
  expect(gap.translation).toContain(GAP);
  expect(gap.translationAnswer).toBe('≈ tip');
  const [high] = await fixtureQuickCheckMaker.checks(b1, [{ word: 'tip' }], 'native');
  expect(gapOf(high)).not.toHaveProperty('translation');
});

test('a gap sentence written again by the level judge takes the judge’s translation, or loses the old one', async () => {
  const hard: RawCheck = { ...raw, gap_sentence: `Leave a generous ${GAP} for impeccable service.` };
  const withNew: GapJudge = { check: async (_l, items) => items.map((i) => (i.sentence.includes('impeccable') ? { word: i.word, hardWords: ['impeccable'], sentence: `Leave a ${GAP} here.`, translation: 'Deja una *propina* aquí.' } : { word: i.word, hardWords: [], sentence: '' })) };
  const [fixed] = await checkGapLevel(withNew, a1, [hard]);
  expect(gapOf(fixed)).toMatchObject({ prompt: `Leave a ${GAP} here.`, translation: `Deja una ${GAP} aquí.`, translationAnswer: 'propina' });
  const without: GapJudge = { check: async (_l, items) => items.map((i) => (i.sentence.includes('impeccable') ? { word: i.word, hardWords: ['impeccable'], sentence: `Leave a ${GAP} here.` } : { word: i.word, hardWords: [], sentence: '' })) };
  const [bare] = await checkGapLevel(without, a1, [hard]);
  expect(gapOf(bare)!.prompt).toBe(`Leave a ${GAP} here.`);
  expect(gapOf(bare)).not.toHaveProperty('translation'); // never the translation of the old sentence
  // A sentence that was fine keeps its translation.
  const fine: GapJudge = { check: async (_l, items) => items.map((i) => ({ word: i.word, hardWords: [], sentence: '' })) };
  expect(gapOf((await checkGapLevel(fine, a1, [raw]))[0])!.translationAnswer).toBe('propina');
  expect(gapLevelPrompt(a1, [{ word: 'tip', sentence: raw.gap_sentence! }])).toContain('"translation"');
  expect(gapLevelPrompt(b1, [{ word: 'tip', sentence: raw.gap_sentence! }])).not.toContain('"translation"');
});

// Checks made before 2026-12-14 (scripts/gap-checks-backfill.ts): what is missing is added, the check stays itself.
test('an older check gets a third option; its own options keep their order and the answer stays right', () => {
  const old = { options: ['goodbye', 'please'], answer: 1 };
  for (const rng of [() => 0, () => 0.5, () => 0.99]) {
    const made = moreGap(old, { gap_wrong: 'sorry' }, false, rng)!;
    expect([...made.options].sort()).toEqual(['goodbye', 'please', 'sorry']);
    expect(made.options[made.answer]).toBe('please');
    expect(made.options.filter((o) => o !== 'sorry')).toEqual(['goodbye', 'please']);
    expect(made.translation).toBeNull();
  }
  for (const gap_wrong of ['Please', 'goodbye', '', null, 7, 'x'.repeat(200)]) expect(moreGap(old, { gap_wrong }, false)).toBeNull();
  expect(moreGap({ options: ['a', 'b', 'c'], answer: 0 }, { gap_wrong: 'd' }, false)).toBeNull(); // it has 3 already
});

test('an older check of a learner at A0 or A1 gets its translation; nobody else’s does', async () => {
  const old = { options: ['goodbye', 'please', 'sorry'], answer: 1 };
  const more = { gap_wrong: 'hello', gap_translation: 'Un café, *por favor*.' };
  expect(moreGap(old, more, true)).toEqual({ options: old.options, answer: 1, translation: `Un café, ${GAP}.`, translationAnswer: 'por favor' });
  expect(moreGap(old, more, false)).toBeNull();
  expect(moreGap({ ...old, translation: 'x ______', translationAnswer: 'y' }, more, true)).toBeNull(); // safe to run again
  const item = { word: 'please', sentence: `A coffee, ${GAP}.`, answer: 'please', wrong: ['goodbye'] };
  expect(gapMorePrompt(a1, [item])).toContain('- gap_translation:');
  expect(gapMorePrompt(b1, [item])).not.toContain('gap_translation');
  const [raw1] = await fixtureQuickCheckMaker.gapMore!(a1, [item]);
  expect(moreGap({ options: ['goodbye', 'please'], answer: 1 }, raw1, true)).toMatchObject({ translation: `≈ A coffee, ${GAP}.`, translationAnswer: '≈ please' });
});

// Hamid, 2026-12-14: always three answers. A pick-the-meaning or fill-the-gap check with fewer than 3 options (an old
// row the backfill did not reach) is never shown.
test('always 3 options: a meaning or gap check with fewer is not shown; spell and sentence have none and are shown', async () => {
  const { shownCheck } = await import('../../src/review/store.js');
  expect(shownCheck({ type: 'gap', options: ['a', 'b'] })).toBe(false);
  expect(shownCheck({ type: 'meaning', options: ['a', 'b'] })).toBe(false);
  expect(shownCheck({ type: 'gap', options: ['a', 'b', 'c'] })).toBe(true);
  expect(shownCheck({ type: 'meaning', options: ['a', 'b', 'c'] })).toBe(true);
  expect(shownCheck({ type: 'spell', options: [] })).toBe(true);
  expect(shownCheck({ type: 'sentence', options: [] })).toBe(true);
});

test('every check buildChecks makes has exactly 3 options', () => {
  const made = buildChecks({ word: 'tip', translation: 'انعام' }, { ...raw, meaning_wrong: ['باران', 'در'] }, 'native', ['x', 'y']);
  expect(made.map((c) => c.type).sort()).toEqual(['gap', 'meaning']);
  for (const c of made) expect(c.options).toHaveLength(3);
});
