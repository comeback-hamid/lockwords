import type { PlanStatus, Profile, ProfileView } from '@/api/client';

import { LANGUAGES } from './languages';
import { setAnswers } from './store';

// The app was closed while the plan was being made (code review A6). The onboarding answers lived only in memory, but
// what the plan needs is already on the server: the profile (with the chat's answers) and the plan itself. At start, a
// learner who has not finished onboarding and has a plan on the server goes back to "Making your plan" (or the plan box,
// or Try again) instead of starting over. null = no plan (or no connection): onboarding starts as it always did.
type Deps = { fetchPlanStatus(): Promise<PlanStatus>; fetchProfile(): Promise<ProfileView> };

const choice = (saved: string, name: string) => ({ code: LANGUAGES.some((l) => l.code === saved) ? saved : null, name });

export async function resumeAfterRestart(deps: Deps): Promise<{ name: string } | null> {
  try {
    await deps.fetchPlanStatus(); // 404 = no plan was asked for yet
    const p = await deps.fetchProfile();
    setAnswers({ learning: choice(p.learningLanguage, p.learningName), speaks: choice(p.nativeLanguage, p.nativeName), level: p.level as Profile['level'] });
    return { name: p.name ?? '' };
  } catch {
    return null;
  }
}

// At start, after the silent login: only a learner who has not finished onboarding is asked about, once.
export async function resumeOnStart(finished: boolean, deps: Deps, go: (name: string) => void): Promise<void> {
  if (finished) return;
  const back = await resumeAfterRestart(deps);
  if (back) go(back.name);
}
