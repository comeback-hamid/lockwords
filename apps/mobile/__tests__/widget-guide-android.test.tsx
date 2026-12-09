import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import WidgetHowToScreen from '@/app/widget-how-to';
import { api } from '@/auth/boot';

// V3 batch 6 (Figma W2a Android): the Android guide page is like the iPhone one, with one part: the home screen
// widget. Its video (made on an Android phone) loops in a paper card; "Set up home screen widget" asks Android to
// add the widget (its own "Add to home screen" box). A phone that cannot do that says to watch the video.
const mockPin = jest.fn(() => true);
jest.mock('@/widgets/android-widget', () => ({ pinAndroidWidget: () => mockPin() }));
jest.mock('expo-video', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const player = { play: jest.fn(), pause: jest.fn(), addListener: () => ({ remove: () => {} }) };
  return { isPictureInPictureSupported: () => false, useVideoPlayer: () => player, VideoView: (p: { testID?: string }) => <View testID={p.testID} /> };
});
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => ({}), Redirect: () => null }));
jest.mock('@/auth/boot', () => ({ api: { closeWidgetCard: jest.fn(async () => {}) } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'android');
});
afterEach(() => jest.restoreAllMocks());

test('one part: the home screen title, its video in a card and its button; no lock screen, no step list', async () => {
  await render(<WidgetHowToScreen />);
  expect(screen.getByRole('header', { name: 'Put your hard words on your home screen' })).toBeOnTheScreen();
  expect(screen.getByText('It takes 1 minute.')).toBeOnTheScreen();
  expect(screen.getByTestId('guide-video-android')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Set up home screen widget' })).toBeOnTheScreen();
  expect(screen.queryByText(/lock screen/i)).toBeNull();
  expect(screen.queryByText(/Tap Widgets/)).toBeNull();
});

test('Set up asks Android to add the widget and closes the card on Review', async () => {
  await render(<WidgetHowToScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Set up home screen widget' }));
  expect(mockPin).toHaveBeenCalledTimes(1);
  expect(api.closeWidgetCard).toHaveBeenCalledTimes(1);
});

test('a phone that cannot add it from the app: the line says to watch the video', async () => {
  mockPin.mockReturnValueOnce(false);
  await render(<WidgetHowToScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Set up home screen widget' }));
  expect(screen.getByText('Watch the video, then swipe up to go home.')).toBeOnTheScreen();
});
