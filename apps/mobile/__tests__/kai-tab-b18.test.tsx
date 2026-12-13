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

// Build 18 (Hamid, 2026-12-09, items 114 and 116; docs/product.md 7.6): Kai's message after a round is a talk in the
// Kai tab's chat, not a page of its own. And every time the app sends the learner to the Kai tab (Add your own deck,
// Kai's message, the card's Kai button) Kai types first (the dots), then says ONE line with a pop and a soft tap, then
// the options show. The intent of the old page's tests (kai-notice.test.tsx, kai-notice-r4.test.tsx) lives here.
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
const TELL: KaiNotice = { id: 'n1', kind: 'easy', step: 1, part: 'tell', lines: [{ text: 'These words look **easy** for you. I’ll make your next **10 cards** a bit harder.' }], options: [{ key: 'ok', text: 'Cool, I’ll keep swiping 👍' }] };
const ASK: KaiNotice = {
  id: 'n2',
  kind: 'hard',
  step: 1,
  part: 'ask',
  lines: [{ text: 'These words look **hard** for you. Shall I make your next cards easier?' }],
  options: [
    { key: 'yes', text: 'Yes, easier please' },
    { key: 'no', text: 'No, keep them' },
  ],
};
const TELL_LINE = 'Kai: These words look easy for you. I’ll make your next 10 cards a bit harder.';
const ASK_LINE = 'Kai: These words look hard for you. Shall I make your next cards easier?';
const dots = () => screen.queryAllByLabelText('Kai is typing');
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
const tabShowsAgain = async () => {
  for (const effect of [...mockFocus]) await act(async () => void effect());
  await settle(5000);
};
const write = async (text: string) => {
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Kai or add a word…'), text);
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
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

describe('Kai’s message after a round is a talk in the Kai tab (item 114)', () => {
  test('sent here by Review: Kai says the message in the chat, with its answer as an option; no page of its own opens', async () => {
    await kaiHas(TELL);
    await tabOpens();
    expect(screen.getByLabelText(TELL_LINE)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cool, I’ll keep swiping 👍' })).toBeOnTheScreen();
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(takeKaiStart()).toBeNull(); // taken once
    expect(mockApi.openKaiChat).not.toHaveBeenCalled(); // Kai's usual opening does not come in with it
    expect(screen.queryByTestId('kai-notice-line')).toBeNull(); // the message is in the chat, so no line on top
  });

  test('the message on screen is read: the server hears "seen" once, and the Kai tab’s dot goes', async () => {
    await kaiHas(ASK);
    expect(isKaiNoticeUnread(getKaiNotice())).toBe(true);
    await tabOpens();
    expect(mockApi.seenKaiNotice).toHaveBeenCalledTimes(1);
    expect(mockApi.seenKaiNotice).toHaveBeenCalledWith('n2');
    expect(isKaiNoticeUnread(getKaiNotice())).toBe(false);
    expect(getKaiNotice()).not.toBeNull(); // a question stays until it is answered
    await tabShowsAgain();
    expect(mockApi.seenKaiNotice).toHaveBeenCalledTimes(1);
    expect(screen.getAllByLabelText(ASK_LINE)).toHaveLength(1); // said once
  });

  test('a tell: its one answer is saved with its text, the message is done, and the learner goes back to Review', async () => {
    await kaiHas(TELL);
    await tabOpens();
    await fireEvent.press(screen.getByRole('button', { name: 'Cool, I’ll keep swiping 👍' }));
    await settle(100);
    expect(mockApi.replyKaiNotice).toHaveBeenCalledWith('n1', 'ok', 'Cool, I’ll keep swiping 👍');
    expect(screen.getByLabelText('You: Cool, I’ll keep swiping 👍')).toBeOnTheScreen();
    expect(getKaiNotice()).toBeNull();
    await settle(2000);
    expect(mockRouter.navigate).toHaveBeenCalledWith('/review'); // the round goes on
  });

  test('a question: the answer goes to the server with its label, Kai’s reply comes in the chat, then "Back to Practice"', async () => {
    mockApi.replyKaiNotice.mockResolvedValue({ lines: [{ text: 'OK! Your next cards will be **easier**.' }] });
    await kaiHas(ASK);
    await tabOpens();
    await fireEvent.press(screen.getByRole('button', { name: 'Yes, easier please' }));
    await settle(5000);
    expect(mockApi.replyKaiNotice).toHaveBeenCalledWith('n2', 'yes', 'Yes, easier please');
    expect(screen.getByLabelText('You: Yes, easier please')).toBeOnTheScreen();
    expect(screen.getByLabelText('Kai: OK! Your next cards will be easier.')).toBeOnTheScreen();
    expect(getKaiNotice()).toBeNull(); // closed: the line on top and the dot stay away
    expect(screen.queryByRole('button', { name: 'No, keep them' })).toBeNull();
    expect(mockRouter.navigate).not.toHaveBeenCalled(); // the learner reads Kai's answer first
    await fireEvent.press(screen.getByRole('button', { name: 'Back to Practice' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/review');
  });

  test('two fast taps answer once', async () => {
    mockApi.replyKaiNotice.mockResolvedValue({ lines: [{ text: 'OK, we keep going.' }] });
    await kaiHas(ASK);
    await tabOpens();
    const no = screen.getByRole('button', { name: 'No, keep them' });
    await act(async () => {
      fireEvent.press(no);
      fireEvent.press(no);
    });
    await settle(5000);
    expect(mockApi.replyKaiNotice).toHaveBeenCalledTimes(1);
    expect(screen.getAllByLabelText('You: No, keep them')).toHaveLength(1);
  });

  test('the translation switch on: Kai’s line has the learner’s language under it, the options are in that language only', async () => {
    mockApi.fetchKaiChat.mockResolvedValue(chat({ translationOn: true }));
    mockApi.replyKaiNotice.mockResolvedValue({ lines: [{ text: 'OK, we keep going.', translation: 'Vale, seguimos.' }] });
    const line = { text: 'These words look **hard** for you. Easier?', translation: 'Estas palabras parecen **difíciles**. ¿Más fáciles?' };
    await kaiHas({ ...ASK, lines: [line], options: [{ key: 'yes', text: 'Yes, easier please', translation: 'Sí, más fáciles' }, { key: 'no', text: 'No, keep them', translation: 'No, déjalas' }] });
    await tabOpens();
    expect(screen.getByText(/Estas palabras parecen/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'No, keep them' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'No, déjalas' }));
    await settle(5000);
    expect(mockApi.replyKaiNotice).toHaveBeenCalledWith('n2', 'no', 'No, déjalas'); // the option as the learner saw it
    expect(screen.getByText('Vale, seguimos.')).toBeOnTheScreen();
  });

  test('typed text is the answer: it goes to Kai with the message, and the message is closed', async () => {
    mockApi.sendKaiMessage.mockResolvedValue(turn([kai('Sure, only the **work** words.')]));
    await kaiHas(ASK);
    await tabOpens();
    await write('easier, but only the work words');
    expect(mockApi.sendKaiMessage).toHaveBeenCalledWith('easier, but only the work words', 'n2');
    expect(screen.getByLabelText('Kai: Sure, only the work words.')).toBeOnTheScreen();
    expect(getKaiNotice()).toBeNull();
    mockApi.sendKaiMessage.mockClear();
    await write('thanks');
    expect(mockApi.sendKaiMessage).toHaveBeenCalledWith('thanks'); // the talk about the message is over
  });

  test('an answer that was not saved: the bubble is taken back, the options come again, and "Try again" sends it again', async () => {
    mockApi.replyKaiNotice.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ lines: [{ text: 'OK, we keep going.' }] });
    await kaiHas(ASK);
    await tabOpens();
    await fireEvent.press(screen.getByRole('button', { name: 'No, keep them' }));
    await settle(5000);
    expect(screen.queryByLabelText('You: No, keep them')).toBeNull();
    expect(screen.getByRole('button', { name: 'No, keep them' })).toBeOnTheScreen();
    expect(getKaiNotice()).not.toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await settle(5000);
    expect(mockApi.replyKaiNotice).toHaveBeenCalledTimes(2);
    expect(mockApi.replyKaiNotice).toHaveBeenLastCalledWith('n2', 'no', 'No, keep them');
    expect(screen.getByLabelText('Kai: OK, we keep going.')).toBeOnTheScreen();
    expect(mockApi.sendKaiMessage).not.toHaveBeenCalled();
  });

  test('answered before (409, another phone): the message closes quietly', async () => {
    mockApi.replyKaiNotice.mockRejectedValue(new Refused(409));
    await kaiHas(ASK);
    await tabOpens();
    await fireEvent.press(screen.getByRole('button', { name: 'Yes, easier please' }));
    await settle(5000);
    expect(getKaiNotice()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Yes, easier please' })).toBeNull();
  });

  test('a message from before round 4 (no part): its answer goes to the old route', async () => {
    mockApi.answerKaiNotice.mockResolvedValue([{ text: 'OK, we keep going.' }]);
    await kaiHas({ id: 'n3', kind: 'hard', step: 1, lines: [{ text: 'Is that right?' }], options: [{ key: 'no', text: 'No, they are fine' }] });
    await tabOpens();
    expect(mockApi.seenKaiNotice).not.toHaveBeenCalled(); // step 1 is closed by its answer
    await fireEvent.press(screen.getByRole('button', { name: 'No, they are fine' }));
    await settle(5000);
    expect(mockApi.answerKaiNotice).toHaveBeenCalledWith('n3', 'no', 'No, they are fine');
    expect(screen.getByLabelText('Kai: OK, we keep going.')).toBeOnTheScreen();
  });

  test('a yes that changes the plan: the chat waits for the change, then the "What changed" card and "Show my plan"', async () => {
    mockApi.replyKaiNotice.mockResolvedValue({ lines: [{ text: 'OK, I’m changing your decks now…' }], planChange: { id: 'ch1', state: 'working' } });
    mockApi.fetchPlanChange.mockResolvedValue('done' as never);
    await kaiHas({ ...ASK, step: 2 });
    await tabOpens();
    const CHANGED: KaiNotice = { id: 'n2', kind: 'hard', step: 2, part: 'changed', lines: [{ text: 'Done! Your decks are easier now.' }], planChanged: { state: 'done', added: [], harder: -3, changed: 3, removed: [] } };
    mockApi.fetchKaiNotice.mockResolvedValue(CHANGED);
    await fireEvent.press(screen.getByRole('button', { name: 'Yes, easier please' }));
    await settle(5000);
    await settle(5000);
    expect(mockApi.fetchPlanChange).toHaveBeenCalledWith('ch1');
    expect(mockApi.planChanged).not.toHaveBeenCalled(); // the message tells the end, not a chat turn
    expect(screen.getByLabelText('Kai: Done! Your decks are easier now.')).toBeOnTheScreen();
    expect(screen.getByTestId('plan-change-card')).toBeOnTheScreen();
    expect(mockApi.seenKaiNotice).toHaveBeenCalledTimes(2); // the question, then the change
    expect(getKaiNotice()).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Show my plan' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/decks');
  });

  test('the learner opens the Kai tab alone: the line on top waits, and "Show message" starts the same talk in the chat', async () => {
    await kaiHas(ASK, false);
    await tabOpens();
    expect(screen.getByTestId('kai-notice-line')).toBeOnTheScreen();
    expect(screen.queryByLabelText(ASK_LINE)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Show message' }));
    await settle(5000);
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(screen.getByLabelText(ASK_LINE)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Yes, easier please' })).toBeOnTheScreen();
    expect(screen.queryByTestId('kai-notice-line')).toBeNull();
    // Not sent by Review: no "Back to Practice" after the answer.
    mockApi.replyKaiNotice.mockResolvedValue({ lines: [{ text: 'OK, we keep going.' }] });
    await fireEvent.press(screen.getByRole('button', { name: 'No, keep them' }));
    await settle(5000);
    expect(screen.getByLabelText('Kai: OK, we keep going.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Back to Practice' })).toBeNull();
  });

  test('sent here, but the message was answered meanwhile: Kai opens the chat as on any visit', async () => {
    startKaiNotice();
    await tabOpens();
    expect(mockApi.fetchKaiOpener).toHaveBeenCalled();
  });

  test('Kai’s question waits for its answer: the day’s opener does not come in under it when the tab shows again', async () => {
    mockApi.fetchKaiOpener.mockResolvedValue({ opener: 'new', messages: [kai('Did you hear a new word today?')], removed: [] } as never);
    await kaiHas(ASK);
    await tabOpens();
    await tabShowsAgain();
    expect(screen.queryByLabelText('Kai: Did you hear a new word today?')).toBeNull();
    expect(screen.getByRole('button', { name: 'Yes, easier please' })).toBeOnTheScreen();
  });
});

describe('every way into the Kai tab: typing dots, then ONE line with a pop and a soft tap, then the options (item 116)', () => {
  // The chat is loaded and Kai has started: the dots are there, the line and the options are not.
  const opensTyping = async (line: string | RegExp, option: string | null) => {
    await render(<KaiTab />);
    await settle(300);
    expect(dots()).toHaveLength(1);
    expect(screen.queryByLabelText(line)).toBeNull();
    if (option) expect(screen.queryByRole('button', { name: option })).toBeNull();
    expect(play).not.toHaveBeenCalledWith('pop');
    const tapsBefore = jest.mocked(tap).mock.calls.length; // "Add your own deck" taps its own button (light) before
    await settle(1300); // never more than 1.2 s of dots
    expect(dots()).toHaveLength(0);
    expect(screen.getAllByLabelText(line)).toHaveLength(1);
    expect(screen.getAllByLabelText(/^Kai: /)).toHaveLength(1); // one line, not two
    expect(jest.mocked(play).mock.calls.filter(([s]) => s === 'pop')).toHaveLength(1);
    expect(jest.mocked(tap).mock.calls.slice(tapsBefore)).toEqual([['light']]); // build 23: the line's tap is light (was soft)
    if (option) expect(screen.getByRole('button', { name: option })).toBeOnTheScreen();
  };

  test('"Add your own deck" on Decks', async () => {
    startKaiDeck();
    await opensTyping('Kai: What should your deck be about?', null);
    expect(mockApi.sendKaiAsked).not.toHaveBeenCalled(); // still the app's own line: no server call
  });

  test('the Kai button on a card', async () => {
    startKaiWord('c1', 'tip', { translation: 'la propina', stage: 2 });
    await opensTyping(/^Kai: Let's look at tip\./, 'Make a sentence with “tip”');
  });

  test('Kai’s message after a round', async () => {
    await kaiHas(TELL);
    await opensTyping(TELL_LINE, 'Cool, I’ll keep swiping 👍');
  });

  test('"Add your own deck" tapped again before the answer: the question shows once', async () => {
    startKaiDeck();
    await tabOpens();
    startKaiDeck();
    await tabShowsAgain();
    expect(screen.getAllByLabelText('Kai: What should your deck be about?')).toHaveLength(1);
  });
});
