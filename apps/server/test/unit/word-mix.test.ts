import { describe, expect, test } from 'vitest';

import { mixText as oldMixText } from '../../src/decks/band.js';
import { newDecksPrompt } from '../../src/llm/change-plan.js';
import { fitPrompt } from '../../src/llm/deck-fit.js';
import { deckPrompt } from '../../src/llm/make-deck.js';
import { tailorPrompt, wordsPrompt } from '../../src/llm/tailor-plan.js';
import { ABOVE, bandRule, CONTENT_RULES, DIFFICULTY, difficultyCounts, difficultyText, LEVEL_RANKS, sparesRule } from '../../src/plan/content-rules.js';
import type { Learner } from '../../src/plan/learner.js';
import { judgePrompt } from '../../src/plan/level.js';
import { LEVEL_CODES, type LevelCode } from '../../src/plan/template.js';
import { makeTemplate } from '../fixtures/plan.js';

// The harder word mix (Hamid, 2026-12-14): "The level of the words is a little bit easy. I don't want to change it a
// lot. For example if they are A1, we go for A1 plus, not A2." A deck is 10 % easy, 40 % at the learner's level and
// 50 % a bit above it, from A1 up. A0 stays as it was. The level, the core syllabus and the mix of kinds do not move.

const FROM_A1 = LEVEL_CODES.filter((l) => l !== 'a0');

test('the shares are Hamid’s: 10 % easy, 40 % at the level, 50 % a bit above', () => {
  expect(DIFFICULTY).toEqual({ easy: 10, at_level: 40, stretch: 50 });
  expect(difficultyCounts('a1', 10)).toEqual({ easy: 1, at_level: 4, stretch: 5 });
  expect(difficultyCounts('a2', 20)).toEqual({ easy: 2, at_level: 8, stretch: 10 });
  expect(difficultyCounts('b2', 30)).toEqual({ easy: 3, at_level: 12, stretch: 15 });
  for (const level of FROM_A1)
    for (let size = 10; size <= 30; size++) {
      const m = difficultyCounts(level, size)!;
      expect(m.easy + m.at_level + m.stretch).toBe(size);
      expect(m.easy).toBeGreaterThanOrEqual(1);
      expect(m.easy).toBeLessThanOrEqual(Math.ceil(size * 0.1));
      expect(Math.abs(m.stretch - size / 2)).toBeLessThanOrEqual(0.5);
    }
});

test('A0 stays as it was: no shares, no "stretch" band, spares at the same level', () => {
  expect(difficultyCounts('a0', 12)).toBeNull();
  expect(difficultyText('a0', 12)).toBe('');
  expect(bandRule('a0')).toBe('"band": "easy" or "at_level" (no "stretch" at this level), easiest first.');
  expect(sparesRule('a0')).toContain('at the same level');
});

test('"a bit above" is defined for every level from A1: the top of the level and the first step into the next, never rare', () => {
  const next: Record<string, string> = { a1: 'A2', a2: 'B1', b1: 'B2', b2: 'C1', c1: 'C2' };
  for (const level of FROM_A1) {
    expect(ABOVE[level]).toMatch(/common/);
    expect(ABOVE[level]).toContain(`the top of ${level.toUpperCase()}`);
    if (next[level]) expect(ABOVE[level]).toContain(`the first step into ${next[level]}`);
    const text = difficultyText(level, 20);
    expect(text).toContain('2 "easy"');
    expect(text).toContain('8 "at_level"');
    expect(text).toContain('10 "stretch"');
    expect(text).toContain(ABOVE[level]);
    // The trap of 2026-12-07 ("la cesta de la compra") and of 2026-12-13 ("voltage") stays named as wrong.
    expect(text).toMatch(/never a rare, long, bookish or expert word/);
    expect(text).toMatch(/never a word of a job or a field/);
  }
});

test('the frequency bands: A1 goes a bit above up to where A2 learns, never further; no numbers from B2', () => {
  // at-level of the next level starts where at-level of this one ends: "a bit above" is its first part only.
  expect(LEVEL_RANKS.a1).toEqual({ easy: 300, level: 1000, above: 2000 });
  expect(LEVEL_RANKS.a2).toEqual({ easy: 1000, level: 2500, above: 4000 });
  expect(LEVEL_RANKS.b1).toEqual({ easy: 2500, level: 5000, above: 7000 });
  expect(LEVEL_RANKS.a1!.above).toBeLessThanOrEqual(LEVEL_RANKS.a2!.level);
  expect(LEVEL_RANKS.a2!.above).toBeLessThanOrEqual(LEVEL_RANKS.b1!.level);
  for (const level of ['a0', 'b2', 'c1', 'c2'] as const) expect(LEVEL_RANKS[level]).toBeUndefined();
  expect(difficultyText('a1', 12)).toContain('about the 1,000th to the 2,000th most common');
  expect(difficultyText('b2', 12)).not.toMatch(/most common words of the language/);
});

