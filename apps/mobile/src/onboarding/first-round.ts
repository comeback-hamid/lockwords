import { api } from '@/auth/boot';
import { markIntroDone } from '@/review/intro';
import { setRound } from '@/review/round-store';

// Loads the first round into the round store, for `/review/round?tutorial=1` (the tutorial is stream D's).
// false = the round could not be loaded, or it is empty.
// When stream D's `startFirstRound` (`@/review/first-round`) is on `v2`, the chat calls that one and this file goes.
export async function startFirstRound(): Promise<boolean> {
  try {
    const cards = await api.fetchRound();
    if (cards.length === 0) return false;
    setRound(cards);
    await markIntroDone(); // the old one-time screens after the first round (trial, paywall) are gone
    return true;
  } catch {
    return false;
  }
}
