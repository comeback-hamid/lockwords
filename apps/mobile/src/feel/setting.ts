import { useSyncExternalStore } from 'react';

import { track } from '@/analytics';
import { getItemAsync, setItemAsync } from '@/platform/key-store';

// Profile → "Sounds and vibration" (round 5, part B): one switch for every tap and sound. On by default.
// Kept on the phone. Read once at start; until then it counts as on. Reduce Motion does not change it.
export const FEEL_KEY = 'lockwords.feel';

let on = true;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

export function feelOn() {
  return on;
}

let loading: Promise<boolean> | null = null;
export function loadFeel(): Promise<boolean> {
  loading ??= getItemAsync(FEEL_KEY)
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

export function setFeelOn(value: boolean) {
  on = value;
  loading = Promise.resolve(value); // a late read never undoes the learner's tap
  tell();
  track('sounds_set', { on: value });
  void setItemAsync(FEEL_KEY, value ? 'on' : 'off').catch(() => {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void loadFeel();
  return () => void listeners.delete(listener);
}

// For the Profile row: `const [on, setOn] = useFeelSetting();`
export function useFeelSetting(): [boolean, (value: boolean) => void] {
  return [useSyncExternalStore(subscribe, feelOn, feelOn), setFeelOn];
}

// Tests only.
export function resetFeel() {
  on = true;
  loading = null;
  listeners.clear();
}
