import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { RoundCard, roundKai } from '@/review/round-card';
import type { RoundEnd } from '@/review/round-store';

// Figma audit 2026-12-09 (Review area): every round card in Figma V3 (RC 6010:612, RC4a 6010:1167, RC4b 6010:1396,
// S1 6059:2046) has the washi tape strip on its top edge, as the Day 1 card does. Kai shows the day's state:
// "come back soon" holds a word card (the next words are being made), "all done for today" sleeps.
const show = (el: ReactElement) => render(<GestureHandlerRootView>{el}</GestureHandlerRootView>);
const end = (over: Partial<RoundEnd> = {}): RoundEnd => ({ counts: { newWords: 7, reviewed: 12, practiceRight: 0, practiceTotal: 0 }, kind: 'more', streakDays: null, big: false, bigStreak: false, practiceLine: false, celebrated: false, ...over });

test('the round card has the washi tape on its top edge', async () => {
  await show(<RoundCard end={end()} onGoOn={jest.fn()} />);
  expect(screen.getByTestId('round-tape', { includeHiddenElements: true })).toBeTruthy();
});

test('the streak card has the washi tape too', async () => {
  await show(<RoundCard end={end({ streakCard: true, streakDays: 4 } as Partial<RoundEnd>)} onGoOn={jest.fn()} />);
  expect(screen.getByTestId('round-tape', { includeHiddenElements: true })).toBeTruthy();
});

test('Kai: celebrates after a round, holds a card for "come back soon", sleeps when all is done', () => {
  expect(roundKai(end(), true)).toBe('celebrate');
  expect(roundKai(end({ big: true }), true)).toBe('streak');
  expect(roundKai(end({ kind: 'soon' }), false)).toBe('reviewing');
  expect(roundKai(end({ kind: 'allDone' }), false)).toBe('sleeping');
});

// Figma V3 RC (audit 2026-12-09): Kai on the round card is about 180 pt tall (it was 120).
test('Kai on the round card is the Figma size: 180 pt tall', async () => {
  const { kaiSizeFor } = jest.requireActual('@/kai/kai') as typeof import('@/kai/kai');
  await show(<RoundCard end={end()} onGoOn={jest.fn()} />);
  expect(screen.getByTestId('kai-canvas', { includeHiddenElements: true }).props.width).toBe(kaiSizeFor(180));
});
