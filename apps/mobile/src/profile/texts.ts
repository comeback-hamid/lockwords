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
  // Kai's note can start small ("ready for a job interview"): in its own box it starts with a capital letter.
  const own = p.targetNote?.trim() || p.goalOther?.trim();
  return own ? own.charAt(0).toLocaleUpperCase() + own.slice(1) : t(GOALS[p.goal] ?? 'profile.goal.none');
}

// "B1" from the word test, or the level the learner picked.
// b20-level-fit: the plan's level (the pick moved toward the test) when the server sends it; an older server: the test
// level, then the pick.
export const levelName = (p: Pick<ProfileView, 'cefr' | 'level' | 'planLevel'>, t: (key: TextKey) => string): string => p.planLevel ?? p.cefr ?? t(LEVELS[p.level] ?? 'onboarding.level.beginner');

// 'native' or 'target': the profile's choice, or by level when nothing is chosen. The rule lives in src/i18n/app-language.ts.
export { whichAppLanguage as appLanguageOf } from '@/i18n/app-language';
