import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AppState, Keyboard, ScrollView } from 'react-native';

import type { KaiChat, KaiMessage } from '@/api/client';
import KaiTab from '@/app/(tabs)/kai';
import TabsLayout from '@/app/(tabs)/_layout';
import { api } from '@/auth/boot';
import { play, tap } from '@/feel';
import { startKaiDeck, startKaiWord, takeKaiStart } from '@/kai-tab/start';
import { clearKaiNotice, forgetKaiNoticeRead, markKaiNoticeRead } from '@/review/kai-notice';

// Round 5, part A (Figma KT1 to KT4, docs/v2/contract.md 13): what the Kai tab adds to the chat.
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

describe('the daily opener (contract 13a)', () => {
  test('when the tab opens, Kai says the day’s opener and its buttons show', async () => {
    // The server gives the buttons of the newest line with the chat (`choices`), not on the opener's lines.
    const line = kai('Did you know **deadline** comes from prisons?', { opener: { id: 'o1', kind: 'fun_fact' } });
    const buttons = [{ text: 'Tell me more', translation: null, action: null }, { text: 'Quiz me', translation: null, action: null }];
    mockApi.fetchKaiChat.mockResolvedValueOnce(chat()).mockResolvedValue(chat({ messages: [line], choices: buttons, options: ['Tell me more', 'Quiz me'] }));
    mockApi.fetchKaiOpener.mockResolvedValue({ opener: { id: 'o1', kind: 'fun_fact', day: '2026-12-05', answered: false }, messages: [line], removed: [] } as never);
    await tabOpens();
    expect(screen.getByText(/comes from prisons/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Tell me more' })).toBeOnTheScreen();
    expect(mockApi.openKaiChat).not.toHaveBeenCalled(); // the opener is Kai's opening
  });

  test('an opener already in the chat is not shown twice', async () => {
    const line = kai('Make a sentence with **negotiate**.', { opener: { id: 'o1', kind: 'sentence' } });
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [line] }));
    mockApi.fetchKaiOpener.mockResolvedValue({ opener: { id: 'o1', kind: 'sentence', day: '2026-12-05', answered: false }, messages: [line], removed: [] } as never);
    await tabOpens();
    expect(screen.getAllByText(/Make a sentence with/)).toHaveLength(1);
  });

  test('yesterday’s opener that was never answered is taken out', async () => {
    const old = kai('Do you know **postpone**?', { opener: { id: 'o0', kind: 'quiz' } });
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('Hello again'), old] }));
    mockApi.fetchKaiOpener.mockResolvedValue({ opener: { id: 'o1', kind: 'new_word', day: '2026-12-05', answered: false }, messages: [kai('Did you hear a new word today?')], removed: [old.id] } as never);
    await tabOpens();
    expect(screen.queryByText(/Do you know/)).toBeNull();
    expect(screen.getByText('Hello again')).toBeOnTheScreen();
    expect(screen.getByText('Did you hear a new word today?')).toBeOnTheScreen();
  });

  test('no opener (or it fails): Kai opens the chat as before', async () => {
    mockApi.fetchKaiOpener.mockRejectedValue(new Error('404'));
    mockApi.openKaiChat.mockResolvedValue(turn([kai('Hi Maya!')]));
    await tabOpens();
    expect(screen.getByText('Hi Maya!')).toBeOnTheScreen();
  });

  test('every time the tab opens, the app says so (tab_opened)', async () => {
    await tabOpens();
    expect(mockApi.kaiTabOpened).toHaveBeenCalledTimes(1);
    await act(async () => void [...mockFocus].forEach((f) => f()));
    await settle();
    expect(mockApi.kaiTabOpened).toHaveBeenCalledTimes(2);
  });
});

