import { render, waitFor } from '@testing-library/react-native';

import DevWidgets from '@/app/dev-widgets';
import { checkWidgets, setFakeInstalled } from '@/widgets/installed';

// The dev-only address Maestro uses to fake which widgets are on the phone.
const mockParams = jest.fn(() => ({ set: 'lock' as string | undefined }));
const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams(), useRouter: () => mockRouter }));
jest.mock('@/widgets/installed', () => ({ setFakeInstalled: jest.fn(), checkWidgets: jest.fn(async () => null) }));

beforeEach(() => jest.clearAllMocks());

test.each([
  ['lock', { lock: true, home: false }],
  ['home', { lock: false, home: true }],
  ['both', { lock: true, home: true }],
  ['none', { lock: false, home: false }],
  ['real', undefined],
])('set=%s fakes the answer, checks again, then goes back to the page', async (set, fake) => {
  mockParams.mockReturnValue({ set });
  await render(<DevWidgets />);
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  expect(setFakeInstalled).toHaveBeenCalledWith(fake);
  expect(checkWidgets).toHaveBeenCalled();
});

test('opened with nothing to go back to: the how-to page', async () => {
  mockRouter.canGoBack.mockReturnValue(false);
  await render(<DevWidgets />);
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/widget-how-to'));
});
