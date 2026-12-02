import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';

import { getSpeechLanguage } from '@/review/speech-language';

// A word is said in one of two ways (V2, Hamid 2026-12-02: the phone's own voice is too poor):
// 1. The card's sound file (`voiceUrl`): made once on the server with a good AI voice. Played when it is loaded.
// 2. The phone's own voice: the fallback, when the card has no file, or the file is not loaded or breaks.

// ---- The phone's own voice ----

// `useApplicationAudioSession: false`: iOS speaks through its own speech session, so the word is heard with the
// ring switch on silent too (with the app's session the phone stayed quiet; Hamid's iPhone, 2026-11-24).
const options = () => ({ language: getSpeechLanguage(), useApplicationAudioSession: false });

let speaking = false;
let warmFor: string | null = null;

// The first word a phone says in a language starts late and with a hiccup: iOS loads the voice then
// (Hamid's iPhone, 2026-11-25). So the voice is loaded before the learner needs it: one letter with no sound,
// when a round's first card or a word card shows (not at app start: it would lower the learner's music for a moment
// each time the app opens). Once per language.
export function warmUpSpeech() {
  const language = getSpeechLanguage() ?? '';
  if (warmFor === language) return;
  warmFor = language;
  Speech.speak('a', { ...options(), volume: 0 });
}

function sayWithPhone(word: string) {
  // A word that is still being said is cut off by the next one; nothing is stopped when the phone is quiet
  // (a stop right before a word makes its start stumble).
  if (speaking) void Speech.stop();
  const done = () => void (speaking = false);
  Speech.speak(word, { ...options(), onStart: () => void (speaking = true), onDone: done, onStopped: done, onError: done });
}

// ---- The card's sound file ----

// How many sounds stay loaded: the card on top, the one under it, and the ones just passed (Undo). About 10 KB each.
export const VOICES_KEPT = 6;
const players = new Map<string, AudioPlayer>(); // by address, oldest first
let playing: AudioPlayer | null = null;
let modeSet = false;

// Loads a card's sound, so the first tap on its speaker has no delay. A screen calls it when the card shows.
// The whole file is downloaded first (`downloadFirst`), then it plays from the phone. Never throws.
export function loadVoice(voiceUrl: string | null | undefined) {
  if (!voiceUrl || players.has(voiceUrl)) return;
  try {
    if (!modeSet) {
      modeSet = true;
      // Heard with the ring switch on silent; other sound (music) gets lower while the word plays, like the phone's voice did.
      void setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers' }).catch(() => {});
    }
    players.set(voiceUrl, createAudioPlayer(voiceUrl, { downloadFirst: true }));
    for (const [oldest, player] of players) {
      if (players.size <= VOICES_KEPT) break;
      players.delete(oldest);
      if (playing === player) playing = null;
      player.remove();
    }
  } catch {
    // No player: the phone's own voice says the word.
  }
}

// true = the file plays. false = it is not there (yet) or it broke.
function playFile(voiceUrl: string): boolean {
  const player = players.get(voiceUrl);
  if (!player?.isLoaded) return false;
  try {
    if (speaking) void Speech.stop();
    if (playing && playing !== player) playing.pause();
    void player.seekTo(0).catch(() => {}); // a second tap starts the word again
    player.play();
    playing = player;
    return true;
  } catch {
    return false;
  }
}

// Says a word in the language being learned. The one place that speaks, for every speaker button.
// `voiceUrl`: the card's sound file, when it has one.
export function sayWord(word: string, voiceUrl?: string | null) {
  if (voiceUrl && playFile(voiceUrl)) return;
  loadVoice(voiceUrl); // not loaded when the card showed: ready for the next tap
  if (playing) {
    try {
      playing.pause();
    } catch {
      // nothing to stop
    }
    playing = null;
  }
  sayWithPhone(word);
}

// Tests only: forget every loaded sound.
export function resetVoices() {
  players.clear();
  playing = null;
  modeSet = false;
  speaking = false;
}
