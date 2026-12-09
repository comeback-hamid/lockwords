import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AppState } from 'react-native';

import type { KaiChat, KaiMessage } from '@/api/client';
import KaiTab from '@/app/(tabs)/kai';
import { api } from '@/auth/boot';
import { cardChips } from '@/kai-tab/card-chips';
import { startKaiDeck, startKaiWord } from '@/kai-tab/start';
import { showReviewDot } from '@/review/dot';
import { layout } from '@/theme/theme';
import { clearKaiNotice } from '@/review/kai-notice';

// Build 12 feedback (Hamid, 2026-12-09; docs/product.md 7.3a, docs/v2/contract.md 13g to 13i): the add-word card and
// the table of several words (93), no buttons above the text box (94), Kai is one chat (95).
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
    addKaiWords: jest.fn(),
    sendKaiAboutCard: jest.fn(),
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

const flat = (style: unknown) => [style].flat(5).reduce<Record<string, unknown>>((all, s) => ({ ...all, ...(s as object) }), {});
const pressableStyle = (node: { props: Record<string, unknown> }) => flat(typeof node.props.style === 'function' ? (node.props.style as (s: { pressed: boolean }) => unknown)({ pressed: false }) : node.props.style);
const word = (w: string, translation: string, over: Record<string, unknown> = {}) => ({ ...WORD, word: w, translation, example: `Compro **${w}**.`, exampleTranslation: `I buy ${translation}.`, ...over });
const added = (w: string, already = false) => ({ word: w, deckId: 'r', deckTitle: 'Random words', deckLabel: 'Random words · December', count: 3, already });
const write = async (text: string) => {
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Kai or add a word…'), text);
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  await settle(5000);
};

describe('the add-word card (item 93)', () => {
  test('a word Kai explains: a card with the word, its meaning and a big Add button', async () => {
    const line = kai('“**Deadline**” is the last day to finish something.', { word: word('deadline', 'fecha límite') });
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [line] }));
    await tabOpens();
    const card = screen.getByTestId('word-add-card');
    expect(within(card).getByText('deadline')).toBeOnTheScreen();
    expect(within(card).getByText('fecha límite')).toBeOnTheScreen();
    expect(within(card).queryByText(/Compro/)).toBeNull(); // the word and its meaning only
    const button = within(card).getByRole('button', { name: 'Add to my words' });
    expect(pressableStyle(button)).toMatchObject({ minHeight: layout.buttonHeight, alignSelf: 'stretch' });
  });

  test('a word the learner has: the card says "In My words", with no button', async () => {
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('You know **deadline**.', { word: word('deadline', 'fecha límite', { already: true }) })] }));
    await tabOpens();
    const card = screen.getByTestId('word-add-card');
    expect(within(card).getByText('deadline')).toBeOnTheScreen();
    expect(within(card).getByText('In My words')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Add to my words' })).toBeNull();
  });
});

