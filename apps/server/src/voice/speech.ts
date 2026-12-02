import { languageName } from '../llm/make-deck.js';

// The sound of one word or phrase, as a small MP3 (an iPhone plays it as it is). Made once per word and kept (voice/voices.ts).
// `language`: what the learner learns, a code like "es" or a typed name.
export type SpeechMaker = { say(text: string, language: string): Promise<Buffer> };

// OpenAI's audio model for Chat Completions ("the best voice model", its model page, read 2026-12-02).
// Not the Speech API (`/v1/audio/speech`): its models `tts-1`, `tts-1-hd` and `gpt-4o-mini-tts` are switched off on 2027-01-06.
export const SPEECH_MODEL = 'gpt-audio-1.5';
// One voice for every language: OpenAI's voices are not per language, and its docs name `marin` and `cedar` as the best.
export const VOICE = 'marin';
const SPEECH_TIMEOUT_MS = 30_000;
// One word is a few kilobytes of MP3. A bigger answer is not one word (code review I3): it is not kept.
export const MAX_SOUND_BYTES = 512 * 1024;

// The model is a chat model, so it is told to only read. The user message is the word alone.
export const speechPrompt = (language: string) => {
  const name = languageName(language);
  return `You are the voice of a dictionary for learners of ${name}. The user sends one ${name} word or phrase. Say exactly that word or phrase once, in clear, neutral, standard ${name} pronunciation, at a calm natural pace. Say nothing else: no greeting, no explanation, no translation.`;
};

// Letters and numbers only, so "Follow up." and "follow up" are the same words.
const bare = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const sameWords = (a: string, b: string) => bare(a) !== '' && bare(a) === bare(b);

export const openaiSpeechMaker = (apiKey: string, fetchFn: typeof fetch = fetch, model = SPEECH_MODEL): SpeechMaker => ({
  async say(text, language) {
    const res = await fetchFn('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, modalities: ['text', 'audio'], audio: { voice: VOICE, format: 'mp3' }, store: false, messages: [{ role: 'system', content: speechPrompt(language) }, { role: 'user', content: text }] }),
      signal: AbortSignal.timeout(SPEECH_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`speech failed: ${res.status}`);
    const body = (await res.json()) as { choices?: { message?: { audio?: { data?: unknown; transcript?: unknown } } }[] };
    const audio = body.choices?.[0]?.message?.audio;
    if (typeof audio?.data !== 'string' || !audio.data) throw new Error('speech has no audio');
    // The model writes down what it said. Anything but the word (an answer, a greeting) is thrown away.
    if (typeof audio.transcript !== 'string' || !sameWords(audio.transcript, text)) throw new Error('speech said something else');
    const sound = Buffer.from(audio.data, 'base64');
    if (sound.length > MAX_SOUND_BYTES) throw new Error('speech is too big');
    return sound;
  },
});
