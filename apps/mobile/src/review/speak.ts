import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';

import { resetAudioMode, setAudioMode } from '@/feel/audio-mode';
import { clearSoundStates, keyOf, setSoundState as setState, soundState } from '@/review/sound-state';
import { voiceAsker } from '@/review/voice-asker';
import { forgetVoice, keepVoice, keptVoice } from '@/review/voice-files';

// A word is said only with its sound file, made once on the server with a good AI voice (V2, Hamid 2026-12-02).
// Hamid, 2026-12-14: **never the phone's own voice.** A word with no file yet (`voiceUrl` missing) asks the server for
// it (`POST /v1/voices/word`, `setVoiceAsker`); the speaker spins meanwhile and the word plays when it is there.
// No sound at all = a quiet "no sound" speaker (`useSoundState` = 'none'); a new tap tries again.

export { useSoundState, type SoundState } from '@/review/sound-state';

// ---- Asking the server ----

// The asker is set by `@/auth/boot` (src/review/voice-asker.ts); tests set it here too.
export { setVoiceAsker, type VoiceAsker } from '@/review/voice-asker';
const known = new Map<string, string>(); // word → the address the server gave
const asking = new Map<string, Promise<string | null>>(); // one ask per word at a time
// How long a tapped word waits for the server's answer. Making a sound takes a few seconds; a request on a weak network
// can hang for minutes, and the speaker must not spin that long (2026-12-15).
export const ASK_WAIT_MS = 15_000;
function askFor(word: string, cardId?: string): Promise<string | null> {
  const key = keyOf(word);
  const kept = known.get(key);
  if (kept) return Promise.resolve(kept);
  const running = asking.get(key);
  if (running) return running;
  const asker = voiceAsker();
  if (!asker) return Promise.resolve(null);
  const ask = asker(word, cardId)
    .then((url) => (known.set(key, url), url))
    .catch(() => null)
    .finally(() => void (asking.get(key) === ask && asking.delete(key))); // a failed ask may be made again by the next tap
  asking.set(key, ask);
  return ask;
}

// The same, but null after `ASK_WAIT_MS`: the hanging ask is let go, so the next tap makes a new one. Its answer is
// still welcome when it comes: the sound is loaded for the next tap.
function askInTime(word: string, cardId?: string): Promise<string | null> {
  const key = keyOf(word);
  const ask = askFor(word, cardId);
  const running = asking.get(key);
  return new Promise((resolve) => {
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      if (running && asking.get(key) === running) asking.delete(key);
      resolve(null);
    }, ASK_WAIT_MS);
    void ask.then((url) => {
      clearTimeout(timer);
      if (!late) return resolve(url);
      if (!url) return;
      loadFile(url);
      if (soundState(word) === 'none') setState(word, 'ready');
    });
  });
}

// ---- The sound files ----

// How many sounds stay loaded: the card on top, the one under it, and the ones just passed (Undo). About 10 KB each.
export const VOICES_KEPT = 6;
// How long a tapped word waits for its file to load before the speaker says "no sound".
const LOAD_WAIT_MS = 10_000;
const LOAD_CHECK_MS = 100;
const players = new Map<string, AudioPlayer>(); // by address, oldest first
let playing: AudioPlayer | null = null;
let wanted: string | null = null; // the word the learner tapped last; only it may start when its sound comes

// The players whose sound was loaded once. On Android `isLoaded` is true only while a sound is ready to go on: at its end
// it turns false, and a replay waited 10 s for a sound the phone had (Hamid, 2026-12-15).
const loadedOnce = new WeakSet<AudioPlayer>();
function isReady(player: AudioPlayer): boolean {
  if (player.isLoaded) loadedOnce.add(player);
  return loadedOnce.has(player);
}

// The player of one sound: from the phone when it is kept there, else downloaded whole first (src/review/voice-files.ts
// on Android, where expo-audio's own download can leave half a file).
function makePlayer(voiceUrl: string): AudioPlayer {
  const kept = keptVoice(voiceUrl);
  if (kept) return createAudioPlayer(kept);
  if (Platform.OS !== 'android') return createAudioPlayer(voiceUrl, { downloadFirst: true });
  const player = createAudioPlayer(null);
  void keepVoice(voiceUrl).then(
    (file) => {
      if (players.get(voiceUrl) === player) player.replace(file);
    },
    () => {
      if (players.get(voiceUrl) === player) dropFile(voiceUrl); // the next tap downloads it again
    },
  );
  return player;
}