describe('several words at once (item 93, contract 13g)', () => {
  const five = ['manzana', 'pan', 'queso', 'leche', 'huevo'].map((w, i) => word(w, ['apple', 'bread', 'cheese', 'milk', 'egg'][i]!));

  test('one table: a row per word with the word and its meaning, and one "Add all" button', async () => {
    const line = kai('Here are your **5** words. Shall I add them all?', { words: five });
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [line] }));
    await tabOpens();
    const table = screen.getByTestId('word-table');
    const rows = within(table).getAllByTestId('word-table-row');
    expect(rows).toHaveLength(5);
    expect(within(rows[0]!).getByText('manzana')).toBeOnTheScreen();
    expect(within(rows[0]!).getByText('apple')).toBeOnTheScreen();
    expect(within(rows[4]!).getByText('huevo')).toBeOnTheScreen();
    expect(within(table).queryByText(/Compro/)).toBeNull(); // no examples: the word and its meaning only
    expect(within(table).getAllByRole('button')).toHaveLength(1);
    expect(pressableStyle(within(table).getByRole('button', { name: 'Add all' }))).toMatchObject({ minHeight: layout.buttonHeight });
    expect(screen.queryByTestId('word-add-card')).toBeNull();
  });

  test('"Add all" adds every word with one call; the rows are checked, the button goes, Review gets its dot', async () => {
    const line = kai('Here are your **5** words. Shall I add them all?', { words: five });
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [line] }));
    mockApi.addKaiWords.mockResolvedValue({ words: five.map((w) => added(w.word)) });
    await tabOpens();
    await fireEvent.press(screen.getByRole('button', { name: 'Add all' }));
    await settle();
    expect(mockApi.addKaiWords).toHaveBeenCalledTimes(1);
    expect(mockApi.addKaiWords).toHaveBeenCalledWith(line.id);
    expect(mockApi.addKaiWord).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Add all' })).toBeNull();
    expect(screen.getAllByTestId('word-table-check', { includeHiddenElements: true })).toHaveLength(5);
    expect(screen.getByText('Added to My words. You will see them in your next round.')).toBeOnTheScreen();
    expect(showReviewDot).toHaveBeenCalled();
  });

  test('a word the learner has is checked from the start and says so; all of them known = no button', async () => {
    const some = [word('manzana', 'apple', { already: true }), word('pan', 'bread')];
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('Here are your words.', { words: some })] }));
    const { unmount } = await render(<KaiTab />);
    await settle(5000);
    const rows = screen.getAllByTestId('word-table-row');
    expect(rows[0]!.props.accessibilityLabel).toBe('manzana, apple, In My words');
    expect(rows[1]!.props.accessibilityLabel).toBe('pan, bread');
    expect(screen.getAllByTestId('word-table-check', { includeHiddenElements: true })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Add all' })).toBeOnTheScreen();
    await unmount();
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('You know these.', { words: some.map((w) => ({ ...w, already: true })) })] }));
    await tabOpens();
    expect(screen.queryByRole('button', { name: 'Add all' })).toBeNull();
    expect(screen.getByText('In My words')).toBeOnTheScreen();
  });

  test('words added before (the chat read again) show as added', async () => {
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('Here are your words.', { words: five.map((w) => ({ ...w, added: true })) })] }));
    await tabOpens();
    expect(screen.queryByRole('button', { name: 'Add all' })).toBeNull();
    expect(screen.getByText('Added to My words. You will see them in your next round.')).toBeOnTheScreen();
  });

  test('adding failed: the button stays, with "Try again"', async () => {
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('Here are your words.', { words: five })] }));
    mockApi.addKaiWords.mockRejectedValue(new Error('down'));
    await tabOpens();
    await fireEvent.press(screen.getByRole('button', { name: 'Add all' }));
    await settle();
    expect(screen.getByText('Couldn’t add them. Try again.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Add all' })).toBeOnTheScreen();
  });

  test('the table comes with Kai’s answer in a turn too', async () => {
    mockApi.sendKaiMessage.mockResolvedValue(turn([kai('Here are your **2** words. Shall I add them all?', { words: five.slice(0, 2) })]));
    await tabOpens();
    await write('Add these: manzana, pan');
    expect(within(screen.getByTestId('word-table')).getAllByTestId('word-table-row')).toHaveLength(2);
  });
});

describe('no buttons above the text box (item 94)', () => {
  test('the text box stands alone: no "+ Add a word", no "+ Make your own deck"', async () => {
    await tabOpens();
    expect(screen.getByPlaceholderText('Ask Kai or add a word…')).toBeOnTheScreen();
    expect(screen.queryByTestId('kai-add-row')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add a word' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Make your own deck' })).toBeNull();
  });

  test('Kai teaches it in the chat: the lesson is the day’s opener with chips, and a tap is a normal answer', async () => {
    const line = kai('Did you know you can **add your own words**? Tell me one you’d like to learn ✏️', { opener: { id: 'o1', kind: 'teach_word' } });
    const buttons = ['Surprise me', 'Maybe later'].map((text) => ({ text, translation: null, action: null }));
    mockApi.fetchKaiChat.mockResolvedValueOnce(chat()).mockResolvedValue(chat({ messages: [line], choices: buttons, options: buttons.map((b) => b.text) }));
    mockApi.fetchKaiOpener.mockResolvedValue({ opener: { id: 'o1', kind: 'teach_word', day: '2026-12-09', answered: false }, messages: [line], removed: [] } as never);
    mockApi.sendKaiMessage.mockResolvedValue(turn([kai('Want to add **madrugar** to your words?', { word: word('madrugar', 'to get up early') })]));
    await tabOpens();
    expect(screen.getByText(/Did you know you can/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Surprise me' }));
    await settle(5000);
    expect(mockApi.sendKaiMessage).toHaveBeenCalledWith('Surprise me');
    expect(within(screen.getByTestId('word-add-card')).getByText('madrugar')).toBeOnTheScreen();
  });

  test('"Add your own deck" on Decks still starts a deck: Kai asks at once, and the answer goes with asked make_deck', async () => {
    mockApi.sendKaiAsked.mockResolvedValue(turn([kai('Here is an idea.')]));
    startKaiDeck();
    await tabOpens();
    expect(screen.getByText('What should your deck be about?')).toBeOnTheScreen(); // no wait, no server call
    expect(mockApi.sendKaiAsked).not.toHaveBeenCalled();
    await write('football with my team');
    expect(mockApi.sendKaiAsked).toHaveBeenCalledWith('football with my team', 'make_deck');
  });
});

