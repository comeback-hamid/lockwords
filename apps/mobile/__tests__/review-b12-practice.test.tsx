import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import { play, tap } from '@/feel';
import type { SentenceState } from '@/review/practice-cards';
import { QuickCheckCard } from '@/review/quick-check';
import { getRound, practiceLater, setRound, swiped } from '@/review/round-store';
import { resetSaves } from '@/review/saver';
import { spellGroups, spellTiles } from '@/review/spell';
import { itemId, type QuickCheck, type RoundItem } from '@/review/types';

// Build 12 (Hamid, 2026-12-09; docs/product.md 7.0 "Practice"), items 99 to 103.
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/review/speak', () => ({ ...jest.requireActual('@/review/speak'), sayWord: jest.fn() }));
jest.mock('@/feel', () => ({ ...jest.requireActual('@/feel'), tap: jest.fn(), play: jest.fn(), prepareSounds: jest.fn() }));

const mockApi = jest.mocked(api);
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Food', word: `w${i}`, translation: `t${i}`, example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false });
const quiz = (i: number, type: QuickCheck['type'] = 'meaning'): QuickCheck =>
  type === 'meaning' || type === 'gap'
    ? { id: `k${i}`, cardId: `c${i}`, type, prompt: type === 'gap' ? 'I ______ it.' : 'What does it mean?', word: `w${i}`, options: [`t${i}`, 'x', 'y'], answer: 0, optionsIn: 'native' }
    : { id: `k${i}`, cardId: `c${i}`, type, prompt: `w${i}`, word: `w${i}`, options: [], answer: 0, optionsIn: 'target' };
const later = (i: number, type: QuickCheck['type'] = 'meaning'): RoundItem => ({ kind: 'check', check: quiz(i, type), card: card(i), practice: true });
const ids = () => getRound().items.map(itemId);
const wait = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));

beforeEach(() => {
  jest.clearAllMocks();
  resetSaves();
  mockApi.fetchReviewRules.mockResolvedValue({ gotItBackInDays: [], easyBackInDays: [] });
  mockApi.answerCheck.mockResolvedValue({ correct: true, stage: 3 });
});

describe('102: practice is mixed with the word cards', () => {
  test('two words swiped one after the other: their checks never sit next to each other', () => {
    setRound([1, 2, 3, 4, 5, 6, 7, 8].map(card));
    swiped();
    practiceLater(later(1), 'c1');
    swiped();
    practiceLater(later(2, 'gap'), 'c2');
    swiped();
    practiceLater(later(3), 'c3');
    expect(ids()).toEqual(['c1', 'c2', 'c3', 'c4', 'check:k1', 'c5', 'check:k2', 'c6', 'check:k3', 'c7', 'c8']);
  });

  test('never before its 3 items, and at the end when no word card is left to go between', () => {
    setRound([1, 2, 3, 4, 5].map(card));
    swiped();
    practiceLater(later(1), 'c1');
    swiped();
    practiceLater(later(2, 'gap'), 'c2'); // only c5 is left after k1: k2 goes behind it
    expect(ids()).toEqual(['c1', 'c2', 'c3', 'c4', 'check:k1', 'c5', 'check:k2']);
    swiped();
    practiceLater(later(3), 'c3'); // no word card is left: it comes last
    expect(ids()).toEqual(['c1', 'c2', 'c3', 'c4', 'check:k1', 'c5', 'check:k2', 'check:k3']);
  });

  test('the same type does not come twice in a row while another place is free', () => {
    setRound([1, 2, 3, 4, 5, 6, 7, 8, 9].map(card));
    swiped();
    practiceLater(later(1, 'spell'), 'c1'); // c1 c2 c3 c4 k1 c5 …
    swiped();
    practiceLater(later(2, 'meaning'), 'c2'); // … k1 c5 k2 c6 …
    swiped();
    practiceLater(later(3, 'spell'), 'c3'); // not between k1 (spell) and k2: behind k2
    const order = ids().filter((i) => i.startsWith('check:'));
    expect(order).toEqual(['check:k1', 'check:k2', 'check:k3']);
    expect(ids()).toEqual(['c1', 'c2', 'c3', 'c4', 'check:k1', 'c5', 'check:k2', 'c6', 'check:k3', 'c7', 'c8', 'c9']);
    swiped();
    practiceLater(later(4, 'spell'), 'c4'); // only Spell it is left to follow k3: a word card still goes between
    expect(ids().slice(8)).toEqual(['check:k3', 'c7', 'check:k4', 'c8', 'c9']);
  });
});

