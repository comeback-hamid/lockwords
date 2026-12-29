import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { platform } from '@/access/access';
import { api } from '@/auth/boot';
import * as KeyStore from '@/platform/key-store';
import { appNow } from '@/review/dev-clock';
import { reviewDayOf } from '@/review/round-keeper';
import { newSessionLog } from '@/review/round-store';

import { onActivity } from './activity-note';
import { advance, newClock, run, stop, touched, waited, type Clock } from './clock';

// b20-practice-minutes (docs/product.md 7.2 "Practice minutes"; specs/review/mobile): the day's practice time and the
// session on screen. A session starts at 0:00 and ends at the learner's minutes (2, 3 or 4): the day's first one, then
// one per "Practice for N more minutes". The phone counts active seconds (`clock.ts`) and sends the day's total to the
// server (`POST /v1/review/practice-time`) every 30 s while the clock runs, when the clock stops (the app leaves the
// front) and at the goal. A send that fails is tried again 30 s later; it never shows an error.
// Hamid, 2026-12-13: the clock runs on every screen while the app is in front (`PracticeActivity` at the app's root);
// only 30 s with no touch, scroll or typing pauses it. It never goes down.
// Hamid, 2026-12-15: a wait for the app never takes from the learner's time. While any part of the app that is on screen
// waits (`practiceWait`), the clock stands still.
// Kept on the phone (`lockwords.practice`, in SECURE_KEYS), so a restart the same review day opens where it was; the
// next review day (04:00) starts at 0:00.
// `stage`: 'play' = the clock and the cards; 'ended' = the goal was reached, the end cards and what follows them;
// 'more' = the practice more page; 'done' = "See you tomorrow" for the rest of the day.
export const PRACTICE_KEY = 'lockwords.practice';
export type Stage = 'play' | 'ended' | 'more' | 'done';
// `minutes`: the daily minimum (onboarding, Profile). `extraMinutes`: the length of a "Practice for N more minutes"
// session, picked on the practice more page (2, 4 or 6; Hamid, 2026-12-23). It is extra time for now only: it never
// changes `minutes`, the promise or the reminders. null = the day's first session.
// free-limits (Hamid, 2026-12-14): `usedMinutes` = the minutes of the sessions started today (the day's first one,
// counted at its goal, plus each "more" session); a free learner has 4 a day (src/access/). `pending` = session
// starts the server has not heard of yet (offline), sent in order with the next call.
export type SessionStart = { minutes: number; first: boolean };
export type Practice = { day: string; dayMs: number; startMs: number; extra: boolean; goals: number; stage: Stage; minutes: number; extraMinutes: number | null; usedMinutes: number; pending: SessionStart[] };

// Dev builds may make a minute shorter, so a Maestro flow reaches the goal fast. Release builds ignore it.
const devMinute = Number(process.env.EXPO_PUBLIC_PRACTICE_MINUTE_SECONDS);
export const MINUTE_S = __DEV__ && devMinute > 0 ? devMinute : 60;
const SEND_EVERY_S = 30;
const KEEP_EVERY_MS = 5_000;
// The clock is read four times a second and drawn when its second changes. Read once a second, a late timer made one
// second stay on screen for two and the next one skipped, as if the clock had stopped (Hamid, 2026-12-23).
const TICK_MS = 250;
export const DEFAULT_MINUTES = 2; // Hamid, 2026-12-13: onboarding asks for 2 minutes

const today = () => reviewDayOf(appNow());
const fresh = (minutes = DEFAULT_MINUTES): Practice => ({ day: today(), dayMs: 0, startMs: 0, extra: false, goals: 0, stage: 'play', minutes, extraMinutes: null, usedMinutes: 0, pending: [] });
let state: Practice = fresh();
let clock: Clock = newClock();
let ticker: ReturnType<typeof setInterval> | null = null;
let sent = 0; // the seconds the server has
let tried = 0; // the seconds of the last try
let kept = 0; // when the state was last written to the phone (ms)
let goalSent = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const now = () => appNow().getTime();