describe('the add row (Figma KT3, KT4)', () => {
  test('"+ Add a word": Kai asks at once, and the answer goes with asked add_word', async () => {
    mockApi.sendKaiAsked.mockResolvedValue(turn([kai('**Negotiate** means to talk to reach an agreement.', { word: WORD })]));
    await tabOpens();
    await fireEvent.press(screen.getByRole('button', { name: 'Add a word' }));
    expect(screen.getByText('Which word do you want to add?')).toBeOnTheScreen(); // no wait, no server call
    expect(mockApi.sendKaiAsked).not.toHaveBeenCalled();
    expect(tap).toHaveBeenCalledWith('light');
    await fireEvent.changeText(screen.getByPlaceholderText('Ask Kai or add a word…'), 'negotiate');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    await settle(5000);
    expect(mockApi.sendKaiAsked).toHaveBeenCalledWith('negotiate', 'add_word');
  });

  test('"+ Make your own deck": Kai asks at once, and the answer goes with asked make_deck', async () => {
    mockApi.sendKaiAsked.mockResolvedValue(turn([kai('Here are some ideas.')]));
    await tabOpens();
    await fireEvent.press(screen.getByRole('button', { name: 'Make your own deck' }));
    expect(screen.getByText('What should your deck be about?')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByPlaceholderText('Ask Kai or add a word…'), 'football with my team');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    await settle(5000);
    expect(mockApi.sendKaiAsked).toHaveBeenCalledWith('football with my team', 'make_deck');
  });

  test('a second tap before answering changes Kai’s question, and does not add another', async () => {
    await tabOpens();
    await fireEvent.press(screen.getByRole('button', { name: 'Make your own deck' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Make your own deck' }));
    expect(screen.getAllByText('What should your deck be about?')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Add a word' }));
    expect(screen.queryByText('What should your deck be about?')).toBeNull();
    expect(screen.getAllByText('Which word do you want to add?')).toHaveLength(1);
  });

  test('a plain message is a Kai tab turn with nothing asked (the client adds tab: true)', async () => {
    mockApi.sendKaiMessage.mockResolvedValue(turn([kai('Sure!')]));
    await tabOpens();
    await fireEvent.changeText(screen.getByPlaceholderText('Ask Kai or add a word…'), 'hello');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    await settle(5000);
    expect(mockApi.sendKaiMessage).toHaveBeenCalledWith('hello');
    expect(mockApi.sendKaiAsked).not.toHaveBeenCalled();
  });

  test('"+ New deck" on Decks opens the tab with "Make your own deck" started', async () => {
    startKaiDeck();
    await tabOpens();
    expect(screen.getByText('What should your deck be about?')).toBeOnTheScreen();
    expect(takeKaiStart()).toBeNull(); // taken once, not again on the next visit
  });

  // V3 (docs/product.md 7.0, Figma A6): the round Kai button on a review card opens the tab about that word.
  test('the Kai button on a card: Kai names the word and offers a sentence, examples or a question', async () => {
    startKaiWord('c1', 'tip');
    await tabOpens();
    expect(screen.getByText(/Let's look at/)).toHaveTextContent(/tip/);
    expect(mockApi.openKaiChat).not.toHaveBeenCalled();
    expect(takeKaiStart()).toBeNull();
    mockApi.sendKaiMessage.mockResolvedValue(turn([kai('Sure! Try one with **tip**.')]));
    await fireEvent.press(screen.getByRole('button', { name: 'Make a sentence with “tip”' }));
    await settle(5000);
    expect(mockApi.sendKaiMessage).toHaveBeenCalledWith('Make a sentence with “tip”');
  });

  // Figma V3 A6 (audit 2026-12-09): under Kai's line, a chip with the word's seed, the word and its translation.
  test('the Kai button on a card: a word chip (seed, word, translation) under Kai\'s line', async () => {
    startKaiWord('c1', 'tip', { translation: 'la propina', stage: 2 });
    await tabOpens();
    const chip = screen.getByTestId('kai-word-chip');
    expect(within(chip).getByText('tip')).toBeOnTheScreen();
    expect(within(chip).getByText('la propina')).toBeOnTheScreen();
    expect(within(chip).getByTestId('kai-word-chip-seed', { includeHiddenElements: true })).toBeTruthy();
  });

  test('the word chip without a translation shows the word only', async () => {
    startKaiWord('c1', 'tip');
    await tabOpens();
    expect(within(screen.getByTestId('kai-word-chip')).getByText('tip')).toBeOnTheScreen();
  });

  // Found on Android (2026-12-06): Kai's normal opening came in under "What should your deck be about?" a few seconds
  // later, when the tab got focus again. A question of the add row waits for its answer: nothing comes in before it.
  test('"+ New deck": the question stays the newest line when the tab gets focus again', async () => {
    mockApi.openKaiChat.mockResolvedValue(turn([kai('¡Hola! ¿Qué hacemos hoy?')]));
    mockApi.fetchKaiOpener.mockResolvedValue({ opener: null, messages: [kai('Did you hear a new word today?')], removed: [] } as never);
    startKaiDeck();
    await tabOpens();
    expect(screen.getByText('What should your deck be about?')).toBeOnTheScreen();
    for (const effect of [...mockFocus]) await act(async () => void effect());
    await settle(5000);
    await settle(5000);
    expect(screen.queryByText('¡Hola! ¿Qué hacemos hoy?')).toBeNull();
    expect(screen.queryByText('Did you hear a new word today?')).toBeNull();
    expect(screen.getByText('What should your deck be about?')).toBeOnTheScreen();
  });

  test('"+ Add a word": the question stays the newest line when the tab gets focus again', async () => {
    await tabOpens();
    mockApi.openKaiChat.mockResolvedValue(turn([kai('¡Hola! ¿Qué hacemos hoy?')]));
    await fireEvent.press(screen.getByRole('button', { name: 'Add a word' }));
    for (const effect of [...mockFocus]) await act(async () => void effect());
    await settle(5000);
    await settle(5000);
    expect(screen.queryByText('¡Hola! ¿Qué hacemos hoy?')).toBeNull();
    expect(screen.getByText('Which word do you want to add?')).toBeOnTheScreen();
  });
});

describe('"+ Add to my words" (Figma KT2, KT3; contract 13c)', () => {
  test('a word Kai explains has the button; a tap adds it and shows the added card', async () => {
    const line = kai('“**Deadline**” is the last day to finish something.', { word: { ...WORD, word: 'deadline', translation: 'fecha límite' } });
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [line] }));
    mockApi.addKaiWord.mockResolvedValue({ deckId: 'r', deckTitle: 'Random words', deckLabel: 'Random words · December', count: 3, already: false });
    await tabOpens();
    await fireEvent.press(screen.getByRole('button', { name: 'Add to my words' }));
    await settle();
    expect(mockApi.addKaiWord).toHaveBeenCalledWith(line.id);
    const card = screen.getByTestId('added-word-card');
    expect(within(card).getByText('deadline')).toBeOnTheScreen();
    expect(within(card).getByText('fecha límite')).toBeOnTheScreen();
    expect(within(card).getByText('Added to My words. It comes in your next round.')).toBeOnTheScreen();
    expect(tap).toHaveBeenCalledWith('light');
  });

  test('a word the learner already has says "In My words" and has no button', async () => {
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('**Meeting** is…', { word: { ...WORD, word: 'meeting', already: true } })] }));
    await tabOpens();
    expect(screen.getByText('In My words')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Add to my words' })).toBeNull();
  });

  test('a word added before shows its added card', async () => {
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('**Deadline**…', { word: { ...WORD, word: 'deadline', added: true } })] }));
    await tabOpens();
    expect(screen.getByTestId('added-word-card')).toBeOnTheScreen();
  });
});

