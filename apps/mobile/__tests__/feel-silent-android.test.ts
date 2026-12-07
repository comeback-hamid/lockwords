import { createAudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';

import { resetAudioMode } from '@/feel/audio-mode';
import { resetFeel } from '@/feel/setting';

// Round 5, part B: the short sounds are quiet when the phone is silent. iOS does it with the audio mode (the ring
// switch). Android has no such mode: the app asks the phone's ringer (our native module) before it plays.
// Found on the Android emulator: with the ringer on silent, the "right answer" sound still played.

const mockRinger = { silent: false };
jest.mock('expo', () => ({ ...jest.requireActual('expo'), requireOptionalNativeModule: () => ({ ringerSilent: () => mockRinger.silent }) }));
jest.mock('@/platform/key-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(async () => {}), deleteItemAsync: jest.fn(async () => {}) }));

type FakePlayer = { play: jest.Mock; seekTo: jest.Mock };
const made: FakePlayer[] = [];
const create = jest.mocked(createAudioPlayer);

// eslint-disable-next-line @typescript-eslint/no-require-imports
const sounds = () => require('@/feel/sounds') as typeof import('@/feel/sounds');

beforeEach(() => {
  mockRinger.silent = false;
  resetFeel();
  resetAudioMode();
  sounds().resetSounds();
  made.length = 0;
  jest.clearAllMocks();
  create.mockImplementation(() => {
    const p = { isLoaded: true, play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(async () => {}), remove: jest.fn() };
    made.push(p);
    return p as never;
  });
});

const played = () => made.filter((p) => p.play.mock.calls.length > 0).length;

describe('Android: the sounds follow the ringer', () => {
  beforeEach(() => jest.replaceProperty(Platform, 'OS', 'android'));

  test('ringer on silent (or vibrate): no sound', () => {
    mockRinger.silent = true;
    sounds().play('right');
    sounds().play('pop');
    expect(played()).toBe(0);
  });

  test('ringer on: the sound plays', () => {
    sounds().play('right');
    expect(played()).toBe(1);
  });

  test('the ringer is asked each time, so a change while the app is open counts', () => {
    sounds().play('right');
    mockRinger.silent = true;
    sounds().play('right');
    expect(made.reduce((n, p) => n + p.play.mock.calls.length, 0)).toBe(1);
  });
});

test('iOS: the ringer is not asked (the audio mode keeps the sounds quiet on silent)', () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  mockRinger.silent = true;
  sounds().play('right');
  expect(played()).toBe(1);
});
