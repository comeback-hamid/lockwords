import { sql } from 'drizzle-orm';
import { PgBoss } from 'pg-boss';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createCardsStore } from '../../src/db/cards.js';
import { createDb } from '../../src/db/client.js';
import { createDecksStore } from '../../src/db/decks.js';
import { createProfilesStore } from '../../src/db/profiles.js';
import { createUsersStore } from '../../src/db/users.js';
import { createQueuedDeckJobs } from '../../src/decks/queued-jobs.js';
import { loadEnv } from '../../src/env.js';
import { fixtureDeckMaker } from '../../src/llm/fixture.js';
import { createQueuedVoiceJobs } from '../../src/voice/jobs.js';
import type { SpeechMaker } from '../../src/voice/speech.js';
import { createVoiceStore, missingVoices } from '../../src/voice/store.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Word sounds on the real database and the real queue. The voice is a stand-in: no test calls the model.
const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const boss = new PgBoss(env.DATABASE_URL);
const voices = createVoiceStore(db);
const said: string[] = [];
const speech: SpeechMaker = { say: async (text, language) => (said.push(`${language}:${text}`), Buffer.from(`mp3:${language}:${text}`)) };
type Call = (path: string, method?: string, body?: unknown) => Promise<Response>;
let call: (sub: string) => Promise<Call>;

beforeAll(async () => {
  await boss.start();
  const profiles = createProfilesStore(db), decks = createDecksStore(db);
  const voiceJobs = await createQueuedVoiceJobs(boss, { voices, speech });
  const deckJobs = await createQueuedDeckJobs(boss, db, { profiles, decks, deckMaker: fixtureDeckMaker, voiceJobs });
  const t = await makeTestKeys();
  call = async (sub) => {
    const headers = { Authorization: `Bearer ${await t.token({ sub })}`, 'Content-Type': 'application/json' };
    return async (path, method = 'GET', body) =>
      createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), profiles, decks, deckMaker: fixtureDeckMaker, deckJobs, cards: createCardsStore(db), voices, voiceJobs }).request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
}, 30_000);
afterAll(async () => {
  await boss.stop();
  await pool.end();
});

// A language nobody else in the test database learns, so the sounds of this run are its own.
const language = `voice-test-${crypto.randomUUID().slice(0, 8)}`;
const profile = { learningLanguage: language, nativeLanguage: 'en', level: 'beginner', knownWords: 600, cefr: 'A2', goal: 'travel', goalOther: null, interests: ['food'] };
type Card = { id: string; word: string; voiceUrl?: string | null };
type Deck = { id: string; status: string; cards: Card[] };
const json = async <T>(r: Promise<Response>) => (await (await r).json()) as T;

// Makes a deck and waits until every card has its sound.
async function deckWithVoices(me: Call) {
  const { id } = await json<Deck>(me('/v1/decks', 'POST', { topic: 'ordering food' }));
  await me(`/v1/decks/${id}/generate`, 'POST');
  for (let i = 0; i < 150; i++) {
    const deck = await json<Deck>(me(`/v1/decks/${id}`));
    if (deck.status === 'ready' && deck.cards.length && deck.cards.every((c) => c.voiceUrl)) return deck;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('the deck never got its sounds');
}

test('a new deck: every card gets a voiceUrl in the background, on the deck page and in the round, and the file is served', async () => {
  const me = await call(crypto.randomUUID());
  await me('/v1/profile', 'PUT', profile);
  const deck = await deckWithVoices(me);
  expect(said.length).toBe(deck.cards.length); // one call per word
  expect(said.every((s) => s.startsWith(`${language}:`))).toBe(true);

  const first = deck.cards[0]!;
  expect(first.voiceUrl).toMatch(/^http:\/\/localhost\/voices\/[0-9a-f-]{36}$/);
  const file = await me(new URL(first.voiceUrl!).pathname);
  expect(file.status).toBe(200);
  expect(file.headers.get('Content-Type')).toBe('audio/mpeg');
  expect(Buffer.from(await file.arrayBuffer()).toString()).toBe(`mp3:${language}:${first.word}`);

  const round = await json<{ cards: Card[] }>(me('/v1/review'));
  expect(round.cards.length).toBeGreaterThan(0);
  expect(round.cards.every((c) => c.voiceUrl?.includes('/voices/'))).toBe(true);
}, 30_000);

test('a second learner with the same words: no new sound is made, the cards share the kept ones', async () => {
  const before = said.length;
  const me = await call(crypto.randomUUID());
  await me('/v1/profile', 'PUT', profile);
  const deck = await deckWithVoices(me);
  expect(said.length).toBe(before);
  const kept = (await db.execute(sql`select count(*)::int as n from word_voices where language = ${language}`)).rows[0] as { n: number };
  expect(kept.n).toBe(new Set(deck.cards.map((c) => c.word.trim())).size);
}, 30_000);

test('older cards: the count for the backfill script sees a card with no sound, and not one that has it', async () => {
  const me = await call(crypto.randomUUID());
  await me('/v1/profile', 'PUT', profile);
  const deck = await deckWithVoices(me);
  expect((await missingVoices(db)).some((d) => d.deckId === deck.id)).toBe(false);
  await db.execute(sql`update cards set voice_id = null where id = ${deck.cards[0]!.id}`);
  expect((await missingVoices(db)).find((d) => d.deckId === deck.id)?.words).toBe(1);
  expect((await json<Deck>(me(`/v1/decks/${deck.id}`))).cards[0]!.voiceUrl).toBeUndefined(); // no sound = no voiceUrl
});
