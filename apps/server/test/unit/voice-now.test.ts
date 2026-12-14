import { beforeAll, expect, test } from 'vitest';

import { createApp, type ProfilesStore, type UsersStore } from '../../src/app.js';
import { inlineVoiceJobs } from '../../src/voice/jobs.js';
import type { SpeechMaker } from '../../src/voice/speech.js';
import { wordVoice, type VoiceStore } from '../../src/voice/voices.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Hamid, 2026-12-14: never the phone's own voice. A speaker with no sound yet asks the server, which makes the sound
// now (or finds the kept one) and answers its address. The app then plays it.
const mp3 = (text: string) => Buffer.from(`mp3:${text}`);

function memory(cards: Record<string, { word: string; language: string }> = {}) {
  const sounds = new Map<string, { id: string; data: Buffer }>();
  const linked = new Map<string, string>();
  const store: VoiceStore = {
    card: async (id) => (cards[id] && !linked.has(id) ? cards[id]! : null),
    find: async (language, text) => sounds.get(`${language}|${text}`)?.id ?? null,
    save: async (language, text, data) => {
      const key = `${language}|${text}`;
      if (!sounds.has(key)) sounds.set(key, { id: `3f0c2a52-6f6e-4a55-9d53-0e3c8f2f7a1${sounds.size}`, data });
      return sounds.get(key)!.id;
    },
    link: async (cardId, voiceId) => void linked.set(cardId, voiceId),
    missing: async () => [],
    read: async (id) => [...sounds.values()].find((s) => s.id === id)?.data ?? null,
  };
  return { store, sounds, linked };
}
function speaking(fail = 0) {
  const said: string[] = [];
  let left = fail;
  const speech: SpeechMaker = {
    say: async (text, language) => {
      said.push(`${language}:${text}`);
      if (left-- > 0) throw new Error('no voice now');
      return mp3(text);
    },
  };
  return { speech, said };
}

test('wordVoice: makes the sound once, keeps it, and finds it the next time', async () => {
  const m = memory();
  const { speech, said } = speaking();
  const id = await wordVoice({ voices: m.store, speech }, 'ES', '  hola ');
  expect(said).toEqual(['ES:hola']);
  expect(await wordVoice({ voices: m.store, speech }, 'es', 'hola')).toBe(id);
  expect(said).toHaveLength(1);
});

test('wordVoice: one more try after a failure; two failures throw and keep nothing', async () => {
  const m = memory();
  const flaky = speaking(1);
  await expect(wordVoice({ voices: m.store, speech: flaky.speech }, 'es', 'hola')).resolves.toBeTruthy();
  expect(flaky.said).toHaveLength(2);
  const broken = speaking(2);
  await expect(wordVoice({ voices: memory().store, speech: broken.speech }, 'es', 'adiós')).rejects.toThrow();
});

// The words of a deck being prepared get their sounds while the cards' content is written (2026-12-14), so the deck's
// own sound job only links them.
test('the job for a list of words: their sounds are kept, ready for the cards', async () => {
  const m = memory({ a: { word: 'uno', language: 'es' } });
  const { speech, said } = speaking();
  const jobs = inlineVoiceJobs({ voices: m.store, speech });
  await jobs.start({ language: 'es', words: ['uno', 'dos', 'uno'] });
  await jobs.idle!();
  expect(said.sort()).toEqual(['es:dos', 'es:uno']);
  await jobs.start({ cardId: 'a' });
  await jobs.idle!();
  expect(said).toHaveLength(2); // the card found its kept sound
  expect(m.linked.get('a')).toBeTruthy();
});

let t: Awaited<ReturnType<typeof makeTestKeys>>;
beforeAll(async () => {
  t = await makeTestKeys();
});
const users: UsersStore = { upsert: async (id, isGuest) => ({ id, isGuest, createdAt: new Date() }) };
const profilesFor = (language: string | null): ProfilesStore => ({
  get: async () => (language ? ({ learningLanguage: language } as never) : null),
  upsert: async () => {
    throw new Error('unused');
  },
  setChat: async () => true,
});

async function server(opts: { language?: string | null; fail?: number; cards?: Record<string, { word: string; language: string }>; speech?: boolean } = {}) {
  const m = memory(opts.cards);
  const s = speaking(opts.fail ?? 0);
  const app = createApp({ keys: t.keys, issuer: ISSUER, users, profiles: profilesFor(opts.language === undefined ? 'es' : opts.language), voices: m.store, ...(opts.speech === false ? {} : { wordVoices: { voices: m.store, speech: s.speech } }) });
  const token = await t.token();
  const post = (body: unknown) => Promise.resolve(app.request('https://api.test/v1/voices/word', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
  return { app, m, said: s.said, post };
}

test('POST /v1/voices/word: the sound is made now in the learned language and its address comes back', async () => {
  const { app, said, post } = await server();
  const res = await post({ word: 'hola' });
  expect(res.status).toBe(200);
  const { voiceUrl } = (await res.json()) as { voiceUrl: string };
  expect(voiceUrl).toMatch(/^https:\/\/api\.test\/voices\/[0-9a-f-]{36}$/);
  expect(said).toEqual(['es:hola']);
  const sound = await app.request(new URL(voiceUrl).pathname);
  expect(sound.status).toBe(200);
  // Asked again: the kept sound, no new call.
  expect(((await (await post({ word: 'hola' })).json()) as { voiceUrl: string }).voiceUrl).toBe(voiceUrl);
  expect(said).toHaveLength(1);
});

test('POST /v1/voices/word with the card: the card keeps the sound, but only for its own word', async () => {
  const { m, post } = await server({ cards: { c1: { word: 'hola', language: 'es' }, c2: { word: 'gato', language: 'es' } } });
  expect((await post({ word: 'hola', cardId: 'c1' })).status).toBe(200);
  expect(m.linked.has('c1')).toBe(true);
  expect((await post({ word: 'hola', cardId: 'c2' })).status).toBe(200);
  expect(m.linked.has('c2')).toBe(false); // another word: not linked
});

test('POST /v1/voices/word: no sound could be made = 503, so the speaker shows "no sound" and may be tapped again', async () => {
  expect((await (await server({ fail: 2 })).post({ word: 'hola' })).status).toBe(503);
  expect((await (await server({ speech: false })).post({ word: 'hola' })).status).toBe(503);
});

test('POST /v1/voices/word: a bad word = 400, no profile = 404, no login = 401', async () => {
  const s = await server();
  expect((await s.post({ word: '   ' })).status).toBe(400);
  expect((await s.post({ word: 'x'.repeat(121) })).status).toBe(400);
  expect((await s.post({})).status).toBe(400);
  expect((await (await server({ language: null })).post({ word: 'hola' })).status).toBe(404);
  expect((await s.app.request('/v1/voices/word', { method: 'POST', body: '{"word":"hola"}' })).status).toBe(401);
  expect(s.said).toEqual([]);
});
