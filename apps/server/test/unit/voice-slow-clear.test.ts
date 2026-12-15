import { execFileSync } from 'node:child_process';

import { expect, test } from 'vitest';

import { NATIVE_VOICES } from '../../src/voice/native-voices.js';
import { loadEnv } from '../../src/env.js';
import { reasonOf } from '../../src/monitoring.js';
import { ELEVENLABS_VOICE, elevenLabsSpeechMaker, type SpeechMaker } from '../../src/voice/speech.js';
import { ffmpegStretch, slowSpeech, WORD_SOUND_TEMPO } from '../../src/voice/tempo.js';

// Hamid, 2026-12-14, after listening to samples: every word is said slow, clear and articulated, in every language.
// He heard 0.65, 0.7 and 0.75 and picked 0.75 ("25% slower").
// Each language has its native voice (native-voices.ts) on eleven_v4, and every sound (ElevenLabs and the OpenAI
// backup, so both sound alike) is stretched to 0.75 of its speed with the pitch kept (ffmpeg atempo). No test calls a
// real voice API.

const word: SpeechMaker = { say: async () => Buffer.from('normal-speed') };

// Hamid, 2026-12-15: the default voice is English (Theo, a German voice, says German only: voice-native.test.ts).
test('the default voice is the English one, and the default speed is 0.75', () => {
  expect(ELEVENLABS_VOICE).toBe(NATIVE_VOICES.en);
  expect(WORD_SOUND_TEMPO).toBe(0.75);
  const base = { DATABASE_URL: 'postgres://localhost/x' };
  expect(loadEnv(base).WORD_SOUND_TEMPO).toBe(0.75);
  expect(loadEnv({ ...base, WORD_SOUND_TEMPO: '0.8' }).WORD_SOUND_TEMPO).toBe(0.8);
  expect(() => loadEnv({ ...base, WORD_SOUND_TEMPO: '0.1' })).toThrow(); // atempo takes 0.5 and up
});

test('every made sound goes through the tempo step with 0.75', async () => {
  const calls: { sound: string; tempo: number }[] = [];
  const speech = slowSpeech(word, { tempo: WORD_SOUND_TEMPO, stretch: async (mp3, tempo) => (calls.push({ sound: mp3.toString(), tempo }), Buffer.from('slow')) });
  expect((await speech.say('hola', 'es')).toString()).toBe('slow');
  expect(calls).toEqual([{ sound: 'normal-speed', tempo: 0.75 }]);
});

test('tempo 1 changes nothing and never runs ffmpeg', async () => {
  const speech = slowSpeech(word, { tempo: 1, stretch: async () => Promise.reject(new Error('must not run')) });
  expect((await speech.say('hola', 'es')).toString()).toBe('normal-speed');
});

test('no ffmpeg: the normal-speed sound is kept, one log line, and ffmpeg is not tried again', async () => {
  const lines: string[] = [];
  let tries = 0;
  const missing = Object.assign(new Error('spawn ffmpeg ENOENT'), { code: 'ENOENT' });
  const speech = slowSpeech(word, { tempo: 0.75, stretch: async () => (tries++, Promise.reject(missing)), log: (l) => lines.push(l) });
  expect((await speech.say('hola', 'es')).toString()).toBe('normal-speed');
  expect((await speech.say('adiós', 'es')).toString()).toBe('normal-speed');
  expect(tries).toBe(1);
  expect(lines).toHaveLength(1);
  expect(lines[0]).toMatch(/ffmpeg/);
});

test('the real ffmpeg (missing on this machine = a fallback, never a crash)', async () => {
  const stretch = ffmpegStretch('ffmpeg-that-does-not-exist');
  await expect(stretch(Buffer.from('x'), 0.75)).rejects.toMatchObject({ code: 'ENOENT' });
});

const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

