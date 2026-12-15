import { expect, test } from 'vitest';

import { LANGUAGES } from '../../src/onboarding/languages.js';
import { ELEVENLABS_VOICE, elevenLabsSpeechMaker } from '../../src/voice/speech.js';
import { GERMAN_VOICE, NATIVE_VOICES, voiceFor } from '../../src/voice/native-voices.js';
import { canReplace, KEEP_FOR_NEW_WORDS, readCredits, tooMuch } from '../../src/voice/credits.js';
import { refreshVoices, wordVoice, type VoiceStore } from '../../src/voice/voices.js';

// Hamid, 2026-12-15: Theo, a German voice, said "name" as the German "Name". So: "I need a voice that default is
// english, we can use german voice for germany, spanish for spanish". One native voice per language, and a sound made
// by another voice is made again only when its learner reaches the word (never for decks nobody opened).

test('every language of the app has its own native voice; English is the default for any other one', () => {
  const voices = LANGUAGES.map((l) => voiceFor(l.code));
  expect(new Set(voices).size).toBe(LANGUAGES.length);
  expect(voiceFor('en')).toBe(ELEVENLABS_VOICE);
  expect(voiceFor('Klingon')).toBe(ELEVENLABS_VOICE);
  expect(voiceFor('de')).toBe(GERMAN_VOICE);
  expect(Object.entries(NATIVE_VOICES).filter(([, id]) => id === GERMAN_VOICE).map(([code]) => code)).toEqual(['de']);
});

test('a language saved as a name or a longer code finds the same voice', () => {
  expect(voiceFor(' Spanish ')).toBe(voiceFor('es'));
  expect(voiceFor('english')).toBe(voiceFor('en'));
  expect(voiceFor('zh-Hant')).toBe(voiceFor('zh'));
  expect(voiceFor('فارسی')).toBe(voiceFor('fa'));
  expect(voiceFor('Klingon', 'my-default')).toBe('my-default');
  expect(voiceFor('en', 'my-default')).toBe('my-default');
  expect(voiceFor('es', 'my-default')).toBe(voiceFor('es'));
});

test('the real call uses the voice of the language, and a typed "English" sends its code', async () => {
  const calls: { url: string; body: { language_code?: string } }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => (calls.push({ url, body: JSON.parse(String(init.body)) }), new Response(new Uint8Array(Buffer.from('mp3'))))) as unknown as typeof fetch;
  const speech = elevenLabsSpeechMaker('k', fetchFn, { voiceFor });
  await speech.say('Name', 'de');
  await speech.say('name', 'english');
  expect(calls[0]!.url).toContain(`/${voiceFor('de')}?`);
  expect(calls[1]!.url).toContain(`/${voiceFor('en')}?`);
  expect(calls.map((c) => c.body.language_code)).toEqual(['de', 'en']);
});

type Sound = { id: string; language: string; text: string; voice: string };
function memory(sounds: Sound[], linked: Record<string, string> = {}) {
  const store: VoiceStore = {
    card: async () => null,
    find: async (language, text, voice) => sounds.find((s) => s.language === language && s.text === text && (voice === undefined || s.voice === voice))?.id ?? null,
    save: async (language, text, _data, voice = '') => (sounds.push({ id: `v${sounds.length + 1}`, language, text, voice }), `v${sounds.length}`),
    link: async (cardId, voiceId) => void (linked[cardId] = voiceId),
    missing: async () => [],
    read: async () => null,
    learning: async () => 'en',
    outdated: async (_user, voice, limit) => Object.entries(linked).filter(([, id]) => sounds.find((s) => s.id === id)!.voice !== voice).map(([id, v]) => ({ id, word: sounds.find((s) => s.id === v)!.text })).slice(0, limit),
  };
  return { store, sounds, linked };
}
const voiceOf = () => 'native';

