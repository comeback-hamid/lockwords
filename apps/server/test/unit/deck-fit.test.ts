import { expect, test } from 'vitest';

import { type ChangeDeck } from '../../src/llm/change-plan.js';
import { FIT_SYSTEM, fitPrompt, fixtureDeckFit, MAX_CHANGED, MAX_OUT, MAX_SEEN, readVerdicts, type DeckFitMaker, type FitInput } from '../../src/llm/deck-fit.js';
import type { Learner } from '../../src/plan/learner.js';
import { fitChange, fitRequest, readFitRequest } from '../../src/plan/fit.js';

// b20-level-fit, the deck-fit check (design.md D8, Hamid 2026-12-12): after the first round (10 swipes) and after the
// 20-swipe notice, the judge looks at each next deck on its own and says keep, harder, easier or replace. Only the
// decks that do not fit change: at most 3 of the 6 it sees, at most 5 words each. "Do not make every deck harder."

const deck = (n: number, size = 20): ChangeDeck => ({
  id: `d${n}`,
  title: `Deck ${n}`,
  titleTranslation: null,
  situation: `When you need deck ${n}.`,
  items: Array.from({ length: size }, (_, i) => ({ text: `word ${n}-${i + 1}`, kind: 'word' as const, band: (['easy', 'at_level', 'at_level', 'stretch'] as const)[i % 4]! })),
  spares: Array.from({ length: 5 }, (_, i) => ({ text: `spare ${n}-${i + 1}`, kind: 'word' as const })),
});
const decks = Array.from({ length: 8 }, (_, i) => deck(i + 1));
const learner: Learner = { learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate', knownWords: 2000, cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, name: 'Maya', occupation: 'designer', targetDate: null, targetNote: null, firstWords: null };
const swipes = Array.from({ length: 10 }, (_, i) => ({ word: `first ${i + 1}`, swipe: i < 6 ? 'too_easy' : 'got_it' }));
const signal = { source: 'first_round' as const, sign: 'easy' as const, swipes };
const base = { learner, from: 'b1' as const, to: 'b2' as const, signal, decks, fixed: ['For you: coffee'], taken: [], english: false };

// A judge and a writer that answer what the test says, and remember what they were asked.
function maker(verdicts: unknown, opts: { judgeFails?: number; writerFails?: boolean } = {}) {
  const judged: FitInput[] = [];
  const written: { deck: string; instruction: string; harder: boolean }[][] = [];
  let fails = opts.judgeFails ?? 0;
  const m: DeckFitMaker = {
    judge: async (input) => {
      judged.push(input);
      if (fails-- > 0) throw new Error('model down');
      return verdicts;
    },
    write: async (_input, group) => {
      written.push(group.map((g) => ({ deck: g.deck.title, instruction: g.instruction, harder: g.harder })));
      if (opts.writerFails) throw new Error('writer down');
      return { decks: group.map((g, i) => ({ drop: ['not asked for'], add: Array.from({ length: 8 }, (_, n) => ({ text: `new ${g.deck.title} ${i}-${n}`, kind: 'phrase', band: 'at_level' })), spares: [] })) };
    },
  };
  return { m, judged, written };
}

test('the limits: the judge sees 6 decks, at most 3 change, at most 5 words each', () => {
  expect([MAX_SEEN, MAX_CHANGED, MAX_OUT]).toEqual([6, 3, 5]);
});

test("the judge's answer is checked by code: unknown decks and words are left out, keep with words is keep, a change with no word is keep", () => {
  const seen = decks.slice(0, 6);
  const v = readVerdicts(
    {
      decks: [
        { deck: 9, verdict: 'harder', reason: 'x', out: ['word 1-1'] }, // no deck 9 among the 6 seen
        { deck: 1, verdict: 'keep', reason: 'fits', out: ['word 1-1'] },
        { deck: 2, verdict: 'harder', reason: 'too easy', out: ['nope', 'WORD 2-1', 'word 2-2'] },
        { deck: 3, verdict: 'easier', reason: 'too hard', out: ['nope'] }, // no word of the deck: keep
        { deck: 4, verdict: 'replace', reason: 'off topic', out: ['word 4-1', 'word 4-2', 'word 4-3', 'word 4-4', 'word 4-5', 'word 4-6'] },
        { deck: 5, verdict: 'easier', reason: 'too hard', out: ['word 5-1'] },
        { deck: 6, verdict: 'harder', reason: 'too easy', out: ['word 6-1'] }, // a 4th change: left out
        { deck: 2, verdict: 'easier', reason: 'twice', out: ['word 2-3'] }, // a deck named twice: the first one counts
      ],
    },
    seen,
  );
  expect(v).toEqual([
    { deck: 2, verdict: 'harder', reason: 'too easy', out: ['word 2-1', 'word 2-2'] },
    { deck: 4, verdict: 'replace', reason: 'off topic', out: ['word 4-1', 'word 4-2', 'word 4-3', 'word 4-4', 'word 4-5'] },
    { deck: 5, verdict: 'easier', reason: 'too hard', out: ['word 5-1'] },
  ]);
  expect(() => readVerdicts({ nope: true }, seen)).toThrow();
  expect(readVerdicts({ decks: [{ deck: 1, verdict: 'sideways', reason: '', out: [] }] }, seen)).toEqual([]);
});

test('the prompt: each deck on its own, a small sample, both ways, never every deck harder; every word with its data', () => {
  const p = fitPrompt({ ...base, decks: decks.slice(0, 6) });
  expect(FIT_SYSTEM).toMatch(/each deck on its own/i);
  expect(FIT_SYSTEM).toMatch(/small sample/i);
  expect(p).toMatch(/Are the other decks easy like this, fine, or do they need to be harder or easier\?/);
  expect(p).toMatch(/Do not make every deck harder/);
  expect(p).toMatch(/in either direction/);
  expect(p).toContain('first 1 · too easy');
  expect(p).toContain('first 7 · got it');
  expect(p).toMatch(/1\. Deck 1/);
  expect(p).toMatch(/6\. Deck 6/);
  expect(p).not.toMatch(/7\. Deck 7/);
  expect(p).toContain('word 1-1 · word · easy');
  expect(p).toContain('For you: coffee'); // what cannot change is named, so the judge knows the plan
  expect(fitPrompt({ ...base, signal: { source: 'notice', sign: 'hard', swipes } })).toMatch(/hard/);
});

test('all decks fit: nothing changes, the change is done with every deck kept and no writer call', async () => {
  const { m, written, judged } = maker({ decks: [{ deck: 1, verdict: 'keep', reason: 'fits', out: [] }] });
  const r = await fitChange(m, base);
  expect(judged[0]!.decks.map((d) => d.id)).toEqual(['d1', 'd2', 'd3', 'd4', 'd5', 'd6']);
  expect(written).toEqual([]);
  expect(r.decks.every((s) => s.kind === 'keep')).toBe(true);
  expect(r.adds).toEqual([]);
  expect(r.summary).toEqual({ added: [], harder: [], changed: [], removed: [], easier: [], kept: 6 });
});

test('both ways in one check: one deck harder, one easier, the rest kept; only the judge’s words leave, at most as many come', async () => {
  const { m, written } = maker({ decks: [{ deck: 2, verdict: 'harder', reason: 'too easy', out: ['word 2-1', 'word 2-5'] }, { deck: 4, verdict: 'easier', reason: 'too hard', out: ['word 4-4'] }] });
  const r = await fitChange(m, base);
  expect(written).toHaveLength(1); // one writer call for the changed decks
  expect(written[0]!.map((w) => [w.deck, w.harder])).toEqual([['Deck 2', true], ['Deck 4', false]]);
  expect(written[0]![0]!.instruction).toMatch(/harder/i);
  expect(written[0]![0]!.instruction).toContain('word 2-1');
  expect(written[0]![1]!.instruction).toMatch(/easier/i);
  expect(r.decks.map((s) => s.kind)).toEqual(['keep', 'edit', 'keep', 'edit', 'keep', 'keep', 'keep', 'keep']);
  const two = r.decks[1]!;
  const words = two.kind === 'edit' ? two.deck.items.map((i) => i.text) : [];
  expect(words).not.toContain('word 2-1');
  expect(words).not.toContain('word 2-5');
  expect(words).toContain('word 2-2'); // the writer's own "drop" is not used
  expect(words).toHaveLength(20); // 2 out, 2 in: never more words than went out
  const four = r.decks[3]!;
  expect(four.kind === 'edit' ? four.deck.items.length : 0).toBe(20);
  expect(r.summary).toEqual({ added: [], harder: ['Deck 2'], changed: ['Deck 4'], removed: [], easier: ['Deck 4'], kept: 4 });
});

test('replace: same level, other words; counted as changed, not easier or harder', async () => {
  const { m, written } = maker({ decks: [{ deck: 1, verdict: 'replace', reason: 'not useful for work', out: ['word 1-2'] }] });
  const r = await fitChange(m, base);
  expect(written[0]![0]!.instruction).toMatch(/same level/i);
  expect(r.summary).toEqual({ added: [], harder: [], changed: ['Deck 1'], removed: [], easier: [], kept: 5 });
});

test('fewer decks than 6: the judge sees what there is, and kept counts only those', async () => {
  const { m } = maker({ decks: [] });
  const r = await fitChange(m, { ...base, decks: decks.slice(0, 2) });
  expect(r.summary.kept).toBe(2);
});

test('the judge fails once: one more try. Twice: an error, so the change fails and nothing changes', async () => {
  const once = maker({ decks: [] }, { judgeFails: 1 });
  await expect(fitChange(once.m, base)).resolves.toBeTruthy();
  expect(once.judged).toHaveLength(2);
  const twice = maker({ decks: [] }, { judgeFails: 2 });
  await expect(fitChange(twice.m, base)).rejects.toThrow();
});

test('the writer fails: an error, so nothing changes', async () => {
  const { m } = maker({ decks: [{ deck: 2, verdict: 'harder', reason: 'too easy', out: ['word 2-1'] }] }, { writerFails: true });
  await expect(fitChange(m, base)).rejects.toThrow();
});

test("the stand-in: easy makes the first deck harder, hard makes it easier; a swiped word with 'fits' keeps all", async () => {
  const easy = await fitChange(fixtureDeckFit, base);
  expect(easy.summary.harder).toEqual(['Deck 1']);
  const hard = await fitChange(fixtureDeckFit, { ...base, signal: { ...signal, sign: 'hard' } });
  expect(hard.summary.easier).toEqual(['Deck 1']);
  const fits = await fitChange(fixtureDeckFit, { ...base, signal: { ...signal, swipes: [{ word: 'fits', swipe: 'too_easy' }] } });
  expect(fits.summary.kept).toBe(6);
});

test('the plan change row keeps what the check needs; a request from the chat is not a fit request', () => {
  const r = fitRequest(signal);
  expect(readFitRequest(r)).toEqual(signal);
  expect(readFitRequest('make it harder')).toBeNull();
  expect(readFitRequest('{"fit":1}')).toBeNull();
});
