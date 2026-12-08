import { useSyncExternalStore } from 'react';

import { getItemAsync, setItemAsync } from '@/platform/key-store';

// V3 (docs/product.md 7.0, "Review screen layout"): the speaker in the round's top bar. On = every swipe says the
// word; off = a swipe is silent. One setting, kept on the phone, on by default. The card's own speaker always speaks.
export const WORD_SOUND_KEY = 'lockwords.wordSound';

let on = true;
let loading: Promise<boolean> | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

export const wordSoundOn = () => on;

export function loadWordSound(): Promise<boolean> {
  loading ??= getItemAsync(WORD_SOUND_KEY)
    .then((saved) => {
      if (saved === 'off' || saved === 'on') {
        on = saved === 'on';
        tell();
      }
      return on;
    })
    .catch(() => on);
  return loading;
}

export function setWordSound(value: boolean) {
  on = value;
  loading = Promise.resolve(value); // a late read never undoes the learner's tap
  tell();
  void setItemAsync(WORD_SOUND_KEY, value ? 'on' : 'off').catch(() => {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void loadWordSound();
  return () => void listeners.delete(listener);
}

export function useWordSound(): [boolean, (value: boolean) => void] {
  return [useSyncExternalStore(subscribe, wordSoundOn, wordSoundOn), setWordSound];
}

// Tests only.
export function resetWordSound() {
  on = true;
  loading = null;
  listeners.clear();
}
