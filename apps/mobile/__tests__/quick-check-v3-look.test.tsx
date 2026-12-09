import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

import { QuickCheckCard } from '@/review/quick-check';
import type { QuickCheck } from '@/review/types';
import { colors } from '@/theme/theme';

// Figma V3 PR1, PR1b, PR1c (audit 2026-12-09): the gap sentence is centered, its blank (and then the right words) is
// green, the band stays mint after a wrong answer, and the options are centered paper pills with a soft shadow.
const gap: QuickCheck = { id: 'q1', cardId: 'c1', type: 'gap', prompt: 'Can we ______ the meeting to Friday?', options: ['postpone', 'prevent'], answer: 0, optionsIn: 'target' };

function Card({ picked }: { picked: number | null }) {
  const lead = useSharedValue(0);
  return (
    <GestureHandlerRootView>
      <QuickCheckCard check={gap} role="top" picked={picked} lead={lead} onPick={() => {}} onSkip={() => {}} onGoOn={() => {}} />
    </GestureHandlerRootView>
  );
}
const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

test('the gap sentence is centered and its blank is green', async () => {
  await render(<Card picked={null} />);
  expect(flat(screen.getByTestId('check-sentence')).textAlign).toBe('center');
  expect(flat(screen.getByTestId('check-blank')).color).toBe(colors.button);
  expect(screen.getByTestId('check-blank')).toHaveTextContent('______');
});

test('after an answer the right words fill the blank, in green', async () => {
  await render(<Card picked={0} />);
  expect(screen.getByTestId('check-blank')).toHaveTextContent('postpone');
  expect(flat(screen.getByTestId('check-blank')).color).toBe(colors.button);
});

test('a wrong answer keeps the mint band', async () => {
  await render(<Card picked={1} />);
  expect(flat(screen.getByTestId('check-head')).backgroundColor).toBe(colors.greenBg);
});

test('an option is a centered paper pill with no line around it', async () => {
  await render(<Card picked={null} />);
  const option = flat(screen.getByTestId('check-option-0'));
  expect(option.justifyContent).toBe('center');
  expect(option.borderWidth ?? 0).toBe(0);
  expect(option.shadowOpacity).toBeGreaterThan(0);
});
