import { afterGoal, afterLevel, isStarter, profileBody, startRoute, stepFor } from '@/onboarding/flow';
import { getAnswers, resetAnswers, setAnswers } from '@/onboarding/store';

beforeEach(resetAnswers);

test('step numbers match Figma (n/12)', () => {
  expect(stepFor('learning')).toBe(1);
  // V2: the counter counts the V2 pages, one number per page; the Kai chat is the last. 12 since the two questions about apps (2026-12-14).
  expect(stepFor('speaks')).toBe(2);
  expect(stepFor('level')).toBe(3);
  expect([0, 1, 2, 3].map((page) => stepFor('word-test', page))).toEqual([4, 5, 6, 6]);
  expect(stepFor('estimate')).toBe(7);
  expect(stepFor('goal')).toBe(8);
  expect(stepFor('exam')).toBe(8);
  expect(stepFor('minutes')).toBe(11); // 9 = language apps, 10 = would you pay
});

test('Brand new skips the word test', () => {
  expect(afterLevel('brand_new')).toBe('/onboarding/goal');
  expect(afterLevel('some_basics')).toBe('/onboarding/word-test?page=A');
});

test('start rule: onboarding until finished, then tabs', () => {
  expect(startRoute(false)).toBe('/onboarding/intro'); // the four intro cards come before the first question (V2)
  expect(startRoute(true)).toBe('/'); // V2: the start address opens Review, the main tab
});

test('answers are kept and can be reset', () => {
  setAnswers({ learning: { code: 'es', name: 'Spanish' } });
  setAnswers({ level: 'beginner' });
  expect(getAnswers().learning).toEqual({ code: 'es', name: 'Spanish' });
  expect(getAnswers().level).toBe('beginner');
  resetAnswers();
  expect(getAnswers().learning).toBeNull();
});

test('profile body: listed languages send the code, typed ones send the text', () => {
  setAnswers({
    learning: { code: null, name: ' Swedish ' },
    speaks: { code: 'en', name: 'English' },
    level: 'some_basics',
    estimate: { words: 1850, outOf: 5000, plus: false, cefr: 'A2', startingFresh: false, reliable: true, fakesTicked: 0 },
    goal: 'other',
    goalOther: ' For my grandmother ',
    dailyMinutes: 3,
  });
  expect(profileBody(getAnswers())).toEqual({
    learningLanguage: 'Swedish',
    nativeLanguage: 'en',
    level: 'some_basics',
    knownWords: 1850,
    cefr: 'A2',
    goal: 'other',
    goalOther: 'For my grandmother',
    interests: [], // V2 does not ask for interests
    exam: null,
    dailyMinutes: 3, // b20: the daily minimum; no words a day
    appLanguage: null, // b20: the choice after the level; not asked here
  });
});

test('profile body: no estimate and a listed goal send nulls', () => {
  setAnswers({ learning: { code: 'es', name: 'Spanish' }, speaks: { code: 'fa', name: 'Persian' }, level: 'brand_new', goal: 'travel', goalOther: 'left over text', exam: 'ielts' });
  expect(profileBody(getAnswers())).toMatchObject({ knownWords: null, cefr: null, goal: 'travel', goalOther: null, exam: null, dailyMinutes: 2 });
});

test('V2: Pass an exam asks which exam, every other goal goes to the language apps question (2026-12-14); the exam is sent only with that goal', () => {
  expect(afterGoal('exam')).toBe('/onboarding/exam');
  expect(afterGoal('work')).toBe('/onboarding/language-apps');
  setAnswers({ learning: { code: 'en', name: 'English' }, speaks: { code: 'es', name: 'Spanish' }, level: 'intermediate', goal: 'exam', exam: 'ielts', dailyMinutes: 2 });
  expect(profileBody(getAnswers())).toMatchObject({ goal: 'exam', exam: 'ielts', dailyMinutes: 2, interests: [] });
});

test('V2: Brand new and Beginner are the starter levels (A0, A1)', () => {
  expect((['brand_new', 'beginner', 'some_basics', 'intermediate', 'advanced'] as const).map(isStarter)).toEqual([true, true, false, false, false]);
});
