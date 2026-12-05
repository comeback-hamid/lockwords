import { expect, test } from 'vitest';

import { checkSkeleton } from '../../src/plan/check.js';
import { checkLevel, rankOf, tooCommon, type LevelJudge } from '../../src/plan/level.js';
import { levelCode, templateIds, type SkeletonDeck } from '../../src/plan/template.js';

// Round 3 part A: the words fit the learner's level (docs/v2/round-3.md).

// The cause (2026-12-05): a learner who said "advanced" left page B of the word test empty. The test then ended with
// about 950 words (A1), and the test's level always won, so the plan was the A1 → A2 template ("think", "go", "know").
test('a word test far below the self-rating is a slip: the self-rating is used', () => {
  expect(levelCode({ level: 'advanced', cefr: 'A1' })).toBe('b2');
  expect(levelCode({ level: 'advanced', cefr: 'A2' })).toBe('b2');
  expect(templateIds({ level: 'advanced', cefr: 'A1', learningLanguage: 'en', goal: 'brain' })).toEqual(['en-b2-c1']);
  expect(levelCode({ level: 'intermediate', cefr: 'A1' })).toBe('b1');
});

test('a word test one level below the self-rating, or above it, still wins', () => {
  expect(levelCode({ level: 'advanced', cefr: 'B1' })).toBe('b1');
  expect(levelCode({ level: 'intermediate', cefr: 'A2' })).toBe('a2');
  expect(levelCode({ level: 'intermediate', cefr: 'C1' })).toBe('c1');
  expect(levelCode({ level: 'beginner', cefr: 'B1' })).toBe('b1');
  expect(levelCode({ level: 'some_basics', cefr: 'A1' })).toBe('a1');
});

test('frequency rank: single words only, simple forms count, articles and "to" are left out', () => {
  expect(rankOf('think')).toBeLessThan(100);
  expect(rankOf('to think')).toBe(rankOf('think'));
  expect(rankOf('the house')).toBe(rankOf('house'));
  expect(rankOf('decisions')).toBe(rankOf('decision'));
  expect(rankOf('make a reservation')).toBeNull();
  expect(rankOf('conscientious')).toBeNull();
  // A word of its own is not its stem: "willing" is not "will", "namely" is not "name".
  expect(rankOf('willing')).toBeGreaterThan(rankOf('will')!);
  expect(rankOf('namely')).not.toBe(rankOf('name'));
});

test('too common: never for beginners, the top 2,000 from B2 up', () => {
  expect(tooCommon('think', 'a1')).toBe(false);
  expect(tooCommon('think', 'b2')).toBe(true);
  expect(tooCommon('think', 'c1')).toBe(true);
  expect(tooCommon('river', 'b2')).toBe(true); // about rank 1,100
  expect(tooCommon('deadline', 'c1')).toBe(false);
  expect(tooCommon('meet a deadline', 'c1')).toBe(false); // phrases go to the judge
});

const deck = (title: string, items: string[], spares: string[] = []): SkeletonDeck => ({
  title,
  situation: null,
  items: items.map((text) => ({ text, kind: text.includes(' ') ? 'phrase' : 'word', band: 'at_level' })),
  spares: spares.map((text) => ({ text, kind: 'word' })),
});

test('a too-easy word takes a spare that fits; a spare that is too easy itself is not used', async () => {
  const { decks, report } = await checkLevel([deck('Work talk', ['think', 'meet a deadline', 'conscientious'], ['people', 'scrupulous'])], { language: 'en', from: 'c1' });
  expect(decks[0]!.items.map((i) => i.text)).toEqual(['scrupulous', 'meet a deadline', 'conscientious']);
  expect(decks[0]!.spares).toEqual([]);
  expect(report.swapped).toEqual([{ deck: 'Work talk', from: 'think', to: 'scrupulous' }]);
});

test('the judge marks phrases too easy and offers harder ones; only for the decks asked', async () => {
  const asked: string[] = [];
  const judge: LevelJudge = {
    judge: async ({ deck: d }) => {
      asked.push(d.title);
      return [{ text: 'thank you', replacement: { text: 'much obliged', kind: 'phrase' } }];
    },
  };
  const { decks } = await checkLevel([deck('Mine', ['thank you', 'meet a deadline']), deck('Template', ['thank you', 'touch base'])], { language: 'en', from: 'b2', judge, judged: (_d, at) => at === 0 });
  expect(asked).toEqual(['Mine']);
  expect(decks[0]!.items.map((i) => i.text)).toEqual(['much obliged', 'meet a deadline']);
  expect(decks[1]!.items.map((i) => i.text)).toEqual(['thank you', 'touch base']);
});

test('a judge that fails keeps the frequency step; a beginner is never judged; other languages skip the frequency step', async () => {
  const judge: LevelJudge = { judge: async () => Promise.reject(new Error('slow')) };
  const failed = await checkLevel([deck('D', ['think', 'touch base'], ['leverage'])], { language: 'en', from: 'b2', judge });
  expect(failed.decks[0]!.items.map((i) => i.text)).toEqual(['leverage', 'touch base']);
  expect(failed.report.judgeFailed).toBe(1);

  let called = false;
  const spy: LevelJudge = { judge: async () => ((called = true), []) };
  await checkLevel([deck('D', ['think'])], { language: 'en', from: 'a1', judge: spy });
  expect(called).toBe(false);

  const spanish = await checkLevel([deck('D', ['house', 'casa'])], { language: 'es', from: 'c1' });
  expect(spanish.decks[0]!.items.map((i) => i.text)).toEqual(['house', 'casa']);
});

test('a replacement already in the plan is not used twice', async () => {
  const judge: LevelJudge = { judge: async () => [{ text: 'good', replacement: { text: 'touch base', kind: 'phrase' } }] };
  const { decks } = await checkLevel([deck('D', ['good', 'touch base'])], { language: 'en', from: 'b2', judge });
  expect(decks[0]!.items.map((i) => i.text)).toEqual(['touch base']);
});

test('the code check of a skeleton swaps words that are too common for the level (English)', () => {
  const items = Array.from({ length: 19 }, (_, i) => `rare phrase ${i}`);
  const decks = checkSkeleton([deck('D', ['think', ...items], ['people', 'scrupulous', 'tenacious', 'frugal', 'avert', 'gnaw'])], 'c1', { english: true });
  expect(decks[0]!.items[0]!.text).toBe('scrupulous');
  expect(decks[0]!.items.some((i) => i.text === 'think')).toBe(false);
  expect(decks[0]!.spares!.map((s) => s.text)).toEqual(['tenacious', 'frugal', 'avert', 'gnaw']);
  // Not English: no frequency step.
  expect(checkSkeleton([deck('D', ['think', ...items], ['people', 'a', 'b', 'c', 'd'])], 'c1')[0]!.items[0]!.text).toBe('think');
});

test('a tailored first deck is judged whole before the frequency step: common spares do not make it fail', () => {
  const items = Array.from({ length: 20 }, (_, i) => `rare phrase ${i}`);
  const first = deck('Mine', ['think', ...items], ['people', 'good', 'time', 'scrupulous', 'tenacious']);
  const decks = checkSkeleton([first], 'c1', { strictFirst: true, english: true });
  expect(decks[0]!.items[0]!.text).toBe('scrupulous');
  expect(decks[0]!.spares!.map((s) => s.text)).toEqual(['tenacious']);
});
