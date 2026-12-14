import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';

import type { KaiChat, KaiMessage } from '@/api/client';
import KaiTab from '@/app/(tabs)/kai';
import { api } from '@/auth/boot';
import { forgetKaiSend, takeKaiSend, type KaiSend } from '@/kai-tab/sent';
import { clearKaiNotice } from '@/review/kai-notice';

// Kai chat step 1, part B (Hamid, 2026-12-14; openspec/changes/kai-note-talk): the Kai tab says how each message is
// sent (a tapped option with its kind, or typed), so the client can count it. And a closing shows its one option.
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
    sendKaiAboutCard: jest.fn(),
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
const turn = (messages: KaiMessage[], over: Record<string, unknown> = {}) => ({ ok: true as const, turn: { userMessage: null, messages, options: [], action: null, ...over } as never });
const NO_OPENER = { opener: null, messages: [], removed: [] };
const WORD = { word: 'negotiate', translation: 'negociar', example: 'We **negotiated** a better price.', exampleTranslation: 'Negociamos un mejor precio.', addTo: 'Random words', addToLabel: 'Random words · December', added: false, already: false };
const settle = async (ms = 10) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};
const tabOpens = async () => {
  await render(<KaiTab />);
  await settle(5000); // the chat loads, the opener comes, Kai types its lines
  await settle(5000); // each line waits for the one before it
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockPath = '/kai';
  n = 0;
  clearKaiNotice();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }) as never);
  mockApi.fetchKaiChat.mockResolvedValue(chat());
  mockApi.openKaiChat.mockResolvedValue(turn([]));
  mockApi.deckReady.mockResolvedValue(turn([]));
  mockApi.fetchKaiOpener.mockResolvedValue(NO_OPENER as never);
  mockApi.kaiTabOpened.mockResolvedValue();
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  mockApi.fetchKaiDot.mockResolvedValue({ dot: false, opener: null, notice: false });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});


const option = (text: string, kind?: string) => ({ text, translation: null, action: null, ...(kind ? { kind } : {}) });
const NOTE = kai('**Trip** and journey are close words.', { opener: { id: 'o1', kind: 'note' } });
// The tab opens on today's note with these options under it.
async function noteOpens(choices: ReturnType<typeof option>[]) {
  mockApi.fetchKaiChat.mockResolvedValueOnce(chat()).mockResolvedValue(chat({ messages: [NOTE], choices: choices as never, options: choices.map((c) => c.text) }));
  mockApi.fetchKaiOpener.mockResolvedValue({ opener: { id: 'o1', kind: 'note', day: '2026-12-14', answered: false }, messages: [NOTE], removed: [] } as never);
  await tabOpens();
}
// What the tab said about each message, read at the moment the call is made (as the client does).
let said: (KaiSend | null)[] = [];
const answers = (result: ReturnType<typeof turn>) => mockApi.sendKaiMessage.mockImplementation(async () => (said.push(takeKaiSend()), result));

beforeEach(() => {
  said = [];
  forgetKaiSend();
});

test('a tap on an option says it was tapped, with the option’s kind', async () => {
  answers(turn([kai('We took a short **trip**.')], { choices: [option('Make a sentence with “trip”', 'sentence'), option('Tell me more', 'more')] }));
  await noteOpens([option('Show me an example', 'example'), option('Quiz me', 'quiz')]);
  await fireEvent.press(screen.getByRole('button', { name: 'Show me an example' }));
  await settle(5000);
  expect(mockApi.sendKaiMessage).toHaveBeenCalledWith('Show me an example');
  expect(said).toEqual([{ tapped: true, kind: 'example' }]);
});

test('a typed message says it was typed, with no kind', async () => {
  answers(turn([kai('A journey is longer.')], { choices: [option('Tell me more', 'more'), option('Quiz me', 'quiz')] }));
  await noteOpens([option('Show me an example', 'example'), option('Quiz me', 'quiz')]);
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Kai or add a word…'), 'what is a journey?');
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  await settle(5000);
  expect(said).toEqual([{ tapped: false }]);
});

test('an older server gives options with no kind: the tap is still sent, with no kind', async () => {
  answers(turn([kai('Sure!')]));
  await noteOpens([option('Tell me more'), option('Quiz me')]);
  await fireEvent.press(screen.getByRole('button', { name: 'Tell me more' }));
  await settle(5000);
  expect(mockApi.sendKaiMessage).toHaveBeenCalledWith('Tell me more');
  expect(said).toEqual([{ tapped: true }]);
});

test('a closing shows its one option, "Keep going", and a tap on it is sent with its kind', async () => {
  answers(turn([kai('Nice work today 🌱 See you tomorrow!')], { choices: [option('Keep going', 'go_on')], turn: 3 }));
  await noteOpens([option('Show me an example', 'example'), option('Quiz me', 'quiz')]);
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Kai or add a word…'), 'and then?');
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  await settle(5000);
  await settle(5000);
  expect(screen.getByText(/See you tomorrow/)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Keep going' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Quiz me' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Keep going' }));
  await settle(5000);
  expect(said.at(-1)).toEqual({ tapped: true, kind: 'go_on' });
});