describe('the deck card (Figma KT4)', () => {
  test('a made deck shows as a card with Open deck', async () => {
    const deck = { id: 'd1', title: 'Football with my team', titleTranslation: null, reason: '', cefr: 'A2', wordCount: 20, status: 'ready', current: true };
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('Your deck is ready.', { decks: [deck] })] }));
    await tabOpens();
    const card = screen.getByTestId('made-deck-card');
    expect(within(card).getByText('Football with my team')).toBeOnTheScreen();
    expect(within(card).getByText('20 words · all new')).toBeOnTheScreen();
    await fireEvent.press(within(card).getByRole('button', { name: 'Open deck' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/deck/d1');
  });
});

// Found on the simulator (2026-12-06): with the keyboard up, Kai's lines and buttons after a made deck pushed its card
// (and Open deck) above the chat; the learner had to scroll up to find it. The chat now stops at the card.
describe('a deck Kai just made stays in view (round 5, A5 "a clear result")', () => {
  test('the chat scrolls to the deck card, not past it, when Kai’s lines after it come in', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype as never as { scrollTo(o: unknown): void }, 'scrollTo').mockImplementation(() => {});
    const scrollToEnd = jest.spyOn(ScrollView.prototype as never as { scrollToEnd(o: unknown): void }, 'scrollToEnd').mockImplementation(() => {});
    const idea = { id: 'd1', title: 'Coffee', titleTranslation: null, reason: '', cefr: 'A2', wordCount: 12, status: 'proposed', current: true };
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('A deck about coffee?', { decks: [idea] })] }));
    mockApi.generateDeck.mockResolvedValue({ id: 'd1', title: 'Coffee', cards: [] } as never);
    mockApi.deckReady.mockResolvedValue(turn([kai('Your deck is ready! 🎉'), kai('Shall we practice? 💪')], { options: ['Let’s practice', 'Another deck'] }));
    await tabOpens();
    await fireEvent.press(screen.getByRole('button', { name: 'Generate' }));
    await settle(5000);
    await fireEvent(screen.getByTestId('made-deck-place'), 'layout', { nativeEvent: { layout: { x: 0, y: 400, width: 360, height: 175 } } });
    scrollTo.mockClear();
    scrollToEnd.mockClear();
    await settle(5000); // Kai's next line and the buttons come in
    expect(screen.getByText('Shall we practice? 💪')).toBeOnTheScreen();
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: 392 }));
    expect(scrollToEnd).not.toHaveBeenCalled();
  });

  // Found on iOS (2026-12-06): when "the pictures are ready" named the deck again, its card moved above that line
  // as the ideas card ("A2 · 12 WORDS · JUST NOW"), not the made-deck card, and the chat scrolled past it.
  test('when a later line names the deck again, it is still the made-deck card, and stays in view', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype as never as { scrollTo(o: unknown): void }, 'scrollTo').mockImplementation(() => {});
    const scrollToEnd = jest.spyOn(ScrollView.prototype as never as { scrollToEnd(o: unknown): void }, 'scrollToEnd').mockImplementation(() => {});
    const idea = { id: 'd1', title: 'Coffee', titleTranslation: null, reason: '', cefr: 'A2', wordCount: 12, status: 'proposed', current: true };
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('A deck about coffee?', { decks: [idea] })] }));
    mockApi.generateDeck.mockResolvedValue({ id: 'd1', title: 'Coffee', cards: [] } as never);
    mockApi.deckReady.mockResolvedValue(
      turn([kai('Your deck is ready! 🎉'), kai('The pictures are ready!', { decks: [{ ...idea, status: 'ready' }] }), kai('Shall we practice? 💪')], { options: ['Let’s practice', 'Another deck'] }),
    );
    await tabOpens();
    await fireEvent.press(screen.getByRole('button', { name: 'Generate' }));
    await settle(5000);
    await settle(5000);
    expect(screen.getAllByTestId('made-deck-card')).toHaveLength(1);
    await fireEvent(screen.getByTestId('made-deck-place'), 'layout', { nativeEvent: { layout: { x: 0, y: 400, width: 360, height: 175 } } });
    scrollTo.mockClear();
    scrollToEnd.mockClear();
    await settle(5000);
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: 392 }));
    expect(scrollToEnd).not.toHaveBeenCalled();
    scrollTo.mockRestore();
    scrollToEnd.mockRestore();
  });
});

