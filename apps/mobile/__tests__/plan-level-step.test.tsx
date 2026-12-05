import { render, screen } from '@testing-library/react-native';

import type { PlanStatus } from '@/api/client';
import { PlanSteps } from '@/components/chat/plan-steps';

// Round 3 part A: "Making your plan" has the step "Checking the words fit your level" (docs/v2/round-3.md).
const KEYS = ['pick', 'tailor', 'check', 'level', 'first_deck', 'pictures'] as const;
const steps = (done: number): PlanStatus['steps'] => KEYS.map((key, i) => ({ key, done: i < done }));

test('the level step is one line, after "Checked every word" and before the first deck', async () => {
  await render(<PlanSteps steps={steps(3)} />);
  expect(screen.getByText('Checking the words fit your level')).toBeOnTheScreen();
  expect(screen.getAllByTestId(/^plan-step(-done)?$/)).toHaveLength(6);
  expect(screen.getAllByTestId('plan-step-done')).toHaveLength(3); // the level check is the step being worked on
  expect(screen.getByLabelText('Making your plan, step 3 of 6')).toBeOnTheScreen();
});

test('a server without the level step still shows its five steps', async () => {
  await render(<PlanSteps steps={steps(6).filter((s) => s.key !== 'level')} />);
  expect(screen.queryByText('Checking the words fit your level')).toBeNull();
  expect(screen.getAllByTestId('plan-step-done')).toHaveLength(5);
});