function keep() {
  kept = now();
  try {
    void KeyStore.setItemAsync(PRACTICE_KEY, JSON.stringify(state)).catch(() => {});
  } catch {
    // Not kept this time: the next change writes it.
  }
}
// Nothing changed: no save and no new render (a screen that reloads on each render would never stop).
const sameValue = (x: unknown, y: unknown) => x === y || (Array.isArray(x) && Array.isArray(y) && JSON.stringify(x) === JSON.stringify(y)); // `pending` is a new list after each read
const same = (a: Practice, b: Practice) => (Object.keys(b) as (keyof Practice)[]).every((k) => sameValue(a[k], b[k])) && Object.keys(a).length === Object.keys(b).length;
function set(next: Practice, save = true) {
  if (same(state, next)) return;
  state = next;
  if (save) keep();
  notify();
}
function send(force = false) {
  const s = Math.floor(state.dayMs / 1000);
  if (s <= sent) return;
  if (!force && s - tried < SEND_EVERY_S) return; // every 30 counted seconds; a failed send is tried again 30 s later
  tried = s;
  void Promise.resolve()
    .then(() => api.savePracticeTime(s))
    .then(() => void (sent = Math.max(sent, s)))
    .catch(() => {}); // tried again later; the clock goes on
}
// free-limits: tell the server about the sessions it has not heard of, one by one in order. A failed call stops; the
// next session start or a later send tries again. The larger count of the phone and the server wins.
let telling = false;
function tellSessions() {
  if (telling || state.pending.length === 0) return;
  telling = true;
  const [first] = state.pending;
  const day = state.day;
  void Promise.resolve()
    .then(() => api.startPracticeSession(first!.minutes, first!.first, platform()))
    .then((answer) => {
      telling = false;
      if (state.day !== day) return;
      set({ ...state, pending: state.pending.slice(1), usedMinutes: Math.max(state.usedMinutes, answer?.usedMinutes ?? 0) });
      tellSessions();
    })
    .catch(() => void (telling = false)); // offline: told later
}
function sessionStarted(minutes: number, first: boolean, next: Practice) {
  set({ ...next, usedMinutes: next.usedMinutes + minutes, pending: [...next.pending, { minutes, first }] });
  tellSessions();
}

// A new review day: 0:00, the day's first session. A running clock goes on counting from 0:00.
function checkDay() {
  if (state.day === today()) return;
  clock = { ...newClock(), at: clock.at === null ? null : now(), touch: clock.touch };
  sent = 0;
  tried = 0;
  goalSent = false;
  telling = false;
  newSessionLog(); // yesterday's answers are not this session's (the end cards count from the log)
  set(fresh(state.minutes));
}

export const practiceState = () => state;
// From a given state, so a hook can read them from the state it subscribes to (see `useSessionClock`).
/** The minutes of the session on screen: the daily minimum, or the pick of a "practice more" session. */
export const sessionMinutesOf = (p: Practice) => (p.extra && p.extraMinutes ? p.extraMinutes : p.minutes);
export const goalSecondsOf = (p: Practice) => sessionMinutesOf(p) * MINUTE_S;
export const sessionSecondsOf = (p: Practice) => Math.max(0, Math.floor((p.dayMs - p.startMs) / 1000));
export const goalSeconds = () => goalSecondsOf(state);
export const sessionSeconds = () => sessionSecondsOf(state);
export const goalHit = () => state.stage === 'play' && sessionSeconds() >= goalSeconds();

// The waits that are open now, with the moment each began. One wait holds the clock for `MAX_WAIT_MS` at most, so a wait
// that is forgotten never freezes the clock.
export const MAX_WAIT_MS = 60_000;
const waits = new Map<symbol, number>();
const waiting = () => [...waits.values()].some((since) => now() - since < MAX_WAIT_MS);
const counted = () => (waiting() ? waited(clock, now()) : advance(clock, now()));
// The app waits (cards, an answer of the server): the clock stands still until the function it gives is called.
export function practiceWait(): () => void {
  tick(); // the time up to the wait counts
  const id = Symbol('wait');
  waits.set(id, now());
  return () => {
    if (!waits.has(id)) return;
    clock = counted(); // the time of the wait is left out
    waits.delete(id);
  };
}
// For a screen: the clock stands still while `on`. The screen says `on` only while the learner sees it.
export function usePracticeWait(on: boolean) {
  useEffect(() => (on ? practiceWait() : undefined), [on]);
}

function tick() {
  checkDay();
  clock = counted();
  const was = state;
  if (clock.ms === was.dayMs) return;
  state = { ...state, dayMs: clock.ms };
  if (Math.floor(state.dayMs / 1000) !== Math.floor(was.dayMs / 1000) || sessionSecondsOf(state) !== sessionSecondsOf(was)) {
    if (goalHit() && !goalSent) {
      goalSent = true;
      send(true);
    } else send();
    if (state.pending.length && Math.floor(state.dayMs / 1000) % SEND_EVERY_S === 0) tellSessions();
    if (now() - kept >= KEEP_EVERY_MS) keep();
    notify();
  }
}

// The app is in front and past onboarding: the clock runs. The app in the background stops it.
export function practiceRun(on: boolean) {
  checkDay();
  if (on === (clock.at !== null)) return;
  if (on) {
    clock = run({ ...clock, ms: state.dayMs }, now());
    ticker = setInterval(tick, TICK_MS);
    return;
  }
  if (ticker) clearInterval(ticker);
  ticker = null;
  clock = stop(counted(), now());
  state = { ...state, dayMs: clock.ms };
  keep();
  send(true);
  notify();
}
export const practiceTouch = () => void (clock = waiting() ? waited(clock, now()) : touched(clock, now()));
onActivity(practiceTouch); // typing in a text field or the chat box

