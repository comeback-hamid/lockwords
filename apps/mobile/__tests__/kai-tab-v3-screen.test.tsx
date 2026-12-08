import { act, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';

import type { KaiChat } from '@/api/client';
import KaiTab from '@/app/(tabs)/kai';
import { api } from '@/auth/boot';
import { clearKaiNotice } from '@/review/kai-notice';

// V3 batch 4, the Kai tab screen (Figma K1): day labels over the messages, no "Tap an option" line under the answers.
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


describe('the Kai tab (Figma K1)', () => {
  test('"YESTERDAY" and "TODAY" over the first message of each day; the answers have no "Tap an option" line', async () => {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
    mockApi.fetchKaiChat.mockResolvedValue(
      chat({
        messages: [
          { id: 'm1', from: 'user', text: 'Thanks, Kai!', translation: null, createdAt: yesterday },
          { id: 'm2', from: 'kai', text: 'Any time. See you tomorrow.', translation: null, createdAt: yesterday },
          { id: 'm3', from: 'kai', text: 'Do you know “postpone”?', translation: null, createdAt: now.toISOString() },
        ],
        options: ['Yes, I know it', 'Tell me'],
      }),
    );
    await render(<KaiTab />);
    await settle();
    expect(screen.getAllByTestId('kai-day').map((n) => n.props.children)).toEqual(['YESTERDAY', 'TODAY']);
    expect(screen.getByText('Yes, I know it')).toBeOnTheScreen();
    expect(screen.queryByText('Tap an option, or type your own')).toBeNull();
  });
});
