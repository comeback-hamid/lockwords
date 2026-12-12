import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { play } from '@/feel/sounds';
import { Confetti, makeRain, partyMs, RoundConfetti } from '@/review/confetti';
import { DayCounts, daySides } from '@/review/day-counts';
import { RoundCard } from '@/review/round-card';
import { dayNumbers } from '@/review/round-end';
import type { RoundEnd } from '@/review/round-store';

// Build 12 feedback (Hamid, 2026-12-09), the celebration items:
// 96: the end of the day shows the words planted and the words watered, big; a side with nothing is left out, never a 0.
// 91: confetti always comes with a sound. 97: the streak has moving confetti and a 1 to 2 second sound.
jest.mock('@/feel/sounds', () => ({ play: jest.fn(), prepareSounds: jest.fn() }));
jest.mock('@/auth/boot', () => ({ api: {} }));

const show = (el: ReactElement) => render(<GestureHandlerRootView>{el}</GestureHandlerRootView>);
const end = (over: Partial<RoundEnd> = {}): RoundEnd => ({ counts: { newWords: 7, reviewed: 12, practiceRight: 0, practiceTotal: 0 }, kind: 'more', streakDays: null, big: false, bigStreak: false, practiceLine: false, celebrated: false, ...over });
const sound = jest.mocked(play);
beforeEach(() => sound.mockClear());

describe('96: planted and watered at the end of the day', () => {
  test('only the sides that happened', () => {
    expect(daySides({ planted: 5, watered: 12 })).toEqual(['planted', 'watered']);
    expect(daySides({ planted: 0, watered: 12 })).toEqual(['watered']);
    expect(daySides({ planted: 5, watered: 0 })).toEqual(['planted']);
    expect(daySides({ planted: 0, watered: 0 })).toEqual([]);
  });

  // Item 127 (Hamid, 2026-12-09): the water was a big drop (it was a watering can). b20 (Hamid, 2026-12-12: "only the
  // 2.2 animations"): planted plays the 2.2 plant clip, watered the sprout's water clip, at 96 pt. Replaces the drop.
  test('both: the 2.2 planting with its number and "planted", the 2.2 watered sprout with its number and "watered"', async () => {
    await show(<DayCounts planted={5} watered={12} />);
    expect(screen.getByTestId('day-seed-clip-plant', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('day-sprout-clip-water-sprout', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('day-sprout', { includeHiddenElements: true }).props.style).toMatchObject({ width: 96 });
    expect(screen.getByTestId('day-planted-count', { includeHiddenElements: true })).toHaveTextContent('5');
    expect(screen.getByTestId('day-watered-count', { includeHiddenElements: true })).toHaveTextContent('12');
    expect(screen.getByLabelText('5 planted. 12 watered. Come back tomorrow. Your seeds sprout when you remember them.')).toBeOnTheScreen();
  });

  test('nothing planted: only the watered side, and no 0 anywhere', async () => {
    await show(<DayCounts planted={0} watered={3} />);
    expect(screen.queryByTestId('day-planted', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('day-watered-count', { includeHiddenElements: true })).toHaveTextContent('3');
    expect(screen.queryByText('0', { includeHiddenElements: true })).toBeNull();
  });

  test('nothing at all: nothing is drawn', async () => {
    await show(<DayCounts planted={0} watered={0} />);
    expect(screen.queryByTestId('day-counts')).toBeNull();
  });

  test("an older server has no numbers: the app shows none (never a made-up 0)", () => {
    expect(dayNumbers({ planted: 4, watered: 9 })).toEqual({ planted: 4, watered: 9 });
    expect(dayNumbers({})).toBeNull();
    expect(dayNumbers(null)).toBeNull();
  });

  test("the day's last round card shows the day's numbers, big", async () => {
    await show(<RoundCard end={end({ kind: 'allDone', today: { planted: 10, watered: 0 } })} onGoOn={jest.fn()} />);
    expect(screen.getByText('All done for today.')).toBeOnTheScreen();
    expect(screen.getByTestId('day-planted-count', { includeHiddenElements: true })).toHaveTextContent('10');
    expect(screen.queryByTestId('day-watered', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('round-counts', { includeHiddenElements: true })).toBeNull();
  });

  test('a round card between rounds leaves out a side with 0', async () => {
    await show(<RoundCard end={end({ counts: { newWords: 0, reviewed: 8, practiceRight: 0, practiceTotal: 0 } })} onGoOn={jest.fn()} />);
    expect(screen.queryByTestId('day-planted', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('day-watered', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText('0', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByRole('button').props.accessibilityLabel).toBe('Great job!. 8 watered. Next round');
  });

  // Item 127 (Hamid, 2026-12-09) took Kai's line about the seeds off the round card (#327 had put it there): the
  // card shows the two numbers, big. The line stays on the "All done for today" screen (`DayCounts`, above).
  test('a round card between rounds has no line about the seeds, with or without planted words', async () => {
    const view = await show(<RoundCard end={end({ counts: { newWords: 5, reviewed: 3, practiceRight: 0, practiceTotal: 0 } })} onGoOn={jest.fn()} />);
    expect(screen.queryByText('Come back tomorrow. Your seeds sprout when you remember them.', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('day-planted-count', { includeHiddenElements: true })).toHaveTextContent('5');
    await view.unmount();
    await show(<RoundCard end={end({ counts: { newWords: 0, reviewed: 8, practiceRight: 0, practiceTotal: 0 } })} onGoOn={jest.fn()} />);
    expect(screen.queryByTestId('day-seeds-line', { includeHiddenElements: true })).toBeNull();
  });
});

describe('91, 97: confetti always has its sound', () => {
  test('a right answer: the burst plays the bright sound', async () => {
    await render(<Confetti />);
    expect(sound.mock.calls).toEqual([['right']]);
  });

  test.each(['round', 'big', 'streak'] as const)('the %s confetti plays the %s sound', async (kind) => {
    await render(<RoundConfetti kind={kind} />);
    expect(sound.mock.calls).toEqual([[kind]]);
    expect(screen.getByTestId(kind === 'round' ? 'round-confetti' : `round-confetti-${kind}`, { includeHiddenElements: true })).toBeTruthy();
  });

  test('the streak confetti is the longest and has the most pieces, in two waves', () => {
    expect(partyMs('streak')).toBeGreaterThan(partyMs('big'));
    expect(partyMs('streak')).toBeGreaterThanOrEqual(2000);
    const rain = makeRain(() => 0, 140, 2);
    expect(rain).toHaveLength(140);
    expect(new Set(rain.map((p) => p.delay)).size).toBe(2); // two starts: the second wave comes after the first
  });
});
