
import type { KaiChat, KaiMessage } from '@/api/client';
import KaiTab from '@/app/(tabs)/kai';
import { api } from '@/auth/boot';
import { forgetKaiLines, kaiLine } from '@/kai-tab/own-lines';
import { startKaiDeck, startKaiWord } from '@/kai-tab/start';
import { optionLabel } from '@/new-words/plan-change';
import { bubbleLine } from '@/components/chat/chat-bubble';
import { rememberTranslation } from '@/components/chat/use-translation';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { clearKaiNotice } from '@/review/kai-notice';

// Hamid, 2026-12-14 (TestFlight build 25, a Persian speaker learning English, the chat about "three"): the translation
// switch wins. Off: only the learned language, in Kai's bubbles and in the options. On: Kai's talk in the learner's
// language, but a sentence or word to say stays in the learned language.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/kai',
  useLocalSearchParams: () => ({}),
  Redirect: () => null,
  useFocusEffect: (effect: () => (() => void) | void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => effect(), [effect]);
  },
}));
jest.mock('@/feel', () => ({ tap: jest.fn(), play: jest.fn(), prepareSounds: jest.fn(), useFeelSetting: () => [true, jest.fn()] }));
jest.mock('@/onboarding/finished', () => ({ useOnboardingFinished: () => true }));
jest.mock('@/review/dot', () => ({ useReviewDot: () => false, clearReviewDot: jest.fn(), showReviewDot: jest.fn() }));
jest.mock('@/auth/me-store', () => ({ useMe: () => ({ id: 'user-1', isGuest: true, createdAt: '' }) }));
jest.mock('@/auth/boot', () => ({
  api: { fetchKaiChat: jest.fn(), openKaiChat: jest.fn(), sendKaiMessage: jest.fn(), sendKaiAsked: jest.fn(), sendKaiAboutCard: jest.fn(), fetchKaiOpener: jest.fn(), fetchKaiDot: jest.fn(), kaiTabOpened: jest.fn(), addKaiWord: jest.fn(), setKaiTranslation: jest.fn(), fetchKaiNotice: jest.fn(), deckReady: jest.fn(), generateDeck: jest.fn(), fetchKaiTabScript: jest.fn() },
}));
jest.mock('@/new-words/pictures', () => ({ useDeckPictures: () => ({ drawing: null, draw: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const chat = (over: Partial<KaiChat> = {}): KaiChat => ({ messages: [], options: [], translationOn: false, nativeLanguage: 'fa', ...over });
let n = 0;
const kai = (text: string, over: Record<string, unknown> = {}) => ({ id: `m${n++}`, from: 'kai', text, translation: null, createdAt: '2026-12-14T10:00:00Z', ...over }) as KaiMessage;
const turn = (messages: KaiMessage[], over: Record<string, unknown> = {}) => ({ ok: true as const, turn: { userMessage: null, messages, options: [], action: null, ...over } as never });
const settle = async (ms = 10) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};
const tabOpens = async () => {
  await render(<KaiTab />);
  await settle(5000);
  await settle(5000);
};
// What the server gives for a Persian speaker learning English (GET /v1/kai/tab-script).
const SCRIPT = {
  lines: {
    tabAboutWord: { text: 'Let’s look at **{word}**. What do you want to do with it?', translation: 'بریم سراغ {word}. می‌خوای باهاش چی کار کنیم؟' },
    tabWordSentence: { text: 'Make a sentence with “{word}”', translation: 'با «{word}» یه جمله بساز' },
    tabWordExamples: { text: 'More examples of “{word}”', translation: 'با «{word}» چند تا مثال دیگه بزن' },
    tabWordQuestion: { text: 'I have a question about “{word}”', translation: 'درباره‌ی «{word}» یه سؤال دارم' },
    tabAskDeck: { text: 'What should your deck be about? 📚', translation: 'می‌خوای دسته‌ی جدیدت درباره‌ی چی باشه؟ 📚' },
  },
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  n = 0;
  clearKaiNotice();
  forgetKaiLines();
  rememberTranslation(null);
  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }) as never);
  mockApi.fetchKaiChat.mockResolvedValue(chat());
  mockApi.openKaiChat.mockResolvedValue(turn([]));
  mockApi.fetchKaiOpener.mockResolvedValue({ opener: null, messages: [], removed: [] } as never);
  mockApi.kaiTabOpened.mockResolvedValue();
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  mockApi.fetchKaiDot.mockResolvedValue({ dot: false, opener: null, notice: false });
  mockApi.fetchKaiTabScript.mockResolvedValue(SCRIPT);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('bug A: a sentence to say stays in the learned language', () => {
  const sentence = { text: 'I have three bags.', translation: null, action: null };
  const skip = { text: 'Skip this word', translation: 'از این کلمه بگذر', action: null };

  test('an option to say has one label, whatever the switch says; a command follows the switch', () => {
    expect([true, false].map((on) => optionLabel(sentence, on))).toEqual(['I have three bags.', 'I have three bags.']);
    expect([true, false].map((on) => optionLabel(skip, on))).toEqual(['از این کلمه بگذر', 'Skip this word']);
  });

  test('switch on: the sentence option shows in English and is sent in English; Kai’s talk around it is Persian', async () => {
    mockApi.fetchKaiChat.mockResolvedValue(chat({ translationOn: true, messages: [kai('I have **three** bags. 💼', { translation: 'من three چمدان دارم.' })], choices: [sentence, skip], options: ['I have three bags.', 'Skip this word'] }));
    await tabOpens();
    expect(screen.getByText(/چمدان دارم/)).toHaveTextContent(/three/); // the taught word stays inside the translation
    expect(screen.getByRole('button', { name: 'I have three bags.' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'از این کلمه بگذر' })).toBeOnTheScreen();
    mockApi.sendKaiMessage.mockResolvedValue(turn([kai('Great!')]));
    await fireEvent.press(screen.getByRole('button', { name: 'I have three bags.' }));
    await settle(5000);
    expect(mockApi.sendKaiMessage).toHaveBeenCalledWith('I have three bags.');
  });
});

describe('bug B: switch off means only the learned language', () => {
  test('a bubble: off shows Kai’s line, on shows its translation; never a line of the other language beside it', () => {
    const text = 'Now you! Write one sentence with **three**.';
    const translation = 'حالا تو! یه جمله با three بنویس.';
    expect(bubbleLine('kai', text, translation, false)).toBe(text);
    expect(bubbleLine('kai', text, translation, true)).toBe('حالا تو! یه جمله با **three** بنویس.');
  });

  test('Kai’s own lines: in the learned language with their translation when the server gave them, the app text when not', () => {
    const fallback = 'app text';
    expect(kaiLine('tabWordSentence', fallback, { word: 'three' })).toEqual({ text: fallback, translation: null });
  });

  test('the Kai button on a card, switch off: Kai’s line and the three options are in English, not the app’s language', async () => {
    startKaiWord('c1', 'three');
    await tabOpens();
    expect(screen.getByText(/Let’s look at/)).toHaveTextContent(/three/);
    expect(screen.queryByText(/بریم سراغ/)).toBeNull();
    for (const name of ['Make a sentence with “three”', 'More examples of “three”', 'I have a question about “three”']) expect(screen.getByRole('button', { name })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /جمله بساز/ })).toBeNull();
  });

  test('the Kai button on a card, switch on: the same line and options in Persian, the word kept; the tap goes to Kai with the card', async () => {
    mockApi.fetchKaiChat.mockResolvedValue(chat({ translationOn: true }));
    startKaiWord('c1', 'three');
    await tabOpens();
    expect(screen.getByText(/بریم سراغ/)).toHaveTextContent(/three/);
    expect(screen.queryByText(/Let’s look at/)).toBeNull();
    mockApi.sendKaiAboutCard.mockResolvedValue(turn([kai('I have **three** bags. 💼', { translation: 'من three چمدان دارم.' })]));
    await fireEvent.press(screen.getByRole('button', { name: 'با «three» یه جمله بساز' }));
    await settle(5000);
    expect(mockApi.sendKaiAboutCard).toHaveBeenCalledWith('با «three» یه جمله بساز', 'c1');
  });

  test('"Add your own deck": Kai’s question follows the switch too', async () => {
    startKaiDeck();
    await tabOpens();
    expect(screen.getByText(/What should your deck be about\?/)).toBeOnTheScreen();
    expect(screen.queryByText(/دسته‌ی جدیدت/)).toBeNull();
  });

  test('an older server (no tab script): the app’s own texts, as before', async () => {
    mockApi.fetchKaiTabScript.mockRejectedValue(new Error('404'));
    startKaiWord('c1', 'three');
    await tabOpens();
    expect(screen.getByText(/Let's look at/)).toHaveTextContent(/three/);
    expect(screen.getByRole('button', { name: 'Make a sentence with “three”' })).toBeOnTheScreen();
  });
});
