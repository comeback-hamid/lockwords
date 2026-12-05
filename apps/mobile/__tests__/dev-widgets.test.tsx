import { render, waitFor } from '@testing-library/react-native';

import DevWidgets from '@/app/dev-widgets';
import { checkWidgets, setFakeInstalled } from '@/widgets/installed';

// The dev-only address Maestro uses to fake which widgets are on the phone.
const mockParams = jest.fn(() => ({ set: 'lock' as string | undefined }));
const mockRedirect = jest.fn((_p: { href: string }) => null);
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams(), Redirect: (p: { href: string }) => mockRedirect(p) }));
jest.mock('@/widgets/installed', () => ({ setFakeInstalled: jest.fn(), checkWidgets: jest.fn(async () => null) }));

beforeEach(() => jest.clearAllMocks());

test.each([
  ['lock', { lock: true, home: false }],
  ['home', { lock: false, home: true }],
  ['both', { lock: true, home: true }],
  ['none', { lock: false, home: false }],
  ['real', undefined],
])('set=%s fakes the answer, checks again, then opens the how-to page', async (set, fake) => {
  mockParams.mockReturnValue({ set });
  await render(<DevWidgets />);
  await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith({ href: '/widget-how-to' }));
  expect(setFakeInstalled).toHaveBeenCalledWith(fake);
  expect(checkWidgets).toHaveBeenCalled();
});
