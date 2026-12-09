// A tap on Kai (guide: the "tap" reaction): he squashes and springs back, with one light tap of the phone.
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';

import { Kai } from '@/kai/kai';

describe('a tap on Kai', () => {
  beforeEach(() => jest.clearAllMocks());

  test('plays the tap reaction and one light tap', async () => {
    await render(<Kai />);
    expect(screen.getByTestId('kai-canvas').props.tapKey).toBe(0);
    await fireEvent(screen.getByLabelText('Kai'), 'touchStart');
    expect(screen.getByTestId('kai-canvas').props.tapKey).toBe(1);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith('light');
  });

  test('a Kai that is a button keeps its own job: no tap reaction on top', async () => {
    const onPress = jest.fn();
    await render(<Kai onPress={onPress} />);
    await fireEvent.press(screen.getByLabelText('Kai'));
    expect(onPress).toHaveBeenCalled();
    expect(screen.getByTestId('kai-canvas').props.tapKey).toBe(0);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });
});

describe('a Kai that arrives with his screen', () => {
  test('pops in first (700 ms), then plays his whole state', async () => {
    const { KaiFigure } = jest.requireActual('../src/kai/v3/kai-figure') as typeof import('../src/kai/v3/kai-figure');
    const { act } = jest.requireActual('@testing-library/react-native') as typeof import('@testing-library/react-native');
    const mood = () => String(screen.getByTestId(/^kai-mood-/).props.testID).replace('kai-mood-', '');
    jest.useFakeTimers();
    try {
      await render(<KaiFigure state="celebrate" playKey={0} still={false} width={150} appear />);
      await act(async () => jest.advanceTimersByTime(700)); // the pop-in
      await act(async () => jest.advanceTimersByTime(2300));
      expect(mood()).toBe('celebrate'); // the three hops are not cut short by the pop-in
      await act(async () => jest.advanceTimersByTime(200));
      expect(mood()).toBe('idle');
    } finally {
      jest.useRealTimers();
    }
  });
});