describe('a sentence that counts (contract 13b)', () => {
  test('a good sentence that counted says so under Kai’s answer', async () => {
    mockApi.sendKaiMessage.mockResolvedValue(turn([kai('Great sentence!')], { review: { cardId: 'c1', word: 'negotiate', good: true, counted: true, stage: 3 } }));
    await tabOpens();
    await fireEvent.changeText(screen.getByPlaceholderText('Ask Kai or add a word…'), 'We negotiated the price.');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    await settle(5000);
    expect(screen.getByText('negotiate counts as today’s review')).toBeOnTheScreen();
  });

  test('a sentence that did not count shows no line', async () => {
    mockApi.sendKaiMessage.mockResolvedValue(turn([kai('Almost!')], { review: { cardId: 'c1', word: 'negotiate', good: false, counted: false, stage: 2 } }));
    await tabOpens();
    await fireEvent.changeText(screen.getByPlaceholderText('Ask Kai or add a word…'), 'negotiate bad');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    await settle(5000);
    expect(screen.queryByText(/counts as today/)).toBeNull();
  });
});

describe('the feel (round 5 part B, R13’s src/feel)', () => {
  test('each new Kai bubble comes with a soft tap and a pop', async () => {
    mockApi.openKaiChat.mockResolvedValue(turn([kai('Hi Maya!'), kai('What do you need today?')]));
    await tabOpens();
    expect(jest.mocked(tap).mock.calls.filter(([k]) => k === 'soft')).toHaveLength(2);
    expect(jest.mocked(play).mock.calls.filter(([s]) => s === 'pop')).toHaveLength(2);
  });

  test('old messages that load with the chat make no sound', async () => {
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('Old line'), kai('Older line')] }));
    await tabOpens();
    expect(play).not.toHaveBeenCalled();
  });
});

