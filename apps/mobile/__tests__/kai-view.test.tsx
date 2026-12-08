import { fireEvent, render, screen, within } from '@testing-library/react-native';

import IntroScreen from '@/app/onboarding/intro';
import { KaiHeader } from '@/components/chat/kai-header';

// Skia does not draw in Jest: jest.setup.ts swaps the canvas for a plain view that shows its props.
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const canvas = () => screen.getByTestId('kai-canvas');

describe('Kai view', () => {
  test('the chat header shows the live Kai, labelled "Kai"', async () => {
    await render(<KaiHeader pose="listening" />);
    expect(screen.getByLabelText('Kai')).toBeOnTheScreen();
    expect(canvas().props.state).toBe('listening');
  });

  // V3 batch 2 (Hamid's yes, 2026-12-08): the welcome screen (O0a) is Kai's hello now; the V2 intro card 1 is gone.
  const helloKai = () => within(screen.getByTestId('welcome-kai')).getByTestId('kai-canvas');
  test('Welcome: Kai waves when it opens', async () => {
    await render(<IntroScreen />);
    expect(within(screen.getByTestId('welcome-kai')).getByLabelText('Kai')).toBeOnTheScreen();
    expect(helloKai().props.state).toBe('greeting');
  });

  test('Welcome: tapping Kai waves again', async () => {
    await render(<IntroScreen />);
    const before = helloKai().props.playKey;
    await fireEvent.press(within(screen.getByTestId('welcome-kai')).getByLabelText('Kai'));
    expect(helloKai().props.state).toBe('greeting');
    expect(helloKai().props.playKey).toBe(before + 1);
  });
});
