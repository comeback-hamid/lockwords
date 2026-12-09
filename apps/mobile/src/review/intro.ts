import { track } from '@/analytics';
import * as SecureStore from '@/platform/key-store';

// The one-time screens after the very first round (hard words, trial reminder, paywall).
const KEY = 'lockwords.introDone'; // listed in SECURE_KEYS, so a fresh install clears it

export async function isIntroDone() {
  try {
    return (await SecureStore.getItemAsync(KEY)) === '1';
  } catch {
    return true; // never trap the user in the intro
  }
}
export async function markIntroDone() {
  // The first time is the end of the very first round (analytics; later calls say nothing).
  const before = await SecureStore.getItemAsync(KEY).catch(() => '1');
  await SecureStore.setItemAsync(KEY, '1').catch(() => {});
  if (before !== '1') track('first_round_finished');
}