test('a sound by another voice is not used for a word said now: the native one is made, the old file stays', async () => {
  const m = memory([{ id: 'v1', language: 'en', text: 'name', voice: 'theo' }]);
  const said: string[] = [];
  const deps = { voices: m.store, speech: { say: async (t: string) => (said.push(t), Buffer.from(t)) }, voiceOf };
  const id = await wordVoice(deps, 'en', 'name');
  expect(id).toBe('v2');
  expect(m.sounds.map((s) => s.voice)).toEqual(['theo', 'native']); // a phone that has the old address still plays it
  expect(await wordVoice(deps, 'en', 'name')).toBe('v2');
  expect(said).toEqual(['name']);
});

test('when the native sound cannot be made, the old one is better than silence', async () => {
  const m = memory([{ id: 'v1', language: 'en', text: 'name', voice: 'theo' }]);
  expect(await wordVoice({ voices: m.store, speech: { say: async () => Promise.reject(new Error('quota')) }, voiceOf }, 'en', 'name')).toBe('v1');
});

test('refreshVoices: only the words this learner is at get the native voice; nothing to do = no call', async () => {
  const m = memory([{ id: 'v1', language: 'en', text: 'name', voice: 'theo' }, { id: 'v2', language: 'en', text: 'hand', voice: 'native' }, { id: 'v3', language: 'en', text: 'unopened', voice: 'theo' }], { a: 'v1', b: 'v2' });
  const said: string[] = [];
  const deps = { voices: m.store, speech: { say: async (t: string) => (said.push(t), Buffer.from(t)) }, voiceOf };
  await refreshVoices(deps, 'user');
  expect(said).toEqual(['name']);
  expect(m.linked).toEqual({ a: 'v4', b: 'v2' });
  await refreshVoices(deps, 'user');
  expect(said).toHaveLength(1);
});

test('refreshVoices never throws, and does nothing with no voice of its own (no ElevenLabs key)', async () => {
  const m = memory([{ id: 'v1', language: 'en', text: 'name', voice: 'theo' }], { a: 'v1' });
  const speech = { say: async () => Promise.reject(new Error('down')) };
  expect(await refreshVoices({ voices: m.store, speech }, 'user')).toBe(true);
  expect(await refreshVoices({ voices: m.store, speech, voiceOf }, 'user')).toBe(true);
  expect(m.linked).toEqual({ a: 'v1' });
});

test('refreshVoices: no credits = nothing is made; a failure stops it at once', async () => {
  const m = memory([{ id: 'v1', language: 'en', text: 'name', voice: 'theo' }, { id: 'v2', language: 'en', text: 'hand', voice: 'theo' }], { a: 'v1', b: 'v2' });
  const said: string[] = [];
  const deps = { voices: m.store, speech: { say: async (t: string) => (said.push(t), Promise.reject(new Error('down'))) }, voiceOf };
  await refreshVoices({ ...deps, mayReplace: async () => false }, 'user');
  expect(said).toEqual([]);
  await refreshVoices({ ...deps, mayReplace: async () => true }, 'user');
  expect(said).toEqual(['name', 'name']); // one more try, then no other word
  expect(m.linked).toEqual({ a: 'v1', b: 'v2' });
});

test('the credits: read from ElevenLabs, not known = no; a script needs enough for all of it', async () => {
  const answer = (body: object, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  const credits = await readCredits('k', answer({ tier: 'creator', character_count: 134_054, character_limit: 159_125 }));
  expect(credits).toEqual({ tier: 'creator', used: 134_054, limit: 159_125, left: 25_071 });
  expect(await readCredits('k', answer({}, 401))).toBeNull();
  expect(await readCredits('k', answer({}))).toBeNull();
  expect(canReplace(credits)).toBe(true);
  expect(canReplace({ ...credits!, left: KEEP_FOR_NEW_WORDS })).toBe(false);
  expect(canReplace(null)).toBe(false);
  expect(tooMuch(25_071, credits)).toBeNull();
  expect(tooMuch(299_716, credits)).toMatch(/299,716.*25,071/);
  expect(tooMuch(1, null)).toMatch(/could not be read/);
});
