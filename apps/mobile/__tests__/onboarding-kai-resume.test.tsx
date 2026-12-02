import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { Plan, PlanStatus } from '@/api/client';
import KaiScreen from '@/app/onboarding/kai';
import { api } from '@/auth/boot';
import { markOnboardingFinished } from '@/onboarding/finished';
import { ENGLISH_SCRIPT } from '@/onboarding/kai-script';
import { resetAnswers, setAnswers } from '@/onboarding/store';

// Code review A6: the app was closed while the plan was being made. At start it comes back to the Kai screen with
// `resume` (src/onboarding/resume.ts): no name, no questions, nothing saved again (the answers are on the server).
// It shows "Making your plan" and goes on: the plan box when it is ready, Try again when it failed.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({ resume: '1', name: 'Maya' }) }));
jest.mock('@/auth/boot', () => ({
  api: { saveChat: jest.fn(), kaiReply: jest.fn(), kaiOnboarding: jest.fn(), startPlan: jest.fn(), fetchPlanStatus: jest.fn(), fetchPlan: jest.fn(), fetchKaiScript: jest.fn(), fetchKaiChat: jest.fn(), setKaiTranslation: jest.fn() },
}));
jest.mock('@/onboarding/finished', () => ({ markOnboardingFinished: jest.fn(async () => {}) }));
jest.mock('@/review/first-round', () => ({ startFirstRound: jest.fn(async () => true) }));
jest.mock('@/onboarding/kai-questions', () => ({ ...jest.requireActual('@/onboarding/kai-questions'), PLAN_POLL_MS: 1 }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const steps = (done: number): PlanStatus['steps'] => (['pick', 'tailor', 'check', 'first_deck', 'pictures'] as const).map((key, i) => ({ key, done: i < done }));
const plan: Plan = { goalWords: 1000, learnedWords: 0, sentence: 'You can reach B2.', deckCount: 40, wordsPerDay: 10, decks: [{ id: 'd0', position: 0, title: 'Your job interview', titleTranslation: null, kind: 'plan', wordCount: 20, state: 'ready', stages: Array(20).fill(0), started: false }] };

beforeEach(() => {
  jest.clearAllMocks();
  resetAnswers();
  setAnswers({ learning: { code: 'en', name: 'English' }, speaks: { code: 'es', name: 'Spanish' }, level: 'intermediate' });
  mockApi.fetchKaiScript.mockResolvedValue({ native: ENGLISH_SCRIPT, learning: ENGLISH_SCRIPT });
  mockApi.startPlan.mockResolvedValue({ state: 'making', steps: steps(3) });
  mockApi.fetchPlanStatus.mockReset().mockResolvedValueOnce({ state: 'making', steps: steps(4) }).mockResolvedValue({ state: 'ready', steps: steps(5) });
  mockApi.fetchPlan.mockResolvedValue(plan);
  mockApi.setKaiTranslation.mockResolvedValue(undefined);
});

test('the plan was being made: "Making your plan" again, then the plan box; nothing is asked or saved again', async () => {
  await render(<KaiScreen />);
  await waitFor(() => expect(screen.getByTestId('plan-box')).toBeOnTheScreen());
  expect(screen.queryByLabelText('Kai: I’ll help you learn English words. What’s your name?')).toBeNull();
  expect(screen.queryByLabelText('Message')).toBeNull();
  expect(mockApi.saveChat).not.toHaveBeenCalled(); // the empty answers in memory must not overwrite the saved ones
  expect(mockApi.kaiOnboarding).not.toHaveBeenCalled();
  expect(mockApi.startPlan).toHaveBeenCalledTimes(1); // a plan being made is not made twice: the server says so
  expect(markOnboardingFinished).toHaveBeenCalled();
});

test('the plan had failed: the kind line and Try again', async () => {
  mockApi.startPlan.mockResolvedValue({ state: 'failed', steps: steps(1) });
  await render(<KaiScreen />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen());
  mockApi.startPlan.mockResolvedValue({ state: 'ready', steps: steps(5) });
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.getByTestId('plan-box')).toBeOnTheScreen());
  expect(mockApi.saveChat).not.toHaveBeenCalled();
});
