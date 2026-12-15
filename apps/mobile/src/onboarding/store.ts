import { useSyncExternalStore } from 'react';

import type { Estimate, Profile, TestAnswers, WordTest } from '@/api/client';

// code = a listed language ("es"); null = typed in the Other box.
export type LanguageChoice = { code: string | null; name: string };

export type Answers = {
  learning: LanguageChoice | null;
  speaks: LanguageChoice | null;
  level: Profile['level'] | null;
  wordTest: WordTest | null;
  known: TestAnswers; // tapped words per word test page (A, B, then C and D only when shown)
  estimate: Estimate | null;
  retried: boolean; // "Try again" was used once after guessing
  goal: Profile['goal'] | null;
  goalOther: string;
  exam: NonNullable<Profile['exam']> | null; // only with the goal "Pass an exam"
  languageApps: NonNullable<Profile['languageApps']> | null; // how many language apps are on the phone (2026-12-14)
  wouldPay: NonNullable<Profile['wouldPay']> | null; // would the learner pay for a vocabulary app (2026-12-14)
  dailyMinutes: 2 | 3 | 4; // b20-practice-minutes: the daily minimum (onboarding page O9)
  // "Keep going in Persian?" right after the level (b20): 'native' = keep the own language, 'target' = switch to the
  // learned one. null = not asked yet, or the page was skipped (a language with no app texts).
  appLanguage: 'native' | 'target' | null;
  // The name signed under the 2-minute promise (O9, 2026-12-14): the learner's name. '' = not signed (an old
  // install in the middle of onboarding): Kai's chat then asks for it.
  name: string;
};

const empty = (): Answers => ({
  learning: null, speaks: null, level: null, wordTest: null, known: { A: [], B: [] }, estimate: null, retried: false, goal: null, goalOther: '', exam: null, languageApps: null, wouldPay: null, dailyMinutes: 2, appLanguage: null, name: '',
});

// Onboarding answers live in memory until the minutes page (O9) saves them. A restart starts onboarding again.
let answers = empty();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const getAnswers = () => answers;
export function setAnswers(patch: Partial<Answers>) {
  answers = { ...answers, ...patch };
  emit();
}
export function resetAnswers() {
  answers = empty();
  emit();
}
export function useAnswers() {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), getAnswers, getAnswers);
}
