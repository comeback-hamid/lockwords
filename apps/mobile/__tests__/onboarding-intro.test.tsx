import { act, fireEvent, render, screen } from '@testing-library/react-native';

import ExamScreen from '@/app/onboarding/exam';
import GoalScreen from '@/app/onboarding/goal';
import CardsScreen from '@/app/onboarding/cards';
import WordsADayScreen from '@/app/onboarding/words-a-day';
import { api } from '@/auth/boot';
import { getAnswers, resetAnswers, setAnswers } from '@/onboarding/store';
import { SwipeDemo } from '@/onboarding/swipe-demo';

// V2 onboarding before the chat: the four intro cards (O0a to O0d; V3: after the welcome, the plants card is card 4), Which exam? (O8c) and the words a day (O9).
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { saveProfile: jest.fn() } }));
jest.mock('@/review/speech-language', () => ({ saveSpeechLanguage: jest.fn(async () => {}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const button = (name: string) => screen.getByRole('button', { name });
const isOff = (el: ReturnType<typeof button>) => el.props.accessibilityState?.disabled === true;

beforeEach(() => {
  jest.clearAllMocks();
  resetAnswers();
});

describe('the intro cards', () => {
  const all = { includeHiddenElements: true };
  // V3 batch 2 (Hamid's yes, 2026-12-08): the welcome screen (O0a) comes first; "Let's start" opens the cards.
  const renderCards = async () => {
    await render(<CardsScreen />); // b20: the intro cards have their own page after the language pages
  };
  test('four cards in the order of the product doc, with one dot lit', async () => {
    await renderCards();
    for (const title of ['Your words,\non your lock screen.', 'Decks made\nfor you.', 'Review by swiping.', 'Words grow\nlike plants.']) expect(screen.getByText(title, all)).toBeTruthy();
    expect(screen.getAllByTestId('intro-dot-on')).toHaveLength(1);
    expect(screen.getAllByTestId('intro-dot')).toHaveLength(3);
    expect(screen.getByLabelText('Page 1 of 4')).toBeOnTheScreen();
  });

  test('Next goes card by card; the last button is Get started and opens the level page (b20)', async () => {
    await renderCards();
    for (const page of [2, 3, 4]) {
      await fireEvent.press(button('Next'));
      expect(screen.getByLabelText(`Page ${page} of 4`)).toBeOnTheScreen();
    }
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    await fireEvent.press(button('Get started'));
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/level'); // b20: the cards come after the language pages
  });

  test('a swipe moves the dots too', async () => {
    await renderCards();
    const cards = screen.getByTestId('intro-cards');
    await fireEvent(cards, 'layout', { nativeEvent: { layout: { width: 393, height: 600 } } });
    await fireEvent(cards, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 393 * 2, y: 0 } } });
    expect(screen.getByLabelText('Page 3 of 4')).toBeOnTheScreen();
    expect(button('Next')).toBeOnTheScreen();
    await fireEvent(cards, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 393 * 3, y: 0 } } });
    expect(button('Get started')).toBeOnTheScreen();
  });

  test('card 1 (V2 card 2): the lock screen word; a learner who comes back sees their own language', async () => {
    await renderCards();
    expect(screen.getByText('the bill', all)).toBeTruthy();
    await act(async () => setAnswers({ learning: { code: 'fr', name: 'French' }, speaks: { code: 'en', name: 'English' } }));
    expect(screen.getByText('l’addition', all)).toBeTruthy();
  });

  test('card 2 (V2 card 3) shows a small plan: the band and three decks', async () => {
    await renderCards();
    expect(screen.getByText('Your next 1,000 words', all)).toBeTruthy();
    for (const deck of ['Meetings at work', 'Eating out', 'Your trip to Toronto']) expect(screen.getAllByText(deck, all).length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('intro-deck-picture', all)).toHaveLength(3); // each deck row has its drawing, as in Figma O0c
  });

  test('card 4: the moving card has both stamps with their lines', async () => {
    await render(<SwipeDemo />);
    expect(screen.getByLabelText('A word card swipes right for Got it and left for Hard')).toBeOnTheScreen();
    for (const text of ['GOT IT', 'LESS REVIEW', 'HARD', 'MORE REVIEW · ON YOUR LOCK SCREEN', 'tip']) expect(screen.getByText(text, all)).toBeTruthy();
    expect(screen.getByTestId('demo-card-picture', all)).toBeTruthy(); // the card's own drawing (Figma O0d), not an icon
  });
});

describe('O8 Goal → O8c Which exam?', () => {
  test('"Pass an exam" leads to Which exam?', async () => {
    await render(<GoalScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Pass an exam' }));
    await fireEvent.press(button('Continue'));
    expect(getAnswers().goal).toBe('exam');
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/exam');
  });

  test('five exams; one must be picked; then the words a day', async () => {
    await render(<ExamScreen />);
    expect(screen.getByRole('header', { name: 'Which exam?' })).toBeOnTheScreen();
    for (const name of ['IELTS', 'TOEFL', 'GRE', 'Cambridge (FCE, CAE)', 'Other']) expect(screen.getByRole('radio', { name })).toBeOnTheScreen();
    expect(isOff(button('Continue'))).toBe(true);
    await fireEvent.press(screen.getByRole('radio', { name: 'TOEFL' }));
    await fireEvent.press(button('Continue'));
    expect(getAnswers().exam).toBe('toefl');
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/words-a-day');
  });
});

describe('O9 How many new words a day?', () => {
  const answers = () => setAnswers({ learning: { code: 'en', name: 'English' }, speaks: { code: 'es', name: 'Spanish' }, level: 'intermediate', goal: 'work' });

  test('5, 10 or 15, with 10 picked; the note says it can be changed', async () => {
    answers();
    await render(<WordsADayScreen />);
    expect(screen.getByRole('header', { name: 'How many new words a day?' })).toBeOnTheScreen();
    expect(screen.getByText('9/10')).toBeOnTheScreen();
    for (const name of ['5 words', '10 words', '15 words']) expect(screen.getByRole('radio', { name })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: '10 words' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByText('You can change this later in Profile.')).toBeOnTheScreen();
  });

  test('Continue saves the whole profile (no interests, the words a day), then the Kai chat', async () => {
    answers();
    mockApi.saveProfile.mockImplementation(async (p) => p);
    await render(<WordsADayScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: '15 words' }));
    await fireEvent.press(button('Continue'));
    expect(mockApi.saveProfile).toHaveBeenCalledWith(expect.objectContaining({ learningLanguage: 'en', goal: 'work', interests: [], wordsPerDay: 15, exam: null }));
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/kai');
  });

  test('save fails: stays here with a message, and Continue tries again', async () => {
    answers();
    mockApi.saveProfile.mockRejectedValueOnce(new Error('down')).mockImplementation(async (p) => p);
    await render(<WordsADayScreen />);
    await fireEvent.press(button('Continue'));
    expect(screen.getByText('Could not save. Try again.')).toBeOnTheScreen();
    expect(mockRouter.push).not.toHaveBeenCalled();
    await fireEvent.press(button('Continue'));
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/kai');
  });
});