describe('103: after an answer the practice goes on by itself', () => {
  test('a right answer stays about 1 second, then the next item comes', async () => {
    setRound([later(1), card(2)]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 't1' }));
    await wait(600);
    expect(getRound().index).toBe(0); // the result is still on screen
    expect(screen.getByTestId('check-right-0')).toBeOnTheScreen();
    await waitFor(() => expect(getRound().index).toBe(1), { timeout: 1500 });
    expect(screen.getByText('w2')).toBeOnTheScreen();
    expect(mockApi.answerCheck).toHaveBeenCalledTimes(1);
  });

  test('a wrong answer stays a little longer, so the right answer can be read', async () => {
    mockApi.answerCheck.mockResolvedValue({ correct: false, stage: 1 });
    setRound([later(1), card(2)]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'x' }));
    await wait(1200);
    expect(getRound().index).toBe(0);
    await waitFor(() => expect(getRound().index).toBe(1), { timeout: 1500 });
  });

  test('a tap goes on sooner, and the timer does not skip the next item', async () => {
    setRound([later(1), later(2), card(3)]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 't1' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Go on' }));
    expect(getRound().index).toBe(1);
    await wait(1300);
    expect(getRound().index).toBe(1); // the second check waits for its own answer
  });

  test('Spell it goes on by itself too', async () => {
    setRound([later(1, 'spell'), card(2)]);
    await render(<RoundScreen />);
    const tiles = spellTiles('w1');
    for (const letter of spellGroups('w1')) await fireEvent.press(screen.getByTestId(`spell-tile-${tiles.indexOf(letter)}`));
    await waitFor(() => expect(mockApi.answerCheck).toHaveBeenCalledWith('k1', 0, 'w1'));
    await waitFor(() => expect(getRound().index).toBe(1), { timeout: 2000 });
  });

  test('Make a sentence waits for the learner', async () => {
    mockApi.answerCheck.mockResolvedValue({ correct: true, stage: 3, feedback: { good: true, verdict: 'Great! 👍', fix: null, tip: null } });
    setRound([later(1, 'sentence'), card(2)]);
    await render(<RoundScreen />);
    await fireEvent.changeText(screen.getByLabelText('Message'), 'I like w1 a lot.');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(screen.getByTestId('sentence-feedback')).toBeOnTheScreen());
    await wait(1800);
    expect(getRound().index).toBe(0); // it does not move on by itself
    await fireEvent.press(screen.getByRole('button', { name: 'Go on' }));
    expect(getRound().index).toBe(1);
  });
});

const show = (el: ReactElement) => render(<GestureHandlerRootView>{el}</GestureHandlerRootView>);
function Card({ c, picked = null, sentence = null, onPick = () => {} }: { c: QuickCheck; picked?: number | null; sentence?: SentenceState; onPick?: (choice: number, text?: string) => void }) {
  const lead = useSharedValue(0);
  return <QuickCheckCard check={c} role="top" picked={picked} sentence={sentence} lead={lead} onPick={onPick} onSentence={() => {}} onSkip={() => {}} onGoOn={() => {}} />;
}

describe('101: Spell it with syllable tiles', () => {
  const spell: QuickCheck = { id: 'q1', cardId: 'c1', type: 'spell', prompt: 'happiness', word: 'happiness', options: [], answer: 0, optionsIn: 'target' };
  const tileOf = (group: string) => screen.getByTestId(`spell-tile-${spellTiles('happiness').indexOf(group)}`);

  test('one slot per group, the tiles are the groups and two spare ones; the word is never shown', async () => {
    await show(<Card c={spell} />);
    expect(screen.getAllByTestId(/^spell-slot-/)).toHaveLength(3);
    expect(screen.getAllByTestId(/^spell-tile-/)).toHaveLength(5);
    expect(screen.getByRole('button', { name: 'hap' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'ness' })).toBeOnTheScreen();
    expect(screen.queryByText('happiness')).toBeNull();
  });

  test('a tile goes to its place with a light tap and a sound; the last one sends the word', async () => {
    const onPick = jest.fn();
    await show(<Card c={spell} onPick={onPick} />);
    await fireEvent.press(tileOf('hap'));
    expect(tap).toHaveBeenCalledWith('light');
    expect(play).toHaveBeenCalledWith('tile');
    expect(screen.getByTestId('spell-slot-0')).toHaveProp('accessibilityLabel', 'hap');
    await fireEvent.press(tileOf('pi'));
    await fireEvent.press(tileOf('ness'));
    expect(onPick).toHaveBeenCalledWith(0, 'happiness');
  });

  test('a tap on a placed tile takes it back, with a tap and a sound too', async () => {
    await show(<Card c={spell} />);
    await fireEvent.press(tileOf('pi'));
    expect(screen.getByTestId('spell-slot-0')).toHaveProp('accessibilityLabel', 'pi');
    jest.mocked(tap).mockClear();
    jest.mocked(play).mockClear();
    await fireEvent.press(tileOf('pi')); // the tile sits on its slot now: a tap on it brings it back
    expect(screen.getByTestId('spell-slot-0')).toHaveProp('accessibilityLabel', 'Empty');
    expect(tap).toHaveBeenCalledWith('light');
    expect(play).toHaveBeenCalledWith('tile');
  });

  test('a wrong order sends a wrong answer', async () => {
    const onPick = jest.fn();
    await show(<Card c={spell} onPick={onPick} />);
    for (const g of ['pi', 'hap', 'ness']) await fireEvent.press(tileOf(g));
    expect(onPick).toHaveBeenCalledWith(1, 'pihapness');
  });
});