const learner = (level: Learner['level'], cefr: string, learningLanguage = 'es'): Learner => ({ learningLanguage, nativeLanguage: 'fa', level, knownWords: null, cefr, goal: 'travel', goalOther: null, exam: null, wordsPerDay: 10, name: 'Hamid', occupation: null, targetDate: null, targetNote: null, firstWords: 'shopping' });
const A1 = learner('beginner', 'A1');

test('every plan prompt carries the mix from A1 up: the tailored first deck, the words of a live plan, a new deck of a plan change', () => {
  const size = { a1: 13, a2: 25, b1: 25, b2: 25, c1: 25, c2: 25 } as Record<LevelCode, number>;
  const to = (from: LevelCode) => LEVEL_CODES[Math.min(LEVEL_CODES.indexOf(from) + 1, 6)]!;
  for (const from of FROM_A1) {
    const tailor = tailorPrompt({ learner: A1, from, to: to(from), template: makeTemplate(`es-${from}`, 3, 12) });
    const words = wordsPrompt({ learner: A1, from, to: to(from) }, [{ title: 'En casa', situation: 'at home' }], [{ title: 'En casa', situation: 'at home' }]);
    for (const p of [tailor, words]) {
      expect(p).toContain(difficultyText(from, size[from]));
      expect(p).toContain(bandRule(from));
      expect(p).toContain(sparesRule(from));
    }
    const added = newDecksPrompt({ learner: A1, from, to: to(from), request: 'a deck about football', decks: [], fixed: [] }, [{ title: 'El fútbol', situation: 'talking about a match' }]);
    expect(added).toContain(difficultyText(from, from === 'a1' ? 15 : 30));
  }
  expect(bandRule('a1')).toContain('"stretch"');
  expect(bandRule('a1')).not.toMatch(/no "stretch"/);
  expect(bandRule('b1')).not.toMatch(/at most 2/);
});

test('an A0 plan prompt has no shares and no "a bit above"', () => {
  const A0 = learner('brand_new', '');
  const p = tailorPrompt({ learner: A0, from: 'a0', to: 'a1', template: makeTemplate('es-a0', 3, 12) }) + wordsPrompt({ learner: A0, from: 'a0', to: 'a1' }, [{ title: 'Hola', situation: 'greeting' }], [{ title: 'Hola', situation: 'greeting' }]);
  expect(p).not.toMatch(/a bit above/);
  expect(p).toContain('no "stretch" at this level');
});

