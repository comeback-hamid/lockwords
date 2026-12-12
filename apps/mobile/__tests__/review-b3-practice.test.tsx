import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

import type { SentenceState } from '@/review/practice-cards';
import { QuickCheckCard } from '@/review/quick-check';
import { RoundCard } from '@/review/round-card';
import type { RoundEnd } from '@/review/round-store';
import { spellTiles } from '@/review/spell';
import type { QuickCheck } from '@/review/types';

jest.mock('@/review/speak', () => ({ ...jest.requireActual('@/review/speak'), sayWord: jest.fn() }));

// V3 batch 3 (docs/product.md 7.0 and 7.2; Figma PR2b, PR6, PR7, PR7b, PR7c, RC, RC4a, RC4b, S1).
const show = (el: ReactElement) => render(<GestureHandlerRootView>{el}</GestureHandlerRootView>);
const check = (over: Partial<QuickCheck>): QuickCheck => ({ id: 'q1', cardId: 'c1', type: 'meaning', prompt: 'salario', word: 'salario', options: ['salary', 'salad', 'sale'], answer: 0, optionsIn: 'native', ...over });

function Card({ c, picked = null, sentence = null, onPick = () => {}, onSentence = () => {} }: { c: QuickCheck; picked?: number | null; sentence?: SentenceState; onPick?: (choice: number, text?: string) => void; onSentence?: (text: string) => void }) {
  const lead = useSharedValue(0);
  return <QuickCheckCard check={c} role="top" picked={picked} sentence={sentence} lead={lead} onPick={onPick} onSentence={onSentence} onSkip={() => {}} onGoOn={() => {}} />;
}

describe('the answer options', () => {
  test('no speaker inside a meaning or gap check (PR2b)', async () => {
    await show(<Card c={check({})} />);
    expect(screen.queryByTestId('check-say')).toBeNull();
    await show(<Card c={check({ type: 'gap', prompt: 'My ___ is low.' })} />);
    expect(screen.queryByTestId('check-say')).toBeNull();
  });
});

describe('Spell it (PR6)', () => {
  const spell = check({ type: 'spell', prompt: 'sal', word: 'sal', options: [] });
  const tapWord = async (word: string) => {
    const tiles = spellTiles(word);
    const used = new Set<number>();
    for (const letter of word) {
      const i = tiles.findIndex((t, n) => t === letter && !used.has(n));
      used.add(i);
      await fireEvent.press(screen.getByTestId(`spell-tile-${i}`));
    }
  };

  test('one empty slot per letter, the tiles have spare letters, the word is never shown', async () => {
    await show(<Card c={spell} />);
    expect(screen.getAllByTestId(/^spell-slot-/)).toHaveLength(3);
    expect(screen.getAllByTestId(/^spell-tile-/)).toHaveLength(6);
    expect(screen.queryByText('sal')).toBeNull();
    expect(screen.getByRole('button', { name: 'Tap to hear it again' })).toBeOnTheScreen();
  });

  test('the last letter sends the answer: right = the answer option, with the text', async () => {
    const onPick = jest.fn();
    await show(<Card c={spell} onPick={onPick} />);
    await tapWord('sal');
    expect(onPick).toHaveBeenCalledWith(0, 'sal');
  });

  test('a wrong spelling sends a wrong option, and the word is shown after', async () => {
    const onPick = jest.fn();
    const tiles = spellTiles('sal');
    const view = await show(<Card c={spell} onPick={onPick} />);
    // the letters in the wrong order: l, a, s
    const used = new Set<number>();
    for (const letter of 'las') {
      const i = tiles.findIndex((t, n) => t === letter && !used.has(n));
      used.add(i);
      await fireEvent.press(screen.getByTestId(`spell-tile-${i}`));
    }
    expect(onPick).toHaveBeenCalledWith(1, 'las');
    await view.rerender(
      <GestureHandlerRootView>
        <Card c={spell} picked={1} onPick={onPick} />
      </GestureHandlerRootView>,
    );
    expect(screen.getByTestId('spell-answer')).toHaveTextContent('It is: sal');
  });

  test('a filled slot can be tapped to take its letter back', async () => {
    const onPick = jest.fn();
    const tiles = spellTiles('sal');
    await show(<Card c={spell} onPick={onPick} />);
    await fireEvent.press(screen.getByTestId(`spell-tile-${tiles.indexOf('s')}`));
    await fireEvent.press(screen.getByTestId('spell-slot-0'));
    expect(screen.getByTestId('spell-slot-0')).toHaveProp('accessibilityLabel', 'Empty');
    await tapWord('sal');
    expect(onPick).toHaveBeenCalledWith(0, 'sal');
  });
});

