import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';

import type { KaiChat, PlanDeck } from '@/api/client';
import KaiTab from '@/app/(tabs)/kai';
import TabsLayout from '@/app/(tabs)/_layout';
import ProfileScreen from '@/app/profile';
import { api } from '@/auth/boot';
import { DeckRow } from '@/decks/plan-view';
import { clearKaiNotice } from '@/review/kai-notice';
import { decksLook } from '@/theme/theme';

// Round 5, part A (Figma KT1, TB): the Kai tab. Decks · Review · Kai; Profile is a round button on the Kai tab.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true };
let mockPath = '/review';
let mockFocus: (() => (() => void) | void) | null = null;
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockPath,
  useLocalSearchParams: () => ({}),
  Redirect: () => null,
  useFocusEffect: (effect: () => (() => void) | void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    mockFocus = effect;
    useEffect(() => effect(), [effect]);
  },
}));
// The native tab bar does not draw in Jest: each part becomes a plain view that keeps its props.
jest.mock('expo-router/native-tabs', () => {
  const { View, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const part = (testID: string) => (props: Record<string, unknown>) => <View testID={testID} {...props} />;
  const Trigger = Object.assign(part('tab'), {
    Label: ({ children }: { children: string }) => <Text testID="tab-label">{children}</Text>,
    Icon: ({ src }: { src: unknown }) => <View testID="tab-icon" accessibilityHint={JSON.stringify(src)} />,
  });
  return { NativeTabs: Object.assign(part('tabs'), { Trigger }) };
});
jest.mock('@/onboarding/finished', () => ({ useOnboardingFinished: () => true }));
jest.mock('@/review/dot', () => ({ useReviewDot: () => false, clearReviewDot: jest.fn(), showReviewDot: jest.fn() }));
jest.mock('@/auth/me-store', () => ({ useMe: () => ({ id: 'user-1', isGuest: true, createdAt: '' }) }));
jest.mock('@/auth/boot', () => ({
  api: { fetchKaiChat: jest.fn(), openKaiChat: jest.fn(), sendKaiMessage: jest.fn(), setKaiTranslation: jest.fn(), fetchKaiNotice: jest.fn(), fetchProfile: jest.fn(), fetchMemory: jest.fn() },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const chat = (over: Partial<KaiChat> = {}): KaiChat => ({ messages: [], options: [], translationOn: false, nativeLanguage: 'es', ...over });
const NOTICE = { id: 'n1', kind: 'easy', step: 1, part: 'tell', lines: [{ text: 'These words look **easy** for you.' }], options: [] } as never;
const settle = async () => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(10);
  });
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockPath = '/review';
  clearKaiNotice();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }) as never);
  mockApi.fetchKaiChat.mockResolvedValue(chat());
  mockApi.openKaiChat.mockResolvedValue({ ok: true, turn: { userMessage: null, messages: [], options: [], action: null } });
  mockApi.fetchKaiNotice.mockResolvedValue(null);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('the tab bar (Figma TB)', () => {
  test('three tabs: My plan, Practice, Kai. Profile is not a tab any more', async () => {
    await render(<TabsLayout />);
    expect(screen.getAllByTestId('tab-label').map((n) => n.props.children)).toEqual(['My plan', 'Practice', 'Kai']);
    expect(screen.getAllByTestId('tab').map((n) => n.props.name)).toEqual(['decks', 'review', 'kai']);
    expect(screen.queryByText('Profile')).toBeNull();
  });

  test('the Kai tab gets a dot while Kai has a message, and not while the Kai tab is open', async () => {
    mockApi.fetchKaiNotice.mockResolvedValue(NOTICE);
    await render(<TabsLayout />);
    await settle();
    expect(mockApi.fetchKaiNotice).toHaveBeenCalled(); // read when the tabs show
    const kaiIcon = () => screen.getAllByTestId('tab-icon')[2]!.props.accessibilityHint as string;
    expect(kaiIcon()).toMatch(/kai-dot/);
    mockPath = '/kai';
    await render(<TabsLayout />);
    await settle();
    expect(kaiIcon()).not.toMatch(/kai-dot/);
  });

  test('no message: the Kai tab has no dot', async () => {
    await render(<TabsLayout />);
    await settle();
    expect(screen.getAllByTestId('tab-icon')[2]!.props.accessibilityHint).not.toMatch(/kai-dot/);
  });
});

