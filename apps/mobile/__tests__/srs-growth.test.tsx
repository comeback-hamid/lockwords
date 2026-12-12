import { render, screen } from '@testing-library/react-native';

import { gardenCounts } from '@/components/garden';
import { PlantRow, PlantStage } from '@/components/plant-stage';
import { DayCounts } from '@/review/day-counts';
import { GrowNote } from '@/review/grow-note';
import { deckGrowth, grewTo, growthOf, isNewWord, isUnseen, planGrowth, wordsGrowth } from '@/review/growth';

// SRS and plant growth (Hamid, 2026-12-09, item 107; docs/product.md 7.5): a word not met yet is a soil dot, not a
// seed; a deck says "12 planted · 8 to go"; the day's seeds get Kai's line; a word that moves up shows a grow note.
describe('growth: what the server says about a word', () => {
  test('a word is unseen only when the server says it is not planted (an older server says nothing)', () => {
    expect(isUnseen({ stage: 0, planted: false })).toBe(true);
    expect(isUnseen({ stage: 0, planted: true })).toBe(false);
    expect(isUnseen({ stage: 0 })).toBe(false);
  });

  test('a new word in a round: not planted; with an older server, stage 0', () => {
    expect(isNewWord({ stage: 0, planted: false })).toBe(true);
    expect(isNewWord({ stage: 0, planted: true })).toBe(false); // a seed that is due is a review
    expect(isNewWord({ stage: 0 })).toBe(true);
    expect(isNewWord({ stage: 2 })).toBe(false);
  });

  test('a deck: planted and to go, from `growth` (-1 = not planted); null with an older server', () => {
    expect(deckGrowth({ stages: [0, 0, 0, 1], growth: [-1, -1, 0, 1], planted: 2 })).toEqual({ planted: 2, toGo: 2 });
    expect(deckGrowth({ stages: [0, 0, 0, 1], growth: [-1, 0, 0, 1] })).toEqual({ planted: 3, toGo: 1 });
    expect(deckGrowth({ stages: [0, 1] })).toBeNull();
    expect(growthOf({ stages: [0, 1], growth: [-1, 1] })).toEqual([-1, 1]);
    expect(growthOf({ stages: [0, 1] })).toEqual([0, 1]);
  });

  test('the plan and a deck page: planted and to go', () => {
    expect(planGrowth({ goalWords: 500, plantedWords: 12 })).toEqual({ planted: 12, toGo: 488 });
    expect(planGrowth({ goalWords: 500 })).toBeNull();
    expect(wordsGrowth([{ stage: 0, planted: false }, { stage: 0, planted: true }, { stage: 3, planted: true }])).toEqual({ planted: 2, toGo: 1 });
    expect(wordsGrowth([{ stage: 0 }, { stage: 3 }])).toBeNull();
  });

  test('a word grew when a save moved a planted word up; meeting a word is not growing', () => {
    expect(grewTo({ stage: 0, planted: true }, { stage: 1 })).toBe(1);
    expect(grewTo({ stage: 2, planted: true }, { stage: 2 })).toBeNull(); // Hard: it stays
    expect(grewTo({ stage: 0, planted: false }, { stage: 0 })).toBeNull();
    expect(grewTo({ stage: 2, planted: true }, { stage: 1 })).toBeNull(); // two misses: down, no note
  });

  test('the garden counts no stage for a word not planted yet', () => {
    expect(gardenCounts([[-1, -1, 0, 1, 5]])).toEqual([1, 1, 0, 0, 0, 1]);
  });
});

describe('growth: what the learner sees', () => {
  // b20 (Lockwords 2.2): a word not planted yet is the empty pot (it was a soil dot, then a mound of ground).
  // Replaces "an unseen word shows a soil dot, not the seed picture".
  test('an unseen word shows the empty pot, not the seed picture', async () => {
    await render(<PlantStage stage={0} unseen testID="p" />);
    expect(screen.getByTestId('p-still-empty')).toBeOnTheScreen();
    expect(screen.getByLabelText('Not planted yet')).toBeOnTheScreen();
    expect(screen.queryByTestId('p-still-seed')).toBeNull();
  });

  test('a planted seed still shows the seed picture', async () => {
    await render(<PlantStage stage={0} testID="p" />);
    expect(screen.getByTestId('p')).toBeOnTheScreen();
    expect(screen.queryByTestId('p-soil')).toBeNull();
    expect(screen.getByTestId('p-still-seed')).toBeOnTheScreen();
  });

  // b20: replaces "a row of plants: a soil dot for each word not planted yet".
  test('a row of plants: the empty pot for each word not planted yet', async () => {
    await render(<PlantRow stages={[-1, -1, 0, 2]} testID="sq" />);
    expect(screen.getAllByTestId('sq-still-empty', { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.getAllByTestId('sq', { includeHiddenElements: true })).toHaveLength(4);
  });

  test("the day's end: Kai's line about the seeds shows only when words were planted today", async () => {
    const view = await render(<DayCounts planted={12} watered={0} />);
    expect(screen.getByText('Come back tomorrow. Your seeds sprout when you remember them.')).toBeOnTheScreen();
    await view.rerender(<DayCounts planted={0} watered={8} />);
    expect(screen.queryByTestId('day-seeds-line')).toBeNull();
  });

  test('the grow note names the word and shows its new plant', async () => {
    await render(<GrowNote word="Haus" stage={1} />);
    expect(screen.getByText('Haus grew')).toBeOnTheScreen();
    expect(screen.getByLabelText('Haus grew to the next stage')).toBeOnTheScreen();
    expect(screen.getByTestId('grow-note-plant', { includeHiddenElements: true })).toBeOnTheScreen();
  });
});

// Seen on the simulator (2026-12-09): "20 WORDS · A2 · 10 PLANTED · 10 TO GO" took two lines. Above a deck's word
// list one line at most (build 12, item 104), so with the planted count the number of words is left out.
test('the deck page line with planted words has no word count', () => {
  const en = jest.requireActual('@/i18n/en.json') as Record<string, string>;
  expect(en['deck.page.metaGrowth']).toBe('{level} · {status}');
  expect(en['deck.page.growth']).toBe('{planted} PLANTED · {toGo} TO GO');
});
