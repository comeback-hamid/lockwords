import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

import type { Direction, ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import type { CardRole } from '@/review/flashcard';
import type { SentenceState } from '@/review/practice-cards';
import { QuickCheckCard } from '@/review/quick-check';
import { getRound, setRound } from '@/review/round-store';
import { resetSaves } from '@/review/saver';
import { spellGroups, spellTiles } from '@/review/spell';
import type { QuickCheck, RoundItem, SentenceFeedback } from '@/review/types';

// Build 18 (Hamid, 2026-12-09; feedback items 111 and 113).
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/review/speak', () => ({ ...jest.requireActual('@/review/speak'), sayWord: jest.fn() }));
jest.mock('@/feel', () => ({ ...jest.requireActual('@/feel'), tap: jest.fn(), play: jest.fn(), prepareSounds: jest.fn() }));
// The finger's swipe of the card on top, handed to the test (`mockSwipeTop('hard')` = a swipe to the left that passed
// the edge), and what the card on top told the swipe: the way it leaves after its answer.
let mockSwipeTop: (direction: Direction) => void = () => {};
let mockTopLeaves: Direction | null | undefined;
jest.mock('@/review/use-swipe', () => {
  const actual = jest.requireActual('@/review/use-swipe');
  return {
    ...actual,
    useSwipe: (options: { enabled: boolean; leaves?: Direction | null; onSwipe: (d: Direction) => void }) => {
      if (options.enabled) {
        mockSwipeTop = (direction) => options.onSwipe(direction);
        mockTopLeaves = options.leaves;
      }
      return actual.useSwipe(options);
    },
  };
});

const mockApi = jest.mocked(api);
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Food', word: `w${i}`, translation: `t${i}`, example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false });
const quiz = (i: number, type: QuickCheck['type'] = 'meaning'): QuickCheck =>
  type === 'meaning' || type === 'gap'
    ? { id: `k${i}`, cardId: `c${i}`, type, prompt: type === 'gap' ? 'I ______ it.' : 'What does it mean?', word: `w${i}`, options: [`t${i}`, 'x', 'y'], answer: 0, optionsIn: 'native' }
    : { id: `k${i}`, cardId: `c${i}`, type, prompt: `w${i}`, word: `w${i}`, options: [], answer: 0, optionsIn: 'target' };
const later = (i: number, type: QuickCheck['type'] = 'meaning'): RoundItem => ({ kind: 'check', check: quiz(i, type), card: card(i), practice: true });
const wait = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const hidden = { includeHiddenElements: true };

// Where the card that leaves is going, a moment after it started: right of its place, left of it, or up. (In Jest the
// card's moving style is in `jestAnimatedStyle`, and it moves in real time.)
type Move = { translateX?: number; translateY?: number };
const moved = async () => {
  await wait(150);
  const moves = (screen.getByTestId('check-leaving', hidden).props.jestAnimatedStyle.value.transform ?? []) as Move[];
  return { x: moves.find((m) => m.translateX !== undefined)?.translateX ?? 0, y: moves.find((m) => m.translateY !== undefined)?.translateY ?? 0 };
};

beforeEach(() => {
  jest.clearAllMocks();
  resetSaves();
  mockTopLeaves = undefined;
  mockApi.fetchReviewRules.mockResolvedValue({ gotItBackInDays: [], easyBackInDays: [] });
  mockApi.answerCheck.mockResolvedValue({ correct: true, stage: 3 });
});

const show = (el: ReactElement) => render(<GestureHandlerRootView>{el}</GestureHandlerRootView>);
function Card({ c, role = 'top', picked = null, sentence = null, sentOff = null }: { c: QuickCheck; role?: CardRole; picked?: number | null; sentence?: SentenceState; sentOff?: Direction | null }) {
  const lead = useSharedValue(0);
  return <QuickCheckCard check={c} role={role} picked={picked} sentence={sentence} sentOff={sentOff} lead={lead} onPick={() => {}} onSentence={() => {}} onSkip={() => {}} onGoOn={() => {}} />;
}

describe('111: Make a sentence, the feedback line and the tip', () => {
  const check = quiz(1, 'sentence');
  const done = (feedback: SentenceFeedback, picked = 0) => show(<Card c={check} picked={picked} sentence={{ state: 'done', text: 'a sentence', feedback }} />);

  test('a good sentence: the line is Kai’s own praise, with thumbs up and no tip box', async () => {
    await done({ good: true, verdict: 'Amazing! 🎉', fix: null, tip: null });
    expect(screen.getByTestId('sentence-feedback')).toHaveTextContent('Amazing! 🎉');
    expect(screen.queryByText('Great!')).toBeNull();
    expect(screen.getByTestId('thumbs-up')).toBeOnTheScreen();
    expect(screen.queryByTestId('sentence-tip-box')).toBeNull();
  });

  test('no line from Kai (an empty verdict): the app’s own "Great!"', async () => {
    await done({ good: true, verdict: '', fix: null, tip: null });
    expect(screen.getByTestId('sentence-feedback')).toHaveTextContent('Great!');
  });

  test('praise and a tip: the line stays praise, the tip is in its own small box under it, and the fix is not shown', async () => {
    await done({ good: true, verdict: 'Well done! 👏', fix: 'We used it the first time.', tip: 'Say **the first time**, not **at the first time**.' });
    const line = screen.getByTestId('sentence-feedback');
    expect(line).toHaveTextContent('Well done! 👏');
    expect(within(line).queryByTestId('sentence-tip')).toBeNull(); // the tip is not inside the line
    const box = screen.getByTestId('sentence-tip-box');
    expect(within(box).getByTestId('sentence-tip')).toHaveTextContent('Say the first time, not at the first time.');
    expect(within(box).getAllByTestId('sentence-tip-bold').map((b) => b.props.children)).toEqual(['the first time', 'at the first time']);
    expect(screen.queryByText(/first time\.”$/)).toBeNull(); // no "Better: …"
    expect(screen.queryByText(/\*\*/)).toBeNull(); // the stars never show
  });

  test('an older server (a fix, no tip): the better sentence is in the box', async () => {
    await done({ good: true, verdict: 'Nice try!', fix: 'The negotiation went well.' });
    expect(screen.getByTestId('sentence-feedback')).toHaveTextContent('Nice try!');
    expect(within(screen.getByTestId('sentence-tip-box')).getByText('Better: “The negotiation went well.”')).toBeOnTheScreen();
  });

  test('a poor sentence: the kind "Next time, …" line alone, no tip box, no thumbs', async () => {
    await done({ good: false, verdict: 'Next time, use the word in your sentence 🙂', fix: null, tip: null }, 1);
    expect(screen.getByTestId('sentence-feedback')).toHaveTextContent('Next time, use the word in your sentence 🙂');
    expect(screen.queryByTestId('sentence-tip-box')).toBeNull();
    expect(screen.queryByTestId('thumbs-up')).toBeNull();
  });
});

describe('113: the card of an answered practice leaves as a swipe', () => {
  test('a right answer leaves to the right, a wrong one to the left, whatever the round says', async () => {
    const right = await show(<Card c={quiz(1)} role="leaving" picked={0} sentOff="got_it" />);
    expect((await moved()).x).toBeGreaterThan(0);
    await right.unmount();
    await show(<Card c={quiz(1)} role="leaving" picked={2} sentOff="got_it" />);
    expect((await moved()).x).toBeLessThan(0);
  });

  test('every type: fill the gap, spell it, make a sentence (a good sentence right, a poor one left)', async () => {
    for (const type of ['gap', 'spell', 'sentence'] as const) {
      const feedback = (good: boolean): SentenceState => (type === 'sentence' ? { state: 'done', text: 's', feedback: { good, verdict: 'v', fix: null, tip: null } } : null);
      const right = await show(<Card c={quiz(1, type)} role="leaving" picked={0} sentence={feedback(true)} sentOff="got_it" />);
      expect((await moved()).x).toBeGreaterThan(0);
      await right.unmount();
      const wrong = await show(<Card c={quiz(1, type)} role="leaving" picked={1} sentence={feedback(false)} sentOff="got_it" />);
      expect((await moved()).x).toBeLessThan(0);
      await wrong.unmount();
    }
  });

  test('a skip stays a skip: by the button it goes up, with the SKIP stamp', async () => {
    await show(<Card c={quiz(1)} role="leaving" picked={null} sentOff="too_easy" />);
    const went = await moved();
    expect(went.x).toBe(0);
    expect(went.y).toBeLessThan(0);
    expect(screen.getByTestId('stamp-skip', hidden)).toBeOnTheScreen();
    expect(screen.queryByTestId('stamp-got-it', hidden)).toBeNull();
    expect(screen.queryByTestId('stamp-hard', hidden)).toBeNull();
  });

  test('the stamp of the answer: GOT IT on a right answer, HARD on a wrong one, never SKIP', async () => {
    const right = await show(<Card c={quiz(1)} picked={0} />);
    expect(within(screen.getByTestId('stamp-got-it', hidden)).getByText('GOT IT', hidden)).toBeTruthy();
    expect(screen.queryByTestId('stamp-skip', hidden)).toBeNull();
    expect(screen.queryByTestId('stamp-hard', hidden)).toBeNull();
    await right.unmount();
    await show(<Card c={quiz(1)} picked={1} />);
    expect(within(screen.getByTestId('stamp-hard', hidden)).getByText('HARD', hidden)).toBeTruthy();
    expect(screen.queryByTestId('stamp-skip', hidden)).toBeNull();
    expect(screen.queryByTestId('stamp-got-it', hidden)).toBeNull();
  });

  test('a swipe after the answer is told the way of the answer; before the answer it is told none', async () => {
    const before = await show(<Card c={quiz(1)} />);
    expect(mockTopLeaves ?? null).toBeNull();
    await before.unmount();
    const right = await show(<Card c={quiz(1)} picked={0} />);
    expect(mockTopLeaves).toBe('got_it');
    await right.unmount();
    await show(<Card c={quiz(1)} picked={2} />);
    expect(mockTopLeaves).toBe('hard');
  });
});

describe('113 in the round: the way is only the animation, what is saved does not change', () => {
  test('a right answer goes on by itself, to the right; the answer is saved once, as before', async () => {
    setRound([later(1), card(2)]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 't1' }));
    await waitFor(() => expect(getRound().index).toBe(1), { timeout: 1500 });
    expect((await moved()).x).toBeGreaterThan(0);
    expect(mockApi.answerCheck).toHaveBeenCalledTimes(1);
    expect(mockApi.answerCheck).toHaveBeenCalledWith('k1', 0);
    expect(mockApi.swipeCard).not.toHaveBeenCalled();
  });

  test('a wrong answer: the right answer shows first, then a tap sends the card to the left', async () => {
    mockApi.answerCheck.mockResolvedValue({ correct: false, stage: 1 });
    setRound([later(1), card(2)]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'x' }));
    expect(getRound().index).toBe(0); // it stays, so the right answer can be read
    expect(screen.getByTestId('check-right-0')).toBeOnTheScreen();
    expect(screen.getByTestId('check-wrong-1')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Go on' }));
    expect(getRound().index).toBe(1);
    expect((await moved()).x).toBeLessThan(0);
    expect(mockApi.answerCheck).toHaveBeenCalledTimes(1);
    expect(mockApi.answerCheck).toHaveBeenCalledWith('k1', 1);
    expect(mockApi.swipeCard).not.toHaveBeenCalled();
  });

  test('a wrong answer left alone goes on by itself too, to the left', async () => {
    mockApi.answerCheck.mockResolvedValue({ correct: false, stage: 1 });
    setRound([later(1), card(2)]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'x' }));
    await waitFor(() => expect(getRound().index).toBe(1), { timeout: 2500 });
    expect((await moved()).x).toBeLessThan(0);
  });

  test('a swipe to the right after a wrong answer only goes on: nothing more is saved', async () => {
    mockApi.answerCheck.mockResolvedValue({ correct: false, stage: 1 });
    setRound([later(1), card(2)]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'x' }));
    expect(mockTopLeaves).toBe('hard'); // the card flies left, whatever way the finger went
    await act(async () => mockSwipeTop('got_it'));
    expect(getRound().index).toBe(1);
    expect(mockApi.answerCheck).toHaveBeenCalledTimes(1);
    expect(mockApi.answerCheck).toHaveBeenCalledWith('k1', 1);
    expect(mockApi.swipeCard).not.toHaveBeenCalled();
  });

  test('Spell it: a right word is saved as before and leaves to the right', async () => {
    setRound([later(1, 'spell'), card(2)]);
    await render(<RoundScreen />);
    const tiles = spellTiles('w1');
    for (const letter of spellGroups('w1')) await fireEvent.press(screen.getByTestId(`spell-tile-${tiles.indexOf(letter)}`));
    await waitFor(() => expect(getRound().index).toBe(1), { timeout: 2000 });
    expect((await moved()).x).toBeGreaterThan(0);
    expect(mockApi.answerCheck).toHaveBeenCalledTimes(1);
    expect(mockApi.answerCheck).toHaveBeenCalledWith('k1', 0, 'w1');
  });

  test('Make a sentence: a poor sentence is saved as before, waits for the learner, then leaves to the left', async () => {
    mockApi.answerCheck.mockResolvedValue({ correct: false, stage: 1, feedback: { good: false, verdict: 'Next time, use the word 🙂', fix: null, tip: null } });
    setRound([later(1, 'sentence'), card(2)]);
    await render(<RoundScreen />);
    await fireEvent.changeText(screen.getByLabelText('Message'), 'I like tea.');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(screen.getByTestId('sentence-feedback')).toBeOnTheScreen());
    expect(getRound().index).toBe(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Go on' }));
    expect(getRound().index).toBe(1);
    expect((await moved()).x).toBeLessThan(0);
    expect(mockApi.answerCheck).toHaveBeenCalledTimes(1);
    expect(mockApi.answerCheck).toHaveBeenCalledWith('k1', 0, 'I like tea.');
  });

  test('Make a sentence: a good sentence leaves to the right', async () => {
    mockApi.answerCheck.mockResolvedValue({ correct: true, stage: 3, feedback: { good: true, verdict: 'Great! 👍', fix: null, tip: null } });
    setRound([later(1, 'sentence'), card(2)]);
    await render(<RoundScreen />);
    await fireEvent.changeText(screen.getByLabelText('Message'), 'I like w1 a lot.');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(screen.getByTestId('sentence-feedback')).toBeOnTheScreen());
    await fireEvent.press(screen.getByRole('button', { name: 'Go on' }));
    expect((await moved()).x).toBeGreaterThan(0);
    expect(mockApi.answerCheck).toHaveBeenCalledWith('k1', 0, 'I like w1 a lot.');
  });

  test('a skip is still a skip: it is saved with no answer', async () => {
    setRound([later(1), card(2)]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    expect(getRound().index).toBe(1);
    expect((await moved()).y).toBeLessThan(0);
    expect(mockApi.answerCheck).toHaveBeenCalledTimes(1);
    expect(mockApi.answerCheck).toHaveBeenCalledWith('k1', null);
  });
});
