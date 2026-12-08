import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { Plan, PlanDeck } from '@/api/client';
import DecksScreen from '@/app/(tabs)/decks';
import ProfileScreen from '@/app/profile';
import { api } from '@/auth/boot';
import { PlanView } from '@/decks/plan-view';
import { feelOn, resetFeel } from '@/feel/setting';
import { takeKaiStart } from '@/kai-tab/start';
import { clearKaiNotice } from '@/review/kai-notice';

// Round 5: "+ New deck" at the end of Decks (Figma D1; V3: "Add your own deck" on top) and "Sounds and vibration" in Profile (part B).
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => (() => void) | void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => effect(), [effect]);
  },
}));
jest.mock('@/auth/boot', () => ({ api: { fetchKaiNotice: jest.fn(), fetchPlan: jest.fn(), fetchProfile: jest.fn(), fetchMemory: jest.fn(), fetchKaiChat: jest.fn() } }));
jest.mock('@/auth/me-store', () => ({ useMe: () => ({ id: 'user-1', isGuest: true, createdAt: '' }) }));
const mockStore = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => void mockStore.set(key, value)),
  deleteItemAsync: jest.fn(async (key: string) => void mockStore.delete(key)),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const deck = (id: string, title: string): PlanDeck => ({ id, position: 0, title, titleTranslation: null, kind: 'plan', wordCount: 20, state: 'ready', stages: Array(20).fill(0), started: false });
const plan: Plan = { goalWords: 1000, learnedWords: 0, sentence: 'Ready.', deckCount: 2, wordsPerDay: 10, decks: [deck('a', 'Your job interview'), { ...deck('b', 'Food'), position: 1 }] };

beforeEach(() => {
  jest.clearAllMocks();
  mockStore.clear();
  clearKaiNotice();
  mockApi.fetchKaiNotice.mockResolvedValue(null);
});

// V3 batch 4 (Hamid's yes, 2026-12-08): the last row "+ New deck" became the full-width "Add your own deck" on top.
describe('"Add your own deck" (Figma D1)', () => {
  test('the button on top of Decks opens the Kai tab with "Make your own deck" started', async () => {
    mockApi.fetchPlan.mockResolvedValue(plan);
    await render(<DecksScreen />);
    await waitFor(() => expect(screen.getByText('Food')).toBeOnTheScreen());
    await fireEvent.press(screen.getByRole('button', { name: 'Add your own deck' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/kai');
    expect(takeKaiStart()).toBe('deck');
  });

  test('the plan pop-up of onboarding has no "Add your own deck"', async () => {
    await render(<PlanView plan={plan} />);
    expect(screen.queryByRole('button', { name: 'Add your own deck' })).toBeNull();
  });
});

describe('Profile: Sounds and vibration (round 5, part B)', () => {
  test('a switch, on at first; a tap turns taps and sounds off', async () => {
    resetFeel();
    mockApi.fetchProfile.mockResolvedValue({ learningLanguage: 'en', nativeLanguage: 'es', learningName: 'English', nativeName: 'Spanish', level: 'intermediate', cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, appLanguage: null, name: 'Maya', occupation: null, targetDate: null, targetNote: null } as never);
    mockApi.fetchMemory.mockResolvedValue({ byStage: [0, 0, 0, 0, 0, 0], new: 0, learning: 0, mastered: 0, gapsInDays: [1, 3, 7, 14, 30] });
    mockApi.fetchKaiChat.mockResolvedValue({ messages: [], options: [], translationOn: false, nativeLanguage: 'es' });
    await render(<ProfileScreen />);
    const row = await screen.findByRole('switch', { name: /Sounds and vibration/ });
    expect(row.props.accessibilityState).toMatchObject({ checked: true });
    await act(async () => void fireEvent.press(row));
    expect(feelOn()).toBe(false);
    expect(screen.getByRole('switch', { name: /Sounds and vibration/ }).props.accessibilityState).toMatchObject({ checked: false });
  });
});
