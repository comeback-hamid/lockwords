import type { Profile } from '@/api/client';
import type { IconName } from '@/components/icon';
import type { TextKey } from '@/i18n';

// The goals of O8 (Figma 6062:16355), in order, with their icons. Every goal has its own icon.
// Hamid, 2026-12-14: `school` shows as "Education" (the id stays, so saved answers still work), and `just_learn`
// ("I just want to learn a new language") sits just before Other.
export const GOALS: { value: Profile['goal']; text: TextKey; icon: IconName }[] = [
  { value: 'travel', text: 'onboarding.goal.travel', icon: 'travel' },
  { value: 'work', text: 'onboarding.goal.work', icon: 'work' },
  { value: 'move_abroad', text: 'onboarding.goal.moveAbroad', icon: 'home' }, // Figma Icon/house
  { value: 'family_friends', text: 'onboarding.goal.familyFriends', icon: 'health' }, // Figma Icon/heart
  { value: 'brain', text: 'onboarding.goal.brain', icon: 'sparkle' },
  { value: 'school', text: 'onboarding.goal.school', icon: 'books' },
  { value: 'exam', text: 'onboarding.goal.exam', icon: 'check' },
  { value: 'just_learn', text: 'onboarding.goal.justLearn', icon: 'globe' }, // Hamid, 2026-12-14: no special reason
  { value: 'other', text: 'common.other', icon: 'pencil' },
];
