import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';

import type { KaiChat, KaiMessage } from '@/api/client';
import { Refused } from '@/api/refused';
import KaiTab from '@/app/(tabs)/kai';
import { api } from '@/auth/boot';
import { play, tap } from '@/feel';
import { startKaiDeck, startKaiNotice, startKaiWord, takeKaiStart } from '@/kai-tab/start';
import { clearKaiNotice, forgetKaiNoticeRead, getKaiNotice, isKaiNoticeUnread, loadKaiNotice } from '@/review/kai-notice';
import type { KaiNotice } from '@/review/types';

// b20-level-fit, group 3 (spec kai/mobile): Kai's first-round message is a talk in the Kai tab, as the other messages.
// Easy or hard: "Cool, I'll keep swiping 👍" goes back to Review. About right (kind fit): two options; "Change my plan"
// goes to Kai's chat as the learner's text with the message's id, and the chat goes on there.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true };
const mockFocus = new Set<() => (() => void) | void>(); // every focus effect of the screen
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/kai',
  useLocalSearchParams: () => ({}),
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
jest.mock('@/feel', () => ({ tap: jest.fn(), play: jest.fn(), prepareSounds: jest.fn(), useFeelSetting: () => [true, jest.fn()] }));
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
    kaiTabOpened: jest.fn(),
    setKaiTranslation: jest.fn(),
    fetchKaiNotice: jest.fn(),
    replyKaiNotice: jest.fn(),
    answerKaiNotice: jest.fn(),
    seenKaiNotice: jest.fn(),
    fetchPlanChange: jest.fn(),
    planChanged: jest.fn(),
    deckReady: jest.fn(),
    generateDeck: jest.fn(),
    fetchProfile: jest.fn(),
  },
}));
const mockPictures = { drawing: null, draw: jest.fn() };
jest.mock('@/new-words/pictures', () => ({ useDeckPictures: () => mockPictures }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k) };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const chat = (over: Partial<KaiChat> = {}): KaiChat => ({ messages: [], options: [], translationOn: false, nativeLanguage: 'es', ...over });
let n = 0;
const kai = (text: string, over: Record<string, unknown> = {}) => ({ id: `m${n++}`, from: 'kai', text, translation: null, createdAt: '2026-12-09T10:00:00Z', ...over }) as KaiMessage;
const turn = (messages: KaiMessage[], over: Record<string, unknown> = {}) => ({ ok: true as const, turn: { userMessage: null, messages, options: [], action: null, ...over } as never });
// In steps, so React can draw between them: each of Kai's lines sets the timer of the next one.
const settle = async (ms = 10) => {
  for (let left = ms; left > 0; left -= 100) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(Math.min(100, left));
    });
  }
};
// Kai's message waits on the server. `sent`: the Review tab read it and sent the learner here.
async function kaiHas(notice: KaiNotice, sent = true) {
  mockApi.fetchKaiNotice.mockResolvedValue(notice);
  await loadKaiNotice();
  if (sent) startKaiNotice();
}
const tabOpens = async () => {
  await render(<KaiTab />);
  await settle(5000); // the chat loads, Kai types the line
  await settle(5000);
};
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  n = 0;
  takeKaiStart();
  clearKaiNotice();
  forgetKaiNoticeRead();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }) as never);
  mockApi.fetchKaiChat.mockResolvedValue(chat());
  mockApi.openKaiChat.mockResolvedValue(turn([]));
  mockApi.fetchKaiOpener.mockResolvedValue({ opener: null, messages: [], removed: [] } as never);
  mockApi.kaiTabOpened.mockResolvedValue();
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  mockApi.seenKaiNotice.mockResolvedValue();
  mockApi.replyKaiNotice.mockResolvedValue({ lines: [] });
  mockApi.fetchProfile.mockResolvedValue({ name: 'Maya' } as never);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const FIRST_EASY: KaiNotice = {
  id: 'f1',
  kind: 'easy',
  step: 1,
  part: 'tell',
  firstRound: true,
  lines: [{ text: 'These first words looked **easy** for you 😄 I’m checking your next decks. I’ll only change the ones that don’t fit.' }],
  options: [{ key: 'ok', text: 'Cool, I’ll keep swiping 👍' }],
};
const FIT: KaiNotice = {
  id: 'f2',
  kind: 'fit',
  step: 1,
  part: 'tell',
  firstRound: true,
  lines: [{ text: 'Congrats on your first practice! 🎉 The level of your cards looks right. If you have a question or want to change anything, I can help you change your plan.' }],
  options: [
    { key: 'ok', text: 'Cool, I’ll keep swiping 👍' },
    { key: 'plan', text: 'Change my plan' },
  ],
};
const FIT_LINE = 'Kai: Congrats on your first practice! 🎉 The level of your cards looks right. If you have a question or want to change anything, I can help you change your plan.';

describe('Kai’s first-round message (b20-level-fit)', () => {
  test('easy: Kai says it in the chat with one option, and the option goes back to Review', async () => {
    await kaiHas(FIRST_EASY);
    await tabOpens();
    expect(screen.getByLabelText('Kai: These first words looked easy for you 😄 I’m checking your next decks. I’ll only change the ones that don’t fit.')).toBeOnTheScreen();
    expect(mockApi.seenKaiNotice).toHaveBeenCalledWith('f1');
    await fireEvent.press(screen.getByRole('button', { name: 'Cool, I’ll keep swiping 👍' }));
    await settle(2000);
    expect(mockApi.replyKaiNotice).toHaveBeenCalledWith('f1', 'ok', 'Cool, I’ll keep swiping 👍');
    expect(mockRouter.navigate).toHaveBeenCalledWith('/review');
  });

  test('about right: Kai congratulates with two options, "Cool, I’ll keep swiping 👍" and "Change my plan"', async () => {
    await kaiHas(FIT);
    await tabOpens();
    expect(screen.getByLabelText(FIT_LINE)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cool, I’ll keep swiping 👍' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Change my plan' })).toBeOnTheScreen();
  });

  test('"Change my plan": the learner’s bubble, sent to Kai’s chat with the message’s id; the talk goes on in the Kai tab', async () => {
    mockApi.sendKaiMessage.mockResolvedValue(turn([kai('Sure! What would you like to change?')]));
    await kaiHas(FIT);
    await tabOpens();
    await fireEvent.press(screen.getByRole('button', { name: 'Change my plan' }));
    await settle(5000);
    expect(mockApi.replyKaiNotice).not.toHaveBeenCalled(); // "plan" is never an answer of the message route
    expect(mockApi.sendKaiMessage).toHaveBeenCalledWith('Change my plan', 'f2');
    expect(screen.getByLabelText('You: Change my plan')).toBeOnTheScreen();
    expect(screen.getByLabelText('Kai: Sure! What would you like to change?')).toBeOnTheScreen();
    expect(mockRouter.navigate).not.toHaveBeenCalledWith('/review'); // no way back to Review is forced
    expect(getKaiNotice()).toBeNull(); // the message is closed
    mockApi.sendKaiMessage.mockClear();
    await fireEvent.changeText(screen.getByPlaceholderText('Ask Kai or add a word…'), 'fewer travel words');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    await settle(5000);
    expect(mockApi.sendKaiMessage).toHaveBeenCalledWith('fewer travel words'); // the talk about the message is over
  });
});
