import { useSyncExternalStore } from 'react';

// The Practice button on My plan and on a deck page starts the practice at once (Hamid, 2026-12-14, TestFlight build 25:
// "the Practice button only opens the Practice tab. It must open the practice with cards to flip, at once").
// The button cannot start a session itself: the Practice tab owns the stack, the clock and its pages
// (src/app/(tabs)/review.tsx). So the button leaves an ask here and opens the tab; the tab reads it:
// - on the practice more page or on "See you tomorrow": a new session starts, the same as the tab's own button
//   ("Practice for N more minutes"), with the minutes that button would use;
// - a card is on screen already (the usual case before the day's minutes are reached): nothing to do, the ask is dropped;
// - the tab is still loading, or on its way back from Kai's message or the widget page: the ask waits for the page.
// An ask is good for a short time only, so it can never start a session long after the tap.
// A small store with a hook: the tab reads it in a component, and a plain module call there would be cached by the
// React Compiler (see __tests__/practice-clock-compiler.test.ts).
export const START_ASK_MS = 15_000;

let askedAt: number | null = null;
const listeners = new Set<() => void>();
const set = (next: number | null) => {
  if (next === askedAt) return;
  askedAt = next;
  listeners.forEach((l) => l());
};

export const askPracticeStart = (now: number = Date.now()) => set(now);
export const clearPracticeStart = () => set(null);
export const practiceStartAsked = () => askedAt;
export function usePracticeStartAsked(): number | null {
  return useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), practiceStartAsked, practiceStartAsked);
}

// `where`: what the Practice tab shows: the phase of its stack ('round', 'end', 'kai', 'kaiOpen', 'widget',
// 'widgetOpen', 'more', 'done') or, with no stack, 'loading', 'failed' or 'over'.
// 'start' = start a new session now; 'wait' = not yet (or nothing was asked); 'drop' = forget the ask.
export type StartMove = 'wait' | 'start' | 'drop';
const WAIT = ['loading', 'kai', 'kaiOpen', 'widgetOpen'];
export function practiceStartMove(asked: number | null, where: string, now: number = Date.now()): StartMove {
  if (asked === null) return 'wait';
  if (now - asked > START_ASK_MS) return 'drop';
  if (where === 'more' || where === 'done') return 'start';
  return WAIT.includes(where) ? 'wait' : 'drop';
}
