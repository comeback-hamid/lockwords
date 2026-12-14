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
  just_learn: 'onboarding.goal.justLearn',
  exam: 'profile.goal.exam',
};
const LEVELS: Record<string, TextKey> = {
  brand_new: 'onboarding.level.brandNew',
  beginner: 'onboarding.level.beginner',
  some_basics: 'onboarding.level.someBasics',
  intermediate: 'onboarding.level.intermediate',
  advanced: 'onboarding.level.advanced',
};

// The goal box: the learner's own reason when they typed one ("Other"), else the goal they picked.
// Hamid, 2026-12-14: the line written from the Kai chat (`targetNote`, "Ready for a job interview") is not shown any
// more, like the goal sentence on My plan: only what the learner picked or typed themselves.
export function goalLine(p: Pick<ProfileView, 'goal' | 'goalOther'>, t: (key: TextKey) => string): string {
  const own = p.goalOther?.trim();
  return own ? own.charAt(0).toLocaleUpperCase() + own.slice(1) : t(GOALS[p.goal] ?? 'profile.goal.none');
}

// "B1" from the word test, or the level the learner picked.
// b20-level-fit: the plan's level (the pick moved toward the test) when the server sends it; an older server: the test
// level, then the pick.
export const levelName = (p: Pick<ProfileView, 'cefr' | 'level' | 'planLevel'>, t: (key: TextKey) => string): string => p.planLevel ?? p.cefr ?? t(LEVELS[p.level] ?? 'onboarding.level.beginner');

// 'native' or 'target': the profile's choice, or by level when nothing is chosen. The rule lives in src/i18n/app-language.ts.
export { whichAppLanguage as appLanguageOf } from '@/i18n/app-language';
