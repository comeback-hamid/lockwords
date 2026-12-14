import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Plan, PlanDeck } from '@/api/client';
import { PlanView } from '@/decks';
import { applyAppLanguage } from '@/i18n/app-language';

jest.mock('@/platform/key-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(async () => {}), deleteItemAsync: jest.fn(async () => {}) }));

const deck = (over: Partial<PlanDeck> = {}): PlanDeck => ({ id: 'd1', position: 0, title: 'Your job interview', titleTranslation: null, kind: 'plan', wordCount: 20, state: 'ready', stages: [...Array(12).fill(2), ...Array(8).fill(0)], started: true, ...over });
const plan = (over: Partial<Plan> = {}): Plan => ({
  goalWords: 1000,
  learnedWords: 360,
  sentence: 'Ready for your interview on 20 January.',
  deckCount: 3,
  wordsPerDay: 10,
  decks: [
    deck({ id: 'r1', kind: 'random', title: 'Random words · December', wordCount: 12, stages: Array(12).fill(1) }),
    deck(),
    deck({ id: 'd2', position: 2, title: 'Travel problems', stages: Array(20).fill(0), started: false, state: 'skeleton' }),
  ],
  ...over,
});

// V3 batch 4 (Hamid's yes, 2026-12-08): the V3 band ("YOUR PLAN", the goal line, the garden), "N decks" and deck cards.
describe('PlanView (Figma D1: band, decks row, rows)', () => {
  // Hamid, 2026-12-14: the sentence from the plan is not shown any more; "Your next 1,000 words" is.
  test('the green band: title, count and bar; the sentence from the plan is not shown', async () => {
    await render(<PlanView plan={plan()} />);
    expect(screen.getByText('YOUR PLAN')).toBeOnTheScreen();
    expect(screen.getByText('360 of 1,000 words')).toBeOnTheScreen();
    expect(screen.getByText('Your next 1,000 words')).toBeOnTheScreen();
    expect(screen.queryByText('Ready for your interview on 20 January.')).toBeNull();
    expect(screen.getByTestId('plan-bar').props.accessibilityValue).toEqual({ min: 0, max: 1000, now: 360 });
  });

  test('the bar never goes past the goal, and an empty sentence takes no line', async () => {
    await render(<PlanView plan={plan({ learnedWords: 1200, sentence: '' })} />);
    expect(screen.getByTestId('plan-bar-fill').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ width: '100%' })]));
    expect(screen.queryByTestId('plan-sentence')).toBeNull();
  });

  test('the decks row counts the decks; Edit only when the screen asks for it', async () => {
    const onEdit = jest.fn();
    const view = await render(<PlanView plan={plan()} />);
    expect(screen.getByText('3 decks')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    await view.rerender(<PlanView plan={plan()} onEdit={onEdit} />);
    fireEvent.press(screen.getByRole('button', { name: 'Edit' }));
    expect(onEdit).toHaveBeenCalled();
  });

  test('a row: name, words and learning; every word of the plan is counted at its stage in the garden', async () => {
    await render(<PlanView plan={plan()} />);
    expect(screen.getByText('Your job interview')).toBeOnTheScreen();
    expect(screen.getByText('20 words · 12 learning')).toBeOnTheScreen();
    expect(screen.getByText('20 words · all new')).toBeOnTheScreen();
    expect(screen.getByText('12 words · your own words')).toBeOnTheScreen();
    // 52 words: 8 + 20 seeds, 12 sprouts, 12 young plants
    expect(screen.getAllByTestId('garden-count', { includeHiddenElements: true }).map((n) => n.props.children)).toEqual(['28', '12', '12', '0', '0', '0']);
    expect(screen.getAllByTestId('deck-progress')).toHaveLength(2); // the two started decks
  });

  test('with no navigation given a row is not a button; with it a tap opens that deck', async () => {
    const onOpenDeck = jest.fn();
    const view = await render(<PlanView plan={plan()} />);
    expect(screen.queryByRole('button', { name: 'Open deck, Travel problems' })).toBeNull();
    await view.rerender(<PlanView plan={plan()} onOpenDeck={onOpenDeck} />);
    fireEvent.press(screen.getByRole('button', { name: 'Open deck, Travel problems' }));
    expect(onOpenDeck).toHaveBeenCalledWith(expect.objectContaining({ id: 'd2' }));
  });

  test('a plan that is still being made has no rows yet', async () => {
    await render(<PlanView plan={plan({ decks: [], deckCount: 0 })} />);
    expect(screen.getByText('0 decks')).toBeOnTheScreen();
    expect(screen.queryByTestId('deck-picture-frame')).toBeNull(); // no deck rows
    expect(screen.getAllByTestId('garden-count', { includeHiddenElements: true }).map((n) => n.props.children)).toEqual(['0', '0', '0', '0', '0', '0']);
  });
});

// docs/product.md 7.6: a beginner's app is in their own language, and so are the names of their decks.
test("deck names are in the learner's own language while the app is, and change at once with the app language", async () => {
  const p = plan({ decks: [deck({ titleTranslation: 'Tu entrevista de trabajo' }), deck({ id: 'd2', position: 1, title: 'Travel problems', titleTranslation: null })] });
  // Klingon has no app texts, so the buttons stay English and only the names change.
  await act(async () => applyAppLanguage({ nativeLanguage: 'Klingon', learningLanguage: 'en', level: 'beginner', appLanguage: null }));
  await render(<PlanView plan={p} />);
  expect(screen.getByText('Tu entrevista de trabajo')).toBeOnTheScreen();
  expect(screen.queryByText('Your job interview')).toBeNull();
  expect(screen.getByText('Travel problems')).toBeOnTheScreen(); // no translation yet: the name as it is
  await act(async () => applyAppLanguage({ nativeLanguage: 'Klingon', learningLanguage: 'en', level: 'beginner', appLanguage: 'target' }));
  expect(screen.getByText('Your job interview')).toBeOnTheScreen();
  await act(async () => applyAppLanguage({}));
});

// Figma D1d (Hamid, 2026-12-14): the band is shorter. The bar sits right under the title; no room is kept for Kai's
// height any more (it was 134 pt: Figma D1, audit 2026-12-09).
test('the plan bar sits right under the title: the top of the band keeps no room for Kai’s height', async () => {
  const { StyleSheet } = jest.requireActual<typeof import('react-native')>('react-native');
  await render(<PlanView plan={plan()} />);
  const top = StyleSheet.flatten(screen.getByTestId('plan-band-top').props.style);
  expect(top.minHeight).toBeUndefined();
});