describe('Kai is one chat (item 95, contract 13i)', () => {
  test('the Kai button on a card: the first thing the learner says goes to Kai with the card, later ones do not', async () => {
    startKaiWord('c1', 'tip', { translation: 'la propina', stage: 2 });
    mockApi.sendKaiAboutCard.mockResolvedValue(turn([kai('Sure! Try one with **tip**.')]));
    mockApi.sendKaiMessage.mockResolvedValue(turn([kai('Good.')]));
    await tabOpens();
    await fireEvent.press(screen.getByRole('button', { name: 'Make a sentence with “tip”' }));
    await settle(5000);
    expect(mockApi.sendKaiAboutCard).toHaveBeenCalledWith('Make a sentence with “tip”', 'c1');
    expect(mockApi.sendKaiMessage).not.toHaveBeenCalled();
    await write('I left a tip.');
    expect(mockApi.sendKaiMessage).toHaveBeenCalledWith('I left a tip.');
    expect(mockApi.sendKaiAboutCard).toHaveBeenCalledTimes(1);
  });

  test('typed text after the Kai button goes with the card too; a turn that failed keeps the card for the next try', async () => {
    startKaiWord('c1', 'tip');
    mockApi.sendKaiAboutCard.mockResolvedValueOnce({ ok: false, error: 'failed' }).mockResolvedValue(turn([kai('It means a small gift of money.')]));
    await tabOpens();
    await write('What does it mean?');
    expect(mockApi.sendKaiAboutCard).toHaveBeenCalledWith('What does it mean?', 'c1');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await settle(5000);
    expect(mockApi.sendKaiAboutCard).toHaveBeenCalledTimes(2);
    expect(mockApi.sendKaiAboutCard).toHaveBeenLastCalledWith('What does it mean?', 'c1');
    expect(mockApi.sendKaiMessage).not.toHaveBeenCalled();
  });

  test('the one thread on screen: the onboarding chat, then a talk about a card with its word chip, once per talk', async () => {
    const card = { cardId: 'c1', word: 'tip', translation: 'la propina', stage: 2 };
    const messages = [
      kai('What do you do?', { source: 'onboarding' }),
      kai('I am a nurse', { from: 'user', source: 'onboarding' }),
      kai('Let’s look at **tip**. What do you want to do with it?', { source: 'card', card }),
      kai('I left a tip.', { from: 'user', source: 'card', card }),
      kai('Perfect! A natural sentence.', { source: 'card', card }),
      kai('Your words are getting easy.', { source: 'notice' }),
    ];
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages }));
    await tabOpens();
    for (const m of messages) expect(screen.getByLabelText(new RegExp(m.text.replaceAll('**', '').replace('?', '\\?')))).toBeOnTheScreen();
    const chips = screen.getAllByTestId('kai-word-chip');
    expect(chips).toHaveLength(1);
    expect(within(chips[0]!).getByText('tip')).toBeOnTheScreen();
    expect(within(chips[0]!).getByText('la propina')).toBeOnTheScreen();
  });

  test('which lines get the word chip: Kai’s first line of each talk about a card', () => {
    const line = (id: string, from: 'kai' | 'user', cardId?: string) => ({ id, from, text: id, translation: null, ...(cardId ? { card: { cardId, word: cardId, translation: 'x', stage: 1 } } : {}) });
    const chips = cardChips([line('a', 'kai', 'c1'), line('b', 'user', 'c1'), line('c', 'kai', 'c1'), line('d', 'kai'), line('e', 'user', 'c1'), line('f', 'kai', 'c1'), line('g', 'kai', 'c2')]);
    expect(Object.keys(chips)).toEqual(['a', 'f', 'g']);
    expect(chips.g).toEqual({ word: 'c2', translation: 'x', stage: 1 });
  });
});
