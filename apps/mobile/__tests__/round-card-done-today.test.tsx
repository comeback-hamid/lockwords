import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { RoundCard } from '@/review/round-card';
import type { RoundEnd } from '@/review/round-store';

// UX review 2026-12-07, #9: after today's new words, nothing said the learner was done for the day; the rounds just
// went on with practice. The round card that used up today's new words now says so, with a button to stop.
const show = (el: ReactElement) => render(<GestureHandlerRootView>{el}</GestureHandlerRootView>);
const end = (over: Partial<RoundEnd> = {}): RoundEnd => ({ counts: { newWords: 10, reviewed: 0, practiceRight: 0, practiceTotal: 0 }, kind: 'more', streakDays: null, big: false, bigStreak: false, practiceLine: true, celebrated: false, ...over });

test("today's new words are used up: Done for today, a line, a button to Decks, and the swipe still goes on", async () => {
  const onDone = jest.fn();
  const onGoOn = jest.fn();
  await show(<RoundCard end={end()} onGoOn={onGoOn} onDone={onDone} />);
  // V3 batch 3 (Figma RC; Hamid's yes, 2026-12-08): the title is "Great job!" and "Swipe to practice more" is drawn by
  // the round screen under the card.
  expect(screen.getByRole('header', { name: 'Great job!' })).toBeOnTheScreen();
  expect(screen.getByText('You learned all your new words for today. Practice more if you like.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Done for today' }));
  expect(onDone).toHaveBeenCalledTimes(1);
  expect(onGoOn).not.toHaveBeenCalled();
});

test('any other round card: Great job, no Done for today button, no practice line', async () => {
  await show(<RoundCard end={end({ practiceLine: false })} onGoOn={jest.fn()} onDone={jest.fn()} />);
  expect(screen.getByRole('header', { name: 'Great job!' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Done for today' })).toBeNull();
  expect(screen.queryByText('You learned all your new words for today. Practice more if you like.')).toBeNull();
});
