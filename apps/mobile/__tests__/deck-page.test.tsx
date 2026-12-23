import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import type { Deck } from '@/api/client';
import DeckScreen from '@/app/deck/[id]';
import { api } from '@/auth/boot';
import { roundFrame } from '@/review/frame';
import { sayWord } from '@/review/speak';
import { card as cardTokens, layout } from '@/theme/theme';

let mockCanGoBack = true;
let mockParams: Record<string, string> = { id: 'd1' };
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => mockCanGoBack };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
jest.mock('@/auth/boot', () => ({ api: { fetchDeck: jest.fn(), removeCard: jest.fn() } }));
jest.mock('@/review/speak', () => ({ sayWord: jest.fn(), loadVoice: jest.fn(() => () => {}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
type Card = Deck['cards'][number];
const words: [string, string][] = [['follow up', 'hacer seguimiento'], ['deadline', 'fecha límite'], ['strengths', 'puntos fuertes']];
const cards = (n = 3, over: Partial<Card> = {}): Card[] =>
  words.slice(0, n).map(([word, translation], i) => ({ id: `c${i}`, position: i, word, translation, example: `I will ${word}.`, exampleTranslation: `Voy a ${translation}.`, stage: i, imageUrl: `https://server/pictures/p${i}`, voiceUrl: `https://server/voices/v${i}`, cardReady: true, ...over }));
const deck = (over: Partial<Deck> = {}): Deck => ({ id: 'd1', topic: 'job interview', title: 'Your job interview', titleTranslation: null, reason: 'r', cefr: 'B1', kind: 'topic', wordCount: 3, status: 'ready', state: 'ready', cards: cards(), ...over });
// A deck of the plan that is not prepared yet: the words only.
const skeleton = () => deck({ title: 'Talking in meetings', status: 'proposed', state: 'skeleton', cards: cards(3, { translation: '', example: '', exampleTranslation: '', imageUrl: undefined, voiceUrl: undefined, cardReady: false, stage: 0 }) });
const loaded = async (d = deck()) => {
  mockApi.fetchDeck.mockResolvedValue(d);
  await render(<DeckScreen />);
  await waitFor(() => expect(screen.getByRole('header', { name: d.title })).toBeOnTheScreen());
};
const row = (word: string) => screen.getByLabelText(new RegExp(`^${word}(,|$)`));

beforeEach(() => {
  jest.clearAllMocks();
  mockCanGoBack = true;
  mockParams = { id: 'd1' };
  mockApi.removeCard.mockResolvedValue(undefined);
});

describe('Deck page (Figma D3, D4)', () => {
  test('loading, then the deck name, the count line and the words with their meanings', async () => {
    let answer!: (d: Deck) => void;
    mockApi.fetchDeck.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await render(<DeckScreen />);
    expect(screen.getByLabelText('Loading words…')).toBeOnTheScreen();
    await act(async () => answer(deck()));
    expect(mockApi.fetchDeck).toHaveBeenCalledWith('d1');
    expect(screen.getByText('3 WORDS · B1 · 2 LEARNING')).toBeOnTheScreen();
    expect(screen.getByText('Tap a word for its card · swipe left to remove')).toBeOnTheScreen();
    expect(screen.getByText('deadline')).toBeOnTheScreen();
    expect(screen.getByText('fecha límite')).toBeOnTheScreen();
    // V3 batch 4 (Hamid's yes, 2026-12-08): a plant stage beside each word, no level-square strip (Figma D3).
    expect(screen.getAllByTestId('word-square')).toHaveLength(3);
    expect(screen.queryByTestId('level-square')).toBeNull();
  });

  test('a deck with no word met yet says ALL NEW', async () => {
    await loaded(deck({ cards: cards(3, { stage: 0 }) }));
    expect(screen.getByText('3 WORDS · B1 · ALL NEW')).toBeOnTheScreen();
  });

  test('no button to practice, start or remove the deck', async () => {
    await loaded();
    for (const name of ['Review this deck', 'Practice these words', 'Start this deck now', 'Remove deck']) expect(screen.queryByRole('button', { name })).toBeNull();
  });

  // Build 12, item 104 (Hamid, 2026-12-09): "the 3-4 lines of text above the word list are not needed; one line at
  // most". The paragraph on how the words come (UX review 2026-12-07, #4) is gone; the one hint line stays, on one line.
  test('above the word list there is one line of text at most', async () => {
    await loaded();
    expect(screen.queryByText(/Its words come to you in Review/)).toBeNull();
    const hint = screen.getByTestId('deck-hint');
    expect(hint).toHaveTextContent('Tap a word for its card · swipe left to remove');
    expect(hint.props.numberOfLines).toBe(1);
    await loaded(skeleton());
    expect(screen.queryByText(/Its words come to you in Review/)).toBeNull();
    expect(screen.getAllByTestId('deck-hint').at(-1)!.props.numberOfLines).toBe(1);
  });

  test('a "Too easy" word left the deck: it is not listed or counted', async () => {
    await loaded(deck({ cards: [...cards(2), { ...cards(3)[2]!, known: true }] }));
    expect(screen.queryByText('strengths')).toBeNull();
    expect(screen.getByText('2 WORDS · B1 · 1 LEARNING')).toBeOnTheScreen();
  });

  test('error: a message, and Try again loads once more', async () => {
    mockApi.fetchDeck.mockRejectedValueOnce(new Error('down')).mockResolvedValue(deck());
    await render(<DeckScreen />);
    await waitFor(() => expect(screen.getByText('Could not load the deck.')).toBeOnTheScreen());
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('deadline')).toBeOnTheScreen());
  });

  test('Back goes to where the learner came from; with nothing behind it, to the Decks tab', async () => {
    await loaded();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(mockRouter.back).toHaveBeenCalled();
    mockCanGoBack = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/decks');
  });
});

describe('A tapped word in a prepared deck (Figma D3b)', () => {
  // Round 2 (docs/v2/round-2.md, part 4): the card is the review card's back side, the same component.
  // V3 batch 4 (Hamid's yes, 2026-12-08): the card has no deck chip any more; the deck name shows once, as the page title.
  test('its card opens alone, back side only: picture, word, meaning, example; the deck name only as the page title', async () => {
    await loaded();
    expect(screen.queryByTestId('card-popup')).toBeNull();
    await fireEvent.press(row('follow up'));
    expect(screen.getByTestId('card-popup')).toBeOnTheScreen();
    expect(screen.getByTestId('card-back')).toBeOnTheScreen();
    expect(screen.queryByTestId('card-front')).toBeNull();
    expect(screen.getByRole('header', { name: 'follow up' })).toBeOnTheScreen();
    expect(JSON.stringify(screen.getByTestId('card-image', { includeHiddenElements: true }).props.source)).toContain('https://server/pictures/p0');
    expect(screen.getByLabelText('I will follow up.')).toBeOnTheScreen();
    expect(screen.getByText('Voy a hacer seguimiento.')).toBeOnTheScreen();
    expect(screen.getAllByText('Your job interview').length).toBe(1); // the page's title; no chip on the card
  });

  test('the same size, ratio and picture crop as the card in a review round', async () => {
    await loaded();
    await fireEvent.press(row('follow up'));
    const flat = (id: string) => Object.assign({}, ...[screen.getByTestId(id).props.style].flat(3)) as Record<string, unknown>;
    // The picture takes the review card's share of the back side and is cropped the same way.
    expect(flat('card-picture').height).toBe(cardTokens.pictureBack);
    expect(screen.getByTestId('card-image', { includeHiddenElements: true }).props.contentFit).toBe('contain');
    // The box of the card is the box of a card in a round inside the Review tab: the same room above, below and beside it.
    expect(flat('card-popup')).toMatchObject({ paddingTop: 0, paddingHorizontal: layout.sideMargin, paddingBottom: layout.tabBarClearance });
    expect(flat('card-popup-top').height).toBe(roundFrame.topBar); // V3 batch 4 (Hamid's yes, 2026-12-08): the round's top bar
    expect(flat('card-popup-box')).toMatchObject({ flex: 1, marginTop: roundFrame.cardTop, marginBottom: roundFrame.cardBottom + roundFrame.actions });
  });

  // V3 batch 1 (Hamid's yes, 2026-12-08): the level squares became plant stages (a seed = never reviewed).
  test('a word never reviewed is a seed in the list, a reviewed word a plant of its stage', async () => {
    await loaded();
    expect(screen.getAllByTestId('word-square').map((n) => n.props.accessibilityLabel)).toEqual(['Seed, a planted word', 'Sprout', 'Young plant']);
  });

  test('no flip, no swipe buttons, no "Make a sentence"', async () => {
    await loaded();
    await fireEvent.press(row('follow up'));
    expect(screen.queryByText('TAP TO FLIP')).toBeNull();
    for (const name of ['Make a sentence', 'Use it', 'Hard', 'Got it', 'Too easy', 'Easy', 'Know it']) expect(screen.queryByRole('button', { name })).toBeNull();
  });

  test('the speaker says the word with its sound file', async () => {
    await loaded();
    await fireEvent.press(row('deadline'));
    await fireEvent.press(screen.getByRole('button', { name: 'Say the word' }));
    expect(sayWord).toHaveBeenCalledWith('deadline', 'https://server/voices/v1');
  });

  test('the X closes it', async () => {
    await loaded();
    await fireEvent.press(row('follow up'));
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('card-popup')).toBeNull();
  });

  test('a card with no picture shows the empty picture, and the back has the learner\'s own language (Hamid, 2026-12-23), not the English meaning', async () => {
    await loaded(deck({ cards: cards(1, { imageUrl: null, meaning: 'to contact someone again' }) }));
    await fireEvent.press(row('follow up'));
    expect(screen.getByTestId('card-picture-placeholder')).toBeOnTheScreen();
    expect(screen.queryByText('to contact someone again')).toBeNull();
    expect(within(screen.getByTestId('card-popup')).getByText(cards(1)[0]!.translation)).toBeOnTheScreen();
  });
});

describe('A deck that is not prepared yet (Figma D4)', () => {
  test('the words only, its place in the plan, and the line from Figma', async () => {
    mockParams = { id: 'd1', place: '6', of: '40' };
    await loaded(skeleton());
    expect(screen.getByText('3 WORDS · B1 · DECK 6 OF 40')).toBeOnTheScreen();
    expect(screen.getByText('Kai makes these cards when you get close to this deck.')).toBeOnTheScreen();
    expect(screen.queryByText('Tap a word for its card · swipe left to remove')).toBeNull();
    expect(screen.getByText('deadline')).toBeOnTheScreen();
  });

  test('a tap on a word opens no card', async () => {
    await loaded(skeleton());
    expect(screen.queryByRole('button', { name: 'follow up' })).toBeNull();
    await fireEvent.press(row('follow up'));
    expect(screen.queryByTestId('card-popup')).toBeNull();
  });

  test('a deck that is being prepared opens no card either', async () => {
    await loaded({ ...skeleton(), state: 'preparing' });
    await fireEvent.press(row('follow up'));
    expect(screen.queryByTestId('card-popup')).toBeNull();
  });

  test('a word can still be removed', async () => {
    await loaded(skeleton());
    await fireEvent(row('deadline'), 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    expect(mockApi.removeCard).toHaveBeenCalledWith('c1');
    expect(screen.queryByText('deadline')).toBeNull();
  });
});

describe('Removing a word', () => {
  test('the Delete action of a row removes the word at once, the count follows, the server is told', async () => {
    await loaded();
    await fireEvent(row('deadline'), 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    expect(screen.queryByText('deadline')).toBeNull();
    expect(screen.getByText('2 WORDS · B1 · 1 LEARNING')).toBeOnTheScreen();
    expect(mockApi.removeCard).toHaveBeenCalledWith('c1');
  });

  test('the red Delete button is hidden until the row is swiped open, and removes the word', async () => {
    await loaded();
    expect(screen.queryByRole('button', { name: 'Delete deadline' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete deadline', includeHiddenElements: true }));
    expect(screen.queryByText('deadline')).toBeNull();
    expect(mockApi.removeCard).toHaveBeenCalledWith('c1');
  });

  test('one word left reads "1 WORD"; the last word gone shows the empty line and no hint', async () => {
    await loaded(deck({ cards: cards(2) }));
    await fireEvent(row('deadline'), 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    expect(screen.getByText('1 WORD · B1 · ALL NEW')).toBeOnTheScreen();
    await fireEvent(row('follow up'), 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    expect(screen.getByText('No words in this deck.')).toBeOnTheScreen();
    expect(screen.queryByText('Tap a word for its card · swipe left to remove')).toBeNull();
  });

  test('the server fails: the word is back in its place and the page says so', async () => {
    let fail!: (e: Error) => void;
    mockApi.removeCard.mockReturnValue(new Promise((_resolve, reject) => (fail = reject)));
    await loaded();
    await fireEvent(row('deadline'), 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    expect(screen.queryByText('deadline')).toBeNull();
    await act(async () => fail(new Error('down')));
    expect(screen.getByText('deadline')).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not remove the word.');
    expect(screen.getAllByText(/^(follow up|deadline|strengths)$/).map((n) => n.props.children)).toEqual(['follow up', 'deadline', 'strengths']);
  });
});
