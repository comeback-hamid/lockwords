import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { PlanStatus } from '@/api/client';
import { ChatBubble } from '@/components/chat/chat-bubble';
import { PlanSteps } from '@/components/chat/plan-steps';
import { MAX_REPLIES, ReplyOptions } from '@/components/chat/reply-options';
import { colors, ochre } from '@/theme/theme';

// V3 batch 2 (Hamid, 2026-12-08; docs/product.md 7.0 "Every chat"; Figma V3 O10c, O10e): one chat look everywhere.
// - At most 3 tap answers, right-aligned above the text box, in their own color (not Kai's bubble color).
// - "Making your plan": while a step waits, a soft light moves along the bar.
const flat = (el: { props: Record<string, unknown> }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

test('reply chips: at most 3, in the reply color (butter), not like Kai’s bubble', async () => {
  const pick = jest.fn();
  await render(<ReplyOptions options={['A job interview', 'A trip', 'No date', 'Something else']} onPick={pick} />);
  expect(MAX_REPLIES).toBe(3);
  const chips = screen.getAllByTestId('reply-option');
  expect(chips).toHaveLength(3);
  expect(screen.queryByText('Something else')).toBeNull();
  expect(flat(chips[0]!).backgroundColor).toBe(ochre.butter);
  expect(flat(chips[0]!).backgroundColor).not.toBe(colors.surface);
  expect(flat(screen.getByTestId('reply-options')).alignItems).toBe('flex-end');
  await fireEvent.press(chips[1]!);
  expect(pick).toHaveBeenCalledWith('A trip');
});

test('no avatar beside a Kai message: the bubble is the message alone', async () => {
  await render(<ChatBubble from="kai" text="Is there a date you need to be ready for?" />);
  expect(screen.queryByTestId('kai-avatar')).toBeNull();
});

const steps = (done: number): PlanStatus['steps'] => (['pick', 'tailor', 'first_deck', 'pictures', 'check'] as const).map((key, i) => ({ key, done: i < done }));
test('making your plan: a moving light on the bar while a step waits, none when all are done', async () => {
  await render(<PlanSteps steps={steps(2)} />);
  expect(screen.getByTestId('plan-steps-light')).toBeTruthy();
  await render(<PlanSteps steps={steps(5)} />);
  expect(screen.queryByTestId('plan-steps-light')).toBeNull();
});
