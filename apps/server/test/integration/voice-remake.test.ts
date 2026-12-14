import { sql } from 'drizzle-orm';
import { afterAll, expect, test } from 'vitest';

import { createDb } from '../../src/db/client.js';
import { loadEnv } from '../../src/env.js';
import { remakeCost } from '../../src/voice/store.js';

// 2026-12-14: the voice became Theo, said slower. `npm run voices:remake` (dry run by default) says how many kept
// sounds would be made again and what it costs: ElevenLabs counts the characters of each word said. Only the sounds a
// live card uses are made again; a sound no card uses is only forgotten.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
afterAll(() => pool.end());

const tag = crypto.randomUUID().slice(0, 8);
async function deckOf(language: string) {
  const user = crypto.randomUUID();
  await db.execute(sql`insert into users (id, is_guest) values (${user}, true)`);
  await db.execute(sql`insert into profiles (user_id, learning_language, native_language, level, goal, interests) values (${user}, ${language}, 'en', 'beginner', 'travel', '{}')`);
  return ((await db.execute(sql`insert into decks (user_id, topic, title, reason, cefr, status) values (${user}, 't', 't', 'r', 'A1', 'ready') returning id`)).rows[0] as { id: string }).id;
}
const sound = async (language: string, text: string) => ((await db.execute(sql`insert into word_voices (language, text, data) values (${language}, ${text}, ${Buffer.from('old')}) returning id`)).rows[0] as { id: string }).id;
const card = (deck: string, word: string, voice: string | null, removed = false) =>
  db.execute(sql`insert into cards (deck_id, word, translation, example, example_translation, position, voice_id, removed_at) values (${deck}, ${word}, 'x', 'x', 'x', 0, ${voice}, ${removed ? sql`now()` : null})`);

test('counts the kept sounds, the ones a live card uses, and their characters; changes nothing', async () => {
  const before = await remakeCost(db);
  const lang = `fa-${tag}`;
  const deck = await deckOf(lang);
  const salam = await sound(lang, 'سلام'), shared = await sound(lang, 'good morning'), lonely = await sound(lang, 'unused'), gone = await sound(lang, 'removed');
  await card(deck, 'سلام', salam);
  await card(deck, 'good morning', shared);
  await card(deck, 'good morning', shared); // one sound, two cards: made once
  await card(deck, 'removed', gone, true);
  void lonely;
  const after = await remakeCost(db);
  expect(after.sounds - before.sounds).toBe(4);
  expect(after.used - before.used).toBe(2);
  expect(after.characters - before.characters).toBe('سلام'.length + 'good morning'.length);
  expect(after.cards - before.cards).toBe(3);
  expect(await remakeCost(db)).toEqual(after); // read only
});
