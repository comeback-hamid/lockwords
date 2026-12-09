import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { itemsLeft } from "../test-utils/round";

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import { getRound, setRound } from '@/review/round-store';
import { resetReviewRules } from '@/review/rules';
import { resetSaves } from '@/review/saver';
import type { QuickCheck, RoundItem } from '@/review/types';

// V2 Review (docs/product.md 7.2 "V2 changes"; Figma A3 to A5c, PR1 to PR3): the new swipe names, the Undo button,
// "Make a sentence", and quick checks inside the round.
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const card = (i: number, word: string): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Your job interview', word, translation: `t${i}`, example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true });
const asCard = (c: ReviewCard): RoundItem => ({ kind: 'card', card: c });
const gap: QuickCheck = { id: 'q1', cardId: 'c9', type: 'gap', prompt: 'I will ______ with the client after the meeting.', options: ['follow up', 'give up'], answer: 0, optionsIn: 'target' };
const meaning: QuickCheck = { id: 'q2', cardId: 'c8', type: 'meaning', prompt: 'What does it mean?', word: 'deadline', options: ['fecha límite', 'reunión', 'sueldo'], answer: 0, optionsIn: 'native' };
// A check item carries its word's card (for a skip).
const asCheck = (check: QuickCheck, word = 'follow up'): RoundItem => ({ kind: 'check', check, card: card(9, word) });
const saved = (over: object = {}) => ({ id: 'c1', stage: 2, known: false, hard: false, backInDays: 3, again: false, ...over });
const hidden = { includeHiddenElements: true };
const next = (text: string) => waitFor(() => expect(screen.getByText(text)).toBeOnTheScreen(), { timeout: 3000 });

beforeEach(() => {
  jest.clearAllMocks();
  resetReviewRules();
  resetSaves();
  mockApi.fetchReviewRules.mockResolvedValue({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] });
  mockApi.swipeCard.mockResolvedValue(saved());
  mockApi.answerCheck.mockResolvedValue({ correct: true, stage: 3 });
});

