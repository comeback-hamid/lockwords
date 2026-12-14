import { sql } from 'drizzle-orm';
import { afterAll, expect, test } from 'vitest';

import { createDb } from '../../src/db/client.js';
import { loadEnv } from '../../src/env.js';
import { forgetVoices, missingVoices, voicesByLanguage } from '../../src/voice/store.js';

// 2026-12-07: when a language moves to another voice (ElevenLabs for Arabic), its kept sounds are made again. The
// redo forgets the kept sounds of that one language: their cards lose the link, so the backfill makes them again.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
afterAll(() => pool.end());

const tag = crypto.randomUUID().slice(0, 8);
async function learnerWithCard(language: string, word: string) {
  const user = crypto.randomUUID();
  await db.execute(sql`insert into users (id, is_guest) values (${user}, true)`);
  await db.execute(sql`insert into profiles (user_id, learning_language, native_language, level, goal, interests) values (${user}, ${language}, 'en', 'beginner', 'travel', '{}')`);
  const deck = (await db.execute(sql`insert into decks (user_id, topic, title, reason, cefr, status) values (${user}, 't', 't', 'r', 'A1', 'ready') returning id`)).rows[0] as { id: string };
  const voice = (await db.execute(sql`insert into word_voices (language, text, data) values (${language}, ${word}, ${Buffer.from('old')}) returning id`)).rows[0] as { id: string };
  const card = (await db.execute(sql`insert into cards (deck_id, word, translation, example, example_translation, position, voice_id) values (${deck.id}, ${word}, 'x', 'x', 'x', 0, ${voice.id}) returning id`)).rows[0] as { id: string };
  return { deck: deck.id, card: card.id, voice: voice.id };
}

test('only the chosen language forgets its sounds; the backfill then finds those cards', async () => {
  const ar = `ar-${tag}`, es = `es-${tag}`;
  const a = await learnerWithCard(ar, 'مرحبا'), e = await learnerWithCard(es, 'hola');
  expect(await forgetVoices(db, ar, { dryRun: true })).toEqual({ sounds: 1, cards: 1 });
  expect((await missingVoices(db)).some((d) => d.deckId === a.deck)).toBe(false); // a dry run changes nothing
  expect(await forgetVoices(db, ar)).toEqual({ sounds: 1, cards: 1 });
  expect((await missingVoices(db)).find((d) => d.deckId === a.deck)?.words).toBe(1);
  expect((await missingVoices(db)).some((d) => d.deckId === e.deck)).toBe(false);
  const left = (await db.execute(sql`select count(*)::int as n from word_voices where language in (${ar}, ${es})`)).rows[0] as { n: number };
  expect(left.n).toBe(1);
});

// 2026-12-14: ElevenLabs for every language once its key is set. `all` counts every kept sound; the list per language
// says what a redo would remake. Only dry runs here: the test database is shared.
test('all: a dry run counts the sounds of every language, and the list per language shows each one', async () => {
  const fr = `fr-${tag}`, de = `de-${tag}`;
  await learnerWithCard(fr, 'bonjour');
  await learnerWithCard(de, 'hallo');
  const all = await forgetVoices(db, 'all', { dryRun: true });
  expect(all.sounds).toBeGreaterThanOrEqual(2);
  expect(all.cards).toBeGreaterThanOrEqual(2);
  const list = await voicesByLanguage(db);
  expect(list.find((l) => l.language === fr)).toEqual({ language: fr, sounds: 1 });
  expect(list.find((l) => l.language === de)).toEqual({ language: de, sounds: 1 });
  expect(await forgetVoices(db, fr, { dryRun: true })).toEqual({ sounds: 1, cards: 1 }); // nothing was forgotten
});
