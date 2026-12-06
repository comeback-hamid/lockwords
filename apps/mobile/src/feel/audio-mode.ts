import { setAudioModeAsync } from 'expo-audio';

// The app plays two kinds of sound, and iOS has one audio mode for the whole app (round 5, part B):
// - `word`: a word's sound file. Heard with the ring switch on silent; music gets lower while the word plays.
// - `feel`: the short feedback sounds (`play`). Quiet when the phone is on silent; music keeps playing under them.
// Each player asks for its mode right before it plays; the mode is changed only when it is different.
export type AudioMode = 'word' | 'feel';

const MODES = {
  word: { playsInSilentMode: true, interruptionMode: 'duckOthers' },
  feel: { playsInSilentMode: false, interruptionMode: 'mixWithOthers' },
} as const;

let current: AudioMode | null = null;

export function setAudioMode(mode: AudioMode) {
  if (current === mode) return;
  current = mode;
  void setAudioModeAsync(MODES[mode]).catch(() => {
    current = null; // try again next time
  });
}

// Tests only.
export function resetAudioMode() {
  current = null;
}