test.skipIf(!hasFfmpeg)('integration: a tiny real MP3 comes back as an MP3 about 1/0.75 times as long', async () => {
  // One second of a tone, made by ffmpeg itself.
  const mp3 = execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-f', 'mp3', 'pipe:1']);
  const slow = await ffmpegStretch()(mp3, 0.75);
  expect(slow.subarray(0, 3).toString() === 'ID3' || (slow[0] === 0xff && (slow[1]! & 0xe0) === 0xe0)).toBe(true);
  // Decoded to raw 8 kHz mono 16-bit samples: 16,000 bytes a second.
  const seconds = (b: Buffer) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-f', 's16le', '-ac', '1', '-ar', '8000', 'pipe:1'], { input: b }).length / 16_000;
  expect(seconds(mp3)).toBeGreaterThan(0.95);
  expect(seconds(slow)).toBeGreaterThan(1.2);
  expect(seconds(slow)).toBeLessThan(1.45);
});

// --- the real ElevenLabs error, and the 19:56 failures (29 "word_sound eleven_v4 Error" lines, 2026-12-14) ---

const eleven = (answers: { status: number; body?: unknown }[]) => {
  let n = 0, open = 0, most = 0;
  const fetchFn = (async () => {
    const a = answers[Math.min(n++, answers.length - 1)]!;
    open++;
    most = Math.max(most, open);
    await new Promise((r) => setTimeout(r, 5));
    open--;
    return a.status === 200 ? new Response(new Uint8Array(Buffer.from('mp3'))) : new Response(JSON.stringify(a.body ?? {}), { status: a.status });
  }) as unknown as typeof fetch;
  return { fetchFn, calls: () => n, most: () => most };
};

test('a failed call says the HTTP status and ElevenLabs\' own reason, in the error and in one log line, never the key', async () => {
  const lines: string[] = [];
  const api = eleven([{ status: 401, body: { detail: { status: 'quota_exceeded', message: 'This request exceeds your quota of 40000.' } } }]);
  const err = await elevenLabsSpeechMaker('secret-key', api.fetchFn, { log: (l) => lines.push(l), sleep: async () => {} }).say('hola', 'es').catch((e: unknown) => e);
  expect(reasonOf(err)).toBe('status 401 quota_exceeded');
  expect(lines).toHaveLength(1);
  expect(lines[0]).toContain('401');
  expect(lines[0]).toContain('quota_exceeded');
  expect(lines[0]).toContain('exceeds your quota');
  expect(lines.join()).not.toContain('secret-key');
  expect(String((err as Error).message)).not.toContain('hola');
});

test('too many at once (429) is tried again with growing waits, then works', async () => {
  const waits: number[] = [];
  const busy = { status: 429, body: { detail: { status: 'too_many_concurrent_requests', message: 'busy' } } };
  const api = eleven([busy, busy, { status: 200 }]);
  const data = await elevenLabsSpeechMaker('k', api.fetchFn, { log: () => {}, sleep: async (ms) => void waits.push(ms) }).say('hola', 'es');
  expect(data.toString()).toBe('mp3');
  expect(api.calls()).toBe(3);
  expect(waits).toHaveLength(2);
  expect(waits[1]!).toBeGreaterThan(waits[0]!);
});

test('a 401 is not tried again', async () => {
  const api = eleven([{ status: 401, body: { detail: { status: 'invalid_api_key' } } }]);
  await expect(elevenLabsSpeechMaker('k', api.fetchFn, { log: () => {}, sleep: async () => {} }).say('hola', 'es')).rejects.toThrow();
  expect(api.calls()).toBe(1);
});

test('at most 3 calls are open at the same time (the Starter plan\'s limit), however many words ask at once', async () => {
  const api = eleven([{ status: 200 }]);
  const speech = elevenLabsSpeechMaker('k', api.fetchFn, { log: () => {} });
  await Promise.all(Array.from({ length: 12 }, (_, i) => speech.say(`w${i}`, 'es')));
  expect(api.calls()).toBe(12);
  expect(api.most()).toBe(3);
});
