import { render, screen } from '@testing-library/react-native';

import Start from '@/app/index';
import TabsLayout from '@/app/(tabs)/_layout';

let mockFinished: boolean | null = true;
const mockRedirect = jest.fn();
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    usePathname: () => '/review',
    Redirect: ({ href }: { href: string }) => {
      mockRedirect(href);
      return <Text>{href}</Text>;
    },
  };
});
// The native tab bar does not draw in Jest: each part becomes a plain view that keeps its props.
jest.mock('expo-router/native-tabs', () => {
  const { View, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const part = (testID: string) => (props: Record<string, unknown>) => <View testID={testID} {...props} />;
  const Trigger = Object.assign(part('tab'), { Label: ({ children }: { children: string }) => <Text testID="tab-label">{children}</Text>, Icon: () => null });
  return { NativeTabs: Object.assign(part('tabs'), { Trigger }) };
});
jest.mock('@/onboarding/finished', () => ({ useOnboardingFinished: () => mockFinished }));
jest.mock('@/review/dot', () => ({ useReviewDot: () => false, clearReviewDot: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  mockFinished = true;
});

// Round 5 (Tests replaced): the third tab is Kai; Profile is a button on the Kai tab.
test('b20: three tabs, My plan on the left, Practice in the middle, Kai on the right', async () => {
  await render(<TabsLayout />);
  expect(screen.getAllByTestId('tab-label').map((n) => n.props.children)).toEqual(['My plan', 'Practice', 'Kai']);
  expect(screen.getAllByTestId('tab').map((n) => n.props.name)).toEqual(['decks', 'review', 'kai']);
  expect(screen.queryByText('New words')).toBeNull();
  expect(screen.queryByText('Progress')).toBeNull();
});

test('the app opens on Review, the main tab', async () => {
  await render(<Start />);
  expect(mockRedirect).toHaveBeenCalledWith('/(tabs)/review');
});

test('a learner who has not finished onboarding is sent to its first screen', async () => {
  mockFinished = false;
  await render(<TabsLayout />);
  expect(mockRedirect).toHaveBeenCalledWith('/onboarding/intro'); // V2: the intro cards are the first screen
  expect(screen.queryByTestId('tabs')).toBeNull();
});

test('the name a screen reader says for each tab follows the app language (found by the e2e profile flow)', async () => {
  const { setLanguage } = jest.requireActual<typeof import('@/i18n')>('@/i18n');
  const { act } = jest.requireActual<typeof import('@testing-library/react-native')>('@testing-library/react-native');
  await render(<TabsLayout />);
  expect(screen.getAllByTestId('tab').map((n) => n.props.accessibilityLabel)).toEqual(['My plan', 'Practice', 'Kai']);
  await act(async () => setLanguage('es'));
  expect(screen.getAllByTestId('tab-label').map((n) => n.props.children)).toEqual(['Mi plan', 'Practicar', 'Kai']);
  expect(screen.getAllByTestId('tab').map((n) => n.props.accessibilityLabel)).toEqual(['Mi plan', 'Practicar', 'Kai']);
  await act(async () => setLanguage('en'));
});
