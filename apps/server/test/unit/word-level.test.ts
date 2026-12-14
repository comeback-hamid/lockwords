import { expect, test } from 'vitest';

import { checkSkeleton } from '../../src/plan/check.js';
import { checkLevel, claudeLevelJudge, judgePrompt, rankOf, tooCommon, type LevelJudge } from '../../src/plan/level.js';
import { levelCode, templateIds, type SkeletonDeck } from '../../src/plan/template.js';

// Round 3 part A: the words fit the learner's level (docs/v2/round-3.md).

// The cause (2026-12-05): a learner who said "advanced" left page B of the word test empty. The test then ended with
// about 950 words (A1), and the test's level always won, so the plan was the A1 → A2 template ("think", "go", "know").
// b20-level-fit (Hamid, 2026-12-12) replaced the round-3 rule: a test far from the pick moves the pick one level
// toward it, never more, so the "advanced, page B left empty" learner still gets a plan near their pick.
test('a word test far below the self-rating moves the pick one level down', () => {
  expect(levelCode({ level: 'advanced', cefr: 'A1' })).toBe('b1');
  expect(levelCode({ level: 'advanced', cefr: 'A2' })).toBe('b1');
  expect(templateIds({ level: 'advanced', cefr: 'A1', learningLanguage: 'en', goal: 'brain' })).toEqual(['en-b1-b2']);
  expect(levelCode({ level: 'intermediate', cefr: 'A1' })).toBe('a2');
});

