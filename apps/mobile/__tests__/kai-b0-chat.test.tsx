import { act, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';

import type { KaiChat, KaiMessage } from '@/api/client';
import KaiTab from '@/app/(tabs)/kai';
import { api } from '@/auth/boot';
import { play, tap } from '@/feel';
import { forgetPreloadedKai, preloadKai } from '@/kai-tab/preload';
import { rememberTranslation } from '@/components/chat/use-translation';
import { ChatBubble } from '@/components/chat/chat-bubble';
import { clearKaiNotice } from '@/review/kai-notice';

// V3 batch 0 (Hamid, 2026-12-08, feedback G26–G30, L42): Kai greets once, opens with no wait, and the translation
// switch is one switch for every screen.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true };
let mockPath = '/kai';
const mockFocus = new Set<() => (() => void) | void>(); // every focus effect of the screen
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockPath,
  useLocalSearchParams: () => ({}),
  Redirect: () => null,
  useFocusEffect: (effect: () => (() => void) | void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => {
      mockFocus.add(effect);
      const stop = effect();
      return () => {
        mockFocus.delete(effect);
        stop?.();
      };
    }, [effect]);
  },
}));
jest.mock('expo-router/native-tabs', () => {
  const { View, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const part = (testID: string) => {
    const Part = (props: Record<string, unknown>) => <View testID={testID} {...props} />;
    return Part;
  };
  const Trigger = Object.assign(part('tab'), {
    Label: ({ children }: { children: string }) => <Text testID="tab-label">{children}</Text>,
    Icon: ({ src }: { src: unknown }) => <View testID="tab-icon" accessibilityHint={JSON.stringify(src)} />,
  });
  return { NativeTabs: Object.assign(part('tabs'), { Trigger }) };
});
jest.mock('@/feel', () => ({ tap: jest.fn(), play: jest.fn(), prepareSounds: jest.fn(), useFeelSetting: () => [true, jest.fn()] }));
jest.mock('@/onboarding/finished', () => ({ useOnboardingFinished: () => true }));
jest.mock('@/review/dot', () => ({ useReviewDot: () => false, clearReviewDot: jest.fn(), showReviewDot: jest.fn() }));
jest.mock('@/auth/me-store', () => ({ useMe: () => ({ id: 'user-1', isGuest: true, createdAt: '' }) }));
jest.mock('@/auth/boot', () => ({
  api: {
    fetchKaiChat: jest.fn(),
    openKaiChat: jest.fn(),
    sendKaiMessage: jest.fn(),
    sendKaiAsked: jest.fn(),
    fetchKaiOpener: jest.fn(),
    fetchKaiDot: jest.fn(),
    kaiTabOpened: jest.fn(),
    addKaiWord: jest.fn(),
    setKaiTranslation: jest.fn(),
    fetchKaiNotice: jest.fn(),
    deckReady: jest.fn(),
    generateDeck: jest.fn(),
  },
}));
const mockPictures = { drawing: null, draw: jest.fn() };
jest.mock('@/new-words/pictures', () => ({ useDeckPictures: () => mockPictures }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const chat = (over: Partial<KaiChat> = {}): KaiChat => ({ messages: [], options: [], translationOn: false, nativeLanguage: 'es', ...over });
let n = 0;
const kai = (text: string, over: Record<string, unknown> = {}) => ({ id: `m${n++}`, from: 'kai', text, translation: null, createdAt: '2026-12-05T10:00:00Z', ...over }) as KaiMessage;
const turn = (messages: KaiMessage[]) => ({ ok: true as const, turn: { userMessage: null, messages, options: [], action: null } as never });
const opener = (messages: KaiMessage[], removed: string[] = []) => ({ opener: { id: 'o1', kind: 'fun_fact', day: '2026-12-08', answered: false }, messages, removed }) as never;
const settle = async (ms = 10) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  n = 0;
  forgetPreloadedKai();
  rememberTranslation(null);
  clearKaiNotice();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }) as never);
  mockApi.fetchKaiChat.mockResolvedValue(chat());
  mockApi.openKaiChat.mockResolvedValue(turn([]));
  mockApi.fetchKaiOpener.mockResolvedValue({ opener: null, messages: [], removed: [] } as never);
  mockApi.kaiTabOpened.mockResolvedValue();
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  mockApi.fetchKaiDot.mockResolvedValue({ dot: false, opener: null, notice: false });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('Kai greets once (bug 2026-12-08: "Hello Hamid! Today you practiced 10 words" in the middle of a chat)', () => {
  test('today’s opener is already in the chat: Kai does not open the chat a second time', async () => {
    const line = kai('Did you know **hamsar** means husband and wife?', { opener: { id: 'o1', kind: 'fun_fact' } });
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [line, kai('Do you want to know more?')] }));
    mockApi.fetchKaiOpener.mockResolvedValue(opener([line]));
    mockApi.openKaiChat.mockResolvedValue(turn([kai('Hello Hamid! Today you practiced 10 words.')]));
    await render(<KaiTab />);
    await settle(5000);
    for (const effect of [...mockFocus]) await act(async () => void effect()); // the tab shows again later
    await settle(5000);
    expect(mockApi.openKaiChat).not.toHaveBeenCalled();
    expect(screen.queryByText(/Today you practiced/)).toBeNull();
  });
});

