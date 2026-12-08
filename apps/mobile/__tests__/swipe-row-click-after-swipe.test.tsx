import { fireEvent, render, screen } from '@testing-library/react-native';
import { PanResponder, Text, type PanResponderCallbacks, type PanResponderGestureState, type GestureResponderEvent } from 'react-native';

import { SwipeRow } from '@/decks/swipe-row';

// In a browser, letting go of the mouse after a swipe also sends a click to the row. That click closed the row the
// swipe had just opened, so Delete could never be reached with a mouse (found by the web test, 2026-12-08).
let gesture: PanResponderCallbacks = {};
beforeEach(() => {
  jest.spyOn(PanResponder, 'create').mockImplementation((config) => {
    gesture = config;
    return { panHandlers: {} } as ReturnType<typeof PanResponder.create>;
  });
});
afterEach(() => jest.restoreAllMocks());

const release = (dx: number) =>
  gesture.onPanResponderRelease!({} as GestureResponderEvent, { dx, dy: 0, vx: -0.4, vy: 0 } as PanResponderGestureState);

function row(open: boolean, on: { onOpen: jest.Mock; onClose: jest.Mock; onPress: jest.Mock }) {
  return (
    <SwipeRow label="my word 5" deleteLabel="Delete my word 5" open={open} onDelete={jest.fn()} {...on}>
      <Text>my word 5</Text>
    </SwipeRow>
  );
}

test('the click that comes with the end of a swipe does not close the row it opened', async () => {
  const on = { onOpen: jest.fn(), onClose: jest.fn(), onPress: jest.fn() };
  const view = await render(row(false, on));
  release(-105);
  expect(on.onOpen).toHaveBeenCalledTimes(1);
  await view.rerender(row(true, on));
  await fireEvent.press(screen.getByLabelText('my word 5'));
  expect(on.onClose).not.toHaveBeenCalled();
});

test('a real tap later still closes the open row, and a tap on a closed row still opens the word', async () => {
  const on = { onOpen: jest.fn(), onClose: jest.fn(), onPress: jest.fn() };
  const now = jest.spyOn(Date, 'now').mockReturnValue(1_000);
  const view = await render(row(false, on));
  release(-105);
  await view.rerender(row(true, on));
  now.mockReturnValue(3_000);
  await fireEvent.press(screen.getByLabelText('my word 5'));
  expect(on.onClose).toHaveBeenCalledTimes(1);
  await view.rerender(row(false, on));
  await fireEvent.press(screen.getByLabelText('my word 5'));
  expect(on.onPress).toHaveBeenCalledTimes(1);
});
