import { expect, test } from 'vitest';

import { checkSwaps, nextWordsPrompt, type NextWord } from '../../src/llm/next-words.js';
import type { Learner } from '../../src/plan/learner.js';

// V3 batch 0 (Hamid, 2026-12-08, F 23–25): too easy / too hard changes only the next 10 cards, never the plan.
const learner: Learner = { learningLanguage: 'es', nativeLanguage: 'fa', level: 'beginner', knownWords: 300, cefr: 'A1', goal: 'travel', goalOther: null, exam: null, wordsPerDay: 10, name: null, occupation: null, targetDate: null, targetNote: null, firstWords: null };
const words: NextWord[] = ['la cuenta', 'la propina', 'el menú', 'la mesa'].map((word) => ({ word, kind: 'word', deck: 'En el restaurante', situation: 'eating out' }));

test('a swap is kept only when it is a new, short item; the word keeps its card otherwise', () => {
  const raw = [
    { word: 'la cuenta', replacement: 'pedir la cuenta', kind: 'collocation' },
    { word: 'la propina', replacement: 'Dejo una propina para el camarero.', kind: 'phrase' }, // a sentence
    { word: 'el menú', replacement: 'el pan', kind: 'word' }, // the learner has it already
    { word: 'la mesa', replacement: 'la *reserva*', kind: 'nonsense' }, // asterisks go, an unknown kind is a word
  ];
  expect(checkSwaps(words, raw, ['el pan'], learner)).toEqual([
    { from: 'la cuenta', text: 'pedir la cuenta', kind: 'collocation' },
    { from: 'la mesa', text: 'la reserva', kind: 'word' },
  ]);
});

test('two swaps never give the same item, and a swap is never one of the next words', () => {
  const raw = [
    { word: 'la cuenta', replacement: 'la mesa' },
    { word: 'la propina', replacement: 'el plato' },
    { word: 'el menú', replacement: 'El plato' },
  ];
  expect(checkSwaps(words, raw, [], learner).map((s) => s.text)).toEqual(['el plato']);
});

test('the prompt says the way, keeps the decks, and lists what the learner has', () => {
  const easier = nextWordsPrompt(learner, 'easier', words, ['el pan']);
  expect(easier).toMatch(/too hard/);
  expect(easier).toContain('En el restaurante');
  expect(easier).toContain('el pan');
  expect(easier).toMatch(/never a sentence/);
  expect(nextWordsPrompt(learner, 'harder', words, [])).toMatch(/too easy/);
});