describe('Make a sentence (PR7)', () => {
  const sentence = check({ type: 'sentence', prompt: 'negotiation', word: 'negotiation', options: [] });

  // Build 12 (item 100; it was the title "Make a sentence with negotiation"): the small title on top, the word big.
  test('the small title, the word big, the hint and the text box; no picture', async () => {
    await show(<Card c={sentence} />);
    expect(screen.getByText('MAKE A SENTENCE')).toBeOnTheScreen();
    expect(screen.getByRole('header')).toHaveTextContent(/^negotiation$/);
    expect(screen.getByText('Write it or say it.')).toBeOnTheScreen();
    expect(screen.queryByTestId('card-picture')).toBeNull();
  });

  test('waiting for Kai shows the sentence and a quiet line', async () => {
    await show(<Card c={sentence} sentence={{ state: 'waiting', text: 'The negotiation went well.' }} />);
    expect(screen.getByText('The negotiation went well.')).toBeOnTheScreen();
    expect(screen.getByTestId('sentence-waiting')).toBeOnTheScreen();
  });

  // Build 18 (item 111; build 12 showed the app's own "Great!"): a good sentence gets Kai's own short praise.
  test('a good sentence: Kai’s praise in green, thumbs up, no fix (PR7b)', async () => {
    await show(<Card c={sentence} picked={0} sentence={{ state: 'done', text: 'The negotiation went well.', feedback: { good: true, verdict: 'Amazing sentence! 👍', fix: null } }} />);
    expect(screen.getByText('Amazing sentence! 👍')).toBeOnTheScreen();
    expect(screen.getByTestId('thumbs-up')).toBeOnTheScreen();
    expect(screen.queryByText(/^Better:/)).toBeNull();
  });

  test('a small fix: the verdict and the better sentence, no thumbs (PR7c)', async () => {
    await show(<Card c={sentence} picked={0} sentence={{ state: 'done', text: 'the negotiation went well.', feedback: { good: true, verdict: 'Nice try! One small fix:', fix: 'The negotiation went well.' } }} />);
    expect(screen.getByText('Nice try! One small fix:')).toBeOnTheScreen();
    expect(screen.getByText('Better: “The negotiation went well.”')).toBeOnTheScreen();
    expect(screen.queryByTestId('thumbs-up')).toBeNull();
  });

  test('a failed call keeps the sentence in the box to send again', async () => {
    await show(<Card c={sentence} sentence={{ state: 'failed', text: 'The negotiation went well.' }} />);
    expect(screen.getByTestId('sentence-failed')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('The negotiation went well.')).toBeOnTheScreen();
  });
});

describe('the round card (RC, RC4a, RC4b)', () => {
  const end = (over: Partial<RoundEnd> = {}): RoundEnd => ({ counts: { newWords: 7, reviewed: 12, practiceRight: 1, practiceTotal: 2 }, kind: 'more', name: 'Maya', streakDays: 4, big: false, bigStreak: false, practiceLine: false, celebrated: false, ...over });

  // Item 127 (Hamid, 2026-12-09): the two numbers are big, each under its icon (it was one small row).
  test('"Great job, <name>!", then planted and watered: icon, number, word. No practice count, no streak line', async () => {
    await show(<RoundCard end={end()} onGoOn={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'Great job, Maya!' })).toBeOnTheScreen();
    expect(screen.getByText('planted')).toBeOnTheScreen();
    expect(screen.getByText('watered')).toBeOnTheScreen();
    expect(screen.getByText('7')).toBeOnTheScreen();
    expect(screen.getByText('12')).toBeOnTheScreen();
    expect(screen.getByTestId('day-seed', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByTestId('day-sprout', { includeHiddenElements: true })).toBeOnTheScreen(); // b20: the 2.2 sprout, not the drop
    expect(screen.queryByText(/practice right/)).toBeNull();
    expect(screen.queryByText(/in a row/)).toBeNull();
  });

  test('no name yet: "Great job!"', async () => {
    await show(<RoundCard end={end({ name: null })} onGoOn={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'Great job!' })).toBeOnTheScreen();
  });

  test('RC4a: the next words are being made, same look, no swipe', async () => {
    await show(<RoundCard end={end({ kind: 'soon' })} onGoOn={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'Kai is making your next words.' })).toBeOnTheScreen();
    expect(screen.getByText('Come back in a little while.')).toBeOnTheScreen();
    expect(screen.getByText('planted')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('RC4b: all done for today', async () => {
    await show(<RoundCard end={end({ kind: 'allDone' })} onGoOn={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'All done for today.' })).toBeOnTheScreen();
    expect(screen.getByText('See you tomorrow.')).toBeOnTheScreen();
  });
});

describe('the streak card (S1)', () => {
  test('a flame, the big number, "days in a row!" and the days of the streak this week', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 10, 12) }); // a Thursday
    const end: RoundEnd = { counts: { newWords: 7, reviewed: 0, practiceRight: 0, practiceTotal: 0 }, kind: 'more', name: 'Maya', streakDays: 4, big: true, bigStreak: false, streakCard: true, practiceLine: false, celebrated: false };
    await show(<RoundCard end={end} onGoOn={jest.fn()} />);
    expect(screen.getByTestId('streak-days')).toHaveTextContent('4');
    expect(screen.getByRole('header', { name: 'days in a row!' })).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^week-day-on-/, { includeHiddenElements: true }).map((d) => d.props.testID)).toEqual(['week-day-on-0', 'week-day-on-1', 'week-day-on-2', 'week-day-on-3']);
    expect(screen.getAllByTestId(/^week-day-\d/, { includeHiddenElements: true })).toHaveLength(3);
    jest.useRealTimers();
  });
});
