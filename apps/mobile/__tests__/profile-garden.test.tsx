import { act, render, screen, waitFor } from '@testing-library/react-native';

import type { Memory, ProfileView } from '@/api/client';
import ProfileScreen from '@/app/profile';
import { api } from '@/auth/boot';

// V3 batch 4 (Figma P1 "your garden (memory)"): the last card is "YOUR GARDEN": the intro line, then the six plant
// stages with the number of words at each and the Planted · Growing · Mastered legend (SRS and growth, 2026-12-09; it was New · Mastered). No level squares.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => (() => void) | void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => effect(), [effect]);
  },
}));
jest.mock('@/auth/boot', () => ({ api: { fetchProfile: jest.fn(), fetchMemory: jest.fn(), fetchKaiChat: jest.fn() } }));
jest.mock('@/auth/me-store', () => ({ useMe: () => ({ id: 'u1', isGuest: true, createdAt: '' }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const maya: ProfileView = { learningLanguage: 'en', nativeLanguage: 'es', learningName: 'English', nativeName: 'Spanish', level: 'intermediate', cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, appLanguage: null, name: 'Maya', occupation: 'designer', targetDate: '2027-01-20', targetNote: 'Be ready.' };
const memory: Memory = { byStage: [40, 62, 48, 41, 29, 140], new: 40, learning: 180, mastered: 140, gapsInDays: [1, 3, 7, 14, 30] };

beforeEach(() => {
  jest.clearAllMocks();
  mockApi.fetchProfile.mockResolvedValue(maya);
  mockApi.fetchKaiChat.mockResolvedValue({ translationOn: true } as Awaited<ReturnType<typeof api.fetchKaiChat>>);
});

const shown = async () => {
  await render(<ProfileScreen />);
  await waitFor(() => expect(screen.getByText('Maya')).toBeOnTheScreen());
  await act(async () => {});
};

test('Your garden: six plant stages with their counts and the legend; no squares', async () => {
  mockApi.fetchMemory.mockResolvedValue(memory);
  await shown();
  expect(screen.getByText('YOUR GARDEN')).toBeOnTheScreen();
  expect(screen.getByText('A word grows one stage each time you remember it after its break. The breaks get longer, until the word stays in your long-term memory.')).toBeOnTheScreen();
  expect(screen.getAllByTestId('garden-stage', { includeHiddenElements: true })).toHaveLength(6);
  expect(screen.getAllByTestId('garden-count', { includeHiddenElements: true }).map((n) => n.props.children)).toEqual(['40', '62', '48', '41', '29', '140']);
  expect(screen.getByLabelText('Words at each stage: planted 40, growing 180, mastered 140')).toBeOnTheScreen();
  expect(screen.queryByTestId('memory-square')).toBeNull();
});

test('the numbers fail to load: the card keeps its title and line, with no garden', async () => {
  mockApi.fetchMemory.mockRejectedValue(new Error('down'));
  await shown();
  expect(screen.getByText('YOUR GARDEN')).toBeOnTheScreen();
  expect(screen.queryByTestId('garden-stage')).toBeNull();
});