test('spares stay a step above the deck’s hardest items, and are never rare', () => {
  for (const level of FROM_A1) {
    expect(sparesRule(level)).toMatch(/one small step above the deck's hardest items/);
    expect(sparesRule(level)).toMatch(/never rare/);
    expect(sparesRule(level)).toContain('exactly 5 "spares"');
  }
});

test('a deck made in the Kai chat gets the same mix, in plain words; a brand-new learner’s deck does not', () => {
  const input = { topic: 'shopping', learningLanguage: 'es', nativeLanguage: 'fa', cefr: 'A1', level: 'beginner' as const, knownWords: null, goal: 'travel' as const, goalOther: null, interests: [], wordCount: 20 };
  const p = deckPrompt(input);
  expect(p).toContain('about 2 easy items');
  expect(p).toContain('about 8 items right at their level');
  expect(p).toContain('about 10 items a bit above their level');
  expect(p).toContain(ABOVE.a1);
  expect(p).toContain('14 words'); // the mix of kinds does not change
  expect(deckPrompt({ ...input, level: 'advanced', wordCount: 10 })).toContain('about 5 items a bit above their level');
  expect(deckPrompt({ ...input, level: 'brand_new' })).not.toMatch(/a bit above/);
});

test('the engine’s old mix text (decks/band.ts) follows the new shares at every size', () => {
  expect(oldMixText(10)).toMatch(/about 1 easy item .* about 4 items right at their level .* about 5 items a bit above their level/);
  for (let size = 10; size <= 30; size++) {
    const m = /about (\d+) easy items? .* about (\d+) items right at their level .* about (\d+) items a bit above/.exec(oldMixText(size))!;
    const c = difficultyCounts('a2', size)!;
    expect([Number(m[1]), Number(m[2]), Number(m[3])]).toEqual([c.easy, c.at_level, c.stretch]);
  }
});

test('the content rules: harder never means longer or rarer; the bad A1 item is still named', () => {
  expect(CONTENT_RULES).toMatch(/Harder never means longer, rarer or more bookish/);
  expect(CONTENT_RULES).not.toMatch(/A bit easy is better than a bit hard/);
  expect(CONTENT_RULES).toContain('la cesta de la compra');
  expect(CONTENT_RULES).toMatch(/A topic never makes a hard\s+word right/);
});

const deck = { title: 'Shopping', situation: 'in a shop', items: [{ text: 'shop', kind: 'word' as const, band: 'easy' as const }, { text: 'receipt', kind: 'word' as const, band: 'stretch' as const }] };

test('the level judge knows the mix: a bit above is right, more than that is too hard, from A1 to B2', () => {
  for (const from of ['a1', 'a2', 'b1', 'b2'] as const) {
    const p = judgePrompt({ language: 'English', from, knownWords: null, deck });
    expect(p).toMatch(/"tooHard"/);
    expect(p).toMatch(/About half of the deck is a bit above the level on purpose/);
    expect(p).toContain(ABOVE[from]);
    expect(p).toMatch(/Do not list such an item/);
  }
  // A0 is not asked about too hard, as before; C1 and up neither.
  expect(judgePrompt({ language: 'English', from: 'a0', knownWords: null, deck })).not.toMatch(/"tooHard"/);
  expect(judgePrompt({ language: 'English', from: 'c1', knownWords: null, deck })).not.toMatch(/"tooHard"/);
  // The guards of 2026-12-08 and 2026-12-13 are still in the A1 to B1 text.
  const a1 = judgePrompt({ language: 'English', from: 'a1', knownWords: null, deck });
  expect(a1).toMatch(/a long compound, a word of experts, ads or forms/);
  expect(a1).toMatch(/A topic never makes a hard word right/);
  expect(a1).toMatch(/"themeTrap"/);
});

test('from B1 the judge leaves the deck’s easy warm-up items alone', () => {
  const p = judgePrompt({ language: 'English', from: 'b1', knownWords: null, deck });
  expect(p).toMatch(/About one item in ten is an easy warm-up on purpose/);
});

test('the deck-fit judge is told the real mix, and that Hard on a bit-above item says little', () => {
  const input = { learner: learner('beginner', 'A1', 'en'), to: 'a2' as const, signal: { source: 'first_round' as const, sign: 'hard' as const, swipes: [{ word: 'receipt', swipe: 'hard', band: 'stretch' }] }, decks: [{ id: 'd1', title: 'Shopping', titleTranslation: null, situation: null, items: deck.items, spares: [] }], fixed: [] };
  const a1 = fitPrompt({ ...input, from: 'a1' });
  expect(a1).toMatch(/about 1 in 10 are "easy" items/);
  expect(a1).toMatch(/about half are "stretch" items/);
  expect(a1).toContain(ABOVE.a1);
  expect(a1).toMatch(/"hard" swipes on "stretch" items are expected too/);
  expect(a1).not.toMatch(/ no "stretch" items/);
  expect(a1).not.toMatch(/at most 2 "stretch"/);
  // A0 decks have no stretch items, as before.
  expect(fitPrompt({ ...input, from: 'a0', to: 'a1' })).toMatch(/and no "stretch" items/);
});

test('a word that comes in through the level check gets its own band: a spare is a bit above, the judge’s item is at the level', async () => {
  const { checkLevel } = await import('../../src/plan/level.js');
  const b1 = { title: 'Travel', situation: null, items: [{ text: 'the', kind: 'word' as const, band: 'easy' as const }, { text: 'gobbledygook', kind: 'word' as const, band: 'stretch' as const }], spares: [{ text: 'itinerary', kind: 'word' as const }] };
  const judge = { judge: async () => [{ text: 'gobbledygook', replacement: { text: 'journey plan', kind: 'collocation' }, way: 'hard' as const }] };
  const { decks } = await checkLevel([b1], { language: 'English', from: 'b1', judge });
  // Since 2026-12-14 the spare that came in for the too-easy "the" is at the end of the deck (it took its place before).
  expect(decks[0]!.items).toEqual([{ text: 'journey plan', kind: 'collocation', band: 'at_level' }, { text: 'itinerary', kind: 'word', band: 'stretch' }]);
});

// The first eval run (docs/v2/word-mix-2026-12-14.md): without a ceiling 8 to 15 % of A2 and B1 items were two levels up.
test('"A1 plus, not A2": one small step with a ceiling, for the writer and for the judge', async () => {
  const { aboveText, farLevel, plusText } = await import('../../src/plan/content-rules.js');
  expect(plusText('a1')).toContain('"A1 plus", not A2');
  expect(plusText('a1')).toContain('Nothing in the deck is a B1 item or higher.');
  expect(plusText('b1')).toContain('Nothing in the deck is a C1 item or higher.');
  expect(plusText('c1')).not.toMatch(/Nothing in the deck/);
  expect(farLevel('a2')).toBe('B2');
  expect(farLevel('c2')).toBeNull();
  for (const level of ['a1', 'a2', 'b1'] as const) expect(aboveText(level)).toMatch(/An idiom or a saying is almost never a bit above/);
  for (const level of ['b2', 'c1', 'c2'] as const) expect(aboveText(level)).not.toMatch(/An idiom or a saying/);
  expect(judgePrompt({ language: 'English', from: 'b1', knownWords: null, deck })).toMatch(/at C1 or higher is never a bit above: list it as too hard/);
  expect(judgePrompt({ language: 'English', from: 'a1', knownWords: null, deck })).toMatch(/at B1 or higher is never a bit above/);
});

// B2 a little harder (Hamid, 2026-12-14: "Fix it a little bit, not that much. I don't want people to face very hard
// words for their level."). The blind grade of PR #391 kept B2 at about 20 / 55 / 25 % (under / at / above): the writer
// was told "B2 plus, not C1", so it kept its "a bit above" items at B2, and the judge called every clear C1 item too
// hard. Now "a bit above" for B2 is the most common early-C1 items, with C2 as the ceiling.
describe('B2: a bit above is the most common C1 items, never C2', () => {
  test('the writer is told so, with C1 examples, and never "not C1"', async () => {
    const { aboveText, plusText } = await import('../../src/plan/content-rules.js');
    expect(plusText('b2')).not.toContain('not C1');
    expect(plusText('b2')).toContain('"B2 plus"');
    expect(plusText('b2')).toMatch(/most common C1 items/);
    expect(plusText('b2')).toContain('Nothing in the deck is a C2 item.');
    expect(ABOVE.b2).toContain('a trade-off');
    expect(aboveText('b2')).toMatch(/never a rare, long, bookish or expert word/);
  });

  test('the judge keeps a common C1 item; formal, office, slang, rare and C2 items are still too hard', async () => {
    const { judgePrompt } = await import('../../src/plan/level.js');
    const p = judgePrompt({ language: 'English', from: 'b2', knownWords: 4200, deck: { title: 'At work', situation: null, items: [{ text: 'remit', kind: 'word', band: 'stretch' }], spares: [] } });
    expect(p).not.toContain('clear C1 or C2 items');
    expect(p).toMatch(/common C1 item[^.]*is a bit above/);
    expect(p).toContain('"remit"');
    expect(p).toContain('"be in someone\'s wheelhouse"');
    expect(p).toMatch(/C2/);
  });

  // The other levels are not touched: their prompts are the same text as before this change (sha-256, first 16).
  test('A0 to B1, C1 and C2: the same prompts as before', async () => {
    const { createHash } = await import('node:crypto');
    const { bandRule, difficultyPlain, difficultyText, sparesRule } = await import('../../src/plan/content-rules.js');
    const { judgePrompt } = await import('../../src/plan/level.js');
    const deck = { title: 'At work', situation: null, items: [{ text: 'deadline', kind: 'word' as const, band: 'at_level' as const }], spares: [] };
    const before = { a0: '82102ca5a550a8cf', a1: '58cf435b97bd32a5', a2: 'cf57a72be37e6835', b1: 'ed463b84688439d7', c1: '45d03889d1b7ffe7', c2: '296164626a962604' };
    for (const [l, hash] of Object.entries(before) as [keyof typeof before, string][]) {
      const text = [difficultyText(l, 20), difficultyPlain(l, 20), sparesRule(l), bandRule(l), judgePrompt({ language: 'English', from: l, knownWords: 2000, deck })].join('\n');
      expect(createHash('sha256').update(text).digest('hex').slice(0, 16)).toBe(hash);
    }
  });
});
