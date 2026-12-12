import { expect, test } from 'vitest';

import type { LearnerPlanStore } from '../../src/db/plan.js';
import { fixturePlanTailor, type PlanTailor, type SkeletonInput } from '../../src/llm/tailor-plan.js';
import { draftKey, makeDraft, profileOnly, waitForDraft, type Draft } from '../../src/plan/draft.js';
import type { Learner } from '../../src/plan/learner.js';
import type { SkeletonDeck } from '../../src/plan/template.js';

// faster-plan part 2 (Hamid, 2026-12-12): "Making your plan" took about 2 minutes. The big skeleton call now starts
// as soon as the profile is saved, from the profile alone, while the learner still answers Kai. Kai's answers only
// shape the first deck and the order (makePlan's tailoring step).
const learner: Learner = { learningLanguage: 'es', nativeLanguage: 'en', level: 'beginner', knownWords: 300, cefr: 'A1', goal: 'travel', goalOther: null, exam: null, wordsPerDay: 10, name: 'Ali', occupation: 'nurse', targetDate: '2027-01-20', targetNote: 'order food', firstWords: 'food', goalAnswer: 'talk to my in-laws' };

test('the draft key is made of the profile fields only: the chat answers and the words a day do not change it', () => {
  const key = draftKey(learner);
  expect(key).toMatch(/^[0-9a-f]{16,}$/);
  expect(draftKey({ ...learner, name: null, occupation: null, targetDate: null, targetNote: null, firstWords: null, goalAnswer: null, wordsPerDay: 20 })).toBe(key);
  for (const change of [{ level: 'some_basics' as const }, { learningLanguage: 'fr' }, { nativeLanguage: 'de' }, { goal: 'work' as const }, { exam: 'ielts' }, { knownWords: 900 }, { cefr: 'A2' }, { goalOther: 'my band' }])
    expect(draftKey({ ...learner, ...change })).not.toBe(key);
});

test('profileOnly takes out every chat answer, so the draft never sees them', () => {
  expect(profileOnly(learner)).toEqual({ ...learner, name: null, occupation: null, targetDate: null, targetNote: null, firstWords: null, goalAnswer: null });
});

function fakeStore(start: Draft | null = null) {
  let row = start;
  const saved: { key: string; decks: SkeletonDeck[] | null }[] = [];
  let reads = 0;
  const plan = {
    learner: async () => learner,
    draft: async () => (reads++, row),
    saveDraft: async (_u: string, key: string, decks: SkeletonDeck[] | null) => void saved.push({ key, decks }),
  } as unknown as LearnerPlanStore;
  return { plan, saved, set: (d: Draft | null) => void (row = d), reads: () => reads };
}

test('makeDraft: one skeleton call from the profile alone, checked, saved with the key it was made from', async () => {
  const { plan, saved } = fakeStore();
  const asked: SkeletonInput[] = [];
  const tailor: PlanTailor = { ...fixturePlanTailor, skeleton: async (i) => (asked.push(i), fixturePlanTailor.skeleton(i)) };
  expect(await makeDraft({ plan, tailor }, 'u1')).toBe(true);
  expect(asked).toHaveLength(1);
  expect(asked[0]).toMatchObject({ from: 'a1', to: 'a2', learner: { firstWords: null, occupation: null, goalAnswer: null, name: null } });
  expect(saved).toHaveLength(1);
  expect(saved[0]!.key).toBe(draftKey(learner));
  expect(saved[0]!.decks!.map((d) => d.title)).toEqual(['Mazo 1', 'Mazo 2', 'Mazo 3', 'Mazo 4']);
});

test('makeDraft: a model that fails twice saves a failed draft (null) and never throws', async () => {
  const { plan, saved } = fakeStore();
  let calls = 0;
  const tailor: PlanTailor = { ...fixturePlanTailor, skeleton: async () => (calls++, Promise.reject(new Error('model down'))) };
  expect(await makeDraft({ plan, tailor }, 'u1')).toBe(false);
  expect(calls).toBe(2); // one more try, as the plan's own skeleton
  expect(saved).toEqual([{ key: draftKey(learner), decks: null }]);
});

const decks: SkeletonDeck[] = [{ title: 'Mazo 1', items: [{ text: 'agua', kind: 'word', band: 'easy' }] }];
const key = draftKey(learner);
const quick = { everyMs: 5, maxMs: 200 };

test('waitForDraft: a fresh draft is used at once', async () => {
  const { plan, reads } = fakeStore({ state: 'ready', key, decks });
  expect(await waitForDraft(plan, 'u1', key, quick)).toEqual(decks);
  expect(reads()).toBe(1);
});

test('waitForDraft: a draft being made is waited for, then used', async () => {
  const store = fakeStore({ state: 'making', key, decks: null });
  setTimeout(() => store.set({ state: 'ready', key, decks }), 30);
  expect(await waitForDraft(store.plan, 'u1', key, quick)).toEqual(decks);
  expect(store.reads()).toBeGreaterThan(1);
});

test('waitForDraft: none, failed, stale (made from another profile), or still making when the wait ends = null', async () => {
  expect(await waitForDraft(fakeStore(null).plan, 'u1', key, quick)).toBeNull();
  expect(await waitForDraft(fakeStore({ state: 'failed', key, decks: null }).plan, 'u1', key, quick)).toBeNull();
  expect(await waitForDraft(fakeStore({ state: 'ready', key: 'another', decks }).plan, 'u1', key, quick)).toBeNull();
  const making = fakeStore({ state: 'making', key: 'another', decks: null });
  expect(await waitForDraft(making.plan, 'u1', key, quick)).toBeNull();
  expect(making.reads()).toBe(1); // a draft of another profile is not waited for
  const slow = fakeStore({ state: 'making', key, decks: null });
  const started = Date.now();
  expect(await waitForDraft(slow.plan, 'u1', key, { everyMs: 5, maxMs: 60 })).toBeNull();
  expect(Date.now() - started).toBeGreaterThanOrEqual(55);
  // A store with no draft (an older test double) is no draft.
  expect(await waitForDraft({ learner: async () => learner } as unknown as LearnerPlanStore, 'u1', key, quick)).toBeNull();
});