describe('swipes', () => {
  beforeEach(() => setRound([card(1, 'leave a tip'), card(2, 'the bill'), card(3, 'order')]));

  test('the hint row says Hard, Too easy, Got it, and each sends its V2 name', async () => {
    await render(<RoundScreen />);
    expect(screen.queryByRole('button', { name: 'Easy' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Know it' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    await next('the bill');
    await fireEvent.press(screen.getByRole('button', { name: 'Hard' }));
    await next('order');
    await fireEvent.press(screen.getByRole('button', { name: 'Too easy' }));
    await waitFor(() => expect(mockApi.swipeCard).toHaveBeenCalledTimes(3));
    expect(mockApi.swipeCard.mock.calls.map((c) => c.slice(0, 2))).toEqual([['c1', 'got_it'], ['c2', 'hard'], ['c3', 'too_easy']]);
  });

  // Round 3, part E: GOT IT says LESS REVIEW, never the days (they change with the server's spaced repetition).
  test('the stamps: GOT IT with LESS REVIEW, HARD, TOO EASY with its note', async () => {
    await render(<RoundScreen />);
    expect(within(screen.getByTestId('stamp-got-it', hidden)).getByText('GOT IT', hidden)).toBeTruthy();
    expect(within(screen.getByTestId('stamp-got-it', hidden)).getByText('LESS REVIEW', hidden)).toBeTruthy();
    expect(screen.getByText('GOES TO YOUR LOCK SCREEN', hidden)).toBeTruthy();
    expect(within(screen.getByTestId('stamp-too-easy', hidden)).getByText('TOO EASY', hidden)).toBeTruthy();
    expect(screen.getByText('A HARDER WORD COMES', hidden)).toBeTruthy();
    expect(screen.queryByText('KNOW IT', hidden)).toBeNull();
    expect(screen.queryByText('WON’T SHOW AGAIN', hidden)).toBeNull();
  });

  // Walkthrough 2026-12-08 (#2): after a swipe up the card just left; a learner may not know it worked. Figma V3 has no
  // frame for it (only the TOO EASY stamp during the swipe), so a short note shows for about 2 s.
  test('Too easy shows a short note that it worked, and only Too easy', async () => {
    jest.useFakeTimers();
    try {
      await render(<RoundScreen />);
      await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
      expect(screen.queryByTestId('too-easy-note')).toBeNull();
      await fireEvent.press(screen.getByRole('button', { name: 'Too easy' }));
      expect(screen.getByTestId('too-easy-note')).toHaveTextContent('Too easy: a harder word takes its place.');
      await act(async () => void jest.advanceTimersByTime(2100));
      expect(screen.queryByTestId('too-easy-note')).toBeNull();
      await fireEvent.press(screen.getByRole('button', { name: 'Hard' }));
      expect(screen.queryByTestId('too-easy-note')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  test('Undo takes the Too easy note away with the swipe', async () => {
    mockApi.undoSwipe.mockResolvedValue(card(1, 'leave a tip'));
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Too easy' }));
    expect(screen.getByTestId('too-easy-note')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.queryByTestId('too-easy-note')).toBeNull());
  });

  test('GOT IT shows no days, also when the server has review numbers', async () => {
    mockApi.fetchReviewRules.mockResolvedValue({ gotItBackInDays: [5, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] });
    await render(<RoundScreen />);
    expect(screen.queryByText(/BACK IN/, hidden)).toBeNull();
  });

  // V3 batch 1 (Hamid's yes, 2026-12-08): the round Kai button ("Make a sentence with Kai") replaces the button.
  test('the card back has the round Kai button, not "Make a sentence" or "Use it"', async () => {
    await render(<RoundScreen inTab />);
    await fireEvent.press(screen.getByTestId('review-card'));
    expect(screen.getByRole('button', { name: 'Make a sentence with Kai' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Make a sentence' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Use it' })).toBeNull();
  });

  test('Undo is a button that shows after a swipe and brings the card back', async () => {
    mockApi.undoSwipe.mockResolvedValue(card(1, 'leave a tip'));
    await render(<RoundScreen />);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(itemsLeft()).toBe(2), { timeout: 3000 });
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(itemsLeft()).toBe(3), { timeout: 3000 });
    expect(screen.getByText('leave a tip')).toBeOnTheScreen();
  });
});

describe('quick checks', () => {
  test('fill the gap: the sentence with a blank, two options, no word card parts, no hint row', async () => {
    setRound([asCheck(gap), asCard(card(2, 'the bill'))]);
    await render(<RoundScreen />);
    expect(screen.getByText('QUICK CHECK')).toBeOnTheScreen();
    expect(screen.getByText('FILL THE GAP')).toBeOnTheScreen();
    expect(screen.getByText('I will ______ with the client after the meeting.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'follow up' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'give up' })).toBeOnTheScreen();
    expect(itemsLeft()).toBe(2); // round 3, part D: the check counts as one item, the card as one more
    expect(screen.queryByTestId('card-picture')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Got it' })).toBeNull();
    expect(screen.getByText('Swipe to skip')).toBeOnTheScreen(); // V3 batch 3: quiet text (Hamid's yes, 2026-12-08)
  });

  test('pick the meaning: the word, the question and three options', async () => {
    setRound([asCheck(meaning), asCard(card(2, 'the bill'))]);
    await render(<RoundScreen />);
    expect(screen.getByText('PICK THE MEANING')).toBeOnTheScreen();
    expect(screen.getByText('deadline')).toBeOnTheScreen();
    expect(screen.getByText('What does it mean?')).toBeOnTheScreen();
    expect(screen.getAllByRole('button').filter((b) => ['fecha límite', 'reunión', 'sueldo'].includes(b.props.accessibilityLabel))).toHaveLength(3);
  });

  test('pick the meaning: the server sends the word as the prompt, so the app asks "What does it mean?" itself', async () => {
    setRound([asCheck({ ...meaning, prompt: 'deadline' }), asCard(card(2, 'the bill'))]);
    await render(<RoundScreen />);
    expect(screen.getAllByText('deadline')).toHaveLength(1);
    expect(screen.getByText('What does it mean?')).toBeOnTheScreen();
  });

  test('a right answer: marked right and sent to the server', async () => {
    setRound([asCheck(gap), asCard(card(2, 'the bill'))]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'follow up' }));
    expect(screen.getByTestId('check-option-0').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('check-right-0')).toBeOnTheScreen();
    expect(screen.queryByTestId('check-wrong-1')).toBeNull();
    expect(screen.getByText('Swipe to go on')).toBeOnTheScreen(); // a tap or a swipe goes on sooner (build 12, item 103)
    expect(screen.getByText('I will follow up with the client after the meeting.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull(); // no Undo while the answer still shows
    await waitFor(() => expect(mockApi.answerCheck).toHaveBeenCalledWith('q1', 0));
    expect(mockApi.swipeCard).not.toHaveBeenCalled();
  });

  // Build 12 (Hamid, 2026-12-09, item 103; it was "a right answer waits for the learner"): the result stays about
  // 1 second, then the next item comes by itself. A tap goes on sooner.
  test('after a right answer the check stays about a second, then goes on by itself', async () => {
    setRound([asCheck(gap), asCard(card(2, 'the bill'))]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'follow up' }));
    await act(async () => void (await new Promise((r) => setTimeout(r, 600))));
    expect(getRound().index).toBe(0); // still on the check
    await next('the bill');
    expect(itemsLeft()).toBe(1);
    expect(mockApi.swipeCard).not.toHaveBeenCalled();
  });

  test('a wrong answer: the picked one wrong, the right one right, and a tap goes on', async () => {
    setRound([asCheck(gap), asCard(card(2, 'the bill'))]);
    mockApi.answerCheck.mockResolvedValue({ correct: false, stage: 1 });
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'give up' }));
    expect(screen.getByTestId('check-wrong-1')).toBeOnTheScreen();
    expect(screen.getByTestId('check-right-0')).toBeOnTheScreen();
    expect(screen.getByText('Swipe to go on')).toBeOnTheScreen();
    await waitFor(() => expect(mockApi.answerCheck).toHaveBeenCalledWith('q1', 1));
    // It stays a little longer than a right answer (1.5 s): the learner reads the right answer first.
    await act(async () => void (await new Promise((r) => setTimeout(r, 1100))));
    expect(getRound().index).toBe(0); // still on the check
    expect(screen.getByTestId('check-option-0').props.accessibilityState).toMatchObject({ disabled: true }); // no second answer
    await fireEvent.press(screen.getByRole('button', { name: 'Go on' }));
    await next('the bill');
    expect(mockApi.answerCheck).toHaveBeenCalledTimes(1);
  });

  test('before an answer the options can be pressed: the card around them is not marked disabled (found by the web test)', async () => {
    setRound([asCheck(gap), asCard(card(2, 'the bill'))]);
    await render(<RoundScreen />);
    // In a browser a disabled card turns every option in it off for screen readers and test tools.
    expect(screen.getByRole('button', { name: 'give up' })).toBeEnabled();
  });

  test('after a wrong answer a tap on the card goes on too', async () => {
    setRound([asCheck(gap), asCard(card(2, 'the bill'))]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'give up' }));
    await fireEvent.press(screen.getByTestId('quick-check'));
    await next('the bill');
    expect(mockApi.answerCheck).toHaveBeenCalledTimes(1);
  });

  test('a skip: sent with no choice; the word takes its place as a normal card; Undo is not offered for it', async () => {
    setRound([asCheck(gap), asCard(card(2, 'the bill'))]);
    mockApi.answerCheck.mockResolvedValue({ stage: 2 });
    await render(<RoundScreen />);
    expect(screen.getByText('SKIP', hidden)).toBeTruthy();
    expect(screen.getByText('NOTHING CHANGES', hidden)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(screen.getByTestId('card-front')).toBeOnTheScreen());
    expect(screen.getByLabelText('follow up')).toBeOnTheScreen();
    expect(itemsLeft()).toBe(2);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Got it' })).toBeOnTheScreen();
    await waitFor(() => expect(mockApi.answerCheck).toHaveBeenCalledWith('q1', null));
  });

  test('a skipped check whose word was already swiped in this round (the first round) just leaves', async () => {
    setRound([asCard(card(9, 'follow up')), asCheck(gap), asCard(card(2, 'the bill'))]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    await next('FILL THE GAP');
    await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    await next('the bill');
    expect(itemsLeft()).toBe(1);
  });

  // Round 2 (docs/v2/round-2.md, part 6): a next round tests the words of the round before.
  test('a practice check looks like every quick check', async () => {
    setRound([{ ...asCheck(gap), practice: true }, asCard(card(2, 'the bill'))]);
    await render(<RoundScreen />);
    expect(screen.getByText('FILL THE GAP')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'follow up' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Skip' })).toBeOnTheScreen();
    expect(screen.queryByText(/practice/i)).toBeNull();
  });

  test('a skipped practice check just leaves: its word does not come back as a card', async () => {
    setRound([{ ...asCheck(gap), practice: true }, asCard(card(2, 'the bill'))]);
    mockApi.answerCheck.mockResolvedValue({ stage: 2 });
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    await next('the bill');
    expect(screen.queryByLabelText('follow up')).toBeNull();
    expect(getRound().items.filter((i) => i.kind === 'card')).toHaveLength(1);
    expect(itemsLeft()).toBe(1);
    await waitFor(() => expect(mockApi.answerCheck).toHaveBeenCalledWith('q1', null));
  });

  test('an answered practice check goes on like every check, and Undo takes it back', async () => {
    setRound([{ ...asCheck(gap), practice: true }, asCard(card(2, 'the bill'))]);
    mockApi.undoSwipe.mockResolvedValue(undefined as never);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'follow up' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Go on' })); // V3 batch 0: a right answer waits
    await next('the bill');
    expect(mockApi.answerCheck).toHaveBeenCalledWith('q1', 0);
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    await next('FILL THE GAP');
  });

  test('Undo takes back a quick-check answer: the same check again, nothing marked', async () => {
    setRound([asCheck(gap), asCard(card(2, 'the bill'))]);
    mockApi.undoSwipe.mockResolvedValue(undefined as never);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'follow up' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Go on' })); // V3 batch 0: a right answer waits
    await next('the bill');
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    await next('FILL THE GAP');
    expect(mockApi.undoSwipe).toHaveBeenCalledTimes(1);
    expect(screen.getByText('I will ______ with the client after the meeting.')).toBeOnTheScreen();
    expect(screen.queryByTestId('check-right-0')).toBeNull();
    expect(getRound().index).toBe(0);
  });

  test('an answer that cannot be saved puts the check back', async () => {
    setRound([asCheck(gap), asCard(card(2, 'the bill'))]);
    mockApi.answerCheck.mockRejectedValue(new Error('down'));
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'follow up' }));
    await next('Could not save. Try again.');
    expect(getRound().index).toBe(0);
    expect(screen.getByText('FILL THE GAP')).toBeOnTheScreen();
    expect(screen.queryByTestId('check-right-0')).toBeNull(); // it can be answered again
  });

  test('the round ends after a last item that is a check', async () => {
    const onDone = jest.fn();
    setRound([asCheck(gap)]);
    await render(<RoundScreen inTab onDone={onDone} />);
    await fireEvent.press(screen.getByRole('button', { name: 'follow up' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Go on' })); // V3 batch 0: a right answer waits
    await waitFor(() => expect(onDone).toHaveBeenCalled(), { timeout: 3000 });
  });
});
