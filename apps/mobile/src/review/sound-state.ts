import { useSyncExternalStore } from 'react';

// What a word's speaker shows (Hamid, 2026-12-14: never the phone's voice). Written by `speak.ts`, read by
// `SpeakerIcon`. Its own file, so a test that stands in for `speak.ts` still draws the speaker.
// ready = nothing to show (plays at once, or was never tapped); loading = a spinner; none = the quiet "no sound" look.
export type SoundState = 'ready' | 'loading' | 'none';
const states = new Map<string, SoundState>(); // by word
const listeners = new Set<() => void>();
export const keyOf = (word: string) => word.trim().replace(/\s+/g, ' ');

export function setSoundState(word: string, state: SoundState) {
  const key = keyOf(word);
  if ((states.get(key) ?? 'ready') === state) return;
  if (state === 'ready') states.delete(key);
  else states.set(key, state);
  for (const l of listeners) l();
}
export const soundState = (word: string): SoundState => states.get(keyOf(word)) ?? 'ready';
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
// The state of one word's speaker.
export function useSoundState(word: string): SoundState {
  const key = keyOf(word);
  return useSyncExternalStore(subscribe, () => states.get(key) ?? 'ready');
}
// Tests only (through `resetVoices`).
export function clearSoundStates() {
  states.clear();
  for (const l of listeners) l();
}