test('a word test one level below the self-rating keeps the pick; a higher test wins (Hamid 2026-12-13)', () => {
  expect(levelCode({ level: 'advanced', cefr: 'B1' })).toBe('b2');
  expect(levelCode({ level: 'intermediate', cefr: 'A2' })).toBe('b1');
  expect(levelCode({ level: 'intermediate', cefr: 'C1' })).toBe('c1');
  expect(levelCode({ level: 'beginner', cefr: 'B1' })).toBe('b1');
  expect(levelCode({ level: 'some_basics', cefr: 'A1' })).toBe('a2');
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

// Hamid, 2026-12-14: the word that comes in for a too-easy word goes to the end of the deck (it took the old word's
// place before), so the learner meets it after the deck's other words.
test('a too-easy word takes a spare that fits, at the end of the deck; a spare that is too easy itself is not used', async () => {
  const { decks, report } = await checkLevel([deck('Work talk', ['think', 'meet a deadline', 'conscientious'], ['people', 'scrupulous'])], { language: 'en', from: 'c1' });
  expect(decks[0]!.items.map((i) => i.text)).toEqual(['meet a deadline', 'conscientious', 'scrupulous']);
  expect(decks[0]!.spares).toEqual([]);
  expect(report.swapped).toEqual([{ deck: 'Work talk', from: 'think', to: 'scrupulous', atEnd: true }]);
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
  expect(decks[0]!.items.map((i) => i.text)).toEqual(['meet a deadline', 'much obliged']); // at the end (2026-12-14)
  expect(decks[1]!.items.map((i) => i.text)).toEqual(['thank you', 'touch base']);
});

test('a judge that fails keeps the frequency step; a beginner is never judged; other languages skip the frequency step', async () => {
  const judge: LevelJudge = { judge: async () => Promise.reject(new Error('slow')) };
  const failed = await checkLevel([deck('D', ['think', 'touch base'], ['leverage'])], { language: 'en', from: 'b2', judge });
  expect(failed.decks[0]!.items.map((i) => i.text)).toEqual(['touch base', 'leverage']); // at the end (2026-12-14)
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
  expect(decks[0]!.items.at(-1)!.text).toBe('scrupulous'); // at the end of the deck (2026-12-14; it was first)
  expect(decks[0]!.items[0]!.text).toBe('rare phrase 0');
  expect(decks[0]!.items.some((i) => i.text === 'think')).toBe(false);
  expect(decks[0]!.spares!.map((s) => s.text)).toEqual(['tenacious', 'frugal', 'avert', 'gnaw']);
  // Not English: no frequency step.
  expect(checkSkeleton([deck('D', ['think', ...items], ['people', 'a', 'b', 'c', 'd'])], 'c1')[0]!.items[0]!.text).toBe('think');
});

test('a tailored first deck is judged whole before the frequency step: common spares do not make it fail', () => {
  const items = Array.from({ length: 20 }, (_, i) => `rare phrase ${i}`);
  const first = deck('Mine', ['think', ...items], ['people', 'good', 'time', 'scrupulous', 'tenacious']);
  const decks = checkSkeleton([first], 'c1', { strictFirst: true, english: true });
  expect(decks[0]!.items.at(-1)!.text).toBe('scrupulous'); // at the end of the deck (2026-12-14; it was first)
  expect(decks[0]!.spares!.map((s) => s.text)).toEqual(['tenacious']);
});

// Hamid, 2026-12-08: content a bit easier in general. The overnight check found a German A2 flat deck with
// "das Dachgeschoss" and "die Wohnfläche": the judge only looked for words that were too easy.
// Rule changed 2026-12-10 (content test, decided for Hamid by the lead session): B2 is checked for too-hard items too.
test('A2, B1 and B2: the judge also lists items that are too hard; C1 and up are asked only about too easy', () => {
  const ask = (from: 'a2' | 'b1' | 'b2' | 'c1') => judgePrompt({ language: 'German', from, knownWords: null, deck: deck('Eine Wohnung finden', ['die Wohnung', 'das Dachgeschoss']) });
  expect(ask('a2')).toMatch(/too hard/);
  expect(ask('b1')).toMatch(/too hard/);
  expect(ask('b2')).toMatch(/too hard/);
  expect(ask('c1')).not.toMatch(/too hard/);
});

// Content test 2026-12-10: a B2 product manager got "remit" and "be in someone's wheelhouse" (C1 items).
test('B2: C1 items like "remit" and "be in someone\'s wheelhouse" are named as too hard, and the judge\'s list is read', async () => {
  const prompt = judgePrompt({ language: 'English', from: 'b2', knownWords: 3500, deck: deck('My Product and Role', ['end user', 'remit', "be in someone's wheelhouse"]) });
  expect(prompt).toMatch(/too hard/);
  expect(prompt).toContain('"remit"');
  expect(prompt).toContain('"be in someone\'s wheelhouse"');
  expect(prompt).toMatch(/C1/);
  // The A2/B1 text ("every week", "a bit easy is better") is not the B2 bar.
  expect(prompt).not.toContain('every week');
  const answer = (async () => new Response(JSON.stringify({ content: [{ type: 'text', text: '{"tooEasy": [], "tooHard": [{"text": "remit", "replacement": {"text": "area of responsibility", "kind": "collocation"}}]}' }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }))) as unknown as typeof fetch;
  const got = await claudeLevelJudge('k', answer).judge({ language: 'English', from: 'b2', knownWords: 3500, deck: deck('D', ['remit']) });
  expect(got).toEqual([{ text: 'remit', replacement: { text: 'area of responsibility', kind: 'collocation' }, way: 'hard' }]);
});

test('a too-hard item takes the judge\'s easier item first, then a spare; it never stays', async () => {
  const judge: LevelJudge = {
    judge: async () => [
      { text: 'das Dachgeschoss', replacement: { text: 'der Balkon', kind: 'word' }, way: 'hard' },
      { text: 'die Wohnfläche', replacement: null, way: 'hard' },
    ],
  };
  const { decks, report } = await checkLevel([deck('Eine Wohnung finden', ['die Wohnung', 'das Dachgeschoss', 'die Wohnfläche'], ['das Zimmer'])], { language: 'de', from: 'a2', judge });
  expect(decks[0]!.items.map((i) => i.text)).toEqual(['die Wohnung', 'der Balkon', 'das Zimmer']);
  expect(report.swapped).toEqual([
    { deck: 'Eine Wohnung finden', from: 'das Dachgeschoss', to: 'der Balkon' },
    { deck: 'Eine Wohnung finden', from: 'die Wohnfläche', to: 'das Zimmer' },
  ]);
});

test('the real judge reads both lists; an answer with only tooEasy still works', async () => {
  const answer = (json: string) => (async () => new Response(JSON.stringify({ content: [{ type: 'text', text: json }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }))) as unknown as typeof fetch;
  // B1, not A2: since 2026-12-13 an A2 judge's too-easy list is not read (plan-syllabus.test.ts); both lists still are from B1.
  const input = { language: 'German', from: 'b1' as const, knownWords: null, deck: deck('D', ['das Dachgeschoss', 'gut']) };
  const both = await claudeLevelJudge('k', answer('{"tooEasy": [{"text": "gut", "replacement": {"text": "prima", "kind": "word"}}], "tooHard": [{"text": "das Dachgeschoss", "replacement": {"text": "der Balkon", "kind": "word"}}]}')).judge(input);
  expect(both).toEqual([
    { text: 'gut', replacement: { text: 'prima', kind: 'word' }, way: 'easy' },
    { text: 'das Dachgeschoss', replacement: { text: 'der Balkon', kind: 'word' }, way: 'hard' },
  ]);
  const old = await claudeLevelJudge('k', answer('{"tooEasy": []}')).judge(input);
  expect(old).toEqual([]);
});
