import { act, renderHook } from '@testing-library/react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { loadVoice, resetVoices, sayWord, setVoiceAsker, useSoundState, VOICES_KEPT } from '@/review/speak';

// V2 (Hamid, 2026-12-02): the server makes a word's sound once (`voiceUrl`) and the speaker plays that file.
// Hamid, 2026-12-14: never the phone's own voice. A word with no sound yet asks the server (`POST /v1/voices/word`),
// shows a spinner meanwhile, and plays the sound when it is there. No sound at all = a quiet "no sound" speaker that
// may be tapped again. The app has no other voice: expo-speech is gone.
type FakePlayer = { isLoaded: boolean; playing: boolean; play: jest.Mock; pause: jest.Mock; seekTo: jest.Mock; remove: jest.Mock };
const made: Record<string, FakePlayer> = {};
jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn(), setAudioModeAsync: jest.fn(async () => {}) }));
const create = jest.mocked(createAudioPlayer);
const url = (word: string) => `https://api.test/voices/${word}`;
let loaded = true; // new players are loaded at once, unless a test says no
const asker = jest.fn<Promise<string>, [string, string | undefined]>();

beforeEach(() => {
  jest.clearAllMocks();
  resetVoices();
  loaded = true;
  for (const key of Object.keys(made)) delete made[key];
  create.mockImplementation(((source: string) => {
    const player: FakePlayer = { isLoaded: loaded, playing: false, play: jest.fn(() => void (player.playing = true)), pause: jest.fn(() => void (player.playing = false)), seekTo: jest.fn(async () => {}), remove: jest.fn() };
    made[source] = player;
    return player;
  }) as never);
  asker.mockImplementation(async (word) => url(word));
  setVoiceAsker(asker);
});
afterEach(() => jest.useRealTimers());

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

test('the app has no phone voice: expo-speech is not a dependency and no source file uses it', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const pkg = require('../package.json') as { dependencies: Record<string, string> };
  expect(pkg.dependencies['expo-speech']).toBeUndefined();
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));
  const users = files(join(__dirname, '../src')).filter((f) => /expo-speech|Speech\.speak/.test(readFileSync(f, 'utf8')));
  expect(users).toEqual([]);
});

test('a card with a sound: the file is loaded once when the card shows, and a tap plays it', () => {
  loadVoice(url('hola'));
  loadVoice(url('hola'));
  expect(create).toHaveBeenCalledTimes(1);
  expect(create).toHaveBeenCalledWith(url('hola'), { downloadFirst: true }); // the whole file is on the phone before the tap
  sayWord('hola', url('hola'));
  expect(made[url('hola')]!.seekTo).toHaveBeenCalledWith(0);
  expect(made[url('hola')]!.play).toHaveBeenCalledTimes(1);
  expect(asker).not.toHaveBeenCalled();
});

test('the sound is heard with the ring switch on silent, and lowers other sound', () => {
  loadVoice(url('hola'));
  loadVoice(url('adiós'));
  expect(setAudioModeAsync).toHaveBeenCalledTimes(1);
  expect(setAudioModeAsync).toHaveBeenCalledWith({ playsInSilentMode: true, interruptionMode: 'duckOthers' });
});

test('a second tap starts the sound again from its start; another word stops the one that plays', () => {
  loadVoice(url('hola'));
  loadVoice(url('adiós'));
  sayWord('hola', url('hola'));
  sayWord('hola', url('hola'));
  expect(made[url('hola')]!.seekTo).toHaveBeenCalledTimes(2);
  expect(made[url('hola')]!.play).toHaveBeenCalledTimes(2);
  sayWord('adiós', url('adiós'));
  expect(made[url('hola')]!.pause).toHaveBeenCalledTimes(1);
  expect(made[url('adiós')]!.play).toHaveBeenCalledTimes(1);
});

test('no sound yet: the speaker spins, the server makes the sound, and it plays', async () => {
  let answer!: (u: string) => void;
  asker.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  const { result } = await renderHook(() => useSoundState('para llevar'));
  expect(result.current).toBe('ready');
  await act(async () => sayWord('para llevar', null, 'card-1'));
  expect(asker).toHaveBeenCalledWith('para llevar', 'card-1');
  expect(result.current).toBe('loading');
  await act(async () => {
    answer(url('para-llevar'));
    await flush();
  });
  expect(made[url('para-llevar')]!.play).toHaveBeenCalledTimes(1);
  expect(result.current).toBe('ready');
  // The next tap plays the kept address: no second ask.
  sayWord('para llevar');
  expect(asker).toHaveBeenCalledTimes(1);
  expect(made[url('para-llevar')]!.play).toHaveBeenCalledTimes(2);
});

