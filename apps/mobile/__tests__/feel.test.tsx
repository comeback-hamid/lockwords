import { act, renderHook } from '@testing-library/react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';

import { SECURE_KEYS } from '@/auth/session-storage';
import { resetAudioMode } from '@/feel/audio-mode';
import { FEEL_KEY, feelOn, loadFeel, play, prepareSounds, setFeelOn, tap, useFeelSetting } from '@/feel';
import { resetFeel } from '@/feel/setting';
import { resetSounds } from '@/feel/sounds';
import { getItemAsync, setItemAsync } from '@/platform/key-store';
import { loadVoice, resetVoices, sayWord } from '@/review/speak';

jest.mock('@/platform/key-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(async () => {}), deleteItemAsync: jest.fn(async () => {}) }));

type FakePlayer = { isLoaded: boolean; play: jest.Mock; pause: jest.Mock; seekTo: jest.Mock; remove: jest.Mock };
const made: FakePlayer[] = [];
const create = jest.mocked(createAudioPlayer);
const mode = jest.mocked(setAudioModeAsync);

beforeEach(() => {
  resetFeel();
  resetSounds();
  resetVoices();
  resetAudioMode();
  made.length = 0;
  jest.clearAllMocks();
  create.mockImplementation(() => {
    const p = { isLoaded: true, play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(async () => {}), remove: jest.fn() };
    made.push(p);
    return p as never;
  });
});

describe('tap', () => {
  test('light, soft and medium are gentle impacts; success and warning are notices', () => {
    tap('light');
    tap('soft');
    tap('medium');
    tap('success');
    tap('warning');
    expect(Haptics.impactAsync).toHaveBeenNthCalledWith(1, Haptics.ImpactFeedbackStyle.Light);
    expect(Haptics.impactAsync).toHaveBeenNthCalledWith(2, Haptics.ImpactFeedbackStyle.Soft);
    expect(Haptics.impactAsync).toHaveBeenNthCalledWith(3, Haptics.ImpactFeedbackStyle.Medium);
    expect(Haptics.notificationAsync).toHaveBeenNthCalledWith(1, Haptics.NotificationFeedbackType.Success);
    expect(Haptics.notificationAsync).toHaveBeenNthCalledWith(2, Haptics.NotificationFeedbackType.Warning);
  });

  test('the switch off: no tap', () => {
    setFeelOn(false);
    tap('light');
    tap('success');
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });
});

describe('play', () => {
  test('plays the named sound from its start, in the quiet-on-silent mode', () => {
    play('right');
    expect(create).toHaveBeenCalledTimes(8); // every sound is loaded once (build 12: flip, wrong, streak and tile came)
    const right = made[1];
    expect(right.play).toHaveBeenCalledTimes(1);
    expect(right.seekTo).toHaveBeenCalledWith(0);
    expect(made[0].play).not.toHaveBeenCalled();
    expect(mode).toHaveBeenCalledWith({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
    play('right');
    expect(create).toHaveBeenCalledTimes(8);
    expect(right.play).toHaveBeenCalledTimes(2);
    expect(mode).toHaveBeenCalledTimes(1); // the mode is set again only when it changes
  });

  test('prepareSounds loads every sound once, playing none', () => {
    prepareSounds();
    prepareSounds();
    expect(create).toHaveBeenCalledTimes(8);
    expect(made.every((p) => p.play.mock.calls.length === 0)).toBe(true);
  });

  test('the switch off: no sound', () => {
    setFeelOn(false);
    play('pop');
    expect(made.every((p) => p.play.mock.calls.length === 0)).toBe(true);
  });

  test('a word after a sound plays in the word mode again (heard on silent)', () => {
    loadVoice('https://api.test/voices/hola');
    play('pop');
    sayWord('hola', 'https://api.test/voices/hola');
    expect(mode.mock.calls.map((c) => c[0].playsInSilentMode)).toEqual([true, false, true]);
  });

  test('a player that throws is skipped', () => {
    create.mockImplementation(() => {
      throw new Error('no audio');
    });
    expect(() => play('big')).not.toThrow();
  });
});

describe('the Sounds and vibration setting', () => {
  test('on by default, kept on the phone, cleared on a fresh install', async () => {
    expect(feelOn()).toBe(true);
    await expect(loadFeel()).resolves.toBe(true);
    expect(SECURE_KEYS).toContain(FEEL_KEY);
  });

  test('a saved "off" is read at start', async () => {
    jest.mocked(getItemAsync).mockResolvedValueOnce('off');
    await expect(loadFeel()).resolves.toBe(false);
    expect(feelOn()).toBe(false);
  });

  test('the hook shows the value and saves a change', async () => {
    const { result } = await renderHook(() => useFeelSetting());
    expect(result.current[0]).toBe(true);
    await act(async () => result.current[1](false));
    expect(result.current[0]).toBe(false);
    expect(setItemAsync).toHaveBeenCalledWith(FEEL_KEY, 'off');
    await act(async () => result.current[1](true));
    expect(result.current[0]).toBe(true);
    expect(setItemAsync).toHaveBeenLastCalledWith(FEEL_KEY, 'on');
  });
});
