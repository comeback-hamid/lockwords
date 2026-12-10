import { expect, test } from 'vitest';
import { fixturePlanTailor } from '../../src/llm/tailor-plan.js';
import { spellable } from '../../src/review/round.js';
import type { Learner } from '../../src/plan/learner.js';
import type { SkeletonDeck } from '../../src/plan/template.js';
import { makeTemplate } from '../fixtures/plan.js';

// Since #350 Spell it comes only for an item of 1 or 2 words, and every stand-in word was "my word N" (3 words), so the
// local stack never showed Spell it and e2e/flows/review-come-back.yaml could not reach it. Words 16 to 19 of the
// stand-in first deck are 2 words ("word 16"); no flow or test names them. The stand-in is only used with no AI key.
const learner: Learner = { learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate', knownWords: 2100, cefr: 'A2', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, name: 'T', occupation: null, targetDate: null, targetNote: null, firstWords: null, goalAnswer: 'A job interview' };
const template = makeTemplate('en-a2-b1-general', 5, 20);

test('the stand-in first deck: words 16 to 19 are short enough for Spell it, every other word keeps its name', async () => {
  const deck = ((await fixturePlanTailor.tailor({ learner, from: "a2", to: "b1", template })) as { firstDeck: SkeletonDeck }).firstDeck;
  const words = deck.items.map((i) => i.text);
  expect(words).toHaveLength(20);
  expect(words.slice(15, 19)).toEqual(['word 16', 'word 17', 'word 18', 'word 19']);
  for (const [i, w] of words.entries()) if (i < 15 || i > 18) expect(w).toBe(`my word ${i + 1}`);
  expect(words.filter(spellable)).toEqual(['word 16', 'word 17', 'word 18', 'word 19']);
});
