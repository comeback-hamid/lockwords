import * as Router from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { useLanguage } from '@/i18n';
import { useOnboardingFinished } from '@/onboarding/finished';
import { useAnswers } from '@/onboarding/store';
import { getRound, onRoundChange } from '@/review/round-store';

import type { Events, Track } from './events';
import { setPerson, track, withoutIds } from './index';

// The moments that make no server call, watched from one place so the screens stay free of analytics
// (openspec b18-posthog). The root layout calls `useAnalytics()`; `startAnalytics()` (./start.ts) starts the rest.

// One `screen` event each time the route changes. Ids are taken out: "/deck/8f2c…" is "/deck/:id".
export function useScreenTracking() {
  // Some screen tests give the router no `usePathname`: then no screen is sent.
  const read = (Router as { usePathname?: () => string }).usePathname;
  const path = read ? read() : null;
  useEffect(() => {
    if (path) track('screen', { route: withoutIds(path) });
  }, [path]);
}

// Onboarding keeps its answers in memory until the profile is saved. Each answer is one step of the funnel.
// A language typed in the Other box is sent as "other", never the text. Words a day goes with `profile_saved`.
export function useOnboardingTracking() {
  const { learning, speaks, level, goal, exam } = useAnswers();
  const steps: [Events['onboarding_step_done']['step'], string | null][] = [
    ['learning', learning ? (learning.code ?? 'other') : null],
    ['speaks', speaks ? (speaks.code ?? 'other') : null],
    ['level', level],
    ['goal', goal],
    ['exam', exam],
  ];
  const sent = useRef<Record<string, string | null>>({});
  const key = steps.map(([, value]) => value ?? '').join('|');
  useEffect(() => {
    for (const [step, value] of steps) {
      if (value && sent.current[step] !== value) track('onboarding_step_done', { step, value });
      sent.current[step] = value;
    }
    // `key` holds every value of `steps`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // null = not read yet (app start). Only the change from "not finished" to "finished" is the moment.
  const finished = useOnboardingFinished();
  const before = useRef(finished);
  useEffect(() => {
    if (before.current === false && finished === true) track('onboarding_finished');
    before.current = finished;
  }, [finished]);
}

// Everything the root layout needs, in one call.
export function useAnalytics() {
  useScreenTracking();
  useOnboardingTracking();
  const language = useLanguage(); // the language of the app's own texts
  useEffect(() => setPerson({ app_language: language }), [language]);
}

// The round card comes up (`showRoundEnd` in src/review/round-end.ts): the round is finished. A round kept on the
// phone that opens on its card again is a new list of items, so it is not counted twice.
export function watchRound(): () => void {
  let before = getRound();
  return onRoundChange(() => {
    const now = getRound();
    if (before.phase === 'round' && now.phase === 'end' && now.items === before.items && now.end) {
      const { counts, kind, streakDays } = now.end;
      track('round_finished', { new_words: counts.newWords, reviewed: counts.reviewed, practice_right: counts.practiceRight, practice_total: counts.practiceTotal, next: kind, streak_days: streakDays });
    }
    before = now;
  });
}

// The api client knows the id of a swiped card or an answered practice item. The round on screen knows the rest:
// was the word new, at which stage was it, which type of practice. `src/auth/boot.ts` gives this to the client.
export const withRoundFacts: Track = (event, ...props) => {
  let facts = props[0] as Record<string, unknown> | undefined;
  try {
    if (event === 'card_swiped' && facts) {
      const item = getRound().items.find((it) => it.kind === 'card' && it.card.id === facts?.card_id);
      if (item?.kind === 'card') facts = { ...facts, stage_before: item.card.stage, kind: (item.card.planted ?? item.card.stage > 0) ? 'review' : 'new' };
    }
    if (event === 'check_answered' && facts) {
      const item = getRound().items.find((it) => it.kind === 'check' && it.check.id === facts?.check_id);
      if (item?.kind === 'check') facts = { ...facts, type: item.check.type, card_id: item.check.cardId };
    }
  } catch {
    // sent without the extra facts
  }
  (track as (event: string, props?: unknown) => void)(event, facts);
};

// The app came to the front, or left it.
export function watchAppState(): () => void {
  let before = AppState.currentState;
  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'active' && before !== 'active') track('app_foregrounded');
    if (state === 'background' && before !== 'background') track('app_backgrounded');
    before = state;
  });
  return () => sub.remove();
}

// A JS error: its message and the top three lines of its stack. Nothing else.
const FRAMES = 3;
export function errorProps(error: unknown, fatal: boolean): Events['app_error'] {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : 'unknown error';
  const stack = error instanceof Error && typeof error.stack === 'string' ? error.stack : '';
  const frames = stack
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('at ') || /^[^\s:]*@/.test(line)) // "at f (file:1:2)" or "f@file:1:2"
    .slice(0, FRAMES)
    .map((line) => line.slice(0, 95));
  return { error_message: message.slice(0, 200), stack: frames.join('\n'), fatal };
}

type Handler = (error: unknown, isFatal?: boolean) => void;
// Every JS error nobody caught is one `app_error`. The handler that was there before (React Native's red box in a dev
// build, the crash in a release build) still runs. `onFatal`: send what waits now, the app may close.
export function watchErrors(onFatal: () => void = () => {}) {
  const errors = (globalThis as { ErrorUtils?: { getGlobalHandler(): Handler | undefined; setGlobalHandler(handler: Handler): void } }).ErrorUtils;
  if (errors) {
    const before = errors.getGlobalHandler();
    errors.setGlobalHandler((error, isFatal) => {
      track('app_error', errorProps(error, !!isFatal));
      if (isFatal) onFatal();
      before?.(error, isFatal);
    });
    return;
  }
  // A browser.
  const page = typeof window === 'undefined' ? null : (window as unknown as { addEventListener?: (name: string, heard: (e: { error?: unknown; message?: string; reason?: unknown }) => void) => void });
  page?.addEventListener?.('error', (e) => track('app_error', errorProps(e.error ?? e.message, false)));
  page?.addEventListener?.('unhandledrejection', (e) => track('app_error', errorProps(e.reason, false)));
}
