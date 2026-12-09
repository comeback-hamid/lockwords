import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { RoundCard } from '@/review/round-card';
import type { RoundEnd } from '@/review/round-store';

// UX review 2026-12-07, #9: after today's new words, nothing said the learner was done for the day; the rounds just
// went on with practice. The round card that used up today's new words now says so.
const show = (el: ReactElement) => render(<GestureHandlerRootView>{el}</GestureHandlerRootView>);
const end = (over: Partial<RoundEnd> = {}): RoundEnd => ({ counts: { newWords: 10, reviewed: 0, practiceRight: 0, practiceTotal: 0 }, kind: 'more', streakDays: null, big: false, bigStreak: false, practiceLine: true, celebrated: false, ...over });

// Walkthrough 2026-12-08 (#5): Sara saw a "Done for today" button on the card and "Swipe to practice more" under it:
// two exits. Figma V3 RC (6010:612) has one: the swipe (or a tap) goes on. The line still says the new words are done.
test("today's new words are used up: a line, and one exit (swipe or tap goes on), no Done for today button", async () => {
  const onGoOn = jest.fn();
  await show(<RoundCard end={end()} onGoOn={onGoOn} />);
  expect(screen.getByRole('header', { name: 'Great job!' })).toBeOnTheScreen();
  expect(screen.getByText('You learned all your new words for today. Practice more if you like.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Done for today' })).toBeNull();
  expect(screen.queryByText('Done for today')).toBeNull();
  await fireEvent.press(screen.getByTestId('round-card'));
  expect(onGoOn).toHaveBeenCalledTimes(1);
});

test('any other round card: Great job, no Done for today button, no practice line', async () => {
  await show(<RoundCard end={end({ practiceLine: false })} onGoOn={jest.fn()} />);
  expect(screen.getByRole('header', { name: 'Great job!' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Done for today' })).toBeNull();
  expect(screen.queryByText('You learned all your new words for today. Practice more if you like.')).toBeNull();
});