// Walkthrough 2026-12-08, #12: the Kai tab dot was always on. Today's opener is made ahead every day (no typing dots),
// so it is not a message the learner is waiting for. The dot shows only for a real unread message: Kai's message after
// a round, until the learner has opened it.
describe('the dot on the Kai tab', () => {
  const tellNotice = { id: 'n1', kind: 'easy', step: 1, part: 'tell', lines: [{ text: 'x' }], options: [] } as never;
  const askNotice = { id: 'n2', kind: 'hard', step: 1, part: 'ask', lines: [{ text: 'x' }], options: [] } as never;
  const kaiIcon = () => screen.getAllByTestId('tab-icon')[2]!.props.accessibilityHint as string;
  afterEach(() => forgetKaiNoticeRead());

  test("today's opener alone gives no dot, even when the server says it waits", async () => {
    mockPath = '/review';
    mockApi.fetchKaiDot.mockResolvedValue({ dot: true, opener: 'new', notice: false });
    await render(<TabsLayout />);
    await settle();
    expect(kaiIcon()).not.toMatch(/kai-dot/);
  });

  test('a message after a round gives the dot', async () => {
    mockPath = '/review';
    mockApi.fetchKaiNotice.mockResolvedValue(tellNotice);
    await render(<TabsLayout />);
    await settle();
    expect(kaiIcon()).toMatch(/kai-dot/);
  });

  test('the message is read again when the app comes to the front: a new one gives the dot', async () => {
    mockPath = '/review';
    let onChange: ((s: string) => void) | undefined;
    jest.mocked(AppState.addEventListener).mockImplementation(((_: string, l: (s: string) => void) => ((onChange = l), { remove: jest.fn() })) as never);
    await render(<TabsLayout />);
    await settle();
    expect(kaiIcon()).not.toMatch(/kai-dot/);
    mockApi.fetchKaiNotice.mockResolvedValue(tellNotice);
    await act(async () => onChange?.('active'));
    await settle();
    expect(kaiIcon()).toMatch(/kai-dot/);
  });

  test('keeps the dot of a message after a round while it is not opened, also after a visit to the Kai tab', async () => {
    mockApi.fetchKaiNotice.mockResolvedValue(tellNotice);
    mockPath = '/kai';
    const { rerender } = await render(<TabsLayout />);
    await settle();
    expect(kaiIcon()).not.toMatch(/kai-dot/); // not on the Kai tab itself
    mockPath = '/decks';
    await rerender(<TabsLayout />);
    await settle();
    expect(kaiIcon()).toMatch(/kai-dot/);
  });

  test('a question Kai asked (too hard) loses its dot once the learner opened it, answered or not', async () => {
    mockApi.fetchKaiNotice.mockResolvedValue(askNotice);
    mockPath = '/decks';
    const { rerender } = await render(<TabsLayout />);
    await settle();
    expect(kaiIcon()).toMatch(/kai-dot/);
    await act(async () => markKaiNoticeRead(askNotice));
    await rerender(<TabsLayout />);
    await settle();
    expect(kaiIcon()).not.toMatch(/kai-dot/);
  });
});

