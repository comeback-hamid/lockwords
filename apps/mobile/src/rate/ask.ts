import Constants from 'expo-constants';
import { AppState } from 'react-native';

import { track } from '@/analytics';
import { askedFor, askReason, roundDone, wentWell } from '@/rate/rule';
import { readRateState, saveRateState, startRateState } from '@/rate/state';
import * as StoreReview from '@/rate/store-review';
import { appNow } from '@/review/dev-clock';
import { getRound, onRoundChange } from '@/review/round-store';
import { failedSaves } from '@/review/saver';

// "Rate the app" (item 120; docs/product.md 7.2): the phone's own rating prompt. The first time right after the Day 1
// card (Hamid, 2026-12-14), once more after the next goal of that day, then a moment after the end card of a session
// that went well. The rules are in src/rate/rule.ts. Apple never shows the prompt in TestFlight: only the App Store build.

// The wait after the round card came: its confetti is over by then (the longest, the streak card's, is 2.6 s;
// src/review/confetti.tsx), so the prompt never covers a celebration.
export const ASK_WAIT_MS = 3000;
// The wait after the learner went on from the Day 1 card: the next end card has come in.
export const DAY_ONE_WAIT_MS = 800;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const appVersion = () => Constants.expoConfig?.version ?? '';

// A session just ended (its goal was reached), or the learner went on from the Day 1 card (`dayOne`). Its review day is
// counted; then, when the rule says yes, the phone's prompt is asked for after the wait. `still`: asked after the wait,
// false = the learner moved on (no prompt). Resolves true when the prompt was asked for (the phone itself may still
// show nothing). Never throws.
export async function maybeAskForReview({ well, dayOne = false, still = () => true, version = appVersion() }: { well: boolean; dayOne?: boolean; still?: () => boolean; version?: string }): Promise<boolean> {
  try {
    const state = roundDone(await readRateState(appNow()), appNow());
    await saveRateState(state);
    const reason = askReason(state, appNow(), version, { dayOne, well });
    if (!reason) return false;
    await wait(dayOne ? DAY_ONE_WAIT_MS : ASK_WAIT_MS);
    if (!still()) return false;
    // isAvailableAsync: false on TestFlight and where the phone has no prompt. hasAction alone could be a store link.
    if (!(await StoreReview.isAvailableAsync()) || !(await StoreReview.hasAction())) return false;
    if (!still()) return false;
    await StoreReview.requestReview();
    track('review_prompt_shown', { reason });
    if (__DEV__) console.log(`[rate] review prompt asked for: ${reason}`);
    await saveRateState(askedFor(state, appNow(), version, reason));
    return true;
  } catch {
    return false;
  }
}

// The Review tab watches its rounds while it is in view: `useFocusEffect(watchRounds)`. A round card that comes right
// after the last swipe of a round is the moment. A round card that opens again (a restart, coming back to the tab) is
// not. Leaving the tab, swiping on, or the app going to the background before the wait is over: no prompt.
let screens = 0;
let stop: (() => void) | null = null;
let last = getRound();
let fails = 0; // the saver's count of failed saves at the last round card
let job = 0;

// The ask after the Day 1 card, while it is on its way: the paywall comes after it (paywall/try-pro.ts).
let dayOneAsk: Promise<unknown> = Promise.resolve();
export const dayOneAskDone = () => dayOneAsk;

const onDayOneCard = (r: ReturnType<typeof getRound>) => r.phase === 'end' && !!r.end?.dayOne && r.end.card === 0;
const inFront = () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive';

function onChange() {
  const prev = last;
  const now = getRound();
  last = now;
  // The very first session ends full screen on the Day 1 card in this tab. The learner goes on from it (a swipe to
  // the next end card, or on to Kai's message): ask then, never in the middle of a round.
  if (onDayOneCard(prev) && !onDayOneCard(now)) {
    const mine = ++job;
    dayOneAsk = maybeAskForReview({ well: true, dayOne: true, still: () => mine === job && screens > 0 && getRound().phase !== 'round' && inFront() });
    return;
  }
  // b20: the goal ends a session in the middle of the stream, so cards may still wait after it.
  const ended = prev.phase === 'round' && now.phase === 'end' && !!now.end && !now.end.dayOne && prev.items === now.items;
  if (!ended) return;
  const well = wentWell({ items: now.items.slice(0, now.index), log: now.log }, failedSaves() === fails ? 0 : 1); // the cards met so far
  fails = failedSaves();
  const mine = ++job;
  const here = () => getRound().phase === 'end' && getRound().items === now.items;
  void maybeAskForReview({ well, still: () => mine === job && screens > 0 && here() && inFront() });
}

export function watchRounds(): () => void {
  screens += 1;
  void startRateState(appNow());
  if (!stop) {
    last = getRound();
    stop = onRoundChange(onChange);
  }
  return () => {
    screens -= 1;
    if (screens > 0) return;
    stop?.();
    stop = null;
    job += 1; // a prompt that waits is dropped
  };
}
