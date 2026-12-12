import { render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import type { Plan } from '@/api/client';
import { PlanBox } from '@/components/chat/plan-box';
import { colors, type } from '@/theme/theme';

// Figma V3 O10f plan card (6062:10941).
const deck = (n: number, over: Partial<Plan['decks'][number]> = {}): Plan['decks'][number] => ({ id: `d${n}`, position: n, title: `Deck ${n}`, titleTranslation: null, kind: 'plan', wordCount: 20, state: 'ready', stages: Array(20).fill(0), started: false, ...over });
const plan: Plan = { goalWords: 1000, learnedWords: 0, sentence: 'Ready for your interview on 20 January.', deckCount: 40, wordsPerDay: 10, decks: [deck(0, { title: 'Your job interview', pictureUrl: 'http://localhost/pictures/p1' })] };
const flat = (s: unknown): ViewStyle & TextStyle => StyleSheet.flatten(s as StyleProp<ViewStyle & TextStyle>) ?? {};

beforeEach(async () => {
  await render(<PlanBox plan={plan} onShowPlan={jest.fn()} />);
});

test('the numbers are one mono line in forest green', () => {
  const line = screen.getByText('40 DECKS · 1,000 WORDS · AT LEAST 4 MIN A DAY'); // b20: the daily minimum, not words a day
  expect(flat(line.props.style).fontFamily).toBe(type.label.fontFamily);
  expect(flat(line.props.style).color).toBe(colors.button);
});

test('the title is Paper/Heading, the goal line 14 pt in secondary ink', () => {
  expect(flat(screen.getByText('Your next 1,000 words').props.style).fontSize).toBe(type.heading.fontSize);
  const goal = flat(screen.getByText('Ready for your interview on 20 January.').props.style);
  expect(goal.fontSize).toBe(14);
  expect(goal.color).toBe(colors.text2);
});

test('the first deck is a beige box with no picture', () => {
  expect(flat(screen.getByTestId('plan-first-deck').props.style).backgroundColor).toBe(colors.chip);
  expect(screen.queryByTestId('plan-first-deck-picture')).toBeNull();
});

test('"Show the plan" is a 54 pt secondary button', () => {
  expect(flat(screen.getByRole('button', { name: 'Show the plan' }).props.style).height).toBe(54);
});
