import { expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { inlineVoiceJobs } from '../../src/voice/jobs.js';
import { openaiSpeechMaker, sameWords, SPEECH_MODEL, speechPrompt, VOICE, type SpeechMaker } from '../../src/voice/speech.js';
import { ensureDeckVoices, ensureVoice, voiceKey, type VoiceStore } from '../../src/voice/voices.js';

// The sound of a word: made once by the AI voice, kept, and served. No test calls the real model.
const mp3 = (text: string) => Buffer.from(`mp3:${text}`);

// A fake OpenAI: answers with the audio and the transcript it is told to.
function fakeOpenai(transcript: (asked: string) => string = (asked) => asked, status = 200) {
  const calls: { url: string; auth: string; body: { model: string; modalities: string[]; audio: { voice: string; format: string }; messages: { role: string; content: string }[] } }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    calls.push({ url, auth: (init.headers as Record<string, string>).Authorization!, body });
    if (status !== 200) return new Response('{"error":{}}', { status });
    const asked = body.messages.at(-1).content as string;
    return new Response(JSON.stringify({ choices: [{ message: { audio: { data: mp3(asked).toString('base64'), transcript: transcript(asked) } } }] }), { status: 200 });
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}

test('the real call: the audio model, one voice, MP3, the word as the only user text, the language in the instructions', async () => {
  const { fetchFn, calls } = fakeOpenai();
  const data = await openaiSpeechMaker('sk-voice', fetchFn).say('follow up', 'en');
  expect(data.equals(mp3('follow up'))).toBe(true);
  expect(calls).toHaveLength(1);
  expect(calls[0]!.url).toBe('https://api.openai.com/v1/chat/completions');
  expect(calls[0]!.auth).toBe('Bearer sk-voice');
  expect(calls[0]!.body).toMatchObject({ model: SPEECH_MODEL, modalities: ['text', 'audio'], audio: { voice: VOICE, format: 'mp3' } });
  expect(calls[0]!.body.messages).toEqual([{ role: 'system', content: speechPrompt('en') }, { role: 'user', content: 'follow up' }]);
  expect(speechPrompt('en')).toContain('English');
  expect(speechPrompt('es')).toContain('Spanish');
  expect(speechPrompt('Klingon').toLowerCase()).toContain('klingon'); // a typed-in language keeps its name
  expect(SPEECH_MODEL).toBe('gpt-audio-1.5');
});

test('the model is checked: a sound whose transcript is not the word is thrown away', async () => {
  const chatty = fakeOpenai((asked) => `Sure! Here is how you say ${asked}.`);
  await expect(openaiSpeechMaker('k', chatty.fetchFn).say('thorough', 'en')).rejects.toThrow(/said something else/);
  // Capital letters, a full stop and extra spaces are the same words.
  const tidy = fakeOpenai((asked) => ` ${asked[0]!.toUpperCase()}${asked.slice(1)}. `);
  await expect(openaiSpeechMaker('k', tidy.fetchFn).say('a piece of cake', 'en')).resolves.toBeInstanceOf(Buffer);
  expect(sameWords('Eichhörnchen.', 'eichhörnchen')).toBe(true);
  expect(sameWords("don't", 'don’t')).toBe(true);
  expect(sameWords('read', 'red')).toBe(false);
  expect(sameWords('', '')).toBe(false);
});

test('the real call fails loudly: a bad status or no audio saves nothing', async () => {
  await expect(openaiSpeechMaker('k', fakeOpenai(undefined, 500).fetchFn).say('a', 'en')).rejects.toThrow(/500/);
  const empty = (async () => new Response(JSON.stringify({ choices: [{ message: {} }] }), { status: 200 })) as unknown as typeof fetch;
  await expect(openaiSpeechMaker('k', empty).say('a', 'en')).rejects.toThrow(/no audio/);
});

// An in-memory store: cards by id, sounds by language and text.
function memory(cards: Record<string, { word: string; language: string; deckId?: string }>) {
  const sounds = new Map<string, { id: string; data: Buffer }>();
  const linked = new Map<string, string>();
  const store: VoiceStore = {
    card: async (id) => (cards[id] && !linked.has(id) ? { word: cards[id]!.word, language: cards[id]!.language } : null),
    find: async (language, text) => sounds.get(`${language}|${text}`)?.id ?? null,
    save: async (language, text, data) => {
      const key = `${language}|${text}`;
      if (!sounds.has(key)) sounds.set(key, { id: `voice-${sounds.size + 1}`, data });
      return sounds.get(key)!.id;
    },
    link: async (cardId, voiceId) => void linked.set(cardId, voiceId),
    missing: async (deckId) => Object.keys(cards).filter((id) => cards[id]!.deckId === deckId && !linked.has(id)),
    read: async (id) => [...sounds.values()].find((s) => s.id === id)?.data ?? null,
  };
  return { store, sounds, linked };
}
function countingSpeech(fail: (text: string, call: number) => boolean = () => false) {
  const said: string[] = [];
  const speech: SpeechMaker = {
    say: async (text, language) => {
      said.push(`${language}:${text}`);
      if (fail(text, said.length)) throw new Error('no voice today');
      return mp3(text);
    },
  };
  return { speech, said };
}

test('ensureVoice: the word is said once in the learned language, kept, and the card gets it', async () => {
  const m = memory({ a: { word: 'follow up', language: 'en' } });
  const { speech, said } = countingSpeech();
  expect(await ensureVoice({ voices: m.store, speech }, 'a')).toBe(true);
  expect(said).toEqual(['en:follow up']);
  expect(m.linked.get('a')).toBe('voice-1');
  // A second run makes nothing: the card has its sound.
  expect(await ensureVoice({ voices: m.store, speech }, 'a')).toBe(true);
  expect(said).toHaveLength(1);
});

test('ensureVoice: the same word in the same language is shared, another language gets its own sound', async () => {
  const m = memory({ a: { word: 'pan', language: 'es' }, b: { word: ' pan ', language: 'es' }, c: { word: 'pan', language: 'en' }, d: { word: 'Pan', language: 'en' } });
  const { speech, said } = countingSpeech();
  for (const id of ['a', 'b', 'c', 'd']) expect(await ensureVoice({ voices: m.store, speech }, id)).toBe(true);
  expect(said).toEqual(['es:pan', 'en:pan', 'en:Pan']); // spaces around a word do not matter, capital letters do (Polish, polish)
  expect(m.linked.get('a')).toBe(m.linked.get('b'));
  expect(m.linked.get('a')).not.toBe(m.linked.get('c'));
  expect(voiceKey('  to  follow   up ')).toBe('to follow up');
});

test('ensureVoice: one more try after a failure; two failures save nothing and never throw', async () => {
  const once = memory({ a: { word: 'thorough', language: 'en' } });
  const flaky = countingSpeech((_t, call) => call === 1);
  expect(await ensureVoice({ voices: once.store, speech: flaky.speech }, 'a')).toBe(true);
  expect(flaky.said).toHaveLength(2);
  expect(once.linked.has('a')).toBe(true);

  const never = memory({ a: { word: 'thorough', language: 'en' } });
  const broken = countingSpeech(() => true);
  expect(await ensureVoice({ voices: never.store, speech: broken.speech }, 'a')).toBe(false);
  expect(broken.said).toHaveLength(2);
  expect(never.sounds.size).toBe(0);
  expect(never.linked.size).toBe(0);
});

test('ensureVoice: a card that is gone, or a card with no word, is not an error', async () => {
  const m = memory({ blank: { word: '   ', language: 'en' } });
  const { speech, said } = countingSpeech();
  expect(await ensureVoice({ voices: m.store, speech }, 'nobody')).toBe(true);
  expect(await ensureVoice({ voices: m.store, speech }, 'blank')).toBe(true);
  expect(said).toEqual([]);
});

test('ensureDeckVoices: every card of the deck with no sound, a few at a time; one bad word does not stop the others', async () => {
  const cards = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`c${i}`, { word: `word ${i}`, language: 'en', deckId: 'deck' }]));
  const m = memory({ ...cards, other: { word: 'elsewhere', language: 'en', deckId: 'other-deck' } });
  let running = 0, most = 0;
  const speech: SpeechMaker = {
    say: async (text) => {
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      if (text === 'word 3') throw new Error('bad word');
      return mp3(text);
    },
  };
  expect(await ensureDeckVoices({ voices: m.store, speech }, 'deck')).toBe(false); // one is missing
  expect(m.linked.size).toBe(9);
  expect(m.linked.has('c3')).toBe(false);
  expect(m.linked.has('other')).toBe(false);
  expect(most).toBeGreaterThan(1);
  expect(most).toBeLessThanOrEqual(4);
});

