import { expect, test } from 'vitest';

import { deckPrompt } from '../../src/llm/make-deck.js';
import { checksPrompt } from '../../src/llm/quick-checks.js';
import { tailorPrompt } from '../../src/llm/tailor-plan.js';
import { contentPrompt } from '../../src/plan/card-content.js';
import { checkSkeleton } from '../../src/plan/check.js';
import { CONTENT_RULES, looksLikeSentence, scriptRule } from '../../src/plan/content-rules.js';
import type { Learner } from '../../src/plan/learner.js';
import type { SkeletonDeck } from '../../src/plan/template.js';

// V3 batch 0 (Hamid, 2026-12-08, feedback C 25 and the screenshots 5-sentence-as-card.png, 6-arabic-card.png):
// a card's front is a word or a short phrase, never a whole sentence ("این مادرم است." came as a card); content is a
// bit easier; Arabic is written with its vowel marks (harakat), as LOCKWORDS-V1 said.

test('the rules say an item is never a whole sentence, with the bad example, and lean easy', () => {
  expect(CONTENT_RULES).toMatch(/never a whole sentence/i);
  expect(CONTENT_RULES).toContain('This is my mother.');
  expect(CONTENT_RULES).toMatch(/easier one/i);
  expect(CONTENT_RULES).not.toContain('a ready sentence');
});

test('a sentence is caught by code: a full stop at the end, or too many words', () => {
  expect(looksLikeSentence('این مادرم است.')).toBe(true);
  expect(looksLikeSentence('Das ist meine Mutter.')).toBe(true);
  expect(looksLikeSentence('これは母です。')).toBe(true);
  expect(looksLikeSentence('I would like to pay by card now please', 'a1')).toBe(true); // 9 words for a beginner
  expect(looksLikeSentence('How much is it?')).toBe(false);
  expect(looksLikeSentence('مادر')).toBe(false);
  expect(looksLikeSentence('make a decision')).toBe(false);
  expect(looksLikeSentence('etc.')).toBe(false); // one word with a dot is an abbreviation
  expect(looksLikeSentence('on the face of it', 'c1')).toBe(false);
});

test('the plan check swaps a sentence for a spare word, like a word that is too easy', () => {
  const deck: SkeletonDeck = {
    title: 'خانواده من',
    situation: null,
    items: [
      { text: 'مادر', kind: 'word', band: 'easy' },
      { text: 'این مادرم است.', kind: 'phrase', band: 'easy' },
      ...Array.from({ length: 10 }, (_, i) => ({ text: `کلمه ${i}`, kind: 'word' as const, band: 'at_level' as const })),
    ],
    spares: [{ text: 'خواهر', kind: 'word' }, ...Array.from({ length: 4 }, (_, i) => ({ text: `یدکی ${i}`, kind: 'word' as const }))],
  };
  const [out] = checkSkeleton([deck], 'a0');
  expect(out!.items.map((i) => i.text)).not.toContain('این مادرم است.');
  expect(out!.items[1]!.text).toBe('خواهر');
  // A sentence spare is never used.
  const [two] = checkSkeleton([{ ...deck, spares: [{ text: 'این پدرم است.', kind: 'phrase' }, ...deck.spares!.slice(1)] }], 'a0');
  expect(two!.items.map((i) => i.text)).not.toContain('این پدرم است.');
});

test('Arabic gets its vowel marks in every prompt that writes Arabic; other languages get nothing', () => {
  expect(scriptRule('ar')).toMatch(/vowel marks \(harakat\)/);
  expect(scriptRule('Arabic')).toMatch(/harakat/);
  expect(scriptRule('es')).toBe('');
  const ar: Learner = { learningLanguage: 'ar', nativeLanguage: 'fa', level: 'brand_new', knownWords: null, cefr: 'A0', goal: 'travel', goalOther: null, exam: null, wordsPerDay: 10, name: null, occupation: null, targetDate: null, targetNote: null, firstWords: null };
  const tpl = { id: 'x', learning: 'ar', from: 'a0', to: 'a1', decks: [{ title: 't', items: [{ text: 'a', kind: 'word' as const, band: 'easy' as const }] }] };
  expect(tailorPrompt({ learner: ar, from: 'a1', to: 'a2', template: { ...tpl, from: 'a1', to: 'a2' } })).toMatch(/harakat/);
  expect(contentPrompt(ar, { title: 't', situation: null }, [{ text: 'صَبَاحُ الْخَيْرِ' }])).toMatch(/harakat/);
  expect(checksPrompt(ar, [{ word: 'صَبَاحُ الْخَيْرِ' }], 'native')).toMatch(/harakat/);
  expect(deckPrompt({ topic: 'family', learningLanguage: 'ar', nativeLanguage: 'fa', cefr: 'A0', level: 'brand_new', knownWords: null, goal: 'travel', goalOther: null, interests: [], wordCount: 10 })).toMatch(/harakat/);
});

test('card examples and quick checks are a bit easier: easier words than the item', () => {
  const es: Learner = { learningLanguage: 'es', nativeLanguage: 'fa', level: 'beginner', knownWords: 300, cefr: 'A1', goal: 'travel', goalOther: null, exam: null, wordsPerDay: 10, name: null, occupation: null, targetDate: null, targetNote: null, firstWords: null };
  expect(contentPrompt(es, { title: 't', situation: null }, [{ text: 'la compra' }])).toMatch(/a bit below the learner's level/);
  expect(checksPrompt(es, [{ word: 'la compra' }], 'native')).toMatch(/a bit below their level/);
});