describe('the Kai tab opens with no typing dots (G27)', () => {
  test('a preloaded opener shows at once, with no typing bubble before it', async () => {
    const line = kai('Did you know **deadline** comes from prisons?', { opener: { id: 'o1', kind: 'fun_fact' } });
    mockApi.fetchKaiOpener.mockResolvedValue(opener([line]));
    await preloadKai();
    expect(mockApi.fetchKaiOpener).toHaveBeenCalledTimes(1);
    await render(<KaiTab />);
    await settle(10);
    expect(screen.queryByLabelText('Kai is typing')).toBeNull();
    expect(screen.getByText(/comes from prisons/)).toBeOnTheScreen();
    expect(mockApi.fetchKaiOpener).toHaveBeenCalledTimes(1); // taken from the preload, not read again
    expect(tap).toHaveBeenCalledWith('light'); // a new Kai message: a light vibration (build 23; was soft, G30) and a soft sound
    expect(play).toHaveBeenCalledWith('pop');
  });

  test('even with no preload, the day’s opener lines come together, not one by one behind dots', async () => {
    const a = kai('Did you know **deadline** comes from prisons?', { opener: { id: 'o1', kind: 'fun_fact' } });
    const b = kai('Want another one?', { opener: { id: 'o1', kind: 'fun_fact' } });
    mockApi.fetchKaiOpener.mockResolvedValue(opener([a, b]));
    await render(<KaiTab />);
    await settle(10);
    expect(screen.getByText(/comes from prisons/)).toBeOnTheScreen();
    expect(screen.getByText('Want another one?')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Kai is typing')).toBeNull();
  });

  test('the preloaded chat is used: the tab does not wait for it', async () => {
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('Old line')] }));
    await preloadKai();
    mockApi.fetchKaiChat.mockClear();
    await render(<KaiTab />);
    expect(screen.getByText('Old line')).toBeOnTheScreen(); // first frame, nothing awaited
    expect(mockApi.fetchKaiChat).not.toHaveBeenCalled();
  });
});

describe('one translation switch for every screen (L42)', () => {
  test('a switch changed on another screen (Profile, Kai’s message) is followed by the open Kai tab', async () => {
    mockApi.fetchKaiChat.mockResolvedValue(chat({ translationOn: true, messages: [kai('Hola', { translation: 'Hello' })] }));
    await render(<KaiTab />);
    await settle(5000);
    expect(screen.getByText('Hello')).toBeOnTheScreen();
    await act(async () => rememberTranslation(false));
    expect(screen.queryByText('Hello')).toBeNull();
  });
});

describe('the translation line (G: emojis twice)', () => {
  // Build 23: the translation now shows alone, so its emojis show once, with it.
  test('the translation does not repeat the line’s emojis', async () => {
    await render(<ChatBubble from="kai" text="سلام Hamid! 👋 امروز ۱۰ کلمه تمرین کردی 🌟" translation="Hello Hamid! 👋 Today you practiced 10 words 🌟" showTranslation />);
    expect(screen.getByText('Hello Hamid! 👋 Today you practiced 10 words 🌟')).toBeOnTheScreen();
    expect(screen.queryByText(/امروز/)).toBeNull();
  });
});
