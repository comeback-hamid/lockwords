import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import CardsScreen from '@/app/onboarding/cards';
import { GrowStory, labelLines, STEP_MS } from '@/onboarding/grow-story';
import { resetAnswers } from '@/onboarding/store';

// Intro card 4, "Words grow like plants" (Hamid, 2026-12-12): a seed drops into a pot, then sun and water on day 1,
// day 3, 1 week and 1 month make it grow, until it stays in the mind. Every line is an app text, so it is translated.
// b20-grow-intro (Hamid's design "How a word grows", 2026-12-12): the lines are the design's; the art is its Lottie
// file (__tests__/grow-intro.test.tsx). Replaced here: the six lines' words, "a step grows the plant only after the
// sun and the water" (#364's own drawing), and the plant checks of Reduce Motion and of card 4.
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));

const all = { includeHiddenElements: true };
const LINES = ['A new word starts as a seed.', 'Your first review waters the seed.', 'On day three, new leaves unfold.', 'After a week, a bud appears.', 'A month later, it blooms.', 'Now the word stays with you.'];
const caption = () => screen.getByTestId('grow-caption', all).props.children;
const lit = () => screen.getAllByTestId('intro-plant-time', all).findIndex((el) => el.props.accessibilityState?.selected);

beforeEach(() => {
  resetAnswers();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

test('the story plays once, a line for each stage, and stops on the last one', async () => {
  await render(<GrowStory active />);
  const seen = [caption()];
  for (const ms of STEP_MS) {
    await act(async () => jest.advanceTimersByTime(ms));
    seen.push(caption());
  }
  expect(seen).toEqual(LINES);
  expect(lit()).toBe(5);
  await act(async () => jest.advanceTimersByTime(20_000));
  expect(caption()).toBe(LINES[5]); // no loop: test tools and the battery want a still screen
});

test('the row under the pot lights the stage of the story', async () => {
  await render(<GrowStory active />);
  expect(lit()).toBe(0);
  await act(async () => jest.advanceTimersByTime(STEP_MS[0]! + STEP_MS[1]!));
  expect(lit()).toBe(2);
});

test('a tap plays it again from the seed', async () => {
  await render(<GrowStory active />);
  await act(async () => jest.advanceTimersByTime(STEP_MS.reduce((a, b) => a + b, 0)));
  expect(caption()).toBe(LINES[5]);
  await fireEvent.press(screen.getByTestId('grow-scene', all));
  expect(caption()).toBe(LINES[0]);
});

test('it waits on a hidden card, and starts when the card shows', async () => {
  const view = await render(<GrowStory active={false} />);
  await act(async () => jest.advanceTimersByTime(10_000));
  expect(caption()).toBe(LINES[0]);
  await view.rerender(<GrowStory active />);
  await act(async () => jest.advanceTimersByTime(STEP_MS[0]!));
  expect(caption()).toBe(LINES[1]);
});

test('Reduce Motion: the end of the story, still', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  await render(<GrowStory active />);
  await act(async () => {});
  expect(caption()).toBe(LINES[5]);
  expect(lit()).toBe(5);
});

test('intro card 4 shows the story on top', async () => {
  await render(<CardsScreen />); // b20 (#362): the intro cards have their own page after the language pages
  expect(screen.getByTestId('grow-scene', all)).toBeTruthy();
  expect(screen.getByTestId('grow-art', all)).toBeTruthy();
  expect(screen.getAllByTestId('intro-plant-time', all)).toHaveLength(6);
});

// b20 integrated check (2026-12-12): on the simulator in Spanish the last label read "Dominada / s": iOS broke the
// one word over two lines instead of making it smaller. A label never breaks inside a word: one line for each word
// (two at most), and a word that is too wide shrinks. Scripts with no spaces between words (Chinese, Japanese, Thai)
// may still take two lines, as before.
test('a label of one word stays on one line, so it is never broken inside the word', () => {
  expect(labelLines('Dominadas')).toBe(1);
  expect(labelLines('Gemeistert')).toBe(1);
  expect(labelLines('Palabra nueva')).toBe(2);
  expect(labelLines('1 semana')).toBe(2);
  expect(labelLines('Perkataan baharu')).toBe(2);
  expect(labelLines('已掌握')).toBe(2);
  expect(labelLines('จำแม่นแล้ว')).toBe(2);
  expect(labelLines('マスター')).toBe(2);
});

test('every label of the row takes the lines of its own words', async () => {
  await render(<GrowStory active={false} />);
  const labels = screen.getAllByTestId('intro-plant-time', all);
  expect(labels.map((el) => el.props.numberOfLines)).toEqual([2, 2, 2, 2, 2, 1]); // "New word", "1 day", …, "Mastered"
});
