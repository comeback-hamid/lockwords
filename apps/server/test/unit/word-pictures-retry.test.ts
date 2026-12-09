import { expect, test } from 'vitest';
import type { PgBoss } from 'pg-boss';

import type { PicturesStore } from '../../src/app.js';
import type { LearnerPlanStore } from '../../src/db/plan.js';
import { createQueuedWordPictureJobs, WORD_PICTURE_HEAL_SECONDS, WORD_PICTURE_QUEUE } from '../../src/decks/word-pictures.js';
import { fixtureSheetMaker, type SheetMaker } from '../../src/llm/deck-pictures.js';
import { retryPictures } from '../../src/plan/pictures.js';

// 2026-12-09: a word that took the place of a "Too easy" word (or that Kai swapped in) stayed with no picture for
// good when its one image call failed: the job never failed, so the queue never tried again, and nothing looked later.
type Sent = { name: string; data: unknown; options: Record<string, unknown> };
function fakeBoss() {
  const handlers = new Map<string, (jobs: { data: unknown }[]) => Promise<void>>();
  const sent: Sent[] = [];
  const boss = {
    createQueue: async () => {},
    work: async (name: string, _o: unknown, h: (jobs: { data: unknown }[]) => Promise<void>) => void handlers.set(name, h),
    send: async (name: string, data: unknown, options: Record<string, unknown>) => void sent.push({ name, data, options }),
  } as unknown as PgBoss;
  return { boss, sent, run: (data: unknown) => handlers.get(WORD_PICTURE_QUEUE)!([{ data }]) };
}
const store = (): PicturesStore & { saved: string[] } => {
  const saved: string[] = [];
  return {
    saved,
    todo: async (_deckId, cardId) => (cardId && !saved.includes(cardId) ? [{ cardId, word: cardId, translation: `meaning of ${cardId}` }] : []),
    save: async (_deckId, pictures) => void saved.push(...pictures.map((p) => p.cardId)),
    finish: async () => {},
    read: async () => null,
  };
};
const down: SheetMaker = { sheet: async () => Promise.reject(new Error('image model answered 429')) };

test('a word picture that could not be drawn fails the job; the queue tries again with growing waits', async () => {
  const q = fakeBoss();
  const jobs = await createQueuedWordPictureJobs(q.boss, { pictures: store(), sheetMaker: down });
  await jobs.start('d', 'c');
  expect(q.sent[0]).toMatchObject({ name: WORD_PICTURE_QUEUE, data: { deckId: 'd', cardId: 'c' } });
  expect(q.sent[0]!.options).toMatchObject({ retryBackoff: true });
  expect(Number(q.sent[0]!.options.retryLimit)).toBeGreaterThanOrEqual(3);
  expect(Number(q.sent[0]!.options.retryDelay)).toBeGreaterThan(0);
  await expect(q.run({ deckId: 'd', cardId: 'c' })).rejects.toThrow();
});

test('a word picture that was drawn, or a card that needs none, ends the job well', async () => {
  const q = fakeBoss();
  const pictures = store();
  await createQueuedWordPictureJobs(q.boss, { pictures, sheetMaker: fixtureSheetMaker() });
  await expect(q.run({ deckId: 'd', cardId: 'c' })).resolves.toBeUndefined();
  expect(pictures.saved).toEqual(['c']);
  await expect(q.run({ deckId: 'd', cardId: 'c' })).resolves.toBeUndefined(); // it has its picture now
});

test('healing a card is one job an hour per card at most, and the queue does not try it again by itself', async () => {
  const q = fakeBoss();
  const jobs = await createQueuedWordPictureJobs(q.boss, { pictures: store(), sheetMaker: down });
  await jobs.heal!('d', 'c');
  expect(q.sent[0]).toMatchObject({ name: WORD_PICTURE_QUEUE, data: { deckId: 'd', cardId: 'c' } });
  expect(q.sent[0]!.options).toMatchObject({ singletonKey: 'c', singletonSeconds: WORD_PICTURE_HEAL_SECONDS, retryLimit: 0 });
  expect(WORD_PICTURE_HEAL_SECONDS).toBe(3600);
  // A word made a moment ago has its own first job still drawing: the healing job waits, then finds nothing to draw.
  expect(Number(q.sent[0]!.options.startAfter)).toBeGreaterThanOrEqual(60);
});

// ---- The look at the plan ----
const gaps = [
  { deckId: 'd1', cardId: 'c1' },
  { deckId: 'd2', cardId: 'c2' },
];
const plan = (over: Partial<LearnerPlanStore> = {}) => ({ failedPictures: async () => [], wordsWithoutPicture: async () => gaps, ...over }) as unknown as LearnerPlanStore;

test('a look at the plan starts the picture of every card of a ready deck that has none', async () => {
  const healed: [string, string][] = [];
  const asked: string[] = [];
  const wordPictures = { start: async () => {}, heal: async (deckId: string, cardId: string) => void healed.push([deckId, cardId]) };
  await retryPictures({ plan: plan({ wordsWithoutPicture: async (userId) => (asked.push(userId), gaps) }), wordPictures }, 'u1', 'auto');
  expect(asked).toEqual(['u1']);
  expect(healed).toEqual([['d1', 'c1'], ['d2', 'c2']]);
  // Opening one deck heals only that deck.
  healed.length = 0;
  await retryPictures({ plan: plan(), wordPictures }, 'u1', 'open', 'd2');
  expect(healed).toEqual([['d2', 'c2']]);
});

test('with no hourly rule of its own (the inline runner) the card is just started', async () => {
  const started: [string, string | undefined][] = [];
  await retryPictures({ plan: plan(), wordPictures: { start: async (deckId, cardId) => void started.push([deckId, cardId]) } }, 'u1', 'auto');
  expect(started).toEqual([['d1', 'c1'], ['d2', 'c2']]);
});

test('healing never throws and never stops the look: a queue that is down, a store that breaks, no picture jobs at all', async () => {
  let tried = 0;
  const broken = { start: async () => {}, heal: async () => (tried++, Promise.reject(new Error('queue down'))) };
  await expect(retryPictures({ plan: plan(), wordPictures: broken }, 'u1', 'auto')).resolves.toBeUndefined();
  expect(tried).toBe(2); // one card that cannot be queued does not stop the next
  await expect(retryPictures({ plan: plan({ wordsWithoutPicture: async () => Promise.reject(new Error('db')) }), wordPictures: broken }, 'u1', 'auto')).resolves.toBeUndefined();
  let read = 0;
  await retryPictures({ plan: plan({ wordsWithoutPicture: async () => (read++, gaps) }) }, 'u1', 'auto'); // no image model: nothing is read
  expect(read).toBe(0);
});
