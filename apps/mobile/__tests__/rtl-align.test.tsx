import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import type { PlanDeck } from '@/api/client';
import { Text } from '@/components/app-text';
import { PlanSteps } from '@/components/chat/plan-steps';
import { OptionBox } from '@/components/option-box';
import { DeckTexts } from '@/decks/plan-view';
import { addLanguage, setLanguage } from '@/i18n';
import { type } from '@/theme/theme';

// Walkthrough 2026-12-08 (Sara, Persian): some Persian texts were left-aligned. Text is right-aligned for a
// Persian speaker; rows of an icon and a text are mirrored so the text stays next to its icon.
afterEach(async () => {
  await act(async () => setLanguage('en'));
});

const textStyle = (text: string): TextStyle => StyleSheet.flatten(screen.getByText(text).props.style as StyleProp<TextStyle>) ?? {};
const viewStyle = (id: string): ViewStyle => StyleSheet.flatten(screen.getByTestId(id).props.style as StyleProp<ViewStyle>) ?? {};
const persian = async () => {
  addLanguage('fa', { 'onboarding.plan.stepPick': 'انتخاب کلمه‌ها', 'decks.row.allNew': '{words} · همه جدید', 'common.words_other': '{count} کلمه', 'common.words_one': '{count} کلمه' });
  await act(async () => setLanguage('fa'));
};

test('a Persian text in an English app (a translation from the server) is right-aligned', async () => {
  await render(<Text style={type.body}>می‌خواهی امروز چه یاد بگیری؟</Text>);
  const style = textStyle('می‌خواهی امروز چه یاد بگیری؟');
  expect(style.textAlign).toBe('right');
  expect(style.writingDirection).toBe('rtl');
});

test('an English text in an English app stays as it is', async () => {
  await render(<Text style={type.body}>Hello</Text>);
  expect(textStyle('Hello').textAlign).toBeUndefined();
});

test('Persian app: an option row is mirrored and its text is right-aligned, next to its icon', async () => {
  await persian();
  await render(<OptionBox options={[{ value: 'work', label: 'کار', leading: null }]} value={null} onChange={() => {}} />);
  expect(viewStyle('option-work').flexDirection).toBe('row-reverse');
  expect(textStyle('کار').textAlign).toBe('right');
});

test('English app: an option row stays as it is', async () => {
  await render(<OptionBox options={[{ value: 'work', label: 'Work', leading: null }]} value={null} onChange={() => {}} />);
  expect(viewStyle('option-work').flexDirection).toBe('row');
  expect(textStyle('Work').textAlign).toBe('left');
});

test('Persian app: a plan step is mirrored and right-aligned', async () => {
  await persian();
  await render(<PlanSteps steps={[{ key: 'pick', done: false }]} />);
  expect(viewStyle('plan-step').flexDirection).toBe('row-reverse');
  expect(textStyle('انتخاب کلمه‌ها').textAlign).toBe('right');
});

test('Persian app: the line under a deck name is on the same side as the name', async () => {
  await persian();
  const deck = { id: 'd1', title: 'سر کار', kind: 'topic', wordCount: 3, stages: [0, 0, 0] } as unknown as PlanDeck;
  await render(<DeckTexts deck={deck} />);
  expect(textStyle('3 کلمه · همه جدید').textAlign).toBe('right');
});
