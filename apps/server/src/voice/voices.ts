import { logFailure } from '../log.js';
import type { SpeechMaker } from './speech.js';

// A word's sound is made once and kept (table word_voices), one per language and text, shared by every card with
// that word. A card points at its sound (cards.voice_id) and the routes send it as `voiceUrl`.
export type VoiceStore = {
  card(cardId: string): Promise<{ word: string; language: string } | null>; // null = no such card, a removed card, or a card that has its sound
  find(language: string, text: string, voice?: string): Promise<string | null>; // the kept sound's id; with `voice`, only a sound made by that voice
  save(language: string, text: string, data: Buffer, voice?: string): Promise<string>; // the id; if another run saved it first, that one's id
  link(cardId: string, voiceId: string): Promise<void>;
  missing(deckId: string): Promise<string[]>; // the deck's cards with no sound, in order
  read(id: string): Promise<Buffer | null>;
  // For `refreshVoices`: the language the learner learns, and the cards they are at whose sound is by another voice.
  learning?(userId: string): Promise<string | null>;
  outdated?(userId: string, voice: string, limit: number): Promise<{ id: string; word: string }[]>;
};
// `voiceOf`: the voice that says a language now (native-voices.ts). A kept sound by another voice is made again when a
// learner reaches its word. Left out or undefined (no ElevenLabs key): any kept sound is good.
// `mayReplace`: are there credits for it (credits.ts)? Asked once before a learner's old sounds are said again.
export type VoiceDeps = { voices: VoiceStore; speech: SpeechMaker; voiceOf?: (language: string) => string | undefined; mayReplace?: () => Promise<boolean> };

// What a sound is kept under: the word with tidy spaces. Capital letters stay ("Polish" is not "polish").
export const voiceKey = (word: string) => word.trim().replace(/\s+/g, ' ');
const languageKey = (language: string) => language.trim().toLowerCase();

// How many words are said at the same time for one deck.
const AT_ONCE = 4;

// The id of a word's kept sound in a language: found, or made now (one more try after a failure) and kept.
// Throws when it could not be made. Used by the card run below and by `POST /v1/voices/word` (2026-12-14: a speaker
// with no sound yet asks for it, because the phone's own voice is never used).
export async function wordVoice(deps: VoiceDeps, language: string, word: string): Promise<string> {
  try {
    return await currentVoice(deps, language, word);
  } catch (e) {
    const old = deps.voiceOf ? await deps.voices.find(languageKey(language), voiceKey(word)) : null; // a sound by another voice is better than none
    if (old) return old;
    throw e;
  }
}

// The same, but only a sound by the voice the language has now; throws when that one cannot be made.
async function currentVoice({ voices, speech, voiceOf }: VoiceDeps, language: string, word: string): Promise<string> {
  const text = voiceKey(word), key = languageKey(language), voice = voiceOf?.(language);
  if (!text) throw new Error('no word to say');
  const kept = await voices.find(key, text, voice);
  if (kept) return kept;
  const data = await speech.say(text, language).catch(() => speech.say(text, language));
  return voices.save(key, text, data, voice);
}

// The words a learner is at (the words due now and their prepared decks, `outdated` in store.ts), said again by the
// native voice when another one made their sound (2026-12-15). Started when a round is read, never waited for.
// Nothing is made for a deck nobody opened: on 2026-12-14 a remake of everything made 23,000 sounds. Never throws, and
// stops at the first failure: the old sounds stay and play, and a later round goes on. So it always answers true (the
// queue does not try it again).
const REFRESH = 40;
export async function refreshVoices(deps: VoiceDeps, userId: string): Promise<boolean> {
  try {
    const language = await deps.voices.learning?.(userId);
    const voice = language ? deps.voiceOf?.(language) : undefined;
    if (!language || !voice) return true;
    const old = (await deps.voices.outdated?.(userId, voice, REFRESH)) ?? [];
    if (!old.length || (deps.mayReplace && !(await deps.mayReplace()))) return true;
    for (const card of old) await deps.voices.link(card.id, await currentVoice(deps, language, card.word));
  } catch (error) {
    logFailure('word-voice-refresh', userId, error);
  }
  return true;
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
