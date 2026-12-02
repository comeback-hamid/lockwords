import * as KeyStore from '@/platform/key-store';

// The slide hint of Edit mode (docs/v2/behavior.md, Decks): the first time Edit opens, one row slides left a little,
// shows the red Delete behind it and slides back. Once per install: the flag is kept on the phone.
export const EDIT_HINT_KEY = 'lockwords.editHintShown'; // listed in SECURE_KEYS, so a fresh install clears it

let shown: boolean | null = null; // null = not read yet

// True exactly once: the caller shows the hint now.
export async function takeEditHint(): Promise<boolean> {
  if (shown === null) shown = (await KeyStore.getItemAsync(EDIT_HINT_KEY).catch(() => null)) === '1';
  if (shown) return false;
  shown = true;
  await KeyStore.setItemAsync(EDIT_HINT_KEY, '1').catch(() => {});
  return true;
}

// Delete account (the key is removed by the caller), and tests: read the flag again next time.
export function forgetEditHint() {
  shown = null;
}
export const resetEditHintForTests = forgetEditHint;
