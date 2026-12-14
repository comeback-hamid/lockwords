import { expect, test, vi } from 'vitest';

import type { PicturesStore } from '../../src/app.js';
import type { LearnerPlanStore } from '../../src/db/plan.js';
import type { SheetMaker } from '../../src/llm/deck-pictures.js';
import type { CardChecker } from '../../src/plan/card-check.js';
import type { Learner } from '../../src/plan/learner.js';
import { prepareWords } from '../../src/plan/prepare.js';
import { drawItems } from '../../src/decks/pictures.js';

// faster-plan (Hamid, 2026-12-12): "Making your plan" took about 2 minutes. The first deck's pictures used to start
// only after its cards were checked and saved. They now start as soon as the words have their content (the picture
// idea is in it), while the card check and the short answers are still being made. The plan still waits for them.
const learner: Learner = { learningLanguage: 'es', nativeLanguage: 'en', level: 'beginner', knownWords: 300, cefr: 'A1', goal: 'travel', goalOther: null, exam: null, wordsPerDay: 10, name: 'Ali', occupation: null, targetDate: null, targetNote: null, firstWords: null };
const cards = [{ id: 'c1', word: 'pollo', kind: 'word' }, { id: 'c2', word: 'agua', kind: 'word' }];

function store() {
  const saved: string[] = [];
  const plan = {
    learner: async () => learner,
    status: async () => ({ templateId: null }),
    words: async () => ({ title: 'En la tienda', situation: null, cards, spares: [] }),
    saveWords: async () => void saved.push('words'),
  } as unknown as LearnerPlanStore;
  return { plan, saved };
}
const contentMaker = { content: async (_l: unknown, _d: unknown, words: { text: string }[]) => words.map((w) => ({ word: w.text, translation: `en ${w.text}`, example: `Quiero *${w.text}*.`, example_translation: 'x', picture: `a picture of ${w.text}` })) };
const checkMaker = { checks: async () => [] };

test('the first deck starts its pictures before the card check is done', async () => {
  const { plan, saved } = store();
  let release!: () => void;
  const checked = new Promise<void>((resolve) => (release = resolve));
  const cardChecker: CardChecker = { check: async () => (await checked, []) };
  const early: { cardId: string; word: string; pictureHint?: string | null }[][] = [];
  const done = prepareWords({ plan, contentMaker, checkMaker, cardChecker }, 'u1', 'd1', { levelDone: true, gapLater: true, onContent: (items) => void early.push(items) });
  // The card check has not answered: the words are not saved yet, but the pictures were already handed over.
  await vi.waitFor(() => expect(early).toHaveLength(1));
  expect(saved).toEqual([]);
  expect(early[0]!.map((i) => [i.cardId, i.word, i.pictureHint])).toEqual([['c1', 'pollo', 'a picture of pollo'], ['c2', 'agua', 'a picture of agua']]);
  release();
  expect(await done).toBe(true);
  expect(saved).toEqual(['words']);
});

test('a deck with no onContent is prepared as before (no early pictures)', async () => {
  const { plan, saved } = store();
  expect(await prepareWords({ plan, contentMaker, checkMaker }, 'u1', 'd1', { levelDone: true })).toBe(true);
  expect(saved).toEqual(['words']);
});

test('drawItems draws the sheets at the same time, saves them, and never throws', async () => {
  const savedPictures: string[][] = [];
  const pictures = { save: async (_d: string, p: { cardId: string }[]) => void savedPictures.push(p.map((x) => x.cardId)) } as unknown as PicturesStore;
  let calls = 0;
  const sheetMaker: SheetMaker = { sheet: async () => { calls++; throw new Error('image model down'); } };
  await expect(drawItems({ pictures, sheetMaker, now: () => 0 }, 'd1', [{ cardId: 'c1', word: 'pollo', translation: 'chicken' }])).resolves.toBeUndefined();
  expect(savedPictures).toEqual([]);
  expect(calls).toBe(2); // one more try after a fast failure, as every sheet
});

// Hamid, 2026-12-14: never the phone's voice, so a card should rarely be without its sound. The words' sounds start as
// soon as the deck's words are known, while the content is written; after the save the deck's job links them.
test('the word sounds start before the content is written, and the deck links them after the save', async () => {
  const { plan, saved } = store();
  const started: unknown[] = [];
  const voices = { start: async (target: unknown) => void started.push({ target, saved: saved.length }) };
  expect(await prepareWords({ plan, contentMaker, checkMaker, voices }, 'u1', 'd1', { levelDone: true })).toBe(true);
  expect(started).toEqual([{ target: { language: 'es', words: ['pollo', 'agua'] }, saved: 0 }, { target: { deckId: 'd1' }, saved: 1 }]);
});
