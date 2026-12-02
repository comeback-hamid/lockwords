import { fireEvent, render, screen } from '@testing-library/react-native';

import IntroScreen from '@/app/onboarding/intro';
import { KaiHeader } from '@/components/chat/kai-header';

// Skia does not draw in Jest: jest.setup.ts swaps the canvas for a plain view that shows its props.
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const canvas = () => screen.getByTestId('kai-canvas');
const firstCanvas = () => screen.getAllByTestId('kai-canvas', { includeHiddenElements: true })[0]!; // the intro has a Kai on three cards

describe('Kai view', () => {
  test('the chat header shows the live Kai, labelled "Kai"', async () => {
    await render(<KaiHeader pose="listening" />);
    expect(screen.getByLabelText('Kai')).toBeOnTheScreen();
    expect(canvas().props.state).toBe('listening');
  });

  test('Intro card 1: Kai waves when it opens', async () => {
    await render(<IntroScreen />);
    expect(screen.getAllByLabelText('Kai')[0]).toBeOnTheScreen();
    expect(firstCanvas().props.state).toBe('greeting');
  });

  test('Intro card 1: tapping Kai waves again', async () => {
    await render(<IntroScreen />);
    const before = firstCanvas().props.playKey;
    await fireEvent.press(screen.getAllByLabelText('Kai')[0]!);
    expect(firstCanvas().props.state).toBe('greeting');
    expect(firstCanvas().props.playKey).toBe(before + 1);
  });
});
