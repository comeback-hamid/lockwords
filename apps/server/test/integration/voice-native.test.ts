import { sql } from 'drizzle-orm';
import { afterAll, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createUsersStore } from '../../src/db/users.js';
import { loadEnv } from '../../src/env.js';
import { createVoiceStore, makeCost, missingVoices, voicesByLanguage } from '../../src/voice/store.js';
import { refreshVoices } from '../../src/voice/voices.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// 2026-12-15: a native voice per language. An old sound is replaced when its learner reaches the word, never for a deck
// nobody opened, and the old file keeps its address.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const voices = createVoiceStore(db);
afterAll(() => pool.end());

async function learner(language: string) {
  const user = crypto.randomUUID();
  await db.execute(sql`insert into users (id, is_guest) values (${user}, true)`);
  await db.execute(sql`insert into profiles (user_id, learning_language, native_language, level, goal, interests) values (${user}, ${language}, 'en', 'beginner', 'travel', '{}')`);
  const deck = async (state: string | null) => ((await db.execute(sql`insert into decks (user_id, topic, title, reason, cefr, status, plan_state) values (${user}, 't', 't', 'r', 'A1', 'ready', ${state}) returning id`)).rows[0] as { id: string }).id;
  return { user, deck };
}
const card = async (deck: string, word: string, voice: string | null, position = 0) =>
  ((await db.execute(sql`insert into cards (deck_id, word, translation, example, example_translation, position, voice_id) values (${deck}, ${word}, 'x', 'x', 'x', ${position}, ${voice}) returning id`)).rows[0] as { id: string }).id;
const voiceOfCard = async (id: string) => ((await db.execute(sql`select voice_id from cards where id = ${id}`)).rows[0] as { voice_id: string }).voice_id;
const lang = () => `native-${crypto.randomUUID().slice(0, 8)}`;

test('a learner’s round replaces the old sounds of their prepared decks only; the other cards of the word move too', async () => {
  const language = lang();
  const me = await learner(language), other = await learner(language);
  const name = await voices.save(language, 'name', Buffer.from('theo')), far = await voices.save(language, 'far', Buffer.from('theo'));
  const open = await me.deck('ready'), closed = await me.deck('skeleton'), theirs = await other.deck('skeleton');
  const mine = await card(open, 'name', name), unopened = await card(closed, 'far', far), shared = await card(theirs, 'name', name);
  const said: string[] = [];
  const deps = { voices, speech: { say: async (t: string) => (said.push(t), Buffer.from(`native:${t}`)) }, voiceOf: () => 'native' };
  await refreshVoices(deps, me.user);
  expect(said).toEqual(['name']);
  const now = await voiceOfCard(mine);
  expect(now).not.toBe(name);
  expect(await voiceOfCard(shared)).toBe(now);
  expect(await voiceOfCard(unopened)).toBe(far);
  expect((await voices.read(now))!.toString()).toBe('native:name');
  expect((await voices.read(name))!.toString()).toBe('theo'); // the old address still plays
  expect(await voices.find(language, 'name')).toBe(now);
  expect((await voicesByLanguage(db)).filter((l) => l.language.startsWith(language))).toEqual([{ language, sounds: 2 }]);
  await refreshVoices(deps, me.user);
  expect(said).toHaveLength(1);
});

test('two runs replace the same sound at the same time: one new sound, both get it', async () => {
  const language = lang();
  await voices.save(language, 'name', Buffer.from('theo'));
  const [a, b] = await Promise.all([voices.save(language, 'name', Buffer.from('1'), 'native'), voices.save(language, 'name', Buffer.from('2'), 'native')]);
  expect(a).toBe(b);
});

test('the scripts leave out decks nobody opened, and count every sound they would make', async () => {
  const language = lang();
  const me = await learner(language);
  const before = await makeCost(db);
  const kept = await voices.save(language, 'kept', Buffer.from('x'));
  const open = await me.deck('ready'), own = await me.deck(null), closed = await me.deck('skeleton');
  await card(open, 'silent', null);
  await card(open, 'kept', kept, 1);
  await card(own, 'silent', null); // the same word: made once
  await card(closed, 'unopened', null);
  const decks = (await missingVoices(db)).map((d) => d.deckId);
  expect(decks).toEqual(expect.arrayContaining([open, own]));
  expect(decks).not.toContain(closed);
  const cost = await makeCost(db);
  expect(cost.sounds - before.sounds).toBe(1);
  expect(cost.characters - before.characters).toBe('silent'.length);
  expect((await makeCost(db, language)).sounds - cost.sounds).toBe(1); // and the kept one, when it is forgotten first
});

test('reading a round starts the replacement for that learner, and does not wait for it', async () => {
  const { user } = await learner(lang());
  const started: unknown[] = [];
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), cards: createCardsStore(db), voiceJobs: { start: (target) => (started.push(target), new Promise(() => {})) } });
  const res = await app.request('/v1/review', { headers: { Authorization: `Bearer ${await t.token({ sub: user })}` } });
  expect(res.status).toBe(200);
  expect(started).toEqual([{ refresh: user }]);
});