describe('the Kai tab (Figma KT1)', () => {
  test('a tab, not a pop-up: no Close button, and a round Profile button that opens Profile', async () => {
    await render(<KaiTab />);
    await settle();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Profile' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/profile');
  });

  test('the text box says "Ask Kai or add a word…"', async () => {
    await render(<KaiTab />);
    await settle();
    expect(screen.getByPlaceholderText('Ask Kai or add a word…')).toBeOnTheScreen();
  });

  // Build 18 (Hamid, 2026-12-09, item 114): "Show message" no longer opens a page of its own. Kai says the message in
  // the tab's chat (the whole talk: kai-tab-b18.test.tsx).
  test('Kai’s message after a round waits: a line on top of the chat; "Show message" and Kai says it in the chat', async () => {
    mockApi.fetchKaiNotice.mockResolvedValue(NOTICE);
    await render(<KaiTab />);
    await settle();
    expect(screen.getByText('Kai has a message for you')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Show message' }));
    for (let i = 0; i < 15; i++) await act(async () => void (await jest.advanceTimersByTimeAsync(100)));
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Kai: These words look easy for you.')).toBeOnTheScreen();
    expect(screen.queryByText('Kai has a message for you')).toBeNull();
  });

  test('no message: no line on top', async () => {
    await render(<KaiTab />);
    await settle();
    expect(mockApi.fetchKaiNotice).toHaveBeenCalled();
    expect(screen.queryByText('Kai has a message for you')).toBeNull();
  });

  test('every time the tab shows, Kai may speak (the opening) and the message is read again', async () => {
    await render(<KaiTab />);
    await settle();
    const before = mockApi.fetchKaiNotice.mock.calls.length;
    await act(async () => void mockFocus?.());
    await settle();
    expect(mockApi.fetchKaiNotice.mock.calls.length).toBeGreaterThan(before);
  });
});

describe('Profile (opened from the Kai tab)', () => {
  test('a page with a back arrow, no longer a tab', async () => {
    mockApi.fetchProfile.mockResolvedValue({ learningLanguage: 'en', nativeLanguage: 'es', learningName: 'English', nativeName: 'Spanish', level: 'intermediate', cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, appLanguage: null, name: 'Maya', occupation: null, targetDate: null, targetNote: null } as never);
    mockApi.fetchMemory.mockResolvedValue({ byStage: [0, 0, 0, 0, 0, 0], new: 0, learning: 0, mastered: 0, gapsInDays: [1, 3, 7, 14, 30] });
    await render(<ProfileScreen />);
    await waitFor(() => expect(screen.getByRole('header', { name: 'Profile' })).toBeOnTheScreen());
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(mockRouter.back).toHaveBeenCalled();
  });
});

// V3 batch 4 (Hamid's yes, 2026-12-08): in a deck row (Figma "Deck row") the picture is a plain 60 point square with
// round corners, no frame line. The thin frame stays for the deck page and a deck made in the chat.
describe('the deck picture (part E, Figma D1)', () => {
  const deck: PlanDeck = { id: 'a', position: 0, title: 'Your job interview', titleTranslation: null, kind: 'plan', wordCount: 20, state: 'ready', pictureUrl: 'https://x/p.png', stages: [], started: false };
  test('each deck picture in a row is a round-cornered 60 point square with no frame line', async () => {
    await render(<DeckRow deck={deck} onPress={() => {}} />);
    const frame = screen.getByTestId('deck-picture-frame');
    const style = [frame.props.style].flat(3).reduce((all, s) => ({ ...all, ...s }), {});
    expect(style.width).toBe(decksLook.rowPicture);
    expect(style.borderRadius).toBe(decksLook.rowPictureRadius);
    expect(style.borderWidth).toBeUndefined();
    expect(screen.getByTestId('deck-picture').props.source).toEqual([{ uri: 'https://x/p.png' }]);
  });
});
