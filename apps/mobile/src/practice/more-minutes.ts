import { SESSION_CHOICES } from '@/access/limits';
import * as KeyStore from '@/platform/key-store';

// The practice more page asks "How much time do you have?" (Hamid, 2026-12-14; docs/product.md 7.2): 2, 4 or 6 minutes
// (Hamid, 2026-12-23; before: 2, 3 or 4). It starts on 4; a 3 kept by an older version reads as 4. The learner's last pick is kept on the phone and the page starts there next time. It is extra time
// for now only: the daily minimum (Profile), the promise and the reminder texts never read it.
// The key is in SECURE_KEYS, so a fresh install and Delete account forget it.
export const MORE_MINUTES_KEY = 'lockwords.moreMinutes';
export const MORE_DEFAULT = 4;

const valid = (n: number) => (SESSION_CHOICES as readonly number[]).includes(n);

/** The learner's last pick, or 4. */
export async function loadMoreMinutes(): Promise<number> {
  try {
    const n = Number(await KeyStore.getItemAsync(MORE_MINUTES_KEY));
    return valid(n) ? n : MORE_DEFAULT;
  } catch {
    return MORE_DEFAULT;
  }
}
export function saveMoreMinutes(minutes: number) {
  if (!valid(minutes)) return;
  void Promise.resolve()
    .then(() => KeyStore.setItemAsync(MORE_MINUTES_KEY, String(minutes)))
    .catch(() => {}); // not kept this time: the page starts on the old pick
}
