import { act, render, screen } from '@testing-library/react-native';

import { LATE_SPINNER_MS, LateSpinner } from '@/components/load-state';

// Build 12, item 105 (Hamid, 2026-12-09): a short wait shows no spinner; only a wait that gets long does.
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('no spinner at first; it comes when the wait gets long', async () => {
  await render(<LateSpinner />);
  expect(screen.queryByTestId('late-spinner')).toBeNull();
  await act(async () => void jest.advanceTimersByTime(LATE_SPINNER_MS - 50));
  expect(screen.queryByTestId('late-spinner')).toBeNull();
  await act(async () => void jest.advanceTimersByTime(100));
  expect(screen.getByTestId('late-spinner')).toBeOnTheScreen();
});

test('a wait that ends early never showed one', async () => {
  const view = await render(<LateSpinner />);
  await act(async () => void jest.advanceTimersByTime(300));
  await view.unmount();
  await act(async () => void jest.advanceTimersByTime(1000));
  expect(screen.queryByTestId('late-spinner')).toBeNull();
});
