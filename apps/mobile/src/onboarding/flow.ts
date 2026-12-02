import type { Profile } from '@/api/client';

import type { Answers, LanguageChoice } from './store';

export const TOTAL_STEPS = 10;

type Screen = 'learning' | 'speaks' | 'level' | 'word-test' | 'estimate' | 'goal' | 'exam' | 'words-a-day';
const STEP: Record<Screen, number> = { learning: 1, speaks: 1, level: 2, 'word-test': 3, estimate: 6, goal: 7, exam: 7, 'words-a-day': 8 };

// The n in "n/10" (Figma Top bar).
// Word test pages A, B, C take steps 3–5. The rare EXPERT page (D) keeps step 5, so later steps do not move.
export const stepFor = (screen: Screen, page = 0) => STEP[screen] + (screen === 'word-test' ? Math.min(page, 2) : 0);

// A learner who has not finished onboarding starts on the intro cards (O0a to O0d), then O1.
// A finished learner gets the start address, which opens Review, the main tab.
export const startRoute = (finished: boolean) => (finished ? '/' : '/onboarding/intro');

// "Brand new" has no words to test.
export const afterLevel = (level: Profile['level']) => (level === 'brand_new' ? '/onboarding/goal' : '/onboarding/word-test?page=A');

// What the server gets for a language: the code for a listed one, the typed text for Other.
// "Pass an exam" asks which exam first (O8c). Every other goal goes to the words a day (O9).
export const afterGoal = (goal: Profile['goal']) => (goal === 'exam' ? '/onboarding/exam' : '/onboarding/words-a-day');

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
    wordsPerDay: a.wordsPerDay,
  };
}
