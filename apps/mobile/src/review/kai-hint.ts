import * as KeyStore from '@/platform/key-store';

// The Kai button's coach (build 18, Hamid 2026-12-09, item 117; docs/product.md 7.0): the first time the back of a
// card shows its round Kai button, the green coach says "Tap Kai to ask about this word". Once per install: the flag
// is kept on the phone.
export const KAI_HINT_KEY = 'lockwords.kaiButtonHintShown'; // listed in SECURE_KEYS, so a fresh install clears it

let shown: boolean | null = null; // null = not read yet

// True until the coach was shown once.
export async function kaiHintDue(): Promise<boolean> {
  if (shown === null) shown = (await KeyStore.getItemAsync(KAI_HINT_KEY).catch(() => null)) === '1';
  return !shown;
}
// The coach is on screen now.
export function markKaiHintShown() {
  shown = true;
  void KeyStore.setItemAsync(KAI_HINT_KEY, '1').catch(() => {});
}
// Delete account (the key is removed by the caller), and tests: read the flag again next time.
export function forgetKaiHint() {
  shown = null;
}
