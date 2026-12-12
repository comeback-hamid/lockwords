import { act, render, screen } from '@testing-library/react-native';

import TabsLayout from '@/app/(tabs)/_layout';
import { setPhase, type SessionEnd } from '@/review/round-store';

jest.mock('expo-router', () => ({ usePathname: () => '/review', Redirect: () => null }));
jest.mock('expo-router/native-tabs', () => {
  const { View, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const part = (testID: string) => {
    const Part = (props: Record<string, unknown>) => <View testID={testID} {...props} />;
    return Part;
  };
  const Trigger = Object.assign(part('tab'), { Label: ({ children }: { children: string }) => <Text>{children}</Text>, Icon: () => null });
  return { NativeTabs: Object.assign(part('tabs'), { Trigger }) };
});
jest.mock('@/onboarding/finished', () => ({ useOnboardingFinished: () => true }));
jest.mock('@/review/dot', () => ({ useReviewDot: () => false, clearReviewDot: jest.fn() }));

// Figma V3 O14 (audit 2026-12-09): the Day 1 card fills the screen with no tab bar under it. The bar comes back when the
// learner goes on, and it is there under every other round card.
// b20: the end cards of a session replaced the round card.
const end = (over: Partial<SessionEnd>): SessionEnd => ({ minutes: 4, extra: false, streakDays: 1, streakFrom: 0, planted: [], watered: [], card: 0, celebrated: true, stamp: '1', ...over });

test('no tab bar under the Day 1 card; it is back after', async () => {
  await act(async () => setPhase('end', end({ dayOne: true })));
  await render(<TabsLayout />);
  expect(screen.getByTestId('tabs').props.hidden).toBe(true);
  await act(async () => setPhase('round', null));
  expect(screen.getByTestId('tabs').props.hidden).toBe(false);
});

test('the tab bar stays under a normal round card', async () => {
  await act(async () => setPhase('end', end({})));
  await render(<TabsLayout />);
  expect(screen.getByTestId('tabs').props.hidden).toBe(false);
});
