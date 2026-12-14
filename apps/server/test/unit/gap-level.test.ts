import { expect, test, vi } from 'vitest';

import { claudeGapJudge, gapLevelPrompt, levelCheckedCheckMaker, type GapJudge } from '../../src/llm/gap-level.js';
import { GAP, type QuickCheckMaker, type RawCheck } from '../../src/llm/quick-checks.js';
import type { LearnerPlanStore } from '../../src/db/plan.js';
import type { Learner } from '../../src/plan/learner.js';
import { prepareWords } from '../../src/plan/prepare.js';
import { firstRound } from '../../src/review/round.js';
import { JUDGE_MODEL } from '../../src/plan/model.js';

// Walkthrough 2026-12-08: an A1 Spanish gap sentence was "No quiero pescado; prefiero ______ con su piel y sus alas."
// ("piel" and "alas" are not A1). Every other word of a gap sentence must be at or below the learner's level. A second
// model (Claude Fable) reads the gap sentences, names the words above the level and writes the sentence again.
const learner: Learner = { learningLanguage: 'es', nativeLanguage: 'fa', level: 'beginner', knownWords: 300, cefr: 'A1', goal: 'travel', goalOther: null, exam: null, wordsPerDay: 10, name: 'Ali', occupation: null, targetDate: null, targetNote: null, firstWords: null };
const raw: RawCheck[] = [
  { word: 'pollo', gap_sentence: `No quiero pescado; prefiero ${GAP} con su piel y sus alas.`, gap_answer: 'pollo', gap_wrong: 'leche', gap_wrongs: ['pan'], meaning_wrong: ['pan', 'agua'] }, // 2026-12-14: always 3 options, so 2 wrong ones
  { word: 'agua', gap_sentence: `Quiero un vaso de ${GAP}, por favor.`, gap_answer: 'agua', gap_wrong: 'pan', gap_wrongs: ['leche'], meaning_wrong: ['leche', 'pollo'] },
];
const maker: QuickCheckMaker = { checks: async () => structuredClone(raw) };

test('a too-hard gap sentence is written again; a fine one stays', async () => {
  const asked: string[][] = [];
  // The judge flags a sentence with "piel" only.
  const judge: GapJudge = {
    check: async (_l, items) => {
      asked.push(items.map((i) => i.word));
      return items.map((i) => (i.sentence.includes('piel') ? { word: i.word, hardWords: ['piel', 'alas'], sentence: `No quiero pescado. Quiero ${GAP}.` } : { word: i.word, hardWords: [], sentence: '' }));
    },
  };
  const out = await levelCheckedCheckMaker(maker, judge).checks(learner, [{ word: 'pollo' }, { word: 'agua' }], 'native');
  expect(out[0]!.gap_sentence).toBe(`No quiero pescado. Quiero ${GAP}.`);
  expect(out[1]!.gap_sentence).toBe(raw[1]!.gap_sentence);
  expect(out[0]!.meaning_wrong).toEqual(['pan', 'agua']);
  // The new sentence was read once more, alone.
  expect(asked).toEqual([['pollo', 'agua'], ['pollo']]);
});

test('a sentence still too hard after two new ones is left out', async () => {
  let n = 0;
  const judge: GapJudge = { check: async (_l, items) => items.map((i) => ({ word: i.word, hardWords: i.word === 'pollo' ? ['piel'] : [], sentence: i.word === 'pollo' ? `Hoy ${GAP} con piel ${++n}.` : '' })) };
  const out = await levelCheckedCheckMaker(maker, judge).checks(learner, [{ word: 'pollo' }, { word: 'agua' }], 'native');
  expect(out[0]!.gap_sentence).toBeNull();
  expect(out[1]!.gap_sentence).toBe(raw[1]!.gap_sentence);
  expect(n).toBe(3);
});

test('a too-hard sentence with no good new one is left out: the word keeps its other check', async () => {
  for (const sentence of ['Quiero pollo.', `${GAP} y ${GAP}`, '', `Hoy ${GAP} con su piel.`.repeat(30)]) {
    const judge: GapJudge = { check: async () => [{ word: 'pollo', hardWords: ['piel'], sentence }] };
    const out = await levelCheckedCheckMaker(maker, judge).checks(learner, [{ word: 'pollo' }, { word: 'agua' }], 'native');
    expect(out[0]!.gap_sentence).toBeNull();
    expect(out[0]!.meaning_wrong).toEqual(['pan', 'agua']);
  }
});

test('a failed or slow judge keeps the sentences as written', async () => {
  const judge: GapJudge = { check: async () => { throw new Error('down'); } };
  expect(await levelCheckedCheckMaker(maker, judge).checks(learner, [{ word: 'pollo' }, { word: 'agua' }], 'native')).toEqual(raw);
});

