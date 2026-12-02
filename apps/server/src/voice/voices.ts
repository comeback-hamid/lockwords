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

// Makes sure the card has its sound. Never throws. false = the sound could not be made (the card stays as it is; the
// app uses the phone's own voice). Safe to run twice: a card with its sound, and a word that has one, make no new call.
// Nobody waits for this, so a failed call is always tried once more.
export async function ensureVoice({ voices, speech }: VoiceDeps, cardId: string): Promise<boolean> {
  try {
    const card = await voices.card(cardId);
    if (!card) return true;
    const text = voiceKey(card.word), language = languageKey(card.language);
    if (!text) return true;
    let id = await voices.find(language, text);
    if (!id) {
      const data = await speech.say(text, card.language).catch(() => speech.say(text, card.language));
      id = await voices.save(language, text, data);
    }
    await voices.link(cardId, id);
    return true;
  } catch {
    return false;
  }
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