function loadFile(voiceUrl: string): AudioPlayer | null {
  const had = players.get(voiceUrl);
  if (had) return had;
  try {
    // Heard with the ring switch on silent; other sound (music) gets lower while the word plays.
    setAudioMode('word');
    const player = makePlayer(voiceUrl);
    players.set(voiceUrl, player);
    for (const [oldest, old] of players) {
      if (players.size <= VOICES_KEPT) break;
      players.delete(oldest);
      if (playing === old) playing = null;
      old.remove();
    }
    return player;
  } catch {
    return null;
  }
}
function dropFile(voiceUrl: string) {
  const player = players.get(voiceUrl);
  players.delete(voiceUrl);
  try {
    player?.remove();
  } catch {
    // gone already
  }
}

// Loads a card's sound, so the first tap on its speaker has no delay. A screen calls it when the card shows.
// The whole file is downloaded first (`downloadFirst`), then it plays from the phone. A card with no file yet asks the
// server for it now (with `word`), once per word. Never throws.
export function loadVoice(voiceUrl: string | null | undefined, word?: string, cardId?: string) {
  if (voiceUrl) {
    loadFile(voiceUrl);
    return;
  }
  if (!word || !keyOf(word)) return;
  void askFor(word, cardId).then((url) => url && loadFile(url));
}

// true = the file plays. false = it is not loaded (yet) or it broke.
function playFile(voiceUrl: string): boolean {
  const player = players.get(voiceUrl);
  if (!player) return false;
  try {
    if (!isReady(player)) return false;
    if (playing && playing !== player) playing.pause();
    setAudioMode('word'); // a feedback sound (`@/feel`) may have set the quiet-on-silent mode
    // A second tap starts the word again. A file that played to its end sometimes ignores `play` until the seek is
    // done (the replay button that "sometimes does nothing", build 12 feedback, item 101): it is started again then.
    void player
      .seekTo(0)
      .then(() => {
        if (playing === player && !player.playing) player.play();
      })
      .catch(() => {});
    player.play();
    playing = player;
    return true;
  } catch {
    return false;
  }
}

function stopPlaying() {
  if (!playing) return;
  try {
    playing.pause();
  } catch {
    // nothing to stop
  }
  playing = null;
}

// The file is loading: it plays when it is loaded, if this word is still the one tapped last.
function playWhenLoaded(word: string, voiceUrl: string) {
  const player = loadFile(voiceUrl);
  if (!player) return setState(word, 'none');
  const started = Date.now();
  const check = () => {
    if (wanted !== keyOf(word)) return setState(word, 'ready'); // another word was tapped since
    // A player let go meanwhile (`VOICES_KEPT`) throws when it is read: the spinner must end then too.
    let isLoaded = false;
    try {
      isLoaded = isReady(player);
    } catch {
      dropFile(voiceUrl);
      return setState(word, 'none');
    }
    if (isLoaded) return setState(word, playFile(voiceUrl) ? 'ready' : 'none');
    if (players.get(voiceUrl) !== player) return setState(word, 'none'); // its download failed
    if (Date.now() - started >= LOAD_WAIT_MS) {
      dropFile(voiceUrl); // the next tap loads it again
      forgetVoice(voiceUrl);
      return setState(word, 'none');
    }
    setTimeout(check, LOAD_CHECK_MS);
  };
  if (isReady(player)) return check();
  setState(word, 'loading');
  setTimeout(check, LOAD_CHECK_MS);
}

// Says a word in the language being learned. The one place that speaks, for every speaker button.
// `voiceUrl`: the card's sound file, when it has one. `cardId`: the card, so the server keeps the sound it makes for it.
export function sayWord(word: string, voiceUrl?: string | null, cardId?: string) {
  wanted = keyOf(word);
  const url = voiceUrl || known.get(keyOf(word));
  if (url && playFile(url)) return setState(word, 'ready');
  stopPlaying();
  if (url) return playWhenLoaded(word, url);
  setState(word, 'loading');
  void askInTime(word, cardId).then((made) => {
    if (!made) return setState(word, 'none');
    playWhenLoaded(word, made);
  });
}

// Tests only: forget every loaded sound, every answer and every state.
export function resetVoices() {
  players.clear();
  playing = null;
  wanted = null;
  known.clear();
  asking.clear();
  clearSoundStates();
  resetAudioMode();
}
