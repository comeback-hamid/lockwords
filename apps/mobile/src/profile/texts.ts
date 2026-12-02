import type { ProfileView } from '@/api/client';
import type { TextKey } from '@/i18n';

// Small rules of the Profile tab, kept out of the screen so tests can read them.

const GOALS: Record<string, TextKey> = {
  travel: 'onboarding.goal.travel',
  work: 'onboarding.goal.work',
  move_abroad: 'onboarding.goal.moveAbroad',
  family_friends: 'onboarding.goal.familyFriends',
  brain: 'onboarding.goal.brain',
  school: 'onboarding.goal.school',
  exam: 'profile.goal.exam',
};
const LEVELS: Record<string, TextKey> = {
  brand_new: 'onboarding.level.brandNew',
  beginner: 'onboarding.level.beginner',
  some_basics: 'onboarding.level.someBasics',
  intermediate: 'onboarding.level.intermediate',
  advanced: 'onboarding.level.advanced',
};

// The goal box: what the learner told Kai they want to be able to do; else their own reason; else the goal they picked.
export function goalLine(p: Pick<ProfileView, 'goal' | 'goalOther' | 'targetNote'>, t: (key: TextKey) => string): string {
  return p.targetNote?.trim() || p.goalOther?.trim() || t(GOALS[p.goal] ?? 'profile.goal.none');
}

// "B1" from the word test, or the level the learner picked.
export const levelName = (p: Pick<ProfileView, 'cefr' | 'level'>, t: (key: TextKey) => string): string => p.cefr ?? t(LEVELS[p.level] ?? 'onboarding.level.beginner');

// The language the app's own texts are in. Not chosen = by level: the learner's own language for Brand new and
// Beginner (A0, A1), the learned language for everyone else (docs/product.md 7.6).
export function appLanguageOf(p: Pick<ProfileView, 'appLanguage' | 'level'>): 'native' | 'target' {
  return p.appLanguage ?? (p.level === 'brand_new' || p.level === 'beginner' ? 'native' : 'target');
}
