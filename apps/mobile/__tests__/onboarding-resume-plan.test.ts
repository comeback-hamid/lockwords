import { resumeAfterRestart } from '@/onboarding/resume';
import { getAnswers, resetAnswers } from '@/onboarding/store';

// Code review 2026-12-02 (docs/v2/code-review.md, A6): the app was closed while the plan was being made. The answers
// lived only in memory, so onboarding started again. Now, at start, a learner who has not finished onboarding but has
// a plan on the server goes back to "Making your plan". The chat's answers are already on the server with the profile.
const profile = { learningLanguage: 'en', nativeLanguage: 'fa', learningName: 'English', nativeName: 'Persian', level: 'intermediate', name: 'Maya' };

beforeEach(() => resetAnswers());

test('a plan on the server (making, ready or failed): resume, with the languages and level from the profile', async () => {
  for (const state of ['making', 'ready', 'failed'] as const) {
    resetAnswers();
    const resume = await resumeAfterRestart({ fetchPlanStatus: async () => ({ state, steps: [] }), fetchProfile: async () => profile as never });
    expect(resume).toEqual({ name: 'Maya' });
    expect(getAnswers()).toMatchObject({ learning: { code: 'en', name: 'English' }, speaks: { code: 'fa', name: 'Persian' }, level: 'intermediate' });
  }
});

test('a language typed in the Other box keeps its name and has no code', async () => {
  const typed = { ...profile, learningLanguage: 'Klingon', learningName: 'Klingon' };
  await resumeAfterRestart({ fetchPlanStatus: async () => ({ state: 'making', steps: [] }), fetchProfile: async () => typed as never });
  expect(getAnswers().learning).toEqual({ code: null, name: 'Klingon' });
});

test('no plan yet (404), no connection, or no profile: onboarding starts as it always did', async () => {
  const fail = async () => Promise.reject(new Error('request failed'));
  expect(await resumeAfterRestart({ fetchPlanStatus: fail, fetchProfile: async () => profile as never })).toBeNull();
  expect(await resumeAfterRestart({ fetchPlanStatus: async () => ({ state: 'making', steps: [] }), fetchProfile: fail })).toBeNull();
  expect(getAnswers().learning).toBeNull();
});

import { resumeOnStart } from '@/onboarding/resume';

test('at start: only a learner who has not finished onboarding is sent back, and only with a plan on the server', async () => {
  const go = jest.fn();
  const fetchPlanStatus = jest.fn(async () => ({ state: 'making' as const, steps: [] }));
  await resumeOnStart(true, { fetchPlanStatus, fetchProfile: async () => profile as never }, go);
  expect(fetchPlanStatus).not.toHaveBeenCalled(); // a finished learner costs no request
  await resumeOnStart(false, { fetchPlanStatus, fetchProfile: async () => profile as never }, go);
  expect(go).toHaveBeenCalledWith('Maya');
  go.mockClear();
  await resumeOnStart(false, { fetchPlanStatus: async () => Promise.reject(new Error('404')), fetchProfile: async () => profile as never }, go);
  expect(go).not.toHaveBeenCalled();
});
