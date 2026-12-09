import { render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import RoundScreen from '@/app/review/round';
import { setRound } from '@/review/round-store';

// The first round opens full screen (/review/round) with its items in memory. A browser can reload that address: the
// items are gone, and the screen showed only the progress bar, with no card and no way on (found by the web test
// `edges`, 2026-12-08). In a browser it opens Review, where the round starts again; on the phone nothing changes.
const mockRedirect = jest.fn((_: { href: string }) => null);
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, Redirect: (props: { href: string }) => mockRedirect(props), useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn(async () => ({ gotItBackInDays: [3], easyBackInDays: [3] })) } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
// The keys need a real browser window; not part of this test.
jest.mock('@/platform/round-keys', () => ({ ...jest.requireActual('@/platform/round-keys'), useRoundKeys: () => {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const realOS = Platform.OS;
const setOS = (os: typeof Platform.OS) => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
afterEach(() => {
  setOS(realOS);
  mockRedirect.mockClear();
});

test('a reload of the full-screen round in a browser (no items in memory) opens Review', async () => {
  setOS('web');
  setRound([]);
  await render(<RoundScreen />);
  expect(mockRedirect).toHaveBeenCalledWith(expect.objectContaining({ href: '/(tabs)/review' }));
});

test('the round inside the Review tab is not sent away when it has no items (it loads them itself)', async () => {
  setOS('web');
  setRound([]);
  await render(<RoundScreen inTab />);
  expect(mockRedirect).not.toHaveBeenCalled();
});

test('on the phone the full-screen round with no items is not sent away', async () => {
  setOS('ios');
  setRound([]);
  await render(<RoundScreen />);
  expect(mockRedirect).not.toHaveBeenCalled();
  expect(screen.getByTestId('review-round')).toBeOnTheScreen();
});
