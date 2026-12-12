import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { DayCounts } from '@/review/day-counts';
import { RoundCard } from '@/review/round-card';
import type { RoundEnd } from '@/review/round-store';

// Build 17 feedback, item 127 (Hamid, 2026-12-09): the round card shows what the round did, big. Under "Great job,
// <name>!": a big seed, a big number under it, a small "planted" under that; a big water drop, a big number, a small
// "watered". Both = side by side; only one = alone, centered; never a 0. Kai's two-line text about the seeds is not on
// this card (it replaces #327's line here).
jest.mock('@/feel/sounds', () => ({ play: jest.fn(), prepareSounds: jest.fn() }));
jest.mock('@/auth/boot', () => ({ api: {} }));

const SEEDS = 'Come back tomorrow. Your seeds sprout when you remember them.';
const hidden = { includeHiddenElements: true } as const;
const show = (el: ReactElement) => render(<GestureHandlerRootView>{el}</GestureHandlerRootView>);
const end = (over: Partial<RoundEnd> = {}): RoundEnd => ({ counts: { newWords: 3, reviewed: 5, practiceRight: 0, practiceTotal: 0 }, kind: 'more', name: 'Hamid', streakDays: null, big: false, bigStreak: false, practiceLine: false, celebrated: false, ...over });
const round = (newWords: number, reviewed: number, over: Partial<RoundEnd> = {}) => end({ counts: { newWords, reviewed, practiceRight: 0, practiceTotal: 0 }, ...over });
// Where a part comes in the drawn tree: a part drawn above another comes first.
const place = (testID: string) => JSON.stringify(screen.toJSON()).indexOf(`"testID":"${testID}"`);
const rowStyle = () => StyleSheet.flatten(screen.getByTestId('day-row', hidden).props.style);

describe('item 127: the round card shows planted and watered, big', () => {
  test('both: the seed side and the drop side, side by side; each is icon, then the number, then the small word', async () => {
    await show(<RoundCard end={round(3, 5)} onGoOn={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'Great job, Hamid!' })).toBeOnTheScreen();
    expect(screen.getByTestId('day-planted-count', hidden)).toHaveTextContent('3');
    expect(screen.getByTestId('day-watered-count', hidden)).toHaveTextContent('5');
    expect(screen.getByTestId('day-planted-label', hidden)).toHaveTextContent('planted');
    expect(screen.getByTestId('day-watered-label', hidden)).toHaveTextContent('watered');
    expect(rowStyle()).toMatchObject({ flexDirection: 'row', justifyContent: 'center' });
    // b20 (Hamid, 2026-12-12, "only the 2.2 animations"): the watered side's picture is the 2.2 sprout being watered
    // (`day-sprout`), not the drop.
    const order = ['day-planted', 'day-seed', 'day-planted-count', 'day-planted-label', 'day-watered', 'day-sprout', 'day-watered-count', 'day-watered-label'].map(place);
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  test('the number is big and the word is small', async () => {
    await show(<RoundCard end={round(3, 5)} onGoOn={jest.fn()} />);
    const size = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID, hidden).props.style).fontSize as number;
    expect(size('day-planted-count')).toBeGreaterThanOrEqual(2 * size('day-planted-label'));
  });

  // b20 (Hamid, 2026-12-12: "only the 2.2 animations, everywhere"; #358's moves and item 127's drop are dropped).
  // Replaces "the water is a drop, not a watering can".
  test('the water is the 2.2 sprout being watered: no drop and no watering can', async () => {
    await show(<RoundCard end={round(0, 5)} onGoOn={jest.fn()} />);
    expect(screen.getByTestId('day-sprout-clip-water-sprout', hidden)).toBeTruthy();
    expect(screen.queryByTestId('day-drop', hidden)).toBeNull();
    expect(screen.queryByTestId('day-can', hidden)).toBeNull();
  });

  test('only planted: that side alone, centered; no watered side and no 0', async () => {
    await show(<RoundCard end={round(3, 0)} onGoOn={jest.fn()} />);
    expect(screen.getByTestId('day-planted-count', hidden)).toHaveTextContent('3');
    expect(screen.queryByTestId('day-watered', hidden)).toBeNull();
    expect(screen.queryByText('0', hidden)).toBeNull();
    expect(rowStyle()).toMatchObject({ justifyContent: 'center' });
  });

  test('only watered: that side alone, centered; no planted side and no 0', async () => {
    await show(<RoundCard end={round(0, 8)} onGoOn={jest.fn()} />);
    expect(screen.getByTestId('day-watered-count', hidden)).toHaveTextContent('8');
    expect(screen.queryByTestId('day-planted', hidden)).toBeNull();
    expect(screen.queryByText('0', hidden)).toBeNull();
    expect(rowStyle()).toMatchObject({ justifyContent: 'center' });
  });

  test('nothing planted and nothing watered: no numbers at all; the title stays', async () => {
    await show(<RoundCard end={round(0, 0)} onGoOn={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'Great job, Hamid!' })).toBeOnTheScreen();
    expect(screen.queryByTestId('day-counts', hidden)).toBeNull();
    expect(screen.queryByText('0', hidden)).toBeNull();
    expect(screen.getByRole('button').props.accessibilityLabel).toBe('Great job, Hamid!. Next round');
  });

  test("Kai's line about the seeds is not on a round card, also when the round planted words", async () => {
    const view = await show(<RoundCard end={round(3, 5)} onGoOn={jest.fn()} />);
    expect(screen.queryByText(SEEDS, hidden)).toBeNull();
    expect(screen.getByRole('button').props.accessibilityLabel).not.toContain('seeds');
    await view.unmount();
    // the day's last card, and "Kai is making your next words"
    const last = await show(<RoundCard end={round(3, 5, { kind: 'allDone', today: { planted: 10, watered: 4 } })} onGoOn={jest.fn()} />);
    expect(screen.queryByText(SEEDS, hidden)).toBeNull();
    expect(screen.queryByLabelText(/seeds/, hidden)).toBeNull();
    await last.unmount();
    await show(<RoundCard end={round(3, 5, { kind: 'soon' })} onGoOn={jest.fn()} />);
    expect(screen.queryByText(SEEDS, hidden)).toBeNull();
    expect(screen.getByTestId('day-planted-count', hidden)).toHaveTextContent('3');
  });

  test('a screen reader hears "3 planted" as one phrase', async () => {
    await show(<RoundCard end={round(3, 5)} onGoOn={jest.fn()} />);
    expect(screen.getByRole('button').props.accessibilityLabel).toBe('Great job, Hamid!. 3 planted. 5 watered. Next round');
  });

  test('the "All done for today" screen has the same two sides, and keeps Kai\'s line under them', async () => {
    await render(<DayCounts planted={3} watered={5} />);
    expect(screen.getByTestId('day-sprout', hidden)).toBeTruthy(); // b20: the 2.2 sprout, not the drop
    expect(screen.getByText(SEEDS)).toBeOnTheScreen();
    expect(screen.getByLabelText(`3 planted. 5 watered. ${SEEDS}`)).toBeOnTheScreen();
  });
});
