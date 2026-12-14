import type { SpeechMaker } from './speech.js';

// A word's sound is made once and kept (table word_voices), one per language and text, shared by every card with
// that word. A card points at its sound (cards.voice_id) and the routes send it as `voiceUrl`.
export type VoiceStore = {
  card(cardId: string): Promise<{ word: string; language: string } | null>; // null = no such card, a removed card, or a card that has its sound
  find(language: string, text: string): Promise<string | null>; // the kept sound's id
  save(language: string, text: string, data: Buffer): Promise<string>; // the id; if another run saved it first, that one's id
  link(cardId: string, voiceId: string): Promise<void>;
  missing(deckId: string): Promise<string[]>; // the deck's cards with no sound, in order
  read(id: string): Promise<Buffer | null>;
};
export type VoiceDeps = { voices: VoiceStore; speech: SpeechMaker };

// What a sound is kept under: the word with tidy spaces. Capital letters stay ("Polish" is not "polish").
export const voiceKey = (word: string) => word.trim().replace(/\s+/g, ' ');
const languageKey = (language: string) => language.trim().toLowerCase();

// How many words are said at the same time for one deck.
const AT_ONCE = 4;

// The id of a word's kept sound in a language: found, or made now (one more try after a failure) and kept.
// Throws when it could not be made. Used by the card run below and by `POST /v1/voices/word` (2026-12-14: a speaker
// with no sound yet asks for it, because the phone's own voice is never used).
export async function wordVoice({ voices, speech }: VoiceDeps, language: string, word: string): Promise<string> {
  const text = voiceKey(word), key = languageKey(language);
  if (!text) throw new Error('no word to say');
  const kept = await voices.find(key, text);
  if (kept) return kept;
  const data = await speech.say(text, language).catch(() => speech.say(text, language));
  return voices.save(key, text, data);
}

// Makes sure the card has its sound. Never throws. false = the sound could not be made (the card stays as it is; the
// app asks for it when its speaker is tapped). Safe to run twice: a card with its sound, and a word that has one, make
// no new call. Nobody waits for this, so a failed call is always tried once more.
export async function ensureVoice(deps: VoiceDeps, cardId: string): Promise<boolean> {
  try {
    const card = await deps.voices.card(cardId);
    if (!card || !voiceKey(card.word)) return true;
    await deps.voices.link(cardId, await wordVoice(deps, card.language, card.word));
    return true;
  } catch {
    return false;
  }
}

// The sounds of a list of words, kept before any card points at them (a deck being prepared: its words are said while
// their content is written, so the deck's own sound job only links them). Never throws. false = one is missing.
export async function ensureWords(deps: VoiceDeps, language: string, words: string[]): Promise<boolean> {
  const todo = [...new Set(words.map(voiceKey).filter(Boolean))];
  let next = 0, all = true;
  const worker = async () => {
    while (next < todo.length) {
      const word = todo[next++]!;
      all = (await wordVoice(deps, language, word).then(() => true, () => false)) && all;
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, todo.length) }, worker));
  return all;
}

// Every card of the deck that has no sound yet, a few at a time. Never throws. false = at least one is missing.
export async function ensureDeckVoices(deps: VoiceDeps, deckId: string): Promise<boolean> {
  try {
    const todo = await deps.voices.missing(deckId);
    let next = 0, all = true;
    const worker = async () => {
      while (next < todo.length) all = (await ensureVoice(deps, todo[next++]!)) && all;
    };
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, todo.length) }, worker));
    return all;
  } catch {
    return false;
  }
}
