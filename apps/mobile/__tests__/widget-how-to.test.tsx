import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import appJson from '../app.json';
import WidgetHowToScreen from '@/app/widget-how-to';
import { useInstalledWidgets, type Installed } from '@/widgets/installed';

// The iOS widget how-to page (openspec widget-guide-page): two parts, lock screen and home screen. A part that is not
// set up plays its step video with a big button that says what to do next (no picture in picture: Apple rule 2.5.4). A part that is set up is a
// green box with a tick. The videos are English; the page text is in the app language.
type Player = { play: jest.Mock; pause: jest.Mock; loop: boolean; muted: boolean; listeners: Record<string, (p: { status: string }) => void> };
const mockPlayers: Record<string, Player> = {};
const mockStart = jest.fn(async (_kind: string) => {});
const mockViewProps: Record<string, object> = {};
jest.mock('expo-video', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const kindOf = (source: unknown) => { const s = JSON.stringify(source ?? ''); return s.includes('steps-android') ? 'android' : s.includes('steps-home') ? 'home' : 'lock'; }; // by file name: a folder name may say android too
  return {
    isPictureInPictureSupported: () => true,
    useVideoPlayer: (source: unknown, setup?: (p: Player) => void) => {
      const kind = kindOf(source);
      if (!mockPlayers[kind]) {
        const p: Player = { play: jest.fn(), pause: jest.fn(), loop: false, muted: false, listeners: {} };
        Object.assign(p, { addListener: (event: string, fn: (x: { status: string }) => void) => ((p.listeners[event] = fn), { remove: () => {} }) });
        setup?.(p);
        mockPlayers[kind] = p;
      }
      return mockPlayers[kind];
    },
    VideoView: React.forwardRef(function MockVideoView(props: { player: Player; testID?: string }, ref) {
      const kind = Object.entries(mockPlayers).find(([, p]) => p === props.player)?.[0] ?? 'lock';
      mockViewProps[kind] = props;
      React.useImperativeHandle(ref, () => ({ startPictureInPicture: () => mockStart(kind) }));
      return <View testID={`guide-video-${kind}`} />;
    }),
  };
});
jest.mock('@/widgets/installed', () => ({ useInstalledWidgets: jest.fn(() => null) }));
let mockParams: { from?: string } = {};
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => mockParams }));
jest.mock('@/auth/boot', () => ({ api: { closeWidgetCard: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockInstalled = jest.mocked(useInstalledWidgets);
const installed = (v: Installed) => mockInstalled.mockReturnValue(v);

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  for (const k of Object.keys(mockPlayers)) delete mockPlayers[k];
  installed(null);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(() => jest.restoreAllMocks());

test('nothing set up: two parts, each a playing muted video in a loop and its button; no step list, no "I set it up"', async () => {
  await render(<WidgetHowToScreen />);
  expect(screen.getByRole('header', { name: 'Lock screen widget' })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Home screen widget' })).toBeOnTheScreen();
  expect(screen.getByTestId('guide-video-lock')).toBeOnTheScreen();
  expect(screen.getByTestId('guide-video-home')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Set up lock screen widget' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Set up home screen widget' })).toBeOnTheScreen();
  for (const k of ['lock', 'home']) {
    expect(mockPlayers[k]!.play).toHaveBeenCalled();
    expect(mockPlayers[k]!.muted).toBe(true);
    expect(mockPlayers[k]!.loop).toBe(true);
  }
  expect(screen.queryByText('Hold your lock screen, then tap Customize.')).toBeNull();
  expect(screen.queryByRole('button', { name: 'I set it up' })).toBeNull();
});

test('the set up buttons play the video and say to watch it first; no picture in picture, even on a phone that has it', async () => {
  await render(<WidgetHowToScreen />);
  mockPlayers.lock!.play.mockClear();
  await fireEvent.press(screen.getByRole('button', { name: 'Set up lock screen widget' }));
  expect(mockPlayers.lock!.play).toHaveBeenCalled();
  expect(screen.getByText('Watch the video, then press the side button.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Set up home screen widget' }));
  expect(screen.getByText('Watch the video, then swipe up to go home.')).toBeOnTheScreen();
  expect(mockStart).not.toHaveBeenCalled();
  for (const k of ['lock', 'home']) expect(mockViewProps[k]).not.toHaveProperty('allowsPictureInPicture');
});

// Apple rejected build 31 (rule 2.5.4): the app must not ask for the `audio` background mode.
test('app.json: no plugin asks for background audio', () => {
  const plugins = appJson.expo.plugins as (string | [string, Record<string, unknown>])[];
  const options = (name: string) => plugins.find((p): p is [string, Record<string, unknown>] => Array.isArray(p) && p[0] === name)?.[1];
  expect(options('expo-video')).toMatchObject({ supportsPictureInPicture: false, supportsBackgroundPlayback: false });
  expect(options('expo-audio')).toMatchObject({ enableBackgroundPlayback: false });
  expect(appJson.expo.ios.infoPlist).not.toHaveProperty('UIBackgroundModes');
});

test('lock screen set up: its green box in place of the video; the home part stays', async () => {
  installed({ lock: true, home: false });
  await render(<WidgetHowToScreen />);
  expect(screen.getByText('Lock screen widget is set up')).toBeOnTheScreen();
  expect(screen.queryByTestId('guide-video-lock')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Set up lock screen widget' })).toBeNull();
  expect(screen.getByTestId('guide-video-home')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Set up home screen widget' })).toBeOnTheScreen();
});

test('home screen set up: its green box; the lock part stays', async () => {
  installed({ lock: false, home: true });
  await render(<WidgetHowToScreen />);
  expect(screen.getByText('Home screen widget is set up')).toBeOnTheScreen();
  expect(screen.queryByTestId('guide-video-home')).toBeNull();
  expect(screen.getByTestId('guide-video-lock')).toBeOnTheScreen();
});

test('both set up: two green boxes and no video', async () => {
  installed({ lock: true, home: true });
  await render(<WidgetHowToScreen />);
  expect(screen.getByText('Lock screen widget is set up')).toBeOnTheScreen();
  expect(screen.getByText('Home screen widget is set up')).toBeOnTheScreen();
  expect(screen.queryByTestId('guide-video-lock')).toBeNull();
  expect(screen.queryByTestId('guide-video-home')).toBeNull();
});

test('set up while the page is open: the part turns green', async () => {
  const view = await render(<WidgetHowToScreen />);
  expect(screen.getByTestId('guide-video-lock')).toBeOnTheScreen();
  installed({ lock: true, home: false });
  await view.rerender(<WidgetHowToScreen />);
  expect(screen.getByText('Lock screen widget is set up')).toBeOnTheScreen();
});

test('Reduce Motion: the videos wait; a tap on a video plays it', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  await render(<WidgetHowToScreen />);
  await act(async () => {});
  mockPlayers.lock!.play.mockClear();
  mockPlayers.home!.play.mockClear();
  await act(async () => {});
  expect(mockPlayers.lock!.play).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Play the lock screen video' }));
  expect(mockPlayers.lock!.play).toHaveBeenCalled();
});

test('a video that cannot play: the first step as a still picture; the button still works', async () => {
  await render(<WidgetHowToScreen />);
  await act(async () => mockPlayers.lock!.listeners.statusChange?.({ status: 'error' }));
  expect(screen.getByTestId('guide-still-lock')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Set up lock screen widget' }));
  expect(screen.getByText('Watch the video, then press the side button.')).toBeOnTheScreen();
});

// V3 (Figma W2a Android): Android has its own home screen video; never the iPhone's two videos.
test('Android: none of the iPhone videos, only the home screen part', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await render(<WidgetHowToScreen />);
  expect(screen.queryByTestId('guide-video-lock')).toBeNull();
  expect(screen.queryByTestId('guide-video-home')).toBeNull();
  expect(screen.getByRole('button', { name: 'Set up home screen widget' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Set up lock screen widget' })).toBeNull();
});

// Figma V3 W2a to W2d: the back link names the page it goes back to, in green ("‹ Profile"). From the card on Review it
// says Review.
test('the back link says Profile when the page was opened from Profile', async () => {
  mockParams = { from: 'profile' };
  await render(<WidgetHowToScreen />);
  expect(screen.getByRole('button', { name: 'Back' })).toHaveTextContent('Profile');
});

test('the back link says Practice when the page was opened from the card on Review', async () => {
  await render(<WidgetHowToScreen />);
  expect(screen.getByRole('button', { name: 'Back' })).toHaveTextContent('Practice');
});