test('the judge is asked about the gap sentences only, with the learner level', async () => {
  const prompt = gapLevelPrompt(learner, [{ word: 'pollo', sentence: raw[0]!.gap_sentence! }]);
  expect(prompt).toContain('A1');
  expect(prompt).toContain('Spanish');
  expect(prompt).toContain('prefiero ______ con su piel');
  const calls: { model: string; prompt: string }[] = [];
  const fetchFn = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { model: string; messages: { content: string }[] };
    calls.push({ model: body.model, prompt: body.messages[0]!.content });
    return new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ sentences: [{ word: 'pollo', hard_words: ['piel', 'alas'], sentence: `Quiero ${GAP}.` }] }) }] }));
  }) as typeof fetch;
  expect(await claudeGapJudge('key', fetchFn).check(learner, [{ word: 'pollo', sentence: raw[0]!.gap_sentence! }])).toEqual([{ word: 'pollo', hardWords: ['piel', 'alas'], sentence: `Quiero ${GAP}.` }]);
  expect(calls[0]!.model).toBe(JUDGE_MODEL);
});

// The first deck of a new plan is made while the learner waits on "Making your plan": it never waits for the gap level
// check. It is saved without its gap checks (so none is shown unchecked); they are added once checked.
function deckStore() {
  const saved: { checks: { cardId: string; type: string; prompt: string }[] }[] = [];
  const fixed: { cardId: string; type: string; prompt: string; options: string[] }[][] = [];
  const plan = {
    learner: async () => learner,
    status: async () => ({ templateId: null }),
    words: async () => ({ title: 'En la tienda', situation: null, cards: [{ id: 'c1', word: 'pollo', kind: 'word' }, { id: 'c2', word: 'agua', kind: 'word' }], spares: [] }),
    saveWords: async (_d: string, _content: unknown, checks: { cardId: string; type: string; prompt: string }[]) => void saved.push({ checks }),
    addGapChecks: async (checks: { cardId: string; type: string; prompt: string; options: string[] }[]) => void fixed.push(checks),
  } as unknown as LearnerPlanStore;
  return { plan, saved, fixed };
}
const contentMaker = { content: async (_l: unknown, _d: unknown, words: { text: string }[]) => words.map((w) => ({ word: w.text, translation: `fa ${w.text}`, example: `Quiero *${w.text}*.`, example_translation: 'x', picture: 'p' })) };
const gapOf = (checks: { cardId: string; type: string; prompt: string }[], cardId: string) => checks.find((c) => c.cardId === cardId && c.type === 'gap')?.prompt;
const flagsPiel: GapJudge = { check: async (_l, items) => items.map((i) => ({ word: i.word, hardWords: i.sentence.includes('piel') ? ['piel'] : [], sentence: i.sentence.includes('piel') ? `Quiero ${GAP}.` : '' })) };

test('the first deck of a plan is saved without waiting for the gap check; its gap checks come once checked', async () => {
  const { plan, saved, fixed } = deckStore();
  let answer!: () => void;
  const judged = new Promise<void>((resolve) => (answer = resolve));
  const slowJudge: GapJudge = { check: async (l, items) => (await judged, flagsPiel.check(l, items)) };
  expect(await prepareWords({ plan, contentMaker, checkMaker: maker, gapJudge: slowJudge }, 'u1', 'd1', { levelDone: true, gapLater: true })).toBe(true);
  expect(saved[0]!.checks.filter((c) => c.type === 'gap')).toEqual([]);
  expect(saved[0]!.checks.filter((c) => c.type === 'meaning').map((c) => c.cardId)).toEqual(['c1', 'c2']);
  expect(fixed).toEqual([]);
  answer();
  await vi.waitFor(() => expect(fixed).toHaveLength(1));
  expect(fixed[0]!.map((c) => [c.cardId, c.type, c.prompt])).toEqual([['c1', 'gap', `Quiero ${GAP}.`], ['c2', 'gap', raw[1]!.gap_sentence]]);
  expect([...fixed[0]![0]!.options].sort()).toEqual(['leche', 'pan', 'pollo']);
});

test('a deck prepared ahead waits for the gap check and is saved with the fixed sentences', async () => {
  const { plan, saved, fixed } = deckStore();
  await prepareWords({ plan, contentMaker, checkMaker: maker, gapJudge: flagsPiel }, 'u1', 'd1', { levelDone: true });
  expect(gapOf(saved[0]!.checks, 'c1')).toBe(`Quiero ${GAP}.`);
  expect(gapOf(saved[0]!.checks, 'c2')).toBe(raw[1]!.gap_sentence);
  expect(fixed).toEqual([]);
});

test('the very first round, before the gap checks are added, asks pick the meaning in their place', () => {
  const words = Array.from({ length: 8 }, (_, i) => ({ id: `w${i}` }));
  const meaningOnly = new Map(words.map((w) => [w.id, [{ id: `${w.id}-m`, cardId: w.id, type: 'meaning' as const, prompt: w.id, options: ['a', 'b', 'c'], answer: 0, optionsIn: 'native' as const }]]));
  const checks = firstRound([], words, meaningOnly, new Set()).filter((i) => i.kind === 'check');
  expect(checks.map((i) => (i.kind === 'check' ? i.check.type : null))).toEqual(['meaning', 'meaning']);
});