test('a card shown with no sound asks for it at once, so the first tap plays with no wait; one ask per word', async () => {
  loadVoice(null, 'gato', 'card-2');
  loadVoice(undefined, 'gato', 'card-2');
  await flush();
  expect(asker).toHaveBeenCalledTimes(1);
  expect(create).toHaveBeenCalledWith(url('gato'), { downloadFirst: true });
  sayWord('gato', null, 'card-2');
  expect(made[url('gato')]!.play).toHaveBeenCalledTimes(1);
  expect(asker).toHaveBeenCalledTimes(1);
});

test('the file is still loading on the tap: the speaker spins and the word plays once it is loaded', async () => {
  jest.useFakeTimers();
  loaded = false;
  const { result } = await renderHook(() => useSoundState('hola'));
  await act(async () => sayWord('hola', url('hola')));
  expect(result.current).toBe('loading');
  expect(made[url('hola')]!.play).not.toHaveBeenCalled();
  made[url('hola')]!.isLoaded = true;
  await act(async () => void jest.advanceTimersByTime(300));
  expect(made[url('hola')]!.play).toHaveBeenCalledTimes(1);
  expect(result.current).toBe('ready');
});

test('the server cannot make the sound: a quiet "no sound" speaker, and a new tap asks again', async () => {
  asker.mockRejectedValueOnce(new Error('503'));
  const { result } = await renderHook(() => useSoundState('hola'));
  await act(async () => {
    sayWord('hola');
    await flush();
  });
  expect(result.current).toBe('none');
  expect(create).not.toHaveBeenCalled();
  await act(async () => {
    sayWord('hola');
    await flush();
  });
  expect(asker).toHaveBeenCalledTimes(2);
  expect(made[url('hola')]!.play).toHaveBeenCalledTimes(1);
  expect(result.current).toBe('ready');
});

test('a file that never loads: "no sound" after a while, and the next tap loads it again', async () => {
  jest.useFakeTimers();
  loaded = false;
  const { result } = await renderHook(() => useSoundState('hola'));
  await act(async () => sayWord('hola', url('hola')));
  await act(async () => void jest.advanceTimersByTime(15_000));
  expect(result.current).toBe('none');
  expect(made[url('hola')]!.remove).toHaveBeenCalledTimes(1);
  loaded = true;
  await act(async () => sayWord('hola', url('hola')));
  expect(create).toHaveBeenCalledTimes(2);
  expect(made[url('hola')]!.play).toHaveBeenCalledTimes(1);
  expect(result.current).toBe('ready');
});

test('no server to ask (not signed in yet): "no sound", never anything else', async () => {
  setVoiceAsker(null);
  const { result } = await renderHook(() => useSoundState('hola'));
  await act(async () => {
    sayWord('hola');
    await flush();
  });
  expect(result.current).toBe('none');
  expect(create).not.toHaveBeenCalled();
});

test('a player that breaks: "no sound", and nothing is thrown', async () => {
  create.mockImplementationOnce(() => {
    throw new Error('no player');
  });
  expect(() => loadVoice(url('roto'))).not.toThrow();
  const { result } = await renderHook(() => useSoundState('roto'));
  await act(async () => {
    sayWord('roto', url('roto'));
    await flush();
  });
  loadVoice(url('hola'));
  made[url('hola')]!.play.mockImplementation(() => {
    throw new Error('cannot play');
  });
  expect(() => sayWord('hola', url('hola'))).not.toThrow();
  expect(result.current).toBe('ready'); // the second try of "roto" made a player that loaded
});

test('only a few sounds stay loaded: the oldest one is let go', () => {
  const words = Array.from({ length: VOICES_KEPT + 1 }, (_, i) => `w${i}`);
  for (const w of words) loadVoice(url(w));
  expect(made[url('w0')]!.remove).toHaveBeenCalledTimes(1);
  expect(made[url('w1')]!.remove).not.toHaveBeenCalled();
  loadVoice(url('w0'));
  expect(create).toHaveBeenCalledTimes(VOICES_KEPT + 2);
});

// Build 12 feedback, item 101: the replay button sometimes did nothing. A file that played to its end can ignore
// `play` until the seek back to the start is done; it is started again then.
test('a file that ignored play while it was seeking is started when the seek is done', async () => {
  loadVoice(url('hola'));
  const player = made[url('hola')]!;
  player.play.mockImplementationOnce(() => {}); // the first play does nothing
  sayWord('hola', url('hola'));
  expect(player.playing).toBe(false);
  await Promise.resolve();
  await Promise.resolve();
  expect(player.play).toHaveBeenCalledTimes(2);
  expect(player.playing).toBe(true);
});
