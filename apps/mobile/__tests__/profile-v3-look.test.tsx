import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { Memory, ProfileView } from '@/api/client';
import ProfileScreen from '@/app/profile';
import { api } from '@/auth/boot';
import { colors, ochre, sheetShadow, terra } from '@/theme/theme';

// Figma V3 P1 (6017:4), found by the Figma vs app audit (2026-12-09): "‹ Kai" in green at the top, the avatar is the
// Kai tab's Profile button (terracotta, white letter), the level chip is mint and the words-a-day chip butter, the
// boxes are paper sheets with a soft shadow (no line), and each settings row starts with its icon.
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
// The icon as a plain view that keeps its name and color, so the test can read them.
jest.mock('@/components/icon', () => {
  const { View } = jest.requireActual('react-native');
  return { Icon: ({ name, color }: { name: string; color: string }) => <View testID={`icon-${name}`} color={color} /> };
});

const mockApi = jest.mocked(api);
const maya: ProfileView = { learningLanguage: 'en', nativeLanguage: 'es', learningName: 'English', nativeName: 'Spanish', level: 'intermediate', cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, appLanguage: null, name: 'Maya', occupation: 'designer', targetDate: '2027-01-20', targetNote: 'Be ready.' };
const memory: Memory = { byStage: [40, 62, 48, 41, 29, 140], new: 40, learning: 180, mastered: 140, gapsInDays: [1, 3, 7, 14, 30] };
const flat = (style: unknown) => StyleSheet.flatten(style as never) as Record<string, unknown>;

beforeEach(async () => {
  jest.clearAllMocks();
  mockApi.fetchProfile.mockResolvedValue(maya);
  mockApi.fetchMemory.mockResolvedValue(memory);
  mockApi.fetchKaiChat.mockResolvedValue({ translationOn: true } as Awaited<ReturnType<typeof api.fetchKaiChat>>);
  await render(<ProfileScreen />);
  await waitFor(() => expect(screen.getByRole('header', { name: 'Profile' })).toBeOnTheScreen());
  await act(async () => {});
});

test('the back link says Kai, in green, and goes back', async () => {
  const back = screen.getByRole('button', { name: 'Back' });
  expect(screen.getByText('Kai')).toBeOnTheScreen();
  expect(flat(screen.getByText('Kai').props.style).color).toBe(colors.greenText);
  expect(screen.getByTestId('icon-back').props.color).toBe(colors.greenText);
  await fireEvent.press(back);
  expect(mockRouter.back).toHaveBeenCalled();
});

test('the avatar is the Profile button: terracotta with a white letter', () => {
  expect(flat(screen.getByTestId('profile-avatar').props.style).backgroundColor).toBe(terra.terracotta);
  expect(flat(screen.getByText('M').props.style).color).toBe(colors.surface);
});

test('the level chip is mint, the minutes chip (b20, was words a day) butter', () => {
  expect(flat(screen.getByText('LEVEL B1').props.style)).toMatchObject({ backgroundColor: colors.greenBg, color: colors.greenText });
  expect(flat(screen.getByText('AT LEAST 4 MIN A DAY').props.style)).toMatchObject({ backgroundColor: ochre.butter, color: colors.text });
});

test('the boxes are sheets with a soft shadow, no line', () => {
  for (const id of ['profile-you', 'profile-goal-box', 'profile-settings', 'profile-account', 'profile-garden']) {
    const style = flat(screen.getByTestId(id).props.style);
    expect(style.shadowOpacity).toBe(sheetShadow.shadowOpacity);
    expect(style.borderWidth ?? 0).toBe(0);
  }
});

test('each settings row starts with its icon', () => {
  for (const name of ['globe', 'books', 'lock', 'sparkle', 'speaker']) expect(screen.getAllByTestId(`icon-${name}`).length).toBeGreaterThan(0);
  expect(screen.getAllByTestId('icon-globe')).toHaveLength(2); // Languages and App language
});

// Figma P1: the line between two settings rows stops at the row's text side, it does not run to the box's edges.
test('the lines between settings rows are inset from both sides', () => {
  const lines = screen.getAllByTestId('profile-row-line');
  expect(lines.length).toBeGreaterThan(0);
  const line = flat(lines[0].props.style);
  expect(line).toMatchObject({ height: 1, backgroundColor: colors.divider });
  expect(line.marginHorizontal).toBeGreaterThan(0);
});