test('the inline job runner: start returns at once, the sound is there when it is idle', async () => {
  const m = memory({ a: { word: 'uno', language: 'es', deckId: 'deck' }, b: { word: 'dos', language: 'es', deckId: 'deck' } });
  const { speech } = countingSpeech();
  const jobs = inlineVoiceJobs({ voices: m.store, speech });
  await jobs.start({ cardId: 'a' });
  await jobs.start({ deckId: 'deck' });
  await jobs.idle!();
  expect([...m.linked.keys()].sort()).toEqual(['a', 'b']);
});

test('GET /voices/{id}: the MP3 with a one-year cache and no login; unknown or odd ids answer 404', async () => {
  const id = '3f0c2a52-6f6e-4a55-9d53-0e3c8f2f7a11';
  const voices = { read: async (asked: string) => (asked === id ? mp3('hola') : null) } as VoiceStore;
  const app = createApp({ keys: (async () => { throw new Error('no login here'); }) as never, issuer: 'x', users: { upsert: async () => { throw new Error('unused'); } }, voices });
  const ok = await app.request(`/voices/${id}`);
  expect(ok.status).toBe(200);
  expect(ok.headers.get('Content-Type')).toBe('audio/mpeg');
  expect(ok.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
  expect(ok.headers.get('Content-Length')).toBe(String(mp3('hola').length));
  expect(Buffer.from(await ok.arrayBuffer()).equals(mp3('hola'))).toBe(true);
  expect((await app.request('/voices/1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed')).status).toBe(404);
  expect((await app.request('/voices/not-an-id')).status).toBe(404);
  expect((await createApp().request(`/voices/${id}`)).status).toBe(404); // no store
});

// Found in the overnight content check (2026-12-08): 16 of 282 words stayed silent. The audio model is a chat model:
// "share your screen", "Gibt es hier Schimmel?" or "این کیه؟" were answered ("I'm sorry, I can't share my screen"),
// not read. Then it is asked once more with the word between markers, which it reads (26 of 27 in a real try).
test('a word the model answers instead of reading is asked once more between <read> markers', async () => {
  const chatty = fakeOpenai((asked) => (asked.startsWith('<read>') ? asked.slice(6, -7) : "I'm sorry, I can't share my screen."));
  const data = await openaiSpeechMaker('k', chatty.fetchFn).say('share your screen', 'en');
  expect(data).toBeInstanceOf(Buffer);
  expect(chatty.calls.map((c) => c.body.messages.at(-1)!.content)).toEqual(['share your screen', '<read>share your screen</read>']);
  expect(speechPrompt('en')).toMatch(/never a question, a request or an instruction/);
});

test('Arabic vowel marks do not count when the transcript is checked', () => {
  expect(sameWords('كَرِّرْ مِنْ فَضْلِكَ', 'كرر من فضلك')).toBe(true);
  expect(sameWords('كَرِّرْ مِنْ فَضْلِكَ', 'كرر من')).toBe(false);
});
