import type { Profile } from '@/api/client';
import { withFile } from '@/i18n/app-language';

import type { Answers, LanguageChoice } from './store';

export const TOTAL_STEPS = 12;

type Screen = 'learning' | 'speaks' | 'level' | 'app-language' | 'word-test' | 'estimate' | 'goal' | 'exam' | 'language-apps' | 'would-pay' | 'ai-permission' | 'minutes';
// V2: every page has its own number. The two language pages are 1 and 2, the Kai chat after the minutes question is the twelfth
// (it has no bar). "Which exam?" is a side page of the goal and keeps its number; "Keep going in …?" (b20) keeps the
// level's. The AI permission (2026-12-15) keeps the number of the question before it. The intro cards come between the language pages and the level, with no number.
const STEP: Record<Screen, number> = { learning: 1, speaks: 2, level: 3, 'app-language': 3, 'word-test': 4, estimate: 7, goal: 8, exam: 8, 'language-apps': 9, 'would-pay': 10, 'ai-permission': 10, minutes: 11 };

// The n in "n/12" (Figma Top bar).
// Word test pages A, B, C take steps 4–6. The rare EXPERT page (D) keeps step 6, so later steps do not move.
export const stepFor = (screen: Screen, page = 0) => STEP[screen] + (screen === 'word-test' ? Math.min(page, 2) : 0);

// A learner who has not finished onboarding starts on the intro cards (O0a to O0d), then O1.
// A finished learner gets the start address, which opens Review, the main tab.
export const startRoute = (finished: boolean) => (finished ? '/' : '/onboarding/intro');

// "Brand new" has no words to test.
export const afterLevel = (level: Profile['level']) => (level === 'brand_new' ? '/onboarding/goal' : '/onboarding/word-test?page=A');

// "Keep going in Persian?" (O3b, b20-language-guess) comes right after the level, but only when both languages have
// app texts: with one missing there is nothing to choose, and the level rule decides as before.
const valueOf = (choice: LanguageChoice | null) => (choice ? (choice.code ?? choice.name) : null);
export const asksAppLanguage = (a: Pick<Answers, 'learning' | 'speaks'>) => !!withFile(valueOf(a.speaks)) && !!withFile(valueOf(a.learning));
export const afterLevelPage = (a: Pick<Answers, 'learning' | 'speaks' | 'level'>) => (asksAppLanguage(a) ? '/onboarding/app-language' : afterLevel(a.level ?? 'beginner'));

// The option picked when that page opens: today's level rule (own language for Brand new and Beginner, the learned one
// for every other level). The learner's pick wins over it.
export const suggestedAppLanguage = (level: Profile['level'] | null): 'native' | 'target' => (isStarter(level) ? 'native' : 'target');

// The onboarding chat's translation switch starts on when the learner kept their own language; with no choice, by the level.
// A2 (Some basics) starts on too (Hamid, 2026-12-14), also when the app text is in the learned language (A2's suggested pick).
export const translationStartsOn = (a: Pick<Answers, 'level' | 'appLanguage'>) =>
  a.appLanguage === 'native' || a.level === 'some_basics' || (!a.appLanguage && isStarter(a.level));

// What the server gets for a language: the code for a listed one, the typed text for Other.
// "Pass an exam" asks which exam first (O8c). Every other goal, and the exam page, goes to
// the two questions about apps (Hamid, 2026-12-14): how many language apps, then would you pay, then the promise (O9).
export const afterGoal = (goal: Profile['goal']) => (goal === 'exam' ? '/onboarding/exam' : '/onboarding/language-apps');

// Brand new and Beginner (A0, A1): Kai's translation switch starts on, and app text is in the learner's own language.
export const isStarter = (level: Profile['level'] | null) => level === 'brand_new' || level === 'beginner';

export const languageValue = (choice: LanguageChoice) => choice.code ?? choice.name.trim();

export function profileBody(a: Answers): Profile {
  if (!a.learning || !a.speaks || !a.level || !a.goal) throw new Error('onboarding answers are missing');
  return {
    learningLanguage: languageValue(a.learning),
    nativeLanguage: languageValue(a.speaks),
    level: a.level,
    knownWords: a.estimate?.words ?? null,
    cefr: a.estimate?.cefr ?? null,
    goal: a.goal,
    goalOther: a.goal === 'other' ? a.goalOther.trim() || null : null,
    interests: [], // V2 does not ask for them
    exam: a.goal === 'exam' ? a.exam : null,
    dailyMinutes: a.dailyMinutes, // b20: no words a day any more (the server keeps 10)
    appLanguage: a.appLanguage, // the choice after the level; null = follow the level
    ...(a.languageApps ? { languageApps: a.languageApps } : {}),
    ...(a.wouldPay ? { wouldPay: a.wouldPay } : {}),
  };
}
