import { fireEvent, render, screen } from '@testing-library/react-native';

import { createApi } from '@/api/client';
import MinutesScreen from '@/app/onboarding/minutes';
import { api } from '@/auth/boot';
import { setLanguage } from '@/i18n';
import { resetAnswers, setAnswers } from '@/onboarding/store';

// faster-plan part 2 (Hamid, 2026-12-12): the plan's skeleton starts on the server as soon as the profile is saved,
// while the learner still answers Kai. The app only asks for it: it never waits for it and never shows its error.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { saveProfile: jest.fn(), saveChat: jest.fn(async (c) => c), draftPlan: jest.fn() } }));
jest.mock('@/review/speech-language', () => ({ saveSpeechLanguage: jest.fn(async () => {}) }));
jest.mock('@/notifications/sync', () => ({ setReminderMinutes: jest.fn(async () => {}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
// The minutes page is the 2-minute promise since 2026-12-14: the learner signs with a name, then taps "I promise".
const yes = async () => {
  await fireEvent.changeText(screen.getByLabelText('Your name'), 'Maya');
  await fireEvent.press(screen.getByRole('button', { name: 'I promise' }));
};

beforeEach(() => {
  jest.clearAllMocks();
  resetAnswers();
  setLanguage('en');
  setAnswers({ learning: { code: 'en', name: 'English' }, speaks: { code: 'es', name: 'Spanish' }, level: 'intermediate', goal: 'work' });
  mockApi.saveProfile.mockImplementation(async (p) => p);
});

test('after the profile is saved the draft is asked for, and the Kai chat opens without waiting for it', async () => {
  mockApi.draftPlan.mockReturnValue(new Promise(() => {})); // never answers
  await render(<MinutesScreen />);
  await yes();
  expect(mockApi.saveProfile).toHaveBeenCalledTimes(1);
  expect(mockApi.draftPlan).toHaveBeenCalledTimes(1);
  expect(mockApi.saveProfile.mock.invocationCallOrder[0]!).toBeLessThan(mockApi.draftPlan.mock.invocationCallOrder[0]!);
  expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/kai');
});

test('a draft call that fails shows nothing and stops nothing', async () => {
  mockApi.draftPlan.mockRejectedValue(new Error('offline'));
  await render(<MinutesScreen />);
  await yes();
  expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/kai');
  expect(screen.queryByText(/could not|try again/i)).toBeNull();
});

test('no draft is asked for when the profile could not be saved', async () => {
  mockApi.saveProfile.mockRejectedValue(new Error('offline'));
  await render(<MinutesScreen />);
  await yes();
  expect(mockApi.draftPlan).not.toHaveBeenCalled();
});

test('draftPlan posts /v1/plan/draft and never throws', async () => {
  const urls: string[] = [];
  const answer = (status: number) =>
    jest.fn(async (req: Request) => (urls.push(`${req.method} ${req.url}`), new Response(JSON.stringify(status === 202 ? { state: 'making' } : { error: 'no_profile' }), { status, headers: { 'Content-Type': 'application/json' } })));
  const made = createApi({ baseUrl: 'http://api.test', getToken: async () => 'tok', fetch: answer(202) as unknown as typeof fetch });
  await expect(made.draftPlan()).resolves.toBeUndefined();
  expect(urls).toEqual(['POST http://api.test/v1/plan/draft']);
  const refused = createApi({ baseUrl: 'http://api.test', getToken: async () => 'tok', fetch: answer(409) as unknown as typeof fetch });
  await expect(refused.draftPlan()).resolves.toBeUndefined();
  const down = createApi({ baseUrl: 'http://api.test', getToken: async () => 'tok', fetch: (async () => Promise.reject(new Error('offline'))) as unknown as typeof fetch });
  await expect(down.draftPlan()).resolves.toBeUndefined();
});
