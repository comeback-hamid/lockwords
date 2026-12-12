import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import IntroScreen from '@/app/onboarding/intro';
import { GrowStory, STEP_MS } from '@/onboarding/grow-story';
import { resetAnswers } from '@/onboarding/store';

// Intro card 4, "Words grow like plants" (Hamid, 2026-12-12): a seed drops into a pot, then sun and water on day 1,
// day 3, 1 week and 1 month make it grow, until it stays in the mind. Every line is an app text, so it is translated.
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));

const all = { includeHiddenElements: true };
const LINES = ['You learn a word: a seed goes in.', 'Day 1: a review waters it.', 'Day 3: sun and water again.', '1 week: it keeps growing.', '1 month: one more drink.', 'Now it stays in your mind.'];
const caption = () => screen.getByTestId('grow-caption', all).props.children;
const stage = () => screen.getByTestId('grow-plant', all).props.accessibilityHint;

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
  expect(stage()).toBe('5');
  await act(async () => jest.advanceTimersByTime(20_000));
  expect(caption()).toBe(LINES[5]); // no loop: test tools and the battery want a still screen
});

test('a step grows the plant only after the sun and the water', async () => {
  await render(<GrowStory active />);
  expect(screen.getByTestId('grow-seed', all)).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(STEP_MS[0]!));
  expect(caption()).toBe(LINES[1]);
  expect(screen.getByTestId('grow-sun', all)).toBeTruthy();
  expect(screen.getByTestId('grow-can', all)).toBeTruthy();
  expect(stage()).toBe('0'); // still the seed while the water falls
  await act(async () => jest.advanceTimersByTime(STEP_MS[1]! - 1));
  expect(stage()).toBe('1');
});

test('the row under the pot lights the stage of the story', async () => {
  await render(<GrowStory active />);
  const lit = () => screen.getAllByTestId('intro-plant-time', all).findIndex((el) => el.props.accessibilityState?.selected);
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
  expect(stage()).toBe('5');
});

test('intro card 4 shows the story on top', async () => {
  await render(<IntroScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Let’s start' }));
  expect(screen.getByTestId('grow-scene', all)).toBeTruthy();
  expect(screen.getAllByTestId('intro-plant', all)).toHaveLength(6);
});
