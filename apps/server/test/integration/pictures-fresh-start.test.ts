import { randomUUID } from 'node:crypto';

import { eq, inArray } from 'drizzle-orm';
import { afterAll, expect, test } from 'vitest';

import { createDb } from '../../src/db/client.js';
import { clearAllPictures, countPictures } from '../../src/db/pictures.js';
import { cardPictures, cards, decks, users } from '../../src/db/schema.js';
import { loadEnv } from '../../src/env.js';

// The V3 fresh start (Hamid, 2026-12-08: "remove old data, start fresh with the new pictures"): every stored picture
// goes, so each card and deck is drawn again in the new style. Accounts, decks, words and progress stay.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
afterAll(() => pool.end());

test('clearAllPictures: deletes every picture, keeps users, decks, cards and progress, and lets the pictures be drawn again', async () => {
  const userId = randomUUID();
  await db.insert(users).values({ id: userId, isGuest: false });
  const [own, w1, w2, r1] = await db.insert(cardPictures).values([1, 2, 3, 4].map((n) => ({ data: Buffer.from([n]) }))).returning({ id: cardPictures.id });
  const base = { userId, topic: 't', reason: 'r', cefr: 'A2', status: 'ready' };
  const [ready, failed, none, random] = await db
    .insert(decks)
    .values([
      { ...base, title: 'Ready deck', picturesStatus: 'ready', picturesTries: 3, pictureId: own!.id, pictureTries: 2 },
      { ...base, title: 'Failed deck', picturesStatus: 'failed', picturesTries: 8 },
      { ...base, title: 'Not drawn yet', picturesStatus: 'none', pictureTries: 1 },
      { ...base, title: 'Random Words 1', kind: 'random', picturesStatus: 'ready' },
    ])
    .returning({ id: decks.id });
  const card = { translation: 'x', example: 'e', exampleTranslation: 'f' };
  await db.insert(cards).values([
    { ...card, deckId: ready!.id, position: 0, word: 'tip', pictureId: w1!.id, stage: 3, hard: true },
    { ...card, deckId: ready!.id, position: 1, word: 'deadline', pictureId: w2!.id, stage: 1 },
    { ...card, deckId: failed!.id, position: 0, word: 'suitcase' },
    { ...card, deckId: random!.id, position: 0, word: 'umbrella', pictureId: r1!.id, stage: 2 },
  ]);
  const ids = [ready!.id, failed!.id, none!.id, random!.id];

  const before = await countPictures(db);
  expect(before.pictures).toBeGreaterThanOrEqual(4);
  expect(before.cards).toBeGreaterThanOrEqual(3);
  expect(before.decks).toBeGreaterThanOrEqual(1);

  const done = await clearAllPictures(db);
  expect(done.pictures).toBe(before.pictures);
  expect(await countPictures(db)).toEqual({ pictures: 0, cards: 0, decks: 0 });

  // Nothing but pictures is gone.
  expect(await db.select().from(users).where(eq(users.id, userId))).toHaveLength(1);
  const deckRows = await db.select().from(decks).where(inArray(decks.id, ids));
  expect(deckRows).toHaveLength(4);
  const byTitle = Object.fromEntries(deckRows.map((d) => [d.title, d]));
  const cardRows = await db.select().from(cards).where(inArray(cards.deckId, ids));
  expect(cardRows.map((c) => [c.word, c.stage, c.hard, c.pictureId])).toEqual(
    expect.arrayContaining([['tip', 3, true, null], ['deadline', 1, false, null], ['suitcase', 0, false, null], ['umbrella', 2, false, null]]),
  );
  // Drawn pictures are drawn again on the next look (src/plan/pictures.ts): "failed" with all tries back.
  expect(byTitle['Ready deck']).toMatchObject({ picturesStatus: 'failed', picturesTries: 0, picturesTriedAt: null, pictureId: null, pictureTries: 0, pictureTriedAt: null });
  expect(byTitle['Failed deck']).toMatchObject({ picturesStatus: 'failed', picturesTries: 0 });
  // A deck whose words are not made yet keeps its own start; a random deck is drawn by the word-picture backfill.
  expect(byTitle['Not drawn yet']).toMatchObject({ picturesStatus: 'none', picturesTries: 0, pictureTries: 0 });
  expect(byTitle['Random Words 1']).toMatchObject({ picturesStatus: 'failed', picturesTries: 0 });
});
