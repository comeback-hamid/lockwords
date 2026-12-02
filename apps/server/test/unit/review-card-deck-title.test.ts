import { expect, test } from 'vitest';

import { toCard } from '../../src/review/store.js';

// A review card carries its deck's name in the learner's own language, so the chip on the card can show it
// (the app decides which of the two names it shows; docs/product.md 7.6).
const row = { id: 'c1', deckId: 'd1', word: 'boarding pass', translation: 'کارت پرواز', example: 'e', exampleTranslation: 'et', meaning: null, stage: 0, pictureId: null, voiceId: null, known: false, hardAt: null, dueAt: null } as never;

test('a card of a deck with a translated name carries it', () => {
  expect(toCard({ card: row, deckTopic: 'At the airport', deckTitleTranslation: 'در فرودگاه' })).toMatchObject({ deckTopic: 'At the airport', deckTitleTranslation: 'در فرودگاه' });
});

test('a deck with no translated name: the field is left out', () => {
  expect(toCard({ card: row, deckTopic: 'At the airport', deckTitleTranslation: null })).not.toHaveProperty('deckTitleTranslation');
  expect(toCard({ card: row, deckTopic: 'At the airport' })).not.toHaveProperty('deckTitleTranslation');
});
