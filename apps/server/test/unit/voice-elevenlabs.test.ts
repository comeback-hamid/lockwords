import { expect, test } from 'vitest';

import { loadEnv } from '../../src/env.js';
import { ELEVENLABS_MODEL, ELEVENLABS_VOICE, elevenLabsSpeechMaker, MAX_SOUND_BYTES, speechFor, type SpeechMaker } from '../../src/voice/speech.js';

// Hamid, 2026-12-07: "Arabic pronunciation is poor". 2026-12-14: "after I provide ElevenLabs, it's better to use
// ElevenLabs": once ELEVENLABS_API_KEY is set, every language's word sounds come from it (ELEVENLABS_LANGUAGES = all by
// default), and OpenAI says the word when ElevenLabs fails. Without the key nothing changes. No test calls the real API.
const mp3 = Buffer.from('mp3:مرحبا');

function fakeEleven(status = 200, body: Buffer = mp3) {
  const calls: { url: string; key: string; body: { text: string; model_id: string; language_code?: string } }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, key: (init.headers as Record<string, string>)['xi-api-key']!, body: JSON.parse(String(init.body)) });
    return new Response(status === 200 ? new Uint8Array(body) : '{"detail":{}}', { status });
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}
const fake = (name: string): SpeechMaker & { said: string[] } => {
  const said: string[] = [];
  return { said, say: async (text, language) => (said.push(`${name}:${language}:${text}`), Buffer.from(name)) };
};

test('the real call: text to speech with the voice, the newest multilingual model, MP3 and the language code', async () => {
  const { fetchFn, calls } = fakeEleven();
  const data = await elevenLabsSpeechMaker('el-key', fetchFn).say('مرحبا', 'ar');
  expect(data.equals(mp3)).toBe(true);
  expect(calls).toHaveLength(1);
  expect(calls[0]!.url).toBe(`https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE}?output_format=mp3_44100_64`);
  expect(calls[0]!.key).toBe('el-key');
  expect(calls[0]!.body).toEqual({ text: 'مرحبا', model_id: ELEVENLABS_MODEL, language_code: 'ar' });
  expect(ELEVENLABS_MODEL).toBe('eleven_v4');
});

test('the language code: a code is sent (its main part), a typed-in language name is not', async () => {
  const { fetchFn, calls } = fakeEleven();
  const eleven = elevenLabsSpeechMaker('k', fetchFn);
  await eleven.say('你好', 'zh-Hant');
  await eleven.say('سلام', ' FA ');
  await eleven.say('hola', 'Klingon');
  expect(calls.map((c) => c.body.language_code)).toEqual(['zh', 'fa', undefined]);
});

test('another voice and model can be set', async () => {
  const { fetchFn, calls } = fakeEleven();
  await elevenLabsSpeechMaker('k', fetchFn, { voiceId: 'v123', model: 'eleven_v3' }).say('hola', 'Klingon');
  expect(calls[0]!.url).toContain('/text-to-speech/v123?');
  expect(calls[0]!.body).toEqual({ text: 'hola', model_id: 'eleven_v3' }); // a typed-in language: no code
});

test('a failed call, an empty answer and a too big answer throw, so nothing is kept', async () => {
  await expect(elevenLabsSpeechMaker('k', fakeEleven(401).fetchFn).say('x', 'ar')).rejects.toThrow();
  await expect(elevenLabsSpeechMaker('k', fakeEleven(200, Buffer.alloc(0)).fetchFn).say('x', 'ar')).rejects.toThrow();
  await expect(elevenLabsSpeechMaker('k', fakeEleven(200, Buffer.alloc(MAX_SOUND_BYTES + 1)).fetchFn).say('x', 'ar')).rejects.toThrow();
});

test('the switch: the chosen languages go to ElevenLabs, every other language to the usual voice', async () => {
  const openai = fake('openai'), eleven = fake('eleven');
  const speech = speechFor({ openai, elevenlabs: eleven, elevenLanguages: ['ar'] })!;
  await speech.say('مرحبا', 'ar');
  await speech.say('مرحبا', 'AR ');
  await speech.say('hola', 'es');
  expect(eleven.said).toEqual(['eleven:ar:مرحبا', 'eleven:AR :مرحبا']);
  expect(openai.said).toEqual(['openai:es:hola']);
});

test('all: every language goes to ElevenLabs; when ElevenLabs fails, OpenAI says the word', async () => {
  const openai = fake('openai'), eleven = fake('eleven');
  const speech = speechFor({ openai, elevenlabs: eleven, elevenLanguages: ['all'] })!;
  await speech.say('hola', 'es');
  await speech.say('Klingon word', 'Klingon');
  expect(eleven.said).toEqual(['eleven:es:hola', 'eleven:Klingon:Klingon word']);
  expect(openai.said).toEqual([]);
  const broken: SpeechMaker = { say: async () => Promise.reject(new Error('quota')) };
  const fallback = speechFor({ openai, elevenlabs: broken, elevenLanguages: ['all'] })!;
  expect((await fallback.say('hola', 'es')).toString()).toBe('openai');
  expect(openai.said).toEqual(['openai:es:hola']);
  await expect(speechFor({ elevenlabs: broken, elevenLanguages: ['all'] })!.say('hola', 'es')).rejects.toThrow();
});

test('no ElevenLabs key: everything as before; only an ElevenLabs key: only its languages get a sound', async () => {
  const openai = fake('openai'), eleven = fake('eleven');
  expect(speechFor({ openai, elevenLanguages: ['ar'] })).toBe(openai);
  expect(speechFor({ elevenLanguages: ['ar'] })).toBeUndefined();
  const only = speechFor({ elevenlabs: eleven, elevenLanguages: ['ar'] })!;
  await only.say('مرحبا', 'ar');
  await expect(only.say('hola', 'es')).rejects.toThrow();
});

test('the settings: off by default, every language by default once the key is there', () => {
  const base = { DATABASE_URL: 'postgres://localhost/x' };
  expect(loadEnv(base).ELEVENLABS_API_KEY).toBeUndefined();
  expect(loadEnv(base).ELEVENLABS_LANGUAGES).toEqual(['all']);
  expect(loadEnv({ ...base, ELEVENLABS_LANGUAGES: ' ' }).ELEVENLABS_LANGUAGES).toEqual(['all']);
  expect(loadEnv({ ...base, ELEVENLABS_LANGUAGES: 'ar, fa' }).ELEVENLABS_LANGUAGES).toEqual(['ar', 'fa']);
});
