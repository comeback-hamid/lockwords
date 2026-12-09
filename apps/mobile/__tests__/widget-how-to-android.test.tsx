import { render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import WidgetHowToScreen from '@/app/widget-how-to';
import { t } from '@/i18n';
import { widgetTexts } from '@/widgets/how-to';

// Android phones have no lock screen widgets: the Lockwords widget sits on the home screen there
// (modules/lockwords-widget). So the V2 texts that tell the learner where the widget goes, and the three steps of
// the how-to page, are Android's own.
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { closeWidgetCard: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

afterEach(() => jest.restoreAllMocks());

test('iPhone keeps the lock screen texts', () => {
  const keys = widgetTexts('ios');
  expect(t(keys.title)).toBe('Put your hard words on your lock screen');
  expect(t(keys.row)).toBe('Lock screen widget');
  expect(keys.steps.map((k) => t(k))).toEqual(['Hold your lock screen, then tap Customize.', 'Tap the lock screen, then the row under the clock.', 'Pick Lockwords and tap Done.']);
});

test('Android says home screen, in the card title, the Profile row and the three steps', () => {
  const keys = widgetTexts('android');
  expect(t(keys.title)).toBe('Put your hard words on your home screen');
  expect(t(keys.row)).toBe('Home screen widget');
  const steps = keys.steps.map((k) => t(k));
  expect(steps).toHaveLength(3);
  for (const text of [t(keys.title), t(keys.row), ...steps]) expect(text).not.toMatch(/lock screen|Customize/i);
  expect(steps[0]).toMatch(/home screen/);
  expect(steps[1]).toMatch(/Widgets/);
});

// V3 (Figma W2a Android): the steps are in the home screen video now, so the page shows its part and button.
test('the how-to page on Android shows the home screen guide', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await render(<WidgetHowToScreen />);
  expect(screen.getByRole('header', { name: 'Put your hard words on your home screen' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Set up home screen widget' })).toBeOnTheScreen();
  expect(screen.queryByText(/lock screen/i)).toBeNull();
  expect(screen.queryByText(/Customize/)).toBeNull();
});
