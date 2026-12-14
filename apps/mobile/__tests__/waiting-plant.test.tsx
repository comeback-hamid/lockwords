import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { LATE_SPINNER_MS, WAIT_STEPS, Waiting } from '@/components/load-state';

// Tab loading fix (Hamid, 2026-12-14): no plain "Loading" line. A wait shows a small plant that grows in its pot, in
// our own garden look, and only when the wait is long (the LateSpinner rule): a quick answer shows nothing.
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('a screen reader hears the label at once; nothing is drawn before 0.7 s', async () => {
  await render(<Waiting label="Loading your plan…" />);
  expect(screen.getByLabelText('Loading your plan…')).toBeOnTheScreen();
  expect(screen.queryByText('Loading your plan…')).toBeNull(); // no text line any more
  expect(screen.queryByTestId('waiting-plant')).toBeNull();
  await act(async () => jest.advanceTimersByTime(LATE_SPINNER_MS));
  expect(screen.getByTestId('waiting-plant')).toBeOnTheScreen();
});

test('the plant goes through its steps (planted, grows twice, watered) and starts again', async () => {
  await render(<Waiting label="Loading" />);
  await act(async () => jest.advanceTimersByTime(LATE_SPINNER_MS));
  const clips = ['plant', 'grow-seed-sprout', 'grow-sprout-young', 'water-young', 'plant'];
  for (const [i, clip] of clips.entries()) {
    expect(screen.getByTestId(`waiting-plant-clip-${clip}`)).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(WAIT_STEPS[i % WAIT_STEPS.length].ms));
  }
});

test('Reduce Motion: a still sprout, no steps', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  await render(<Waiting label="Loading" />);
  await act(async () => jest.advanceTimersByTime(LATE_SPINNER_MS));
  expect(screen.getByTestId('waiting-plant-still-sprout')).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTime(5000));
  expect(screen.getByTestId('waiting-plant-still-sprout')).toBeOnTheScreen();
});
