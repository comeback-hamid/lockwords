import * as Router from 'expo-router';

import { track } from '@/analytics';
import { api } from '@/auth/boot';
import { markIntroDone } from '@/review/intro';
import { setRound } from '@/review/round-store';

// The very first round (the onboarding practice, Figma O12a to O12e) opens with the tutorial.
// Onboarding calls `startFirstRound()` and then opens `/review/round`. The round screen takes the flag once.
let tutorial = false;

// Loads the round into the round store. False = it could not be loaded (show a retry).
export async function startFirstRound(): Promise<boolean> {
  try {
    const round = await api.fetchRoundItems();
    // Nothing to show (Hamid, build 16, 2026-12-09: the learner's own round of today was done already, and the
    // full-screen round opened empty). No full-screen round then: the Review tab loads what there is. A learner with
    // nothing left has swiped before, so the one-time first round is over for them.
    if (round.items.length === 0) {
      tutorial = false;
      await markIntroDone();
      return false;
    }
    setRound(round.items);
    tutorial = round.items[0]?.kind === 'card'; // the tutorial is taught on a word card
    track('first_round_started', { items: round.items.length });
    return true;
  } catch {
    tutorial = false;
    return false;
  }
}

// The very first round started from Review home (the app was closed at the plan box, so onboarding is finished but the
// first round was never played): the round is already in the store; it opens with the tutorial too (code review A6).
export function askTutorial(items: { kind: string }[]) {
  tutorial = items[0]?.kind === 'card';
}

// Is the round that opens now the one with the tutorial? (Read while the screen is drawn; `takeTutorial` clears it.)
export const isTutorial = () => tutorial;

// The other way to ask for the tutorial: the route `/review/round?tutorial=1` (onboarding opens it like this).
// The round inside the Review tab is not a route of its own, and some tests give the router no parameters.
export function useTutorialRoute(): boolean {
  const read = (Router as { useLocalSearchParams?: () => { tutorial?: string | string[] } }).useLocalSearchParams;
  return (read ? read().tutorial : undefined) === '1';
}

export function takeTutorial(): boolean {
  const was = tutorial;
  tutorial = false;
  return was;
}
