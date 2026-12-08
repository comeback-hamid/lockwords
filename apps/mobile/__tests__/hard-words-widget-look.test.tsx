import { render, screen, waitFor, within } from '@testing-library/react-native';

import HardWordsIntro from '@/app/intro/hard-words';
import { api } from '@/auth/boot';
import { setRound } from '@/review/round-store';

// O14 shows the lock screen widget as it really looks: the word, its meaning and its plant stage.
// V3 batch 2 (Hamid's overnight go-ahead 2026-12-08): Figma W1 shows the plant next to the word, no level squares.
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));
jest.mock('@/auth/boot', () => ({ api: { fetchHardWords: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(() => setRound([]));

test('the phone shows the first hard word as the widget would: word, meaning, its plant stage (no squares)', async () => {
  jest.mocked(api).fetchHardWords.mockResolvedValue([
    { word: 'la cuenta', translation: 'the bill' },
    { word: 'la propina', translation: 'the tip' },
  ]);
  await render(<HardWordsIntro />);
  await waitFor(() => expect(screen.getByText('YOUR HARD WORDS · 2')).toBeOnTheScreen());
  const widget = screen.getByTestId('lock-widget');
  expect(widget).toHaveTextContent(/la cuenta/);
  expect(widget).toHaveTextContent(/the bill/);
  expect(within(widget).getByTestId('lock-plant')).toHaveAccessibleName('Sprout');
  expect(screen.queryByLabelText('Look 1 of 5')).toBeNull();
  expect(screen.queryByText('LOCKWORDS')).toBeNull(); // the old card label is gone
});

test('it says how to add the widget', async () => {
  jest.mocked(api).fetchHardWords.mockResolvedValue([]);
  await render(<HardWordsIntro />);
  await waitFor(() => expect(screen.getByText('Hold your lock screen, tap Customize, then add Lockwords.')).toBeOnTheScreen());
});
