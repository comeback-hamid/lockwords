import { expect, test } from 'vitest';

import { ideasFor } from '../../src/decks/ideas.js';
import { fixtureOnboardingKai, onboardingPrompt } from '../../src/kai/onboarding.js';
import { goalWords } from '../../src/llm/plan-decks.js';
import { ProfileSchema } from '../../src/onboarding/profile.js';
import type { Learner } from '../../src/plan/learner.js';
import { sentenceInput } from '../../src/plan/sentence.js';

// Hamid, 2026-12-14: a new goal for people who learn with no special reason, "I just want to learn a new language"
// (id `just_learn`). Kai and the plan must not guess travel or work for them. "School" shows as "Education" in the
// app; its id stays `school` so saved answers still work.

const profile = { learningLanguage: 'en', nativeLanguage: 'fa', level: 'beginner', knownWords: 500, cefr: 'A1', goal: 'just_learn', goalOther: null, interests: [] };
const learner: Learner = { learningLanguage: 'en', nativeLanguage: 'fa', level: 'beginner', knownWords: 500, cefr: 'A1', goal: 'just_learn', goalOther: null, exam: null, wordsPerDay: 10, name: 'Sara', occupation: null, targetDate: null, targetNote: null, firstWords: null };

test('the profile accepts the goal just_learn, and still accepts school', () => {
  expect(ProfileSchema.safeParse(profile).success).toBe(true);
  expect(ProfileSchema.safeParse({ ...profile, goal: 'school' }).success).toBe(true);
});

test('Kai, the plan and the plan line name it plainly, with no travel or work', () => {
  const said = [goalWords(learner), sentenceInput(learner, 'a1', 'a2').pickedGoal, onboardingPrompt({ learner, turns: [], today: '2026-12-14' }).prompt.match(/Why they learn: (.*)/)![1]!];
  for (const s of said) {
    expect(s).toMatch(/learning a new language/i);
    expect(s).not.toMatch(/travel|work|trip|job/i);
  }
  expect(onboardingPrompt({ learner, turns: [], today: '2026-12-14' }).prompt).toMatch(/Do not ask for a date/);
});

test('its first-deck ideas are everyday topics', () => {
  expect(ideasFor('just_learn')).toHaveLength(4);
  expect(ideasFor('just_learn').join(' ')).not.toMatch(/hotel|meeting|interview|city|classroom/i);
});

test('the stand-in Kai offers general goals for it', async () => {
  const turn = (await fixtureOnboardingKai.next({ learner, turns: [{ from: 'kai', text: 'What do you do?' }, { from: 'user', text: 'Nurse' }], today: '2026-12-14' })) as { options?: { text: string }[] };
  expect(turn.options?.map((o) => o.text).join(' ')).not.toMatch(/trip|job|interview/i);
});