// Found on iOS (2026-12-06): the learner typed a deck topic, opened the deck (or Profile) and came back; the keyboard
// came back too and hid the tab bar. Leaving the Kai tab closes the keyboard.
describe('leaving the Kai tab', () => {
  test('closes the keyboard', async () => {
    await tabOpens();
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    const stops = [...mockFocus].map((f) => f());
    await act(async () => void stops.forEach((stop) => stop?.()));
    expect(dismiss).toHaveBeenCalled();
    dismiss.mockRestore();
  });
});

// Figma audit 2026-12-09 (K3): "+ Add to my words" on the last line turned into the added card, which is taller; its
// bottom ("Added to My words…") stayed under the add row. The chat now follows the card down once.
describe('the added card stays in view (Figma K3)', () => {
  test('adding the word on the last line scrolls the chat to the end when the card has grown', async () => {
    const scrollToEnd = jest.spyOn(ScrollView.prototype as never as { scrollToEnd(o: unknown): void }, 'scrollToEnd').mockImplementation(() => {});
    const line = kai('“**Deadline**” is the last day.', { word: { ...WORD, word: 'deadline', translation: 'fecha límite' } });
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [line] }));
    mockApi.addKaiWord.mockResolvedValue({ deckId: 'r', deckTitle: 'Random words', deckLabel: 'Random words · December', count: 3, already: false });
    await tabOpens();
    await fireEvent.press(screen.getByRole('button', { name: 'Add to my words' }));
    await settle();
    scrollToEnd.mockClear();
    await fireEvent(screen.getByTestId('chat-messages'), 'contentSizeChange', 360, 900);
    expect(scrollToEnd).toHaveBeenCalledTimes(1);
    await fireEvent(screen.getByTestId('chat-messages'), 'contentSizeChange', 360, 950);
    expect(scrollToEnd).toHaveBeenCalledTimes(1); // once, not every later change
    scrollToEnd.mockRestore();
  });

  test('a size change with no word just added does not move the chat', async () => {
    const scrollToEnd = jest.spyOn(ScrollView.prototype as never as { scrollToEnd(o: unknown): void }, 'scrollToEnd').mockImplementation(() => {});
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('Hello!')] }));
    await tabOpens();
    scrollToEnd.mockClear();
    await fireEvent(screen.getByTestId('chat-messages'), 'contentSizeChange', 360, 900);
    expect(scrollToEnd).not.toHaveBeenCalled();
    scrollToEnd.mockRestore();
  });
});