// The learner's minutes (onboarding, Profile, the server's summary).
export function setPracticeMinutes(minutes: number) {
  if (minutes === state.minutes) return;
  set({ ...state, minutes });
}
// The server's numbers at the start: the larger count of today's seconds wins.
let streak: number | null = null;
export const knownStreak = () => streak;
export function fromServer(summary: { practiceSeconds?: number; goalMinutes?: number; streakDays?: number; sessionMinutes?: number }) {
  checkDay();
  if (summary.streakDays != null) streak = summary.streakDays;
  const ms = Math.max(state.dayMs, (summary.practiceSeconds ?? 0) * 1000);
  sent = Math.max(sent, summary.practiceSeconds ?? 0);
  tried = Math.max(tried, sent);
  clock = { ...clock, ms };
  set({ ...state, dayMs: ms, minutes: summary.goalMinutes ?? state.minutes, usedMinutes: Math.max(state.usedMinutes, summary.sessionMinutes ?? 0) });
}

// The goal was reached and the card on screen was finished: the end cards come.
export function endSession() {
  goalSent = true;
  send(true);
  const next: Practice = { ...state, stage: 'ended', goals: state.goals + 1 };
  // free-limits: the day's first session is counted at its goal ("more" sessions when they start).
  if (state.goals === 0 && !state.extra) sessionStarted(state.minutes, true, next);
  else set(next);
}
export const toMorePage = () => set({ ...state, stage: 'more' });
// "Practice for N more minutes" (and "Practice more" on the done page): a new session from 0:00.
// `minutes`: the learner's pick on the practice more page; left out = as long as the daily minimum.
export function moreSession(minutes?: number) {
  goalSent = false;
  sessionStarted(minutes ?? state.minutes, false, { ...state, stage: 'play', extra: true, startMs: state.dayMs, extraMinutes: minutes ?? null });
}
export const doneToday = () => set({ ...state, stage: 'done' });

export async function loadPractice(): Promise<void> {
  try {
    const text = await KeyStore.getItemAsync(PRACTICE_KEY);
    const saved = text ? (JSON.parse(text) as Practice) : null;
    if (saved && saved.day === today()) {
      // Read while the clock may be running (the Practice tab loads again): it keeps running from its last touch, and
      // the kept value (written every 5 s) never puts it back.
      const ms = Math.max(saved.dayMs, state.dayMs, clock.ms);
      clock = { ...clock, ms };
      goalSent = saved.stage !== 'play';
      set({ ...saved, extraMinutes: saved.extraMinutes ?? null, usedMinutes: Math.max(saved.usedMinutes ?? 0, state.usedMinutes), pending: saved.pending ?? [], dayMs: ms }, false);
      tellSessions();
    } else if (saved) set(fresh(saved.minutes ?? DEFAULT_MINUTES));
  } catch {
    // A broken value: the day starts again.
  }
}
// Delete account, and tests. `keepStore`: forget only what is in memory (a restart).
export function resetPractice(opts: { keepStore?: boolean } = {}) {
  if (ticker) clearInterval(ticker);
  ticker = null;
  waits.clear();
  clock = newClock();
  sent = 0;
  tried = 0;
  kept = 0;
  goalSent = false;
  telling = false;
  state = fresh();
  if (!opts.keepStore) void Promise.resolve().then(() => KeyStore.deleteItemAsync(PRACTICE_KEY)).catch(() => {});
  notify();
}

const read = () => state;
export function usePractice(): Practice {
  return useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), read, read);
}
// free-limits: today's session minutes only, so a screen that reads them does not draw again on every clock tick.
const readUsed = () => state.usedMinutes;
export function useUsedMinutes(): number {
  return useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), readUsed, readUsed);
}
// The clock of the session on screen, for the top row: m:ss and the circle. It reads the seconds from the state it
// subscribes to, never from `sessionSeconds()`: the React Compiler kept a plain call's first value for good, and the
// clock on screen stood still (build 24; `__tests__/practice-clock-compiler.test.ts`).
export function useSessionClock(): { seconds: number; goal: number } {
  const p = usePractice();
  const goal = goalSecondsOf(p);
  return { seconds: Math.min(sessionSecondsOf(p), goal), goal };
}
// The clock runs while some part of the app asks for it (`on`) and the app is in front. Each part that asks is an
// owner; the clock stops when the last owner goes, never when one of two goes (that left it stuck at 0:00).
let owners = 0;
const inFront = (s: string | null | undefined) => s !== 'background' && s !== 'inactive';
export function usePracticeClock(on: boolean) {
  useEffect(() => {
    if (!on) return;
    owners += 1;
    practiceRun(inFront(AppState.currentState));
    const sub = AppState.addEventListener('change', (s) => practiceRun(owners > 0 && inFront(s)));
    return () => {
      sub.remove();
      owners -= 1;
      if (owners === 0) practiceRun(false);
    };
  }, [on]);
}
// Tests only: the session on screen has run `s` seconds.
export function setSessionSecondsForTests(s: number) {
  clock = { ...clock, ms: state.startMs + s * 1000 };
  state = { ...state, dayMs: clock.ms };
  notify();
}