describe('99 and 100: Make a sentence', () => {
  const sentence: QuickCheck = { id: 'q1', cardId: 'c1', type: 'sentence', prompt: 'negotiation', word: 'negotiation', options: [], answer: 0, optionsIn: 'target' };

  test('the small title on top, the word big, the hint and the text box', async () => {
    await show(<Card c={sentence} />);
    expect(screen.getByText('MAKE A SENTENCE')).toBeOnTheScreen();
    expect(screen.getByRole('header')).toHaveTextContent('negotiation'); // the word alone, big
    expect(screen.queryByText(/Make a sentence with/)).toBeNull();
    expect(screen.getByText('Write it or say it.')).toBeOnTheScreen();
    expect(screen.getByTestId('composer-box')).toBeOnTheScreen();
  });

  // Build 18 (item 111; it was the app's own "Great!"): the praise is Kai's own short line.
  test('a fine sentence, or one with a tiny slip: praise and thumbs up, nothing else', async () => {
    await show(<Card c={sentence} picked={0} sentence={{ state: 'done', text: 'the negotiation went well', feedback: { good: true, verdict: 'Amazing sentence! 👍', fix: null, tip: null } }} />);
    expect(screen.getByTestId('sentence-feedback')).toHaveTextContent('Amazing sentence! 👍');
    expect(screen.getByTestId('thumbs-up')).toBeOnTheScreen();
    expect(screen.queryByText(/^Better:/)).toBeNull();
  });

  test('a real grammar problem: one short line with the fix in bold, no thumbs', async () => {
    await show(<Card c={sentence} picked={0} sentence={{ state: 'done', text: 'We was in a negotiation.', feedback: { good: true, verdict: 'Almost! 💪', fix: 'We were in a negotiation.', tip: 'Use **were**, not **was**.' } }} />);
    expect(screen.getByTestId('sentence-tip')).toHaveTextContent('Use were, not was.');
    expect(screen.getAllByTestId('sentence-tip-bold').map((b) => b.props.children)).toEqual(['were', 'was']);
    expect(screen.getByText('Almost! 💪')).toBeOnTheScreen();
    expect(screen.queryByTestId('thumbs-up')).toBeNull();
    expect(screen.queryByText(/^Better:/)).toBeNull(); // the one line is enough
  });

  test('an older server (no tip): the better sentence is shown as before', async () => {
    await show(<Card c={sentence} picked={0} sentence={{ state: 'done', text: 'the negotiation went well.', feedback: { good: true, verdict: 'Nice try! One small fix:', fix: 'The negotiation went well.' } }} />);
    expect(screen.getByText('Better: “The negotiation went well.”')).toBeOnTheScreen();
    expect(screen.queryByTestId('thumbs-up')).toBeNull();
  });

  test('not a sentence with the word: Kai says what to do, no thumbs', async () => {
    await show(<Card c={sentence} picked={1} sentence={{ state: 'done', text: 'I like tea.', feedback: { good: false, verdict: 'Use the word, try again 🙂', fix: null, tip: null } }} />);
    expect(screen.getByText('Use the word, try again 🙂')).toBeOnTheScreen();
    expect(screen.queryByTestId('thumbs-up')).toBeNull();
  });
});
